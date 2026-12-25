import { describe, it, expect } from "bun:test";
import { Report } from "@lantern/reporter";
import { findIndexAt, findNearestIndex } from "../src/sections/Timeline/cursor";
import { buildPanels } from "../src/sections/Timeline/panels";
import { formatTime, getRoundDomain, getTimeTicks } from "../src/sections/Timeline/scale";
import { buildIteration, buildResult, Sample } from "./utils/buildResult";

const buildReport = (samples: Sample[], refreshRate?: number) =>
  new Report(
    buildResult("a", [buildIteration(samples)], refreshRate ? { specs: { refreshRate } } : {})
  );

const getPanel = (reports: Report[], id: string) =>
  buildPanels(reports, []).find((panel) => panel.id === id);

describe("findNearestIndex", () => {
  const offsets = [0, 503, 1007, 1510];

  it.each([
    [-200, 0],
    [0, 0],
    [251, 0],
    [252, 1],
    [503, 1],
    [1258, 2],
    [1259, 3],
    [60_000, 3],
  ])("finds the offset closest to %p", (time, index) => {
    expect(findNearestIndex(offsets, time)).toBe(index);
  });

  it("finds none where there is none", () => {
    expect(findNearestIndex([], 100)).toBe(-1);
    expect(findNearestIndex([0], 100)).toBe(0);
  });
});

describe("findIndexAt", () => {
  const run = { measures: [], offsets: [0, 498, 1001] };

  it("is on the last measure until the next one would have come", () => {
    expect(findIndexAt(run, 1001)).toBe(2);
    expect(findIndexAt(run, 1501)).toBe(2);
  });

  it("is nowhere once the run is over, or when it never started", () => {
    expect(findIndexAt(run, 1502)).toBeUndefined();
    expect(findIndexAt({ measures: [], offsets: [] }, 0)).toBeUndefined();
  });
});

describe("getRoundDomain", () => {
  it.each<[[number, number], [number, number]]>([
    [
      [372, 463],
      [360, 480],
    ],
    [
      [0, 215],
      [0, 250],
    ],
    [
      [0, 0.55],
      [0, 0.6],
    ],
    // Flat values need some height too
    [
      [200, 200],
      [200, 250],
    ],
    [
      [0, 0],
      [0, 0.2],
    ],
  ])("puts round numbers around %p", ([lowest, highest], domain) => {
    expect(getRoundDomain(lowest, highest)).toEqual(domain);
  });
});

describe("getTimeTicks", () => {
  const getLabels = (duration: number) => getTimeTicks(duration).map(({ label }) => label);

  it("writes a round time every now and then", () => {
    expect(getTimeTicks(21_400)).toEqual([
      { time: 0, label: "0 s" },
      { time: 5000, label: "5 s" },
      { time: 10_000, label: "10 s" },
      { time: 15_000, label: "15 s" },
      { time: 20_000, label: "20 s" },
    ]);
    expect(getLabels(1500)).toEqual(["0 s", "0.5 s", "1 s", "1.5 s"]);
  });

  it("goes on in minutes when seconds do not say much anymore", () => {
    expect(getLabels(600_000)).toEqual(["0:00", "2:00", "4:00", "6:00", "8:00", "10:00"]);
  });

  it("never writes more of them than fit under a chart", () => {
    [1, 700, 9000, 45_000, 119_000, 121_000, 5_000_000, 100_000_000].forEach((duration) => {
      const ticks = getTimeTicks(duration);
      expect(ticks.length).toBeLessThanOrEqual(9);
      expect(ticks.every(({ time }) => time <= duration)).toBe(true);
    });
  });
});

describe("formatTime", () => {
  it("is as precise as the timeline can show", () => {
    expect(formatTime(3149, 21_000)).toBe("3.1 s");
    expect(formatTime(723_400, 900_000)).toBe("12:03");
  });
});

describe("buildPanels", () => {
  it("draws a chart as soon as one sample of one result has its value, and none otherwise", () => {
    const withoutFps = buildReport([{ ram: 200 }, { ram: 201 }]);
    expect(buildPanels([withoutFps], []).map(({ id }) => id)).toEqual(["cpu", "ram"]);

    const withFps = buildReport([{}, { fps: 59 }, {}]);
    expect(buildPanels([withoutFps, withFps], []).map(({ id }) => id)).toEqual([
      "fps",
      "cpu",
      "ram",
    ]);
  });

  it("starts with the picked threads, in the order they were picked", () => {
    const report = buildReport([{ threads: { "UI Thread": 10, "(RenderThread)": 20 } }]);
    const panels = buildPanels([report], ["(RenderThread)", "UI Thread"]);

    expect(panels.slice(0, 2).map(({ title }) => title)).toEqual(["RenderThread", "UI Thread"]);
    expect(panels[0].getValue(report.getAveragedResult().average.measures[0])).toBe(20);
  });

  describe("frame rate", () => {
    const samples = [{ fps: 55 }, { fps: 60 }];

    it("compares it with the refresh rate of the device", () => {
      expect(getPanel([buildReport(samples, 120)], "fps")).toMatchObject({
        domain: [50, 120],
        limits: [{ value: 114, label: "smooth above 114" }],
      });
      expect(getPanel([buildReport(samples)], "fps")).toMatchObject({
        domain: [40, 60],
        limits: [{ value: 57, label: "smooth above 57" }],
      });
    });

    it("tells the limits apart when the compared devices differ", () => {
      const reports = [buildReport(samples, 120), buildReport(samples, 60)];

      expect(getPanel(reports, "fps")?.limits).toEqual([
        { value: 57, label: "smooth above 57 at 60 Hz" },
        { value: 114, label: "smooth above 114 at 120 Hz" },
      ]);
    });

    it("makes room for a faster screen that the result file does not know of", () => {
      expect(getPanel([buildReport([{ fps: 118 }])], "fps")?.domain[1]).toBe(120);
      // A bit above the refresh rate is only the jitter of the samples
      expect(getPanel([buildReport([{ fps: 61 }])], "fps")?.domain[1]).toBe(60);
    });
  });

  it("shows the limit of the CPU usage only when it is in sight", () => {
    const [low, high] = [100, 320].map((usage) => buildReport([{ threads: { a: usage } }]));

    expect(getPanel([low], "cpu")).toMatchObject({ limits: [] });
    expect(getPanel([low, high], "cpu")).toMatchObject({
      limits: [{ value: 300, label: "high above 300" }],
    });
  });

  it("finds the worst moment of all the iterations", () => {
    const report = new Report(
      buildResult("a", [
        buildIteration([
          { threads: { js: 95 }, fps: 60, ram: 300 },
          { threads: { js: 10 }, fps: 50, ram: 100 },
        ]),
        buildIteration([
          { threads: { js: 95 }, fps: 60, ram: 200 },
          { threads: { js: 95 }, fps: 41.6, ram: 200 },
        ]),
      ])
    );
    const describeWorst = (id: string) => {
      const worst = buildPanels([report], ["js"]).find((panel) => panel.id === id)?.worst;
      const moment = worst?.find(report);

      return [worst?.label, moment && worst?.format(moment.value), moment?.iterationIndex];
    };

    expect(describeWorst("thread js")).toEqual(["Longest lock", "1.0 s", 1]);
    expect(describeWorst("fps")).toEqual(["Lowest", "42", 1]);
    expect(describeWorst("cpu")).toEqual(["Highest", "95", 0]);
    expect(describeWorst("ram")).toEqual(["Highest", "300", 0]);
  });
});
