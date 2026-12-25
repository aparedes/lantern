import { Logger } from "@lantern/logger";
import {
  AveragedTestCaseResult,
  TestCaseIterationResult,
  TestCaseIterationStatus,
} from "@lantern/types";
import { PerformanceMeasurer } from "./PerformanceMeasurer";

export interface TestCase {
  beforeTest?: () => Promise<void> | void;
  /**
   * `signal` is aborted when the profiler fails: the iteration cannot succeed anymore, and the test
   * should stop then, since a retry only starts once it is over.
   */
  run: (options: { signal: AbortSignal }) => Promise<void> | void;
  /** Runs after every iteration, whether it succeeded or not */
  afterTest?: () => Promise<void> | void;
  duration?: number;
  /** Replaces the score of the whole run, from 0 to 100. The report labels it as custom. */
  getScore?: (result: AveragedTestCaseResult) => number;
}

export interface Options {
  iterationCount: number;
  maxRetries: number;
  recordOptions: {
    record: boolean;
    size?: string;
    bitRate?: number;
  };
  resultsFileOptions: {
    path: string;
    title: string;
  };
}

export class SingleIterationTester {
  private currentTestCaseIterationResult: TestCaseIterationResult | undefined = undefined;
  private videoPath: string;
  private performanceMeasurer: PerformanceMeasurer;

  constructor(
    private bundleId: string,
    private testCase: TestCase,
    private options: Options,
    private iterationIndex: number
  ) {
    this.videoPath = `${this.options.resultsFileOptions.path.replace(/\.json$/, "")}_iteration_${
      this.iterationIndex
    }_${new Date().getTime()}.mp4`;
    this.performanceMeasurer = new PerformanceMeasurer(this.bundleId, {
      recordOptions: {
        ...this.options.recordOptions,
        videoPath: this.videoPath,
      },
    });
  }

  public getCurrentTestCaseIterationResult() {
    return this.currentTestCaseIterationResult;
  }

  public async executeTestCase(): Promise<void> {
    const { beforeTest, run, afterTest, duration } = this.testCase;
    let isCleanUpDue = true;

    try {
      if (beforeTest) await beforeTest();

      await this.performanceMeasurer.start();
      // The test itself may launch the app the profiler is waiting for: do not gate it on the
      // first sample, but do stop it as soon as the profiler gives up
      await this.performanceMeasurer.runWhileMeasuring((signal) => run({ signal }));
      const measures = await this.performanceMeasurer.stop(duration);

      isCleanUpDue = false;
      if (afterTest) await afterTest();

      this.setCurrentTestCaseIterationResult(measures, "SUCCESS");
    } catch (error) {
      // Stop polling right away so that a failing `stop()` below cannot leak the profiler
      this.performanceMeasurer.forceStop();

      let measures: TestCaseIterationResult | undefined;
      try {
        measures = await this.performanceMeasurer.stop();
      } catch (stopError) {
        // e.g. no measures were ever received, or the recording could not be pulled: the original
        // error is the one worth reporting, keep whatever measures we have
        Logger.debug(
          `Could not stop the performance measurer cleanly: ${
            stopError instanceof Error ? stopError.message : "unknown error"
          }`
        );
      }

      this.setCurrentTestCaseIterationResult(
        measures ?? {
          time: 0,
          startTime: this.performanceMeasurer.timingTrace?.startTime ?? 0,
          measures: this.performanceMeasurer.measures,
          status: "FAILURE",
        },
        "FAILURE"
      );
      if (isCleanUpDue) await this.cleanUpAfterFailure();
      throw error;
    }
  }

  /** The next iteration, or the retry of this one, must not start from what the test left behind */
  private async cleanUpAfterFailure() {
    try {
      await this.testCase.afterTest?.();
    } catch (error) {
      // The failure of the test is the one worth reporting, and may well explain this one
      Logger.error(
        `Could not clean up after the failed test: ${
          error instanceof Error ? error.message : "unknown error"
        }`
      );
    }
  }

  public setIsRetry(isRetry: boolean) {
    if (this.currentTestCaseIterationResult) {
      this.currentTestCaseIterationResult.isRetriedIteration = isRetry;
    }
  }

  private setCurrentTestCaseIterationResult(
    measures: TestCaseIterationResult,
    status: TestCaseIterationStatus
  ) {
    this.currentTestCaseIterationResult = {
      ...measures,
      status,
    };
  }
}
