import {
  AveragedTestCaseResult,
  Measure,
  TestCaseIterationResult,
  TestCaseResult,
} from "@lantern/types";
import { maxOf, minOf } from "../utils/definedValues";
import { getHighCpuUsage, HIGH_CPU_USAGE_THRESHOLD } from "./highCpu";
import { getMeasureOffsets } from "./timeline";

/**
 * Mean of the defined samples. Undefined samples are skipped rather than poisoning the whole
 * average; the result is undefined only when no sample is defined.
 */
export const average = (arr: (number | undefined)[]): number | undefined => {
  let sum = 0;
  let count = 0;

  for (const elt of arr) {
    if (elt === undefined) continue;
    sum += elt;
    count++;
  }

  return count === 0 ? undefined : sum / count;
};

const averageMaps = (maps: { [key: string]: number }[]): { [key: string]: number } => {
  const totalByThread = maps.reduce((aggr, map) => {
    Object.keys(map).forEach((key) => {
      aggr[key] = aggr[key] || 0;
      aggr[key] += map[key];
    });
    return aggr;
  }, {});

  return Object.fromEntries(
    Object.entries(totalByThread).map(([key, value]) => [key, value / maps.length])
  );
};

const averageMeasures = (measures: Measure[], time: number): Measure => {
  return {
    cpu: {
      perCore: {},
      perName: averageMaps(measures.map((m) => m.cpu.perName)),
    },
    ram: average(measures.map((m) => m.ram)),
    fps: average(measures.map((m) => m.fps)),
    time,
  };
};

/**
 * The iterations a result is reported on: the ones not explicitly marked as failed (legacy result
 * files carry no status). When every iteration failed (retries exhausted) they are all kept
 * instead, so that the failed run can still be inspected.
 */
export const getReportedIterations = (iterations: TestCaseIterationResult[]) => {
  const successfulIterations = iterations.filter((iteration) => iteration.status !== "FAILURE");

  return successfulIterations.length > 0 ? successfulIterations : iterations;
};

/** The reported iterations that count in the averages: one without any measure has no figures. */
export const getAveragedIterations = (iterations: TestCaseIterationResult[]) =>
  getReportedIterations(iterations).filter((iteration) => iteration.measures.length > 0);

/**
 * One measure per averaged iteration, made of that iteration's own averages (its `time` means
 * nothing). The figures of a result are averages of these rather than of the averaged run, so
 * that every iteration counts in full and weighs the same, however long it ran.
 */
export const averageEachIteration = (iterations: TestCaseIterationResult[]): Measure[] =>
  getAveragedIterations(iterations).map(({ measures }) => averageMeasures(measures, 0));

/**
 * The averaged run goes on for as long as at least half of the iterations do. Stopping with the
 * shortest one would hide the rest of all the others, and following the longest one to its end
 * would pass a single iteration off as an average.
 */
const getAveragedLength = (results: TestCaseIterationResult[]) => {
  const lengths = results.map((result) => result.measures.length).sort((a, b) => b - a);

  return lengths[Math.ceil(lengths.length / 2) - 1] ?? 0;
};

/** The run the charts draw: sample by sample, the average of the iterations still running. */
export const averageIterations = (results: TestCaseIterationResult[]): TestCaseIterationResult => {
  const iterations = results.map(({ measures }) => ({
    measures,
    offsets: getMeasureOffsets(measures),
  }));
  const averagedLength = getAveragedLength(results);
  const averagedMeasures: Measure[] = [];
  let time = 0;

  for (let i = 0; i < averagedLength; i++) {
    const running = iterations.filter(({ measures }) => i < measures.length);
    // The average step, not the average offset: the latter jumps when an iteration ends, and
    // goes back in time if that iteration was slower than the others
    if (i > 0) time += average(running.map(({ offsets }) => offsets[i] - offsets[i - 1])) ?? 0;

    averagedMeasures.push(
      averageMeasures(
        running.map(({ measures }) => measures[i]),
        time
      )
    );
  }

  return {
    measures: averagedMeasures,
    // No iteration at all (e.g. an out of bounds selection): report a 0 runtime rather than NaN
    time: average(results.map((result) => result.time)) ?? 0,
    status: "SUCCESS",
  };
};

/**
 * What the averaged run leaves out: sample by sample, the lowest and the highest value among the
 * iterations still running. Undefined where none of them has the value.
 */
export const getRangeOfIterations = (
  results: TestCaseIterationResult[],
  getValue: (measure: Measure) => number | undefined
): ([lowest: number, highest: number] | undefined)[] =>
  Array.from({ length: getAveragedLength(results) }, (_, i) => {
    const values = results.map(({ measures }) =>
      i < measures.length ? getValue(measures[i]) : undefined
    );
    const lowest = minOf(values);
    const highest = maxOf(values);

    return lowest === undefined || highest === undefined ? undefined : [lowest, highest];
  });

export const averageHighCpuUsage = (
  results: TestCaseIterationResult[],
  cpuUsageThreshold = HIGH_CPU_USAGE_THRESHOLD
) => {
  return averageMaps(results.map((result) => getHighCpuUsage(result.measures, cpuUsageThreshold)));
};

export const averageTestCaseResult = (result: TestCaseResult): AveragedTestCaseResult => {
  const averagedIterations = getAveragedIterations(result.iterations);

  return {
    ...result,
    average: averageIterations(averagedIterations),
    averageHighCpuUsage: averageHighCpuUsage(averagedIterations),
  };
};
