import { describe, it, expect } from "bun:test";
import { Report } from "@lantern/reporter";
import { summarizeAsMarkdown } from "../src/sections/summarizeAsMarkdown";
import { buildIteration, buildResult, Sample } from "./utils/buildResult";

const specs = { refreshRate: 60, platform: "android", deviceName: "Pixel 7" } as const;
const buildReport = (name: string, sample: Sample, overrides = {}) =>
  new Report(
    buildResult(
      name,
      Array.from({ length: 3 }, () => buildIteration([sample, sample])),
      { specs, ...overrides }
    )
  );

describe("summarizeAsMarkdown", () => {
  it("sums the report up in a table, with the changes since the first result", () => {
    const before = buildReport("Before", { threads: { js: 95, ui: 25 }, fps: 60, ram: 200 });
    const after = buildReport("After", { threads: { js: 40, ui: 20 }, fps: 60, ram: 250 });

    expect(summarizeAsMarkdown([before, after])).toBe(
      `
**After no longer locks the js thread**

Before does for 1.0 s. CPU usage is down 50% and memory is up 25%. No clear change in the frame rate and the test runtime.

|  | Before | After |
| :--- | ---: | ---: |
| Score | 0 | 98 |
| Thread locked (above 90% CPU) | 1.0 s | 0.0 s (−100% better) |
| Average CPU | 120.0% | 60.0% (−50% better) |
| Average FPS | 60.0 | 60.0 (similar) |
| Lowest FPS | 60.0 | 60.0 (similar) |
| Average RAM | 200 MB | 250 MB (+25% worse) |
| Peak RAM | 200 MB | 250 MB (+25% worse) |
| Test runtime | 1.00 s | 1.00 s (similar) |

Android · Pixel 7 · 60 Hz · 3 iterations each
`.trim()
    );
  });

  it("leaves out what was not measured, and the figures of a failed test", () => {
    const summary = summarizeAsMarkdown([
      buildReport("Failed", { threads: { Total: 50 } }, { status: "FAILURE" }),
      buildReport("App", { threads: { Total: 50 } }),
    ]);

    expect(summary).not.toContain("FPS");
    expect(summary).not.toContain("Thread locked");
    expect(summary).toContain("| Score | Failed | 100 |");
    // The failed test is no baseline
    expect(summary).toContain("| Average CPU | – | 50.0% |");
  });

  it("keeps the table in one piece whatever the names are", () => {
    const summary = summarizeAsMarkdown([buildReport("a | b", { threads: { js: 10, ui: 10 } })]);

    expect(summary).toContain("|  | a \\| b |");
  });
});
