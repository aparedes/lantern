import { spawn } from "child_process";
import { waitFor } from "@lantern/profiler";
import { stopProcessTree } from "./stopProcessTree";

/** How long we still wait for the last words of a stopped command */
const LAST_OUTPUT_TIMEOUT_MS = 500;

/**
 * Runs `command` in a shell. Once `signal` is aborted, the command is stopped along with
 * everything it started, and only then does this reject, with the reason of the abort.
 */
export const executeAsync = (
  command: string,
  { signal, killAfterMs }: { signal?: AbortSignal; killAfterMs?: number } = {}
) =>
  new Promise<void>((resolve, reject) => {
    if (signal?.aborted) {
      reject(signal.reason);
      return;
    }

    const child = spawn(command, { shell: true });
    let isClosed = false;

    // Chunks already carry their own line breaks, so write them through verbatim
    child.stdout.on("data", (data: Buffer) => {
      process.stdout.write(data);
    });

    child.stderr.on("data", (data: Buffer) => {
      // Commands can choose to log diagnostic data on stderr, not necessarily errors
      // Let's just log them and not pollute with a noisy Logger.error
      process.stdout.write(data);
    });

    const onAbort = async () => {
      if (child.pid !== undefined) await stopProcessTree(child.pid, { killAfterMs });
      // Its output is closed by now, unless something we could not stop still holds it: that must
      // neither block us here, nor keep us from exiting later on
      await waitFor(() => isClosed, { timeout: LAST_OUTPUT_TIMEOUT_MS }).catch(() => {});
      child.stdout.destroy();
      child.stderr.destroy();
      reject(signal?.reason);
    };
    signal?.addEventListener("abort", onAbort, { once: true });

    child.on("error", (error) => {
      reject(new Error(`Error when running "${command}": ${error.message}`));
    });

    child.on("close", (code: number | null) => {
      isClosed = true;
      // Being stopped: `onAbort` settles once everything the command started is over too
      if (signal?.aborted) return;
      signal?.removeEventListener("abort", onAbort);

      if (code !== 0) {
        reject(new Error(`Error when running "${command}": exited with code ${code}`));
        return;
      }
      resolve();
    });
  });
