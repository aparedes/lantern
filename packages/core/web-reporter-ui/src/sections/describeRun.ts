import { DeviceSpecs } from "@lantern/types";
import { Report } from "@lantern/reporter";

const PLATFORM_LABELS = { android: "Android", ios: "iOS" } as const;

/** What the result file recorded of the device, e.g. "Android · Pixel 7 · 60 Hz". */
export const describeDevice = (specs: DeviceSpecs | undefined) =>
  specs
    ? [
        specs.platform ? PLATFORM_LABELS[specs.platform] : undefined,
        specs.deviceName,
        `${specs.refreshRate} Hz`,
      ]
        .filter(Boolean)
        .join(" · ")
    : undefined;

/** Whether all the results come from the same device, as far as the result files tell. */
export const haveSameDevice = (reports: Report[]) =>
  new Set(reports.map((report) => describeDevice(report.getSpecs()))).size === 1;

/** "10", or "8 to 10" when the results do not all have as many iterations. */
export const formatIterationCount = (reports: Report[]) => {
  const counts = reports.map((report) => report.getIterationCount()).sort((a, b) => a - b);

  return [...new Set([counts[0], counts.at(-1)])].join(" to ");
};

/** What all the results have in common, e.g. "Android · Pixel 7 · 60 Hz · 10 iterations each". */
export const describeRun = (reports: Report[]) => {
  // A live measure that has just started, or that failed to, has no iteration to speak of
  const measuredReports = reports.filter((report) => report.getIterationCount() > 0);
  const iterationCount = formatIterationCount(measuredReports);

  return [
    haveSameDevice(reports) ? describeDevice(reports[0].getSpecs()) : undefined,
    iterationCount &&
      `${iterationCount} ${iterationCount === "1" ? "iteration" : "iterations"}${
        measuredReports.length > 1 ? " each" : ""
      }`,
  ]
    .filter(Boolean)
    .join(" · ");
};
