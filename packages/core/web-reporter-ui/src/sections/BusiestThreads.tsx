import { useState } from "react";
import { Report, roundToDecimal, sanitizeProcessName } from "@lantern/reporter";
import { Card } from "../components/Card";
import { getSeriesColor } from "../theme/colors";
import { THREAD_ICON_MAPPING } from "./threads";
import { Cursor, findIndexAt, Run } from "./Timeline/cursor";
import { formatTime } from "./Timeline/scale";

const BUSIEST_THREAD_COUNT = 5;

/** The name goes above the bars where there is no room for it next to them. */
const ROW_CLASS_NAME =
  "grid grid-cols-2 gap-x-6 gap-y-2 items-center py-2.5 @2xl/threads:grid-cols-[1.2fr_2fr_2fr] @2xl/threads:gap-x-8 @2xl/threads:py-2 border-b border-line";
const NAME_CLASS_NAME = "col-span-full @2xl/threads:col-span-1 font-normal text-left";

/** The average CPU usage of each thread. */
const getUsages = (report: Report) =>
  new Map(
    report
      .getAverageMetrics()
      .averageCpuUsagePerProcess.map(({ processName, cpuUsage }) => [processName, cpuUsage])
  );

/** Every thread of the results, the busiest one first. */
const getThreadNames = (reports: Report[]) => {
  const highestUsages = new Map<string, number>();
  reports.map(getUsages).forEach((usages) =>
    usages.forEach((usage, name) => {
      highestUsages.set(name, Math.max(usage, highestUsages.get(name) ?? 0));
    })
  );

  return [...highestUsages.keys()].sort(
    (a, b) => (highestUsages.get(b) ?? 0) - (highestUsages.get(a) ?? 0)
  );
};

/** One bar per result. */
const Bars = ({ usages }: { usages: (number | undefined)[] }) => (
  <div className="flex flex-col gap-0.5 text-[13px] leading-tight tabular-nums">
    {usages.map((usage, i) => (
      <div key={i} className="flex items-center gap-2.5">
        <div aria-hidden="true" className="flex-1 h-2">
          {usage === undefined ? null : (
            <div
              className="h-full min-w-px rounded-r"
              style={{ width: `${Math.min(usage, 100)}%`, backgroundColor: getSeriesColor(i) }}
            />
          )}
        </div>
        <span className="w-9 text-right">
          {usage === undefined ? "–" : roundToDecimal(usage, 1).toFixed(1)}
        </span>
      </div>
    ))}
  </div>
);

/** Which threads kept the device busy, all along and at the cursor. */
export const BusiestThreads = ({
  reports,
  selectedReports,
  runs,
  duration,
  cursor,
  shownThreadNames,
  onToggleThread,
}: {
  /** The whole results. */
  reports: Report[];
  /** What to show of them, one per report. */
  selectedReports: Report[];
  /** One per report. */
  runs: Run[];
  /** The one of the timeline. */
  duration: number;
  cursor: Cursor;
  /** The ones that have a chart in the timeline. */
  shownThreadNames: string[];
  onToggleThread: (threadName: string) => void;
}) => {
  const [showAll, setShowAll] = useState(false);
  const threadNames = getThreadNames(reports);
  // The profiler does not tell the threads apart
  if (threadNames.length < 2) return null;

  const averages = selectedReports.map(getUsages);

  return (
    <Card title="Busiest threads" caption="Pick a thread to see it in the timeline">
      <div className={`@container/threads ${showAll ? "max-h-[32rem] overflow-y-auto" : ""}`}>
        {/* The roles are the ones of the elements, which lose them in a grid */}
        <table role="table" className="w-full">
          <thead role="rowgroup" className="sticky top-0 z-10 bg-card text-dim text-[13px]">
            <tr role="row" className={ROW_CLASS_NAME}>
              <th role="columnheader" className={NAME_CLASS_NAME}>
                <span className="sr-only">Thread</span>
              </th>
              <th role="columnheader" className="font-normal text-left">
                Average, % of one core
              </th>
              <th role="columnheader" className="font-normal text-left">
                {`At ${formatTime(cursor.time, duration)}`}
              </th>
            </tr>
          </thead>
          <tbody role="rowgroup">
            {threadNames.slice(0, showAll ? undefined : BUSIEST_THREAD_COUNT).map((threadName) => {
              const Icon = THREAD_ICON_MAPPING[threadName];

              return (
                <tr key={threadName} role="row" className={ROW_CLASS_NAME}>
                  <th scope="row" role="rowheader" className={NAME_CLASS_NAME}>
                    <button
                      type="button"
                      aria-pressed={shownThreadNames.includes(threadName)}
                      onClick={() => onToggleThread(threadName)}
                      className="inline-flex items-center gap-2 px-3 py-1.5 border border-line rounded-lg text-left wrap-anywhere hover:border-dim aria-pressed:bg-ink aria-pressed:text-page aria-pressed:border-ink"
                    >
                      {Icon ? <Icon size={18} /> : null}
                      {sanitizeProcessName(threadName)}
                    </button>
                  </th>
                  <td role="cell">
                    <Bars
                      usages={selectedReports.map((report, i) =>
                        report.hasMeasures() ? (averages[i].get(threadName) ?? 0) : undefined
                      )}
                    />
                  </td>
                  <td role="cell">
                    <Bars
                      usages={runs.map((run) => {
                        const index = findIndexAt(run, cursor.time);

                        return index === undefined
                          ? undefined
                          : (run.measures[index].cpu.perName[threadName] ?? 0);
                      })}
                    />
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      {threadNames.length > BUSIEST_THREAD_COUNT ? (
        <button
          type="button"
          aria-expanded={showAll}
          onClick={() => setShowAll(!showAll)}
          className="mt-3 text-sm underline underline-offset-4"
        >
          {showAll
            ? `Show the ${BUSIEST_THREAD_COUNT} busiest threads`
            : `Show all ${threadNames.length} threads`}
        </button>
      ) : null}
    </Card>
  );
};
