import { TestCaseIterationResult } from "@lantern/types";
import { median } from "../utils/median";
import { getMeasuresDuration } from "./timeline";

/** An iteration measured for less than this share of the median duration is much shorter. */
const SHORT_ITERATION_RATIO = 0.5;

/**
 * Indexes of the iterations measured for much less time than the others: the app crashed, the
 * test gave up early... They count as much as any other iteration in the averages, and skew them.
 */
export const findShortIterations = (iterations: TestCaseIterationResult[]): number[] => {
  const durations = iterations.map((iteration) => getMeasuresDuration(iteration.measures));
  const threshold = median(durations) * SHORT_ITERATION_RATIO;

  return durations.flatMap((duration, index) => (duration < threshold ? [index] : []));
};
