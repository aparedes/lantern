import { useState } from "react";
import { getMeasureOffsets, Report } from "@lantern/reporter";
import { Measure, POLLING_INTERVAL } from "@lantern/types";

/** The averaged measures of a result, or the ones of its only iteration, and when they are. */
export interface Run {
  measures: Measure[];
  /** In ms from the first measure. */
  offsets: number[];
}

export const getRun = (report: Report): Run => {
  const { measures } = report.getAveragedResult().average;

  return { measures, offsets: getMeasureOffsets(measures) };
};

const getDuration = ({ offsets }: Run) => offsets.at(-1) ?? 0;

/** The index of the offset closest to `time`, -1 when there is none. The offsets are in order. */
export const findNearestIndex = (offsets: number[], time: number) => {
  let low = 0;
  let high = offsets.length - 1;
  while (low < high) {
    const middle = Math.floor((low + high) / 2);
    if (offsets[middle] < time) low = middle + 1;
    else high = middle;
  }
  const isPreviousCloser = low > 0 && time - offsets[low - 1] < offsets[low] - time;

  return isPreviousCloser ? low - 1 : low < offsets.length ? low : -1;
};

/** The measure a run was at, undefined once the run is over. */
export const findIndexAt = ({ offsets }: Run, time: number) => {
  const index = findNearestIndex(offsets, time);
  const isOver = index === offsets.length - 1 && time - offsets[index] > POLLING_INTERVAL;

  return index === -1 || isOver ? undefined : index;
};

export interface Cursor {
  /** In ms from the first measure. */
  time: number;
  /** Puts the cursor on the measure closest to `time`. */
  moveTo: (time: number) => void;
  /** Goes that many measures further, or back. */
  moveBy: (measureCount: number) => void;
  /** Puts the cursor at `time` exactly: on a measure of another run than the longest one. */
  jumpTo: (time: number) => void;
  /** Back to where it was before it was moved. */
  release: () => void;
}

/**
 * The moment all the charts and the threads show the values of. It goes from measure to measure
 * of the longest run rather than between them, where there is nothing to read.
 */
export const useCursor = ({
  runs,
  defaultTime,
  onMove,
}: {
  runs: Run[];
  /** Where it is until it is moved. */
  defaultTime: number;
  onMove: (time: number) => void;
}): Cursor => {
  const [chosenTime, setChosenTime] = useState<number>();
  const time = chosenTime ?? defaultTime;
  const { offsets } = runs.reduce((longest, run) =>
    getDuration(run) > getDuration(longest) ? run : longest
  );

  const jumpTo = (newTime: number) => {
    setChosenTime(newTime);
    onMove(newTime);
  };
  const jumpToMeasure = (index: number) =>
    jumpTo(offsets[Math.min(Math.max(index, 0), offsets.length - 1)] ?? 0);

  return {
    time,
    moveTo: (newTime) => jumpToMeasure(findNearestIndex(offsets, newTime)),
    moveBy: (measureCount) => jumpToMeasure(findNearestIndex(offsets, time) + measureCount),
    jumpTo,
    release: () => setChosenTime(undefined),
  };
};
