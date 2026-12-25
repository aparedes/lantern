import { describe, it, expect } from "bun:test";
import { roundToSum } from "../round";

describe("roundToSum", () => {
  it("rounds up the parts that lose the most when rounded down", () => {
    expect(roundToSum([28.6, 1.2, 0.2], 30)).toEqual([29, 1, 0]);
    expect(roundToSum([10.4, 10.4, 10.2], 31)).toEqual([11, 10, 10]);
  });

  it("keeps whole parts as they are", () => {
    expect(roundToSum([25, 0, 5], 30)).toEqual([25, 0, 5]);
    expect(roundToSum([0, 0], 0)).toEqual([0, 0]);
    expect(roundToSum([29, 0, 0.5], 30)).toEqual([29, 0, 1]);
    expect(roundToSum([29, 0, 0.5], 29)).toEqual([29, 0, 0]);
  });
});
