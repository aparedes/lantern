import { TestCaseIterationResult, TestCaseResult } from "@lantern/types";

const SAMPLE_INTERVAL = 500;

export interface Sample {
  /** The CPU usage of each thread. */
  threads?: { [threadName: string]: number };
  fps?: number;
  ram?: number;
}

/** One sample every half second. */
export const buildIteration = (samples: Sample[]): TestCaseIterationResult => ({
  time: samples.length * SAMPLE_INTERVAL,
  status: "SUCCESS",
  measures: samples.map(({ threads = {}, ...values }, i) => ({
    cpu: { perName: threads, perCore: {} },
    ...values,
    time: (i + 1) * SAMPLE_INTERVAL,
  })),
});

export const buildResult = (
  name: string,
  iterations: TestCaseIterationResult[],
  overrides: Partial<TestCaseResult> = {}
): TestCaseResult => ({ name, status: "SUCCESS", iterations, ...overrides });
