import { Measure, TestCaseIterationResult } from "@lantern/types";
import { HIGH_CPU_USAGE_THRESHOLD } from "./highCpu";
import { getMeasureDurations, getMeasureOffsets } from "./timeline";

/** A point of one iteration that is worth a look. */
export interface Moment {
  /** Index of the iteration among the given ones. */
  iterationIndex: number;
  /** Where it is in that iteration, in ms from the first measure. */
  time: number;
  value: number;
}

/** The first sample, in all the iterations, with the lowest or the highest value. */
export const findExtremeMoment = (
  iterations: TestCaseIterationResult[],
  getValue: (measure: Measure) => number | undefined,
  extreme: "lowest" | "highest"
): Moment | undefined => {
  let found: Moment | undefined;

  iterations.forEach(({ measures }, iterationIndex) => {
    const offsets = getMeasureOffsets(measures);

    measures.forEach((measure, i) => {
      const value = getValue(measure);
      if (value === undefined) return;

      const isMoreExtreme =
        found === undefined || (extreme === "lowest" ? value < found.value : value > found.value);
      if (isMoreExtreme) found = { iterationIndex, time: offsets[i], value };
    });
  });

  return found;
};

/**
 * The longest time, in one go and in ms, a thread was above the high CPU threshold in any of the
 * iterations. It is placed on its middle sample, where the thread is locked for sure. Undefined
 * when the thread never was.
 */
export const findLongestLock = (
  iterations: TestCaseIterationResult[],
  threadName: string
): Moment | undefined => {
  let longest: Moment | undefined;

  iterations.forEach(({ measures }, iterationIndex) => {
    const offsets = getMeasureOffsets(measures);
    const durations = getMeasureDurations(measures);
    let start = 0;
    let duration = 0;

    measures.forEach((measure, i) => {
      if (!(measure.cpu.perName[threadName] > HIGH_CPU_USAGE_THRESHOLD)) {
        duration = 0;
        return;
      }

      if (duration === 0) start = i;
      duration += durations[i];
      if (longest === undefined || duration > longest.value) {
        longest = {
          iterationIndex,
          time: offsets[Math.floor((start + i) / 2)],
          value: duration,
        };
      }
    });
  });

  return longest;
};
