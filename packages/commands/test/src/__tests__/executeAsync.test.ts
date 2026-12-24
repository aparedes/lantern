import { execFileSync } from "child_process";
import { afterAll, afterEach, beforeEach, describe, expect, it, mock, spyOn } from "bun:test";
import { Logger, LogLevel } from "@lantern/logger";
import { waitFor } from "@lantern/profiler";
import { executeAsync } from "../executeAsync";

Logger.setLogLevel(LogLevel.SILENT);

/** What the commands printed, instead of having it in the middle of the test results */
let output = "";
const writeSpy = spyOn(process.stdout, "write").mockImplementation((data) => {
  output += data.toString();
  return true;
});

beforeEach(() => {
  output = "";
});
afterAll(() => mock.restore());

describe("executeAsync", () => {
  it("forwards what the command prints and resolves once it succeeded", async () => {
    await expect(executeAsync("echo out; echo err >&2")).resolves.toBeUndefined();

    expect(output.split("\n").sort()).toEqual(["", "err", "out"]);
    expect(writeSpy).toHaveBeenCalled();
  });

  it("rejects when the command fails", async () => {
    await expect(executeAsync("exit 3")).rejects.toThrowError(
      'Error when running "exit 3": exited with code 3'
    );
  });

  describe("once aborted", () => {
    const REASON = new Error("The profiler stopped");
    const FOREVER = "while :; do sleep 0.05; done";
    let startedPids: string[] = [];

    afterEach(() => {
      // Whatever a failing test left behind
      for (const pid of startedPids.filter(isRunning)) process.kill(Number(pid), "SIGKILL");
      startedPids = [];
    });

    /** Unlike `kill -0`, tells a process which is over from one still running (see "zombie") */
    const isRunning = (pid: string) => {
      try {
        const state = execFileSync("ps", ["-o", "state=", "-p", pid], { encoding: "utf8" });
        return !state.trim().startsWith("Z");
      } catch {
        return false;
      }
    };

    /** Aborts `command` once it has printed the pids of `processCount` processes, one per line */
    const abortOnceStarted = async (
      command: string,
      processCount: number,
      killAfterMs?: number
    ) => {
      const controller = new AbortController();
      const running = executeAsync(command, { signal: controller.signal, killAfterMs });
      const getPids = () => output.match(/^\d+$/gm) ?? [];
      await waitFor(() => getPids().length === processCount);
      startedPids = getPids();
      expect(startedPids.filter(isRunning)).toEqual(startedPids);

      controller.abort(REASON);
      return running;
    };

    it("stops everything the command started, then rejects with the reason", async () => {
      const command = "echo $$; sleep 60 & echo $!; (sleep 60 & echo $!; wait) & echo $!; wait";

      await expect(abortOnceStarted(command, 4)).rejects.toBe(REASON);

      expect(startedPids.filter(isRunning)).toEqual([]);
    });

    it("lets the command clean up first", async () => {
      const command = `trap 'sleep 0.2; echo cleaned up; exit' TERM; echo $$; ${FOREVER}`;

      await expect(abortOnceStarted(command, 1)).rejects.toBe(REASON);

      expect(output).toContain("cleaned up");
      expect(startedPids.filter(isRunning)).toEqual([]);
    });

    it("kills a command which does not stop", async () => {
      const command = `trap '' TERM; echo $$; ${FOREVER}`;

      await expect(abortOnceStarted(command, 1, 200)).rejects.toBe(REASON);

      expect(startedPids.filter(isRunning)).toEqual([]);
    });

    it("does not wait for a process which outlives the command and holds its output", async () => {
      // Its parent is over: nothing links it to the command anymore
      const command = `(sleep 60 & echo $!); echo $$; ${FOREVER}`;

      await expect(abortOnceStarted(command, 2)).rejects.toBe(REASON);
    });

    it("does not start the command", async () => {
      await expect(
        executeAsync("echo started", { signal: AbortSignal.abort(REASON) })
      ).rejects.toBe(REASON);

      expect(output).toBe("");
    });
  });
});
