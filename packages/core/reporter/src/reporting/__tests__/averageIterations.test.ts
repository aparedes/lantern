import { describe, it, expect } from "bun:test";
import {
  average,
  averageEachIteration,
  averageHighCpuUsage,
  averageIterations,
  averageTestCaseResult,
} from "../averageIterations";
import { TestCaseIterationResult } from "@lantern/types";

const ITERATION_1: TestCaseIterationResult = {
  measures: [
    {
      cpu: {
        perCore: {},
        perName: {
          A: 50,
          B: 30,
        },
      },
      ram: 100,
      fps: 60,
      time: 500,
    },
    {
      cpu: {
        perCore: {},
        perName: {
          A: 100,
          B: 100,
        },
      },
      ram: 100,
      fps: 30,
      time: 1000,
    },
  ],
  time: 0,
  status: "SUCCESS",
};

const ITERATION_2: TestCaseIterationResult = {
  measures: [
    {
      cpu: {
        perCore: {},
        perName: {
          B: 70,
          C: 100,
        },
      },
      ram: 300,
      fps: 60,
      time: 500,
    },
    {
      cpu: {
        perCore: {},
        perName: {
          B: 70,
          C: 100,
        },
      },
      ram: 300,
      fps: 0,
      time: 1000,
    },
  ],
  time: 0,
  status: "SUCCESS",
};

it("average measures", () => {
  expect(averageIterations([ITERATION_1, ITERATION_2])).toEqual({
    measures: [
      {
        cpu: {
          perCore: {},
          perName: {
            A: 25,
            B: 50,
            C: 50,
          },
        },
        ram: 200,
        fps: 60,
        time: 0,
      },
      {
        cpu: {
          perCore: {},
          perName: {
            A: 50,
            B: 85,
            C: 50,
          },
        },
        ram: 200,
        fps: 15,
        time: 500,
      },
    ],
    time: 0,
    status: "SUCCESS",
  });
});

it("averages high CPU usage", () => {
  expect(averageHighCpuUsage([ITERATION_1, ITERATION_2])).toEqual({
    A: 250,
    B: 250,
    C: 500,
  });
});

describe("average", () => {
  it("averages numbers", () => {
    expect(average([1, 2, 3])).toBe(2);
  });

  it("skips undefined samples and divides by the number of defined ones", () => {
    expect(average([10, undefined, 30])).toBe(20);
    expect(average([undefined, 5])).toBe(5);
  });

  it("returns undefined when no sample is defined", () => {
    const undefinedSamples: (number | undefined)[] = [undefined, undefined];
    expect(average([])).toBeUndefined();
    expect(average(undefinedSamples)).toBeUndefined();
  });
});

describe("averageIterations", () => {
  /** An iteration using `cpuUsage` throughout, with a sample at each of `times` */
  const steady = (cpuUsage: number, times: number[]): TestCaseIterationResult => ({
    measures: times.map((time) => ({ cpu: { perCore: {}, perName: { A: cpuUsage } }, time })),
    time: 0,
    status: "SUCCESS",
  });

  it("goes on with the iterations still running once the shortest one is over", () => {
    const averaged = averageIterations([steady(10, [500]), steady(30, [500, 1000, 1500])]);

    expect(averaged.measures.map((m) => m.cpu.perName)).toEqual([{ A: 20 }, { A: 30 }, { A: 30 }]);
  });

  it("ends once less than half of the iterations are still running", () => {
    const short = steady(10, [500]);
    const usual = steady(10, [500, 1000]);
    const long = steady(10, [500, 1000, 1500]);

    expect(averageIterations([short, long, usual]).measures).toHaveLength(2);
    expect(averageIterations([usual, long, usual]).measures).toHaveLength(2);
    // Two out of four are half of them
    expect(averageIterations([short, long, short, long]).measures).toHaveLength(3);
  });

  it("never goes back in time when a slower iteration ends", () => {
    const averaged = averageIterations([steady(10, [0, 2000]), steady(10, [0, 500, 1000, 1500])]);

    // The mean offsets would read 0, 1250, 1000, 1500
    expect(averaged.measures.map((m) => m.time)).toEqual([0, 1250, 1750, 2250]);
  });

  it("averages FPS over the iterations that report it", () => {
    const withoutFps: TestCaseIterationResult = {
      ...ITERATION_2,
      measures: ITERATION_2.measures.map((measure) => ({ ...measure, fps: undefined })),
    };

    expect(averageIterations([ITERATION_1, withoutFps]).measures.map((m) => m.fps)).toEqual([
      60, 30,
    ]);
    expect(averageIterations([withoutFps]).measures.map((m) => m.fps)).toEqual([
      undefined,
      undefined,
    ]);
  });

  it("positions averaged samples at the mean offset of the iterations", () => {
    const at = (times: number[]): TestCaseIterationResult => ({
      ...ITERATION_1,
      measures: ITERATION_1.measures
        .concat(ITERATION_2.measures)
        .slice(0, times.length)
        .map((measure, i) => ({ ...measure, time: times[i] })),
    });
    // Offsets 0, 510 and 0, 1050 (the second one counted from the epoch)
    const epoch = 1788371317314;
    const averaged = averageIterations([at([0, 510]), at([epoch, epoch + 1050])]);

    expect(averaged.measures.map((m) => m.time)).toEqual([0, 780]);
  });

  it("returns no measures for no iterations", () => {
    const averaged = averageIterations([]);
    expect(averaged.measures).toEqual([]);
    expect(averaged.time).toBe(0);
  });
});

describe("averageEachIteration", () => {
  it("sums up each iteration with one measure, a missing thread counting as 0", () => {
    const threadThatDies: TestCaseIterationResult = {
      ...ITERATION_1,
      measures: [
        { cpu: { perCore: {}, perName: { A: 40, B: 10 } }, ram: 100, fps: 60, time: 500 },
        { cpu: { perCore: {}, perName: { A: 20 } }, ram: 300, time: 1000 },
      ],
    };

    expect(averageEachIteration([ITERATION_1, threadThatDies])).toMatchObject([
      { cpu: { perName: { A: 75, B: 65 } }, ram: 100, fps: 45 },
      { cpu: { perName: { A: 30, B: 5 } }, ram: 200, fps: 60 },
    ]);
  });
});

describe("averageTestCaseResult", () => {
  it("averages neither failed iterations nor those without measures, but still lists them", () => {
    const iterations: TestCaseIterationResult[] = [
      { ...ITERATION_2, measures: ITERATION_2.measures.slice(0, 1), status: "FAILURE" },
      ITERATION_1,
      { ...ITERATION_2, measures: [] },
    ];
    const averaged = averageTestCaseResult({ name: "test", status: "SUCCESS", iterations });

    expect(averaged.average).toEqual(averageIterations([ITERATION_1]));
    expect(averaged.averageHighCpuUsage).toEqual(averageHighCpuUsage([ITERATION_1]));
    expect(averaged.iterations).toEqual(iterations);
  });
});
