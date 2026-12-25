import { describe, it, expect } from "bun:test";
import { Report } from "@lantern/reporter";
import { TestCaseResult } from "@lantern/types";
import { describeFindings } from "../src/sections/describeFindings";
import { buildIteration, buildResult, Sample } from "./utils/buildResult";

/** Five iterations that are all the same: any difference between two results is a real one. */
const buildReport = (name: string, samples: Sample[], overrides?: Partial<TestCaseResult>) =>
  new Report(
    buildResult(
      name,
      Array.from({ length: 5 }, () => buildIteration(samples)),
      overrides
    )
  );

const smooth: Sample[] = Array(4).fill({ threads: { "UI Thread": 20, js: 20 }, fps: 60, ram: 200 });
const heavy = smooth.map((sample) => ({ ...sample, threads: { "UI Thread": 80, js: 80 } }));
const janky = smooth.map((sample) => ({ ...sample, fps: 30 }));
/** The JS thread is locked for the first `count` samples of half a second. */
const lock = (count: number, threadNames = ["js"]) =>
  smooth.map((sample, i) => ({
    ...sample,
    threads: {
      ...sample.threads,
      ...Object.fromEntries(threadNames.map((name) => [name, i < count ? 95 : 20])),
    },
  }));

describe("describeFindings", () => {
  describe("for a single result", () => {
    it("starts with what cost the most points", () => {
      expect(describeFindings([buildReport("App", lock(3))])).toEqual({
        headline: "The js thread is locked for 1.5 s",
        details: ["On average, the app runs at 60.0 FPS on a 60 Hz screen and uses 96.3% CPU."],
      });
      expect(describeFindings([buildReport("App", janky)])).toEqual({
        headline: "The app runs at 30.0 FPS on a 60 Hz screen",
        details: ["It uses 40.0% CPU on average."],
      });
      expect(describeFindings([buildReport("App", heavy)])).toEqual({
        headline: "The app uses 160.0% CPU on average",
        details: ["It runs at 60.0 FPS on a 60 Hz screen."],
      });
      expect(describeFindings([buildReport("App", smooth)])).toEqual({
        headline: "No points lost",
        details: ["On average, the app runs at 60.0 FPS on a 60 Hz screen and uses 40.0% CPU."],
      });
    });

    it("counts the threads locked together, and names the main one", () => {
      const [first, ...others] = lock(1, ["UI Thread"]);
      const both = [
        { ...first, threads: { "UI Thread": 95, js: 95 } },
        ...others.map((sample) => ({ ...sample, threads: { "UI Thread": 20, js: 95 } })),
      ];

      expect(describeFindings([buildReport("App", both)])).toMatchObject({
        headline: "Threads are locked for 2.5 s",
        details: ["Mostly the js thread.", expect.any(String)],
      });
    });

    it("does not make up reasons for a score that is not ours", () => {
      expect(describeFindings([buildReport("App", lock(3), { score: 42 })])).toMatchObject({
        headline: "App scores 42",
        details: ["That score comes from the test's own getScore.", expect.any(String)],
      });
    });
  });

  describe("for two results", () => {
    const compare = (before: Sample[], after: Sample[]) =>
      describeFindings([buildReport("Before", before), buildReport("After", after)]);

    it("starts with the change that weighs the most in the score", () => {
      expect(compare(lock(3), lock(1))).toEqual({
        headline: "After locks the js thread for 0.5 s, down from 1.5 s",
        details: [
          "CPU usage is down 39%.",
          "No clear change in the frame rate, memory and the test runtime.",
        ],
      });
      expect(compare(janky, smooth)?.headline).toBe("After runs at 60.0 FPS, up from 30.0");
      expect(compare(heavy, smooth)?.headline).toBe("After uses 40.0% CPU, down from 160.0%");
    });

    it("says when a thread starts or stops being locked", () => {
      expect(compare(lock(3), smooth)).toMatchObject({
        headline: "After no longer locks the js thread",
        details: ["Before does for 1.5 s.", expect.any(String), expect.any(String)],
      });
      expect(compare(smooth, lock(3))).toMatchObject({
        headline: "After locks the js thread for 1.5 s",
        details: ["Before never does.", expect.any(String), expect.any(String)],
      });
    });

    it("falls back on a change that costs no point", () => {
      const lighter = smooth.map((sample) => ({ ...sample, ram: 100 }));

      expect(compare(smooth, lighter)).toEqual({
        headline: "After uses 100 MB of memory, down from 200 MB",
        details: [
          "No clear change in locked time, CPU usage, the frame rate and the test runtime.",
        ],
      });
    });

    it("tells no difference from no way to tell one", () => {
      expect(compare(smooth, smooth)).toEqual({
        headline: "No clear difference between Before and After",
        details: ["Every metric changes by less than 2%."],
      });

      const varying = (name: string, usages: number[]) =>
        new Report(
          buildResult(
            name,
            usages.map((usage) =>
              buildIteration([{ threads: { a: usage } }, { threads: { a: usage } }])
            )
          )
        );
      expect(
        describeFindings([varying("Before", [10, 80, 30]), varying("After", [70, 20, 60])])
      ).toEqual({
        headline: "No clear difference between Before and After",
        details: ["The iterations vary too much, or are too few, to tell a change from chance."],
      });
      expect(describeFindings([varying("Before", [10]), varying("After", [80])])).toEqual({
        headline: "Too few iterations to compare Before with After",
        details: ["A single one is not enough to tell a change from chance."],
      });
    });

    it("warns about results from different devices", () => {
      const [pixel, galaxy] = ["Pixel 7", "Galaxy S24"].map((deviceName) => ({
        specs: { refreshRate: 60, platform: "android" as const, deviceName },
      }));

      expect(
        describeFindings([
          buildReport("Before", lock(3), pixel),
          buildReport("After", lock(1), galaxy),
        ])?.details.at(-1)
      ).toBe("The results come from different devices, which can explain a part of it.");
    });
  });

  describe("for three results and more", () => {
    it("starts with the best score", () => {
      const [a, b, c] = [
        buildReport("A", lock(3)),
        buildReport("B", lock(1)),
        buildReport("C", smooth),
      ];

      expect(describeFindings([a, b, c])).toEqual({
        headline: "C scores best, with 100",
        details: [`The baseline, A, scores ${a.score}.`],
      });
      expect(describeFindings([c, b, a])).toEqual({
        headline: "C scores best, with 100",
        details: ["It is the baseline: none of the others does better."],
      });
    });

    it("does not pick one among equals", () => {
      const [a, b, c] = [
        buildReport("A", lock(3)),
        buildReport("B", smooth),
        buildReport("C", smooth),
      ];

      expect(describeFindings([a, b, c])?.headline).toBe("B and C score best, with 100");
      expect(describeFindings([c, b, c])?.headline).toBe("All 3 results score 100");
    });

    it("does not rank scores that are not on the same scale", () => {
      const reports = [
        buildReport("A", smooth, { score: 3 }),
        buildReport("B", smooth),
        buildReport("C", smooth),
      ];

      expect(describeFindings(reports)).toEqual({
        headline: "3 results compared with A",
        details: ["Some of the scores come from the test's own getScore, so they do not compare."],
      });
    });
  });

  it("puts a failure before anything else", () => {
    const failed = buildReport("After", smooth, { status: "FAILURE" });

    expect(describeFindings([buildReport("Before", smooth), failed])).toEqual({
      headline: "After failed",
      details: ["The test was retried as many times as allowed, and never went through."],
    });
  });

  it("says so when nothing was measured", () => {
    const notStarted = new Report(buildResult("Not started", []));
    expect(describeFindings([notStarted])).toEqual({
      headline: "Nothing was measured",
      details: [],
    });

    // It does not count as one of the compared ones either
    expect(describeFindings([notStarted, buildReport("App", smooth)])?.headline).toBe(
      "No points lost"
    );
  });
});
