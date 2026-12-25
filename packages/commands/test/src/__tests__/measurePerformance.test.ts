import os from "os";
import fs from "fs";
import * as perfHooks from "perf_hooks";
import {
  describe,
  it,
  expect,
  jest,
  spyOn,
  mock,
  afterAll,
  afterEach,
  setDefaultTimeout,
} from "bun:test";
import { measurePerformance, PerformanceMeasurer } from "..";
import { PerformancePollingMock } from "../utils/test/PerformancePollingMock";
import { Logger, LogLevel } from "@lantern/logger";
import { profiler, waitFor } from "@lantern/profiler";

const mockPerformancePolling = new PerformancePollingMock();

spyOn(profiler, "installProfilerOnDevice").mockImplementation(async () => undefined);
spyOn(profiler, "detectDeviceRefreshRate").mockResolvedValue(60);
spyOn(profiler, "resolveDevice").mockResolvedValue({
  id: "serial",
  name: "Pixel 7",
  platform: "android",
});
spyOn(profiler, "startSession").mockImplementation(mockPerformancePolling.start);

Logger.setLogLevel(LogLevel.SILENT);
setDefaultTimeout(20000);

// Mock test time to be always 1000ms
let isStart = false;
spyOn(perfHooks.performance, "now").mockImplementation(() => {
  isStart = !isStart;
  return isStart ? 0 : 1000;
});

afterEach(() => {
  mockPerformancePolling.reset();
  // Whatever the test left running or stopped twice, the next one times its runs from 0
  isStart = false;
});
afterAll(() => mock.restore());

const runTest = jest.fn();

describe("measurePerformance", () => {
  it("adds a score if a getScore function is passed", async () => {
    const PATH = `${os.tmpdir()}/results.json`;
    const TITLE = "TITLE";

    const { writeResults } = await measurePerformance(
      "com.example",
      {
        run: runTest,
        getScore: (result) => result.iterations.length,
      },
      {
        iterationCount: 3,
        maxRetries: 3,
        recordOptions: { record: false },
        resultsFileOptions: {
          path: PATH,
          title: TITLE,
        },
      }
    );

    expect(runTest).toHaveBeenCalledTimes(3);

    writeResults();

    expect(JSON.parse(fs.readFileSync(PATH).toString())).toMatchInlineSnapshot(`
      {
        "iterations": [
          {
            "measures": [
              {
                "cpu": {
                  "perCore": {},
                  "perName": {},
                },
                "fps": 60,
                "ram": 0,
                "time": 0,
              },
            ],
            "startTime": 0,
            "status": "SUCCESS",
            "time": 1000,
          },
          {
            "measures": [
              {
                "cpu": {
                  "perCore": {},
                  "perName": {},
                },
                "fps": 60,
                "ram": 0,
                "time": 0,
              },
            ],
            "startTime": 0,
            "status": "SUCCESS",
            "time": 1000,
          },
          {
            "measures": [
              {
                "cpu": {
                  "perCore": {},
                  "perName": {},
                },
                "fps": 60,
                "ram": 0,
                "time": 0,
              },
            ],
            "startTime": 0,
            "status": "SUCCESS",
            "time": 1000,
          },
        ],
        "name": "TITLE",
        "score": 3,
        "specs": {
          "deviceName": "Pixel 7",
          "platform": "android",
          "refreshRate": 60,
        },
        "status": "SUCCESS",
      }
    `);
  });

  it("runs the test right away, the profiler starting to measure once the test launched the app", async () => {
    // On Android the profiler only samples once the app runs, and `lantern test` force-stops the
    // app before each iteration: the test command is what launches it
    mockPerformancePolling.startsMeasuring = false;
    runTest.mockImplementationOnce(async () => {
      expect(mockPerformancePolling.isStarted()).toBe(false);
      await new Promise((resolve) => setTimeout(resolve, 50));
      mockPerformancePolling.reportStarted();
    });

    const { measures } = await measurePerformance(
      "com.example",
      { run: runTest },
      { iterationCount: 1 }
    );

    expect(runTest).toHaveBeenCalled();
    expect(measures).toHaveLength(1);
    expect(measures[0].status).toBe("SUCCESS");
    expect(measures[0].measures).toHaveLength(1);
  });

  it("waits for a certain duration", async () => {
    const DURATION = 1500;
    const interval = setInterval(() => mockPerformancePolling.emit({}), 10);
    const { measures } = await measurePerformance(
      "com.example",
      { run: runTest, duration: DURATION },
      { iterationCount: 1 }
    );

    // DURATION is 1500
    // So wait to have points 0 / 500 / 1000 and 1500 so 4 measures
    expect(measures[0].measures.length).toEqual(4);

    clearInterval(interval);
  });

  it("retries tests if they fail", async () => {
    const mockFailingTest = (failureCount: number) => {
      for (let i = 0; i < failureCount; i++) {
        runTest.mockImplementationOnce(async () => {
          throw new Error("Failure");
        });
      }
    };

    const MAX_RETRIES = 2;
    mockFailingTest(2);
    await measurePerformance(
      "com.example",
      { run: runTest },
      {
        iterationCount: 3,
        maxRetries: MAX_RETRIES,
      }
    );

    mockFailingTest(3);
    await expect(
      measurePerformance(
        "com.example",
        { run: runTest },
        {
          iterationCount: 3,
          maxRetries: MAX_RETRIES,
        }
      )
    ).rejects.toThrowError("Max number of retries reached.");
  });

  describe("when the profiler exits in the middle of the run", () => {
    const EXIT_REASON = "lantern-android-profiler exited unexpectedly (code 255)";
    /** The profiler exits after its first measure, the test command goes on for a while */
    const mockProfilerExit = (onRunOver = () => {}) =>
      runTest.mockImplementationOnce(async () => {
        await waitFor(() => mockPerformancePolling.isStarted());
        mockPerformancePolling.end(EXIT_REASON);
        await new Promise((resolve) => setTimeout(resolve, 50));
        onRunOver();
      });

    it("tells the run to stop", async () => {
      const onStop = jest.fn();
      runTest.mockImplementationOnce(async ({ signal }: { signal: AbortSignal }) => {
        signal.addEventListener("abort", () => onStop(signal.reason.message));
        await waitFor(() => mockPerformancePolling.isStarted());
        mockPerformancePolling.end(EXIT_REASON);
        // Goes on until then
        await waitFor(() => signal.aborted);
      });

      const { measures } = await measurePerformance(
        "com.example",
        { run: runTest },
        { iterationCount: 1, maxRetries: 1 }
      );

      expect(onStop.mock.calls).toEqual([
        [`The profiler stopped while it was measuring: ${EXIT_REASON}`],
      ]);
      expect(measures.map(({ status }) => status)).toEqual(["FAILURE", "SUCCESS"]);
    });

    it("waits for a run which does not stop before it retries", async () => {
      const events: string[] = [];
      mockProfilerExit(() => events.push("run cut short is over"));
      runTest.mockImplementationOnce(async () => {
        events.push("retry starts");
      });

      const { measures } = await measurePerformance(
        "com.example",
        { run: runTest },
        { iterationCount: 2, maxRetries: 1 }
      );

      expect(events).toEqual(["run cut short is over", "retry starts"]);
      expect(
        measures.map(({ status, isRetriedIteration, measures: { length } }) => ({
          status,
          isRetriedIteration,
          length,
        }))
      ).toEqual([
        // What was measured before the exit is kept, but out of the averages
        { status: "FAILURE", isRetriedIteration: true, length: 1 },
        { status: "SUCCESS", isRetriedIteration: undefined, length: 1 },
        { status: "SUCCESS", isRetriedIteration: undefined, length: 1 },
      ]);
    });

    it("says why when no retry is left", async () => {
      const logError = spyOn(Logger, "error");
      try {
        mockProfilerExit();
        await expect(
          measurePerformance("com.example", { run: runTest }, { iterationCount: 1 })
        ).rejects.toThrowError("Max number of retries reached.");
        expect(logError).toHaveBeenCalledWith(
          `Iteration 1/1 failed: The profiler stopped while it was measuring: ${EXIT_REASON}`
        );
      } finally {
        logError.mockRestore();
      }
    });
  });

  describe("afterTest", () => {
    /** Runs one iteration and its retry, `failingSteps` throwing the first time they run */
    const runWithRetry = async (failingSteps: string[], maxRetries = 1) => {
      const steps: string[] = [];
      const step = (name: string) => async () => {
        const isFirstTime = !steps.includes(name);
        steps.push(name);
        if (isFirstTime && failingSteps.includes(name)) throw new Error(`${name} failed`);
      };
      const result = await measurePerformance(
        "com.example",
        { beforeTest: step("before"), run: step("run"), afterTest: step("after") },
        { iterationCount: 1, maxRetries }
      ).catch((error: Error) => error);

      return { steps, result };
    };

    it("runs after a failed test too, before its retry", async () => {
      const { steps } = await runWithRetry(["run"]);
      expect(steps).toEqual(["before", "run", "after", "before", "run", "after"]);
    });

    it("runs when beforeTest failed, which may have done part of its work", async () => {
      const { steps } = await runWithRetry(["before"]);
      expect(steps).toEqual(["before", "after", "before", "run", "after"]);
    });

    it("runs after the last failure, when no retry is left", async () => {
      const { steps, result } = await runWithRetry(["run"], 0);
      expect(steps).toEqual(["before", "run", "after"]);
      expect(result).toEqual(new Error("Max number of retries reached."));
    });

    it("fails the iteration when it fails, and does not run twice for it", async () => {
      const { steps } = await runWithRetry(["after"]);
      expect(steps).toEqual(["before", "run", "after", "before", "run", "after"]);
    });

    it("does not hide why the test failed when it fails as well", async () => {
      const logError = spyOn(Logger, "error");
      try {
        const { steps } = await runWithRetry(["run", "after"]);
        expect(steps).toEqual(["before", "run", "after", "before", "run", "after"]);
        expect(logError.mock.calls.flat()).toEqual([
          "Could not clean up after the failed test: after failed",
          "Iteration 1/1 failed: run failed",
          "Ignoring measure and retrying... (retry 1/1)",
        ]);
      } finally {
        logError.mockRestore();
      }
    });
  });

  it("throws an error if no measures are returned", async () => {
    runTest.mockImplementationOnce(async () => Promise.resolve());
    await expect(
      measurePerformance(
        "com.example",
        { run: runTest },
        {
          iterationCount: 0,
        }
      )
    ).rejects.toThrowError("No measure returned");
  });

  it("releases the profiler once the iterations are over, and when they fail", async () => {
    const dispose = spyOn(profiler, "dispose").mockImplementation(() => undefined);
    try {
      runTest.mockImplementationOnce(async () => {
        mockPerformancePolling.emit({});
      });
      await measurePerformance("com.example", { run: runTest }, { iterationCount: 1 });
      // The iOS profiler holds a `serve` child open, which would keep an embedding script alive
      expect(dispose).toHaveBeenCalledTimes(1);

      runTest.mockImplementationOnce(async () => Promise.resolve());
      await expect(
        measurePerformance("com.example", { run: runTest }, { iterationCount: 0 })
      ).rejects.toThrow("No measure returned");
      expect(dispose).toHaveBeenCalledTimes(2);
    } finally {
      dispose.mockRestore();
    }
  });
});

describe("PerformanceMeasurer", () => {
  /** Would go on forever, but fails once told to stop, like a test command does */
  const endlessTask = (signal: AbortSignal) =>
    new Promise<void>((_, reject) => {
      signal.addEventListener("abort", () => reject(new Error("The task was stopped")));
    });

  it("rejects waitUntilMeasuring() when the profiler never starts measuring", async () => {
    mockPerformancePolling.startsMeasuring = false;
    const measurer = new PerformanceMeasurer("com.example", {
      recordOptions: { record: false },
      startTimeout: 100,
    });

    await measurer.start();

    await expect(measurer.waitUntilMeasuring()).rejects.toThrowError(
      'The profiler did not start measuring within 100ms, is "com.example" running on the device?'
    );
  });

  it("resolves a pending waitUntilMeasuring() when force stopped", async () => {
    mockPerformancePolling.startsMeasuring = false;
    const measurer = new PerformanceMeasurer("com.example", {
      recordOptions: { record: false },
      startTimeout: 100,
    });

    await measurer.start();
    const measuring = measurer.waitUntilMeasuring();
    measurer.forceStop();

    await expect(measuring).resolves.toBeUndefined();
  });

  it("stops the task and fails runWhileMeasuring() when the profiler never starts", async () => {
    mockPerformancePolling.startsMeasuring = false;
    const measurer = new PerformanceMeasurer("com.example", {
      recordOptions: { record: false },
      startTimeout: 100,
    });
    await measurer.start();

    const task = jest.fn(endlessTask);
    await expect(measurer.runWhileMeasuring(task)).rejects.toThrowError(
      "The profiler did not start measuring within 100ms"
    );
    expect(task).toHaveBeenCalled();
  });

  it("stops the task and fails runWhileMeasuring() as soon as the profiler exits", async () => {
    mockPerformancePolling.startsMeasuring = false;
    const measurer = new PerformanceMeasurer("com.example", {
      recordOptions: { record: false },
    });
    await measurer.start();

    const running = measurer.runWhileMeasuring(endlessTask);
    mockPerformancePolling.end("lantern-android-profiler exited unexpectedly (code 1)");

    await expect(running).rejects.toThrowError(
      "The profiler stopped before it started measuring: lantern-android-profiler exited unexpectedly (code 1)"
    );
  });

  it("fails runWhileMeasuring() when the profiler exited, even if the task went well", async () => {
    const measurer = new PerformanceMeasurer("com.example", {
      recordOptions: { record: false },
    });
    await measurer.start();
    await measurer.waitUntilMeasuring();

    const running = measurer.runWhileMeasuring(async () => {
      mockPerformancePolling.end("lantern-android-profiler exited unexpectedly (code 255)");
      await new Promise((resolve) => setTimeout(resolve, 50));
    });

    await expect(running).rejects.toThrowError(
      "The profiler stopped while it was measuring: lantern-android-profiler exited unexpectedly (code 255)"
    );
  });

  it("runWhileMeasuring() returns what the task returns once the profiler measures", async () => {
    const measurer = new PerformanceMeasurer("com.example", {
      recordOptions: { record: false },
    });
    await measurer.start();

    await expect(measurer.runWhileMeasuring(() => "done")).resolves.toBe("done");
    await expect(measurer.waitUntilMeasuring()).resolves.toBeUndefined();
  });

  describe("when the profiler exits while it was measuring", () => {
    const startAndExit = async () => {
      const measurer = new PerformanceMeasurer("com.example", {
        recordOptions: { record: false },
      });
      await measurer.start();
      await measurer.waitUntilMeasuring();
      const stopped = measurer.waitUntilStopped();
      mockPerformancePolling.end("lantern-android-profiler exited unexpectedly (code 255)");

      return { measurer, stopped };
    };
    const MESSAGE =
      "The profiler stopped while it was measuring: lantern-android-profiler exited unexpectedly (code 255)";

    it("rejects waitUntilStopped() and stop() with the reason", async () => {
      const { measurer, stopped } = await startAndExit();

      await expect(stopped).rejects.toThrowError(MESSAGE);
      await expect(measurer.stop()).rejects.toThrowError(MESSAGE);
    });

    it("does not wait for the duration, which will never be reached", async () => {
      const { measurer, stopped } = await startAndExit();
      stopped.catch(() => {});

      const start = Date.now();
      await expect(measurer.stop(10000)).rejects.toThrowError(MESSAGE);
      expect(Date.now() - start).toBeLessThan(2000);
    });

    it("still gives what was measured once force stopped", async () => {
      const { measurer, stopped } = await startAndExit();
      stopped.catch(() => {});

      measurer.forceStop();

      expect((await measurer.stop()).measures).toHaveLength(1);
    });
  });

  it("resolves waitUntilStopped() once stopped or force stopped", async () => {
    const stops = [
      (measurer: PerformanceMeasurer) => measurer.stop(),
      (measurer: PerformanceMeasurer) => measurer.forceStop(),
    ];

    for (const stop of stops) {
      const measurer = new PerformanceMeasurer("com.example", {
        recordOptions: { record: false },
      });
      await measurer.start();
      await measurer.waitUntilMeasuring();
      const onStopped = jest.fn();
      const stopped = measurer.waitUntilStopped().then(onStopped);
      await new Promise((resolve) => setTimeout(resolve, 20));
      expect(onStopped).not.toHaveBeenCalled();

      await stop(measurer);

      await expect(stopped).resolves.toBeUndefined();
    }
  });

  it("rejects stop() when no measures were received", async () => {
    mockPerformancePolling.emitsMeasureOnStart = false;
    const measurer = new PerformanceMeasurer("com.example", {
      recordOptions: { record: false },
    });

    await measurer.start();

    await expect(measurer.stop()).rejects.toThrowError(
      'No measures were received from the profiler for "com.example"'
    );
  });
});
