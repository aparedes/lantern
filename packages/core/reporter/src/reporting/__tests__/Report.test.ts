import { describe, it, expect } from "bun:test";
import { Measure, POLLING_INTERVAL, TestCaseIterationResult, TestCaseResult } from "@lantern/types";
import { Report } from "../Report";

const measure = (
  perName: { [processName: string]: number },
  { fps, ram }: { fps?: number; ram?: number } = {}
): Measure => ({
  cpu: { perCore: {}, perName },
  fps,
  ram,
  time: POLLING_INTERVAL,
});

const iteration = (
  measures: Measure[],
  time: number,
  status: TestCaseIterationResult["status"] = "SUCCESS"
): TestCaseIterationResult => ({ measures, time, status });

const SUCCESSFUL_ITERATION_1 = iteration(
  [
    measure({ UI: 50, JS: 10 }, { fps: 60, ram: 100 }),
    measure({ UI: 100, JS: 10 }, { fps: 30, ram: 100 }),
  ],
  1000
);
const SUCCESSFUL_ITERATION_2 = iteration(
  [
    measure({ UI: 20, JS: 20 }, { fps: 60, ram: 300 }),
    measure({ UI: 20, JS: 20 }, { fps: 60, ram: 300 }),
  ],
  2000
);
const FAILED_ITERATION = iteration(
  [measure({ UI: 400, JS: 400 }, { fps: 0, ram: 9000 })],
  50000,
  "FAILURE"
);

const buildResult = (
  iterations: TestCaseIterationResult[],
  status: TestCaseResult["status"] = "SUCCESS"
): TestCaseResult => ({ name: "test", status, iterations });

describe("Report", () => {
  it("only averages successful iterations, whatever the overall status", () => {
    const iterations = [SUCCESSFUL_ITERATION_1, FAILED_ITERATION, SUCCESSFUL_ITERATION_2];

    for (const status of ["SUCCESS", "FAILURE"] as const) {
      const report = new Report(buildResult(iterations, status));

      expect(report.status).toBe(status);
      expect(report.getIterationCount()).toBe(2);
      expect(report.getAveragedResult().iterations).toEqual([
        SUCCESSFUL_ITERATION_1,
        SUCCESSFUL_ITERATION_2,
      ]);
      expect(report.getAverageMetrics()).toMatchObject({
        runtime: 1500,
        cpu: 62.5,
        fps: 52.5,
        ram: 200,
      });
    }
  });

  it("keeps iterations without a status (legacy result files)", () => {
    const legacyIteration = { measures: SUCCESSFUL_ITERATION_1.measures, time: 1000 };
    const report = new Report({
      name: "legacy",
      iterations: [legacyIteration],
    } as unknown as TestCaseResult);

    expect(report.getIterationCount()).toBe(1);
    expect(report.hasMeasures()).toBe(true);
    expect(report.getAverageMetrics().cpu).toBe(85);
  });

  it("falls back to the failed iterations when every iteration failed", () => {
    const otherFailedIteration = iteration(
      [measure({ UI: 200, JS: 200 }, { fps: 10, ram: 7000 })],
      30000,
      "FAILURE"
    );
    const report = new Report(buildResult([FAILED_ITERATION, otherFailedIteration], "FAILURE"));

    // The failed run (retries exhausted) stays browsable next to the healthy reports
    expect(report.status).toBe("FAILURE");
    expect(report.getIterationCount()).toBe(2);
    expect(report.hasMeasures()).toBe(true);
    expect(report.getAveragedResult().iterations).toEqual([FAILED_ITERATION, otherFailedIteration]);
    expect(report.getAverageMetrics()).toMatchObject({
      runtime: 40000,
      cpu: 600,
      fps: 5,
      ram: 8000,
    });
    expect(report.selectIteration(1).getAverageMetrics().runtime).toBe(30000);
  });

  it("reports no measures and a 0 runtime without any iteration", () => {
    for (const report of [
      new Report(buildResult([], "FAILURE")),
      new Report(buildResult([SUCCESSFUL_ITERATION_1])).selectIteration(1),
    ]) {
      expect(report.getIterationCount()).toBe(0);
      expect(report.hasMeasures()).toBe(false);
      expect(report.score).toBe(0);
      expect(report.getAverageMetrics()).toEqual({
        runtime: 0,
        fps: undefined,
        fpsMin: undefined,
        cpu: 0,
        totalHighCpuTime: 0,
        ram: undefined,
        ramPeak: undefined,
        averageCpuUsagePerProcess: [],
      });
      expect(report.getStats().runtime).toEqual({
        minMaxRange: [0, 0],
        deviationRange: [0, 0],
        variationCoefficient: 0,
      });
    }
  });

  it("keeps a 0 FPS / 0 RAM average instead of treating it as missing", () => {
    const report = new Report(
      buildResult([iteration([measure({ UI: 10 }, { fps: 0, ram: 0 })], 1000)])
    );

    expect(report.getAverageMetrics()).toMatchObject({ fps: 0, ram: 0 });
    expect(report.getStats().fps).toEqual({
      minMaxRange: [0, 0],
      deviationRange: [0, 0],
      variationCoefficient: 0,
    });
  });

  it("selects successful iterations by index and tolerates out of bounds indices", () => {
    const report = new Report(
      buildResult([FAILED_ITERATION, SUCCESSFUL_ITERATION_1, SUCCESSFUL_ITERATION_2])
    );

    expect(report.selectIteration(1).getAverageMetrics().runtime).toBe(2000);
    expect(report.selectIteration(0).getAverageMetrics().runtime).toBe(1000);
    expect(report.selectIteration(2).getIterationCount()).toBe(0);
    expect(report.selectIteration(-1).getIterationCount()).toBe(0);
    expect(report.selectIteration(2).hasMeasures()).toBe(false);
  });

  it("computes stats from every successful iteration, even with uneven lengths", () => {
    const longIteration = iteration(
      [
        measure({ UI: 50 }, { fps: 60, ram: 100 }),
        measure({ UI: 50 }, { fps: 60, ram: 100 }),
        measure({ UI: 50 }, { fps: 60, ram: 100 }),
        measure({ UI: 350 }, { fps: 60, ram: 100 }),
      ],
      1000
    );
    const shortIteration = iteration([measure({ UI: 100 }, { fps: 30, ram: 200 })], 3000);
    const report = new Report(buildResult([longIteration, shortIteration]));
    const stats = report.getStats();

    // The averages of the iterations are 125 and 100
    expect(report.getAverageMetrics().cpu).toBe(112.5);
    expect(stats.cpu.minMaxRange).toEqual([100, 125]);
    expect(stats.cpu.deviationRange).toEqual([100, 125]);
    expect(stats.runtime).toEqual({
      minMaxRange: [1000, 3000],
      deviationRange: [1000, 3000],
      variationCoefficient: 50,
    });
    expect(stats.ram?.minMaxRange).toEqual([100, 200]);
    expect(stats.fps?.minMaxRange).toEqual([30, 60]);
    expect(stats.threads.UI.minMaxRange).toEqual([100, 125]);
    expect(stats.highCpu.threads.UI).toEqual({
      minMaxRange: [500, 500],
      deviationRange: [500, 500],
      variationCoefficient: 0,
    });
  });

  it("counts every iteration in full and only once, however long it ran", () => {
    // Calm at first, then heavy: the short iteration never got to the heavy part
    const calm = measure({ UI: 20, JS: 0 }, { fps: 60, ram: 200 });
    const heavy = measure({ UI: 60, JS: 20 }, { fps: 30, ram: 400 });
    const full = iteration([calm, heavy, heavy, heavy], 2000);
    const short = iteration([calm], 500);
    const report = new Report(buildResult([full, short, full, full]));

    // 3 iterations at 65% CPU, 37.5 FPS and 350 MB, one at 20%, 60 FPS and 200 MB
    expect(report.getAverageMetrics()).toMatchObject({
      runtime: 1625,
      cpu: 53.8,
      fps: 43.1,
      ram: 312.5,
      averageCpuUsagePerProcess: [
        { processName: "UI", cpuUsage: 42.5 },
        { processName: "JS", cpuUsage: 11.3 },
      ],
    });
    expect(report.score).toBe(85);
    expect(report.getAveragedResult().average.measures).toHaveLength(4);
  });

  it("leaves iterations without measures out of the averages and the stats", () => {
    const report = new Report(buildResult([iteration([], 0), SUCCESSFUL_ITERATION_1]));
    const withoutEmptyIteration = new Report(buildResult([SUCCESSFUL_ITERATION_1]));

    // It can still be selected
    expect(report.getIterationCount()).toBe(2);
    expect(report.selectIteration(0).hasMeasures()).toBe(false);
    expect(report.hasMeasures()).toBe(true);
    expect(report.getAverageMetrics()).toEqual(withoutEmptyIteration.getAverageMetrics());
    expect(report.getStats()).toEqual(withoutEmptyIteration.getStats());
    expect(report.score).toBe(withoutEmptyIteration.score);
  });

  it("points at the iterations much shorter than the others", () => {
    const lasting = (sampleCount: number) =>
      iteration(Array(sampleCount).fill(measure({ UI: 10 })), sampleCount * POLLING_INTERVAL);
    const shortIterations = (iterations: TestCaseIterationResult[]) =>
      new Report(buildResult(iterations)).getShortIterations();

    expect(shortIterations([lasting(40), lasting(4), lasting(38), lasting(42)])).toEqual([1]);
    expect(shortIterations([lasting(40), lasting(4), lasting(38), lasting(0)])).toEqual([1, 3]);
    // Half as long as the others is not that short, and one long iteration does not make the
    // others short
    expect(shortIterations([lasting(40), lasting(20), lasting(38), lasting(42)])).toEqual([]);
    expect(shortIterations([lasting(10), lasting(10), lasting(400)])).toEqual([]);
    expect(shortIterations([lasting(4)])).toEqual([]);
    expect(shortIterations([])).toEqual([]);
    // Same numbering as `selectIteration`, which skips the failed iterations
    expect(shortIterations([FAILED_ITERATION, lasting(40), lasting(4), lasting(40)])).toEqual([1]);
  });

  it("caches stats and score across calls", () => {
    const report = new Report(buildResult([SUCCESSFUL_ITERATION_1, SUCCESSFUL_ITERATION_2]));

    expect(report.getStats()).toBe(report.getStats());
    expect(report.score).toBe(report.score);
  });

  it("exposes the device recorded in the result file", () => {
    const specs = { refreshRate: 120, platform: "android" as const, deviceName: "Pixel 7" };

    expect(new Report({ ...buildResult([SUCCESSFUL_ITERATION_1]), specs }).getSpecs()).toEqual(
      specs
    );
    expect(new Report(buildResult([SUCCESSFUL_ITERATION_1])).getSpecs()).toBeUndefined();
  });

  it("averages the lowest FPS and the peak RAM of each iteration", () => {
    const report = new Report(buildResult([SUCCESSFUL_ITERATION_1, SUCCESSFUL_ITERATION_2]));

    // Lowest FPS: 30 and 60. Peak RAM: 100 and 300
    expect(report.getAverageMetrics()).toMatchObject({ fpsMin: 45, ramPeak: 200 });
    expect(report.getStats().fpsMin?.minMaxRange).toEqual([30, 60]);
    expect(report.getStats().ramPeak?.minMaxRange).toEqual([100, 300]);
  });

  it("has no lowest FPS nor peak RAM when no sample carries them", () => {
    const report = new Report(buildResult([iteration([measure({ UI: 10 })], 1000)]));

    expect(report.getAverageMetrics().fpsMin).toBeUndefined();
    expect(report.getAverageMetrics().ramPeak).toBeUndefined();
    expect(report.getStats().fpsMin).toBeUndefined();
    expect(report.getStats().ramPeak).toBeUndefined();
  });

  it("measures high CPU time with the real spacing of the samples", () => {
    const spaced = (time: number, perName: { [name: string]: number }): Measure => ({
      ...measure(perName),
      time,
    });
    const report = new Report(
      buildResult([
        iteration(
          [
            spaced(0, { UI: 100 }),
            spaced(510, { UI: 100 }),
            spaced(1020, { UI: 10 }),
            spaced(1530, { UI: 100 }),
          ],
          1530
        ),
      ])
    );

    expect(report.getStats().highCpu.threads.UI.minMaxRange).toEqual([1530, 1530]);
    expect(report.getAverageMetrics().totalHighCpuTime).toBe(1.5);
  });

  describe("compareWith", () => {
    const run = (cpu: number, fps: number | undefined, time: number) =>
      iteration([measure({ UI: cpu }, { fps, ram: 200 })], time);
    const baseline = new Report(
      buildResult([run(50, 60, 1000), run(52, 59, 1100), run(54, 58, 1200)])
    );

    it("compares every metric over the iterations of both results", () => {
      const report = new Report(
        buildResult([run(95, 30, 1150), run(96, 29, 1050), run(97, 28, 900)])
      );

      expect(report.compareWith(baseline, "cpu")).toEqual({
        verdict: "worse",
        ratio: (96 - 52) / 52,
      });
      expect(report.compareWith(baseline, "fps")?.verdict).toBe("worse");
      expect(report.compareWith(baseline, "fpsMin")?.verdict).toBe("worse");
      // None in the baseline: there is no ratio to it
      expect(report.compareWith(baseline, "highCpu")).toEqual({
        verdict: "worse",
        ratio: undefined,
      });
      // 6% shorter on average, well within the spread of the iterations
      expect(report.compareWith(baseline, "runtime")?.verdict).toBe("unclear");
      expect(report.compareWith(baseline, "ram")).toEqual({ verdict: "similar", ratio: 0 });
      expect(report.compareWith(baseline, "ramPeak")).toEqual({ verdict: "similar", ratio: 0 });

      expect(baseline.compareWith(report, "cpu")?.verdict).toBe("better");
      expect(baseline.compareWith(report, "fps")?.verdict).toBe("better");
      expect(baseline.compareWith(report, "highCpu")).toEqual({ verdict: "better", ratio: -1 });
    });

    it("has nothing to say about a metric that either result lacks", () => {
      const withoutFps = new Report(buildResult([run(50, undefined, 1000)]));

      expect(withoutFps.compareWith(baseline, "fps")).toBeUndefined();
      expect(baseline.compareWith(withoutFps, "fpsMin")).toBeUndefined();
      expect(withoutFps.compareWith(baseline, "cpu")).toBeDefined();
    });
  });

  describe("getMetric", () => {
    const withoutMeasures = iteration([], 0);
    const report = new Report(
      buildResult([withoutMeasures, SUCCESSFUL_ITERATION_1, SUCCESSFUL_ITERATION_2])
    );

    it("gives the value of each iteration, under the index that selects it", () => {
      expect(report.getMetric("runtime")).toEqual({
        average: 1500,
        iterations: [
          { index: 1, value: 1000 },
          { index: 2, value: 2000 },
        ],
      });
      expect(report.selectIteration(2).getMetric("runtime")?.average).toBe(2000);
      expect(report.getMetric("fpsMin")?.iterations.map(({ value }) => value)).toEqual([30, 60]);
    });

    it("gives the locked time of the iterations in seconds, like their average", () => {
      const { average, iterations } = report.getMetric("highCpu") ?? {};

      expect(iterations?.map(({ value }) => value)).toEqual([0.5, 0]);
      expect(average).toBe(0.3); // 0.25, rounded
    });

    it("has nothing for a metric the result does not have", () => {
      expect(new Report(buildResult([])).getMetric("cpu")).toBeUndefined();

      const totalOnly = new Report(buildResult([iteration([measure({ Total: 250 })], 500)]));
      expect(totalOnly.getMetric("cpu")?.average).toBe(250);
      expect(totalOnly.getMetric("fps")).toBeUndefined();
      // Which thread it was, or whether there was one at all, is not known
      expect(totalOnly.getMetric("highCpu")).toBeUndefined();
    });
  });

  describe("getRange", () => {
    const getFps = ({ fps }: Measure) => fps;

    it("goes from the lowest to the highest iteration, at each averaged measure", () => {
      const longer = iteration(
        [48, 60, 60, 12].map((fps) => measure({}, { fps })),
        2000
      );
      const report = new Report(
        buildResult([SUCCESSFUL_ITERATION_1, SUCCESSFUL_ITERATION_2, longer])
      );

      // The averaged run ends with the second longest of the three iterations
      expect(report.getAveragedResult().average.measures.length).toBe(2);
      expect(report.getRange(getFps)).toEqual([
        [48, 60],
        [30, 60],
      ]);
    });

    it("skips the samples without a value", () => {
      const report = new Report(
        buildResult([
          iteration([measure({}), measure({})], 1000),
          iteration([measure({}), measure({}, { fps: 50 })], 1000),
        ])
      );

      expect(report.getRange(getFps)).toEqual([undefined, [50, 50]]);
    });

    it("does not exist for a single iteration", () => {
      expect(new Report(buildResult([SUCCESSFUL_ITERATION_1])).getRange(getFps)).toBeUndefined();
    });
  });

  it("finds its worst moments among the iterations that can be selected", () => {
    const report = new Report(
      buildResult([FAILED_ITERATION, SUCCESSFUL_ITERATION_2, SUCCESSFUL_ITERATION_1])
    );

    // The FPS of the failed iteration are lower, and its threads busier
    expect(report.findExtremeMoment(({ fps }) => fps, "lowest")).toEqual({
      iterationIndex: 1,
      time: 500,
      value: 30,
    });
    expect(report.findLongestLock("UI")).toEqual({ iterationIndex: 1, time: 500, value: 500 });
  });

  describe("custom score", () => {
    const iterations = [SUCCESSFUL_ITERATION_1, SUCCESSFUL_ITERATION_2];
    const withoutCustomScore = new Report(buildResult(iterations));

    it("uses the score stored on the result for the whole run", () => {
      const report = new Report({ ...buildResult(iterations), score: 12 });

      expect(report.score).toBe(12);
      expect(report.getScoreType()).toBe("custom");
    });

    it("calculates the score of a single iteration, which the stored one does not cover", () => {
      const report = new Report({ ...buildResult(iterations), score: 12 });

      for (const index of [0, 1]) {
        const iterationReport = report.selectIteration(index);
        expect(iterationReport.score).toBe(withoutCustomScore.selectIteration(index).score);
        expect(iterationReport.score).not.toBe(12);
        expect(iterationReport.getScoreType()).toBe("standard");
      }
    });

    it("has no score to tell apart when none is stored", () => {
      expect(withoutCustomScore.getScoreType()).toBeUndefined();
      expect(withoutCustomScore.selectIteration(0).getScoreType()).toBeUndefined();
    });

    it("calculates the score when the stored one is not a number", () => {
      // What `JSON.stringify` makes of a `getScore` which returned NaN
      const report = new Report({
        ...buildResult(iterations),
        score: null,
      } as unknown as TestCaseResult);

      expect(report.score).toBe(withoutCustomScore.score);
      expect(report.getScoreType()).toBeUndefined();
    });

    it("only accounts for the points missing from our own score", () => {
      const report = new Report({ ...buildResult(iterations), score: 12 });
      const sum = (lostPoints = {}) =>
        Object.values<number>(lostPoints).reduce((total, points) => total + points, 0);

      expect(report.getLostPoints()).toBeUndefined();

      const iterationReport = report.selectIteration(0);
      expect(iterationReport.score).toBeLessThan(100);
      expect(sum(iterationReport.getLostPoints())).toBe(100 - iterationReport.score);
      expect(sum(withoutCustomScore.getLostPoints())).toBe(100 - withoutCustomScore.score);
    });
  });
});
