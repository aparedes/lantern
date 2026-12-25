import { describe, it, expect } from "bun:test";
import { Measure, TestCaseIterationResult } from "@lantern/types";
import { findExtremeMoment, findLongestLock } from "../moments";

/** An iteration with one sample per value of the JS thread, `interval` ms apart. */
const iteration = (
  usages: number[],
  { interval = 500, fps = [] }: { interval?: number; fps?: (number | undefined)[] } = {}
): TestCaseIterationResult => ({
  time: 0,
  status: "SUCCESS",
  measures: usages.map((usage, i) => ({
    cpu: { perCore: {}, perName: { JS: usage, UI: 10 } },
    fps: fps[i],
    // Counted from the start of the session, as in the result files
    time: 700 + i * interval,
  })),
});

const getFps = (measure: Measure) => measure.fps;

describe("findExtremeMoment", () => {
  const iterations = [
    iteration([0, 0, 0], { fps: [60, 41, 58] }),
    iteration([0, 0, 0], { fps: [undefined, 30, 30], interval: 1000 }),
  ];

  it("finds the first sample with the lowest or the highest value of all the iterations", () => {
    expect(findExtremeMoment(iterations, getFps, "lowest")).toEqual({
      iterationIndex: 1,
      time: 1000,
      value: 30,
    });
    expect(findExtremeMoment(iterations, getFps, "highest")).toEqual({
      iterationIndex: 0,
      time: 0,
      value: 60,
    });
  });

  it("finds nothing when no sample has the value", () => {
    expect(findExtremeMoment([iteration([1, 2])], getFps, "lowest")).toBeUndefined();
    expect(findExtremeMoment([], getFps, "lowest")).toBeUndefined();
  });
});

describe("findLongestLock", () => {
  it("finds the longest time the thread was locked in one go, on its middle sample", () => {
    const iterations = [
      iteration([95, 20, 95, 95, 20]),
      iteration([20, 95, 95, 95, 20, 95]),
      iteration([95, 95, 20, 95, 95]),
    ];

    expect(findLongestLock(iterations, "JS")).toEqual({
      iterationIndex: 1,
      time: 1000,
      value: 1500,
    });
  });

  it("counts the time the samples cover, not their number", () => {
    const iterations = [iteration([95, 95, 95]), iteration([95, 95], { interval: 2000 })];

    expect(findLongestLock(iterations, "JS")).toEqual({ iterationIndex: 1, time: 0, value: 4000 });
  });

  it("finds nothing for a thread that was never locked, or that is not there", () => {
    // 90 is the threshold itself: as for the high CPU time, a thread is locked above it
    expect(findLongestLock([iteration([90, 90])], "JS")).toBeUndefined();
    expect(findLongestLock([iteration([95, 95])], "Hermes")).toBeUndefined();
  });
});
