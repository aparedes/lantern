import { ReactNode } from "react";
import { Metric, Report } from "@lantern/reporter";

export interface MetricDefinition {
  id: Metric;
  label: string;
  /** What the label alone would leave unclear. */
  hint?: string;
  unit?: string;
  decimalCount: number;
  /** From the unit of the reporter to the one shown. */
  scale?: number;
  explanation: (refreshRate: number) => ReactNode;
}

/** In the order of the table: what costs points comes first. */
export const METRICS: MetricDefinition[] = [
  {
    id: "highCpu",
    label: "Thread locked",
    hint: "above 90% CPU",
    unit: "s",
    decimalCount: 1,
    explanation: (refreshRate) =>
      `The time a thread spends above 90% of a CPU core, added up over the threads. A single overworked thread makes an app unresponsive, even with a low overall CPU usage. For instance, a React Native app stops reacting to touches while its JS thread is locked, even if it still displays ${refreshRate} frames per second.`,
  },
  {
    id: "cpu",
    label: "Average CPU",
    unit: "%",
    decimalCount: 1,
    explanation: () => (
      <>
        All the threads together. An app can run at a high frame rate and still use too much
        processing power, which drains the battery and leaves nothing for slower devices. Depending
        on the device, this goes up to 100% × the number of cores (400% on a 4-core device). On iOS
        the profiler reports the whole process, so it is not broken down per thread.
      </>
    ),
  },
  {
    id: "fps",
    label: "Average FPS",
    decimalCount: 1,
    explanation: (refreshRate) => (
      <>
        {`Frames per second. An app looks fluid when it displays ${refreshRate} of them, as many as the screen can, and seems laggy well below. On Android, time during which the app draws nothing counts as on target, so a static screen reads the refresh rate. On iOS, samples taken while nothing is rendered carry no FPS value and are left out of the average.`}{" "}
        See{" "}
        <a
          href="https://www.youtube.com/watch?v=CaMTIgxCSqU"
          target="_blank"
          rel="noreferrer"
          className="underline underline-offset-2"
        >
          this video
        </a>{" "}
        for more details.
      </>
    ),
  },
  {
    id: "fpsMin",
    label: "Lowest FPS",
    decimalCount: 1,
    explanation: () =>
      "The lowest FPS sample of the run: the worst half second. With several iterations, the average of each iteration's lowest sample.",
  },
  {
    id: "ram",
    label: "Average RAM",
    unit: "MB",
    decimalCount: 0,
    explanation: () =>
      "An app that takes a large amount of memory slows the whole device down and drains the battery more quickly. It can be higher than expected: on Android we measure RSS (not PSS), so memory shared with other processes is counted in full. On iOS it is the process's physical footprint, as reported by the system monitor.",
  },
  {
    id: "ramPeak",
    label: "Peak RAM",
    unit: "MB",
    decimalCount: 0,
    explanation: () =>
      "The highest RAM sample of the run. An average hides a memory that keeps growing; the peak is what the system sees when it decides whether to kill the app. With several iterations, the average of each iteration's peak.",
  },
  {
    id: "runtime",
    label: "Test runtime",
    unit: "s",
    decimalCount: 2,
    scale: 1 / 1000,
    explanation: () =>
      "The time taken to run the test. Can be helpful to measure the Time To Interactive of your app, if the test is checking app start for instance.",
  },
];

/** The metrics that some of the results have. All of them as long as nothing has been measured. */
export const getShownMetrics = (reports: Report[]) =>
  reports.some((report) => report.hasMeasures())
    ? METRICS.filter(({ id }) => reports.some((report) => report.getMetric(id) !== undefined))
    : METRICS;

/** Without its unit, for a table that shows it apart. */
export const formatMetricNumber = ({ scale = 1, decimalCount }: MetricDefinition, value: number) =>
  (value * scale).toFixed(decimalCount);

export const formatMetric = (metric: MetricDefinition, value: number) => {
  const { unit } = metric;
  const separator = unit === "%" ? "" : " ";

  return `${formatMetricNumber(metric, value)}${unit ? `${separator}${unit}` : ""}`;
};

/** What a failed test measured says nothing about the app: its charts are there, not its figures. */
export const hasFigures = (report: Report) => report.status !== "FAILURE" && report.hasMeasures();
