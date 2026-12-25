import { execFileSync } from "child_process";
import { Logger } from "@lantern/logger";
import { waitFor } from "@lantern/profiler";

/** How long the processes get to stop on their own after SIGTERM before they are SIGKILLed. */
const KILL_AFTER_MS = 5000;
/** Nothing survives SIGKILL, except what we may not signal (e.g. a process run with `sudo`) */
const KILLED_TIMEOUT_MS = 1000;

const listProcesses = () =>
  // One `-o` per column: in a list, POSIX takes all that follows the first `=` for a column title
  execFileSync("ps", ["-A", "-o", "pid=", "-o", "ppid=", "-o", "state="], { encoding: "utf8" })
    .split("\n")
    .map((line) => line.trim().split(/\s+/))
    // A zombie is over, its parent just did not take note yet
    .filter(([, , state]) => state !== undefined && !state.startsWith("Z"))
    .map(([pid, parentPid]) => ({ pid: Number(pid), parentPid: Number(parentPid) }));

const isRunning = (pid: number) => {
  try {
    return process.kill(pid, 0);
  } catch {
    return false;
  }
};

/**
 * Returns a function giving the pids still running among `rootPid` and everything it started,
 * directly or not. Meant to be called repeatedly: once its parent exited, only the previous call
 * can tell that a process belongs to the tree.
 */
const trackProcessTree = (rootPid: number) => {
  let tree = [rootPid];
  let canListProcesses = true;

  return () => {
    if (canListProcesses) {
      try {
        const processes = listProcesses();
        const knownPids = new Set(tree);
        tree = processes.filter(({ pid }) => knownPids.has(pid)).map(({ pid }) => pid);
        // Grows while we go through it: with the children, then their own children...
        for (const parent of tree) {
          for (const { pid, parentPid } of processes) {
            if (parentPid === parent && !tree.includes(pid)) tree.push(pid);
          }
        }
        return tree;
      } catch (error) {
        canListProcesses = false;
        Logger.warn(
          `Could not find out what the command started, only stopping its shell: ${
            error instanceof Error ? error.message : "unknown error"
          }`
        );
      }
    }

    tree = tree.filter(isRunning);
    return tree;
  };
};

const signalAll = (pids: number[], signal: NodeJS.Signals) => {
  for (const pid of pids) {
    try {
      process.kill(pid, signal);
    } catch {
      // It exited in the meantime, or is not ours to signal
    }
  }
};

/**
 * Stops the command whose shell is `rootPid`, and resolves once nothing it started runs anymore.
 *
 * Signaling the shell is not enough: with `npm run e2e`, npm and the test itself would go on.
 * Giving the command a process group of its own (`detached`) would allow signaling all of it at
 * once, but would also cut it off from the terminal: it would then survive a CTRL+C, or the
 * terminal being closed.
 */
export const stopProcessTree = async (
  rootPid: number,
  { killAfterMs = KILL_AFTER_MS }: { killAfterMs?: number } = {}
) => {
  const getRunningPids = trackProcessTree(rootPid);
  const isStoppedWithin = (timeout: number) =>
    waitFor(() => getRunningPids().length === 0, { timeout }).catch(() => false);

  signalAll(getRunningPids(), "SIGTERM");
  if (await isStoppedWithin(killAfterMs)) return;

  Logger.warn(`The command did not stop within ${killAfterMs}ms, killing it`);
  signalAll(getRunningPids(), "SIGKILL");
  if (await isStoppedWithin(KILLED_TIMEOUT_MS)) return;

  Logger.warn(`Could not stop all of the command, still running: ${getRunningPids().join(", ")}`);
};
