import fs from "fs";
import os from "os";
import path from "path";
import { afterAll, afterEach, beforeEach, describe, expect, it, mock, spyOn } from "bun:test";
import { Command } from "commander";
import { Logger, LogLevel } from "@lantern/logger";
import * as profilerModule from "@lantern/profiler";
import { registerTestCommand } from "..";
import { PerformancePollingMock } from "../utils/test/PerformancePollingMock";

const { profiler, waitFor } = profilerModule;
const mockPerformancePolling = new PerformancePollingMock();
const device = { id: "serial", name: "Pixel 7", platform: "android" } as const;

// The platform can only be picked once per process, which the other test files share with this one
spyOn(profilerModule, "applyCommonOptions").mockResolvedValue({ platform: "android", device });
spyOn(profiler, "installProfilerOnDevice").mockResolvedValue(undefined);
spyOn(profiler, "detectDeviceRefreshRate").mockResolvedValue(60);
spyOn(profiler, "resolveDevice").mockResolvedValue(device);
spyOn(profiler, "startSession").mockImplementation(mockPerformancePolling.start);

Logger.setLogLevel(LogLevel.SILENT);

let directory: string;

beforeEach(() => {
  directory = fs.mkdtempSync(path.join(os.tmpdir(), "lantern-test-command-"));
});
afterEach(() => {
  mockPerformancePolling.reset();
  fs.rmSync(directory, { recursive: true, force: true });
});
afterAll(() => mock.restore());

describe("lantern test", () => {
  it.each([
    ["exits in the middle of the test", true],
    ["exits before it measured anything", false],
  ])(
    "stops the test command and cleans up before the retry when the profiler %s",
    async (_, startsMeasuring) => {
      mockPerformancePolling.startsMeasuring = startsMeasuring;
      const steps = path.join(directory, "steps");
      const resultsFilePath = path.join(directory, "results.json");
      const readSteps = () =>
        fs.existsSync(steps) ? fs.readFileSync(steps, "utf8").trim().split("\n") : [];

      const program = registerTestCommandOn(new Command());
      const running = program.parseAsync(
        [
          ["test", "--bundleId", "com.example", "--skipRestart"],
          ["--iterationCount", "1", "--maxRetries", "1", "--resultsFilePath", resultsFilePath],
          ["--beforeEachCommand", `echo before >> ${steps}`],
          // Only the retry gets to its end by itself
          [
            "--testCommand",
            `echo test >> ${steps}; [ $(grep -c test ${steps}) = 2 ] || sleep 60; echo test over >> ${steps}`,
          ],
          ["--afterEachCommand", `echo after >> ${steps}`],
        ].flat(),
        { from: "user" }
      );
      await waitFor(
        () => readSteps().includes("test") && mockPerformancePolling.isStarted() === startsMeasuring
      );
      mockPerformancePolling.startsMeasuring = true;
      mockPerformancePolling.end("lantern-android-profiler exited unexpectedly (code 255)");
      await running;

      expect(readSteps()).toEqual([
        "before",
        "test",
        "after",
        "before",
        "test",
        "test over",
        "after",
      ]);
      const { iterations } = JSON.parse(fs.readFileSync(resultsFilePath, "utf8"));
      expect(iterations.map(({ status }: { status: string }) => status)).toEqual([
        "FAILURE",
        "SUCCESS",
      ]);
    }
  );
});

const registerTestCommandOn = (program: Command) => {
  registerTestCommand(program);
  return program;
};
