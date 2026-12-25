import {
  getAverageCpuUsage,
  HIGH_CPU_USAGE_THRESHOLD,
  Moment,
  Report,
  sanitizeProcessName,
} from "@lantern/reporter";
import { Measure } from "@lantern/types";
import { getRoundDomain } from "./scale";

/** Above it, the CPU usage alone costs a fourth of the score and more. */
const HIGH_TOTAL_CPU_USAGE = 300;
/** An app that displays this share of the frames the screen can looks smooth. */
const SMOOTH_FRAME_RATE = 0.95;
/** The samples of a screen at its full rate go a bit above it: they are rounded and jittery. */
const FRAME_RATE_TOLERANCE = 1.05;
/** At least this many FPS from top to bottom: a frame rate that hardly moves has to look flat. */
const MIN_FPS_RANGE = 20;

/** One of the charts of the timeline. */
export interface TimelinePanel {
  id: string;
  title: string;
  unit: string;
  /** The thread it is about, if any. */
  threadName?: string;
  getValue: (measure: Measure) => number | undefined;
  /** The bottom and the top of the chart. */
  domain: [number, number];
  /** Values worth a dashed line. */
  limits: { value: number; label: string }[];
  /** The point of all the iterations worth a look. */
  worst: {
    label: string;
    find: (report: Report) => Moment | undefined;
    format: (value: number) => string;
    /** What it means not to find one. Nothing was measured by default. */
    none?: string;
  };
}

const getFps = (measure: Measure) => measure.fps;
const getRam = (measure: Measure) => measure.ram;
const getTotalCpuUsage = (measure: Measure) => getAverageCpuUsage([measure]);

/** The lowest and the highest sample of all the results, undefined when none has the value. */
const getExtent = (reports: Report[], getValue: TimelinePanel["getValue"]) => {
  const find = (extreme: "lowest" | "highest") =>
    reports.flatMap((report) => report.findExtremeMoment(getValue, extreme)?.value ?? []);
  const [lowest, highest] = [find("lowest"), find("highest")];

  return lowest.length > 0
    ? { lowest: Math.min(...lowest), highest: Math.max(...highest) }
    : undefined;
};

const formatInteger = (value: number) => `${Math.round(value)}`;

const buildThreadPanel = (threadName: string): TimelinePanel => ({
  id: `thread ${threadName}`,
  title: sanitizeProcessName(threadName),
  unit: "% of one core",
  threadName,
  getValue: (measure) => measure.cpu.perName[threadName] ?? 0,
  domain: [0, 100],
  limits: [{ value: HIGH_CPU_USAGE_THRESHOLD, label: `locked above ${HIGH_CPU_USAGE_THRESHOLD}` }],
  worst: {
    label: "Longest lock",
    find: (report) => report.findLongestLock(threadName),
    format: (duration) => `${(duration / 1000).toFixed(1)} s`,
    none: "none",
  },
});

const buildFpsPanel = (reports: Report[]): TimelinePanel | undefined => {
  const extent = getExtent(reports, getFps);
  if (!extent) return undefined;

  // A result from a 60 Hz device is read against 60 FPS, even next to one from a 120 Hz device
  const refreshRates = [...new Set(reports.map((report) => report.getRefreshRate()))].sort(
    (a, b) => a - b
  );
  const highestRate = refreshRates[refreshRates.length - 1];
  // A file without a refresh rate can come from a faster device than the usual 60 Hz one
  const top =
    extent.highest > highestRate * FRAME_RATE_TOLERANCE
      ? Math.ceil(extent.highest / 10) * 10
      : highestRate;
  const bottom = Math.min(Math.floor(extent.lowest / 10) * 10, top - MIN_FPS_RANGE);

  return {
    id: "fps",
    title: "Frame rate",
    unit: "FPS",
    getValue: getFps,
    domain: [bottom, top],
    limits: refreshRates.map((rate) => {
      const value = Math.round(rate * SMOOTH_FRAME_RATE);

      return {
        value,
        label: `smooth above ${value}${refreshRates.length > 1 ? ` at ${rate} Hz` : ""}`,
      };
    }),
    worst: {
      label: "Lowest",
      find: (report) => report.findExtremeMoment(getFps, "lowest"),
      format: formatInteger,
    },
  };
};

const buildCpuPanel = (reports: Report[]): TimelinePanel => {
  const { highest } = getExtent(reports, getTotalCpuUsage) ?? { highest: 0 };
  const [, top] = getRoundDomain(0, highest);

  return {
    id: "cpu",
    title: "CPU usage",
    unit: "% of one core, all threads together",
    getValue: getTotalCpuUsage,
    domain: [0, top],
    limits:
      top > HIGH_TOTAL_CPU_USAGE
        ? [{ value: HIGH_TOTAL_CPU_USAGE, label: `high above ${HIGH_TOTAL_CPU_USAGE}` }]
        : [],
    worst: {
      label: "Highest",
      find: (report) => report.findExtremeMoment(getTotalCpuUsage, "highest"),
      format: formatInteger,
    },
  };
};

const buildRamPanel = (reports: Report[]): TimelinePanel | undefined => {
  const extent = getExtent(reports, getRam);
  if (!extent) return undefined;

  return {
    id: "ram",
    title: "Memory",
    unit: "MB",
    getValue: getRam,
    domain: getRoundDomain(extent.lowest, extent.highest),
    limits: [],
    worst: {
      label: "Highest",
      find: (report) => report.findExtremeMoment(getRam, "highest"),
      format: formatInteger,
    },
  };
};

/** The charts of the timeline. A metric that none of the results has gets none. */
export const buildPanels = (reports: Report[], threadNames: string[]): TimelinePanel[] =>
  [
    ...threadNames.map(buildThreadPanel),
    buildFpsPanel(reports),
    buildCpuPanel(reports),
    buildRamPanel(reports),
  ].filter((panel) => panel !== undefined);
