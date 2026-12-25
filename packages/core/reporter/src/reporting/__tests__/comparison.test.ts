import { describe, it, expect } from "bun:test";
import { average } from "../averageIterations";
import { compareMetric } from "../comparison";

const metric = (...values: number[]) => ({ average: average(values) ?? 0, values });

/** Lower is better in these tests, unless told otherwise. */
const compare = (baseline: number[], current: number[], isHigherBetter = false) =>
  compareMetric({ baseline: metric(...baseline), current: metric(...current), isHigherBetter });

describe("compareMetric", () => {
  it("tells a clear change apart from the spread of the iterations", () => {
    expect(compare([98, 100, 102], [48, 50, 52])).toEqual({ verdict: "better", ratio: -0.5 });
    expect(compare([48, 50, 52], [98, 100, 102])).toEqual({ verdict: "worse", ratio: 1 });
  });

  it("knows which metrics are better when they go up", () => {
    expect(compare([28, 30, 32], [58, 60, 62], true)).toEqual({ verdict: "better", ratio: 1 });
    expect(compare([58, 60, 62], [28, 30, 32], true)).toEqual({ verdict: "worse", ratio: -0.5 });
  });

  it("calls a change under 2% similar, even when every iteration shows it", () => {
    expect(compare([1000, 1000, 1000], [1019, 1019, 1019]).verdict).toBe("similar");
    expect(compare([1000, 1000, 1000], [981, 981, 981]).verdict).toBe("similar");
    expect(compare([1000, 1000, 1000], [1020, 1020, 1020]).verdict).toBe("worse");
  });

  it("calls a change unclear when the iterations vary too much to tell", () => {
    // 20% lower on average, but the iterations of each result are up to twice as far apart
    expect(compare([60, 100, 140], [40, 80, 120])).toEqual({ verdict: "unclear", ratio: -0.2 });
    // The same averages, with iterations that agree
    expect(compare([99, 100, 101], [79, 80, 81]).verdict).toBe("better");
  });

  it("asks for more of a gap the fewer iterations there are", () => {
    // Both are 4 standard errors apart: too little for 2 + 2 iterations (it takes 4.3),
    // plenty for 3 + 3 (it takes 2.8)
    expect(compare([99, 101], [99 - 4 * Math.SQRT2, 101 - 4 * Math.SQRT2]).verdict).toBe("unclear");
    const gap = 4 * Math.sqrt(2 / 3);
    expect(compare([99, 100, 101], [99 - gap, 100 - gap, 101 - gap]).verdict).toBe("better");
  });

  it("never rules chance out with a single iteration", () => {
    expect(compare([100], [50])).toEqual({ verdict: "unclear", ratio: -0.5 });
    expect(compare([99, 100, 101], [50]).verdict).toBe("unclear");
    expect(compare([100], [101]).verdict).toBe("similar");
  });

  it("has no ratio to a baseline of 0", () => {
    expect(compare([0, 0, 0], [11, 12, 13])).toEqual({ verdict: "worse", ratio: undefined });
    expect(compare([0, 0, 0], [0, 0, 0])).toEqual({ verdict: "similar", ratio: undefined });
    // One iteration out of four is no trend
    expect(compare([0, 0, 0, 0], [0, 0, 0, 2]).verdict).toBe("unclear");
  });

  it("tells when a metric went down to 0", () => {
    expect(compare([11, 12, 13], [0, 0, 0])).toEqual({ verdict: "better", ratio: -1 });
  });
});
