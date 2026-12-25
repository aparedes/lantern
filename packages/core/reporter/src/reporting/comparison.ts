import { getStandardDeviation } from "../utils/getStandardDeviation";
import { average } from "./averageIterations";

/** A change below this share of the baseline is too small to matter. */
const SMALLEST_CHANGE = 0.02;

/** Critical values of Student's t (two-sided, 5% level), for 1 to 30 degrees of freedom. */
const CRITICAL_T_VALUES = [
  12.706, 4.303, 3.182, 2.776, 2.571, 2.447, 2.365, 2.306, 2.262, 2.228, 2.201, 2.179, 2.16, 2.145,
  2.131, 2.12, 2.11, 2.101, 2.093, 2.086, 2.08, 2.074, 2.069, 2.064, 2.06, 2.056, 2.052, 2.048,
  2.045, 2.042,
];

export interface MetricChange {
  /**
   * "similar" when the change is too small to matter, "unclear" when it is not but could be
   * chance: the iterations vary too much, or are too few, to tell.
   */
  verdict: "better" | "worse" | "similar" | "unclear";
  /** The change as a share of the baseline, -0.5 for half of it. Undefined for a baseline of 0. */
  ratio: number | undefined;
}

/**
 * The variance of the average of `values`: how far it can be expected to stray, squared. Takes at
 * least two values. The deviation is the one of the values themselves, dividing by one less than
 * their number turns it into an estimate for any run of the app.
 */
const getVarianceOfAverage = (values: number[]) =>
  getStandardDeviation({ values }).deviation ** 2 / (values.length - 1);

/**
 * Welch's t-test: whether the two averages are no further apart than runs of the same app would
 * be, judging by how much the iterations of each result differ from one another. A single
 * iteration says nothing about that, so it never rules chance out.
 */
const couldBeChance = (baselineValues: number[], values: number[]) => {
  if (baselineValues.length < 2 || values.length < 2) return true;

  const distance = Math.abs((average(values) ?? 0) - (average(baselineValues) ?? 0));
  const baselineVariance = getVarianceOfAverage(baselineValues);
  const variance = getVarianceOfAverage(values);
  const totalVariance = baselineVariance + variance;
  if (totalVariance === 0) return distance === 0;

  const degreesOfFreedom =
    totalVariance ** 2 /
    (baselineVariance ** 2 / (baselineValues.length - 1) + variance ** 2 / (values.length - 1));
  // Rounded down, and never below 1 even when the division falls just short of it. From 30 on
  // the critical value hardly moves.
  const row = Math.min(Math.max(Math.floor(degreesOfFreedom), 1), CRITICAL_T_VALUES.length);

  return distance <= CRITICAL_T_VALUES[row - 1] * Math.sqrt(totalVariance);
};

/** What became of a metric since the baseline. `values` hold one value per iteration. */
export const compareMetric = ({
  baseline,
  current,
  isHigherBetter = false,
}: {
  baseline: { average: number; values: number[] };
  current: { average: number; values: number[] };
  isHigherBetter?: boolean;
}): MetricChange => {
  const difference = current.average - baseline.average;
  const ratio = baseline.average === 0 ? undefined : difference / baseline.average;
  const isTooSmall = difference === 0 || (ratio !== undefined && Math.abs(ratio) < SMALLEST_CHANGE);

  if (isTooSmall) return { verdict: "similar", ratio };
  if (couldBeChance(baseline.values, current.values)) return { verdict: "unclear", ratio };

  return { verdict: difference > 0 === isHigherBetter ? "better" : "worse", ratio };
};
