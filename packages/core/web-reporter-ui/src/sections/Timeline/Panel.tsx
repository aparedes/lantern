import React from "react";
import { Moment, Report } from "@lantern/reporter";
import { ResultMark } from "../../components/ResultMark";
import { getSeriesColor } from "../../theme/colors";
import { THREAD_ICON_MAPPING } from "../threads";
import { Cursor, findIndexAt, Run } from "./cursor";
import { getHeightShare, LineData, Lines } from "./Lines";
import { TimelinePanel } from "./panels";
import { formatTime } from "./scale";

/** Moves the cursor along with the pointer, wherever it is over the element. */
const getPointerHandlers = (cursor: Cursor, duration: number, isLive: boolean) => {
  const moveToPointer = (event: React.PointerEvent<HTMLElement>) => {
    const { left, width } = event.currentTarget.getBoundingClientRect();
    cursor.moveTo(((event.clientX - left) / width) * duration);
  };

  return {
    onPointerDown: moveToPointer,
    onPointerMove: moveToPointer,
    // The end is what matters in a live measure. Elsewhere the values stay, to be read
    onPointerLeave: isLive ? cursor.release : undefined,
  };
};

export const Panel = ({
  panel,
  reports,
  runs,
  lines,
  moments,
  duration,
  cursor,
  isLive,
  onPickMoment,
}: {
  panel: TimelinePanel;
  reports: Report[];
  /** One per report. */
  runs: Run[];
  /** One per report. */
  lines: LineData[];
  /** The worst one of each report. */
  moments: (Moment | undefined)[];
  duration: number;
  cursor: Cursor;
  isLive: boolean;
  onPickMoment: (moment: Moment) => void;
}) => {
  const { title, unit, threadName, getValue, domain, limits, worst } = panel;
  const Icon = threadName ? THREAD_ICON_MAPPING[threadName] : undefined;
  const values = runs.map((run) => {
    const index = findIndexAt(run, cursor.time);

    return index === undefined
      ? undefined
      : { time: run.offsets[index], value: getValue(run.measures[index]) };
  });
  const toLeft = (time: number) => `${(time / duration) * 100}%`;

  return (
    <div role="group" aria-label={title} className="timeline-panel">
      <div className="min-w-0">
        <div className="flex flex-wrap items-center gap-x-4 mb-1.5">
          <h3 className="flex items-center gap-1.5">
            {Icon ? <Icon size={18} /> : null}
            <span className="font-semibold">{title}</span>
            <span className="text-dim text-[13px]">{unit}</span>
          </h3>
          {limits.map(({ label }) => (
            <span key={label} className="flex items-center gap-2 text-dim text-[13px]">
              <span className="w-4 border-t border-dashed border-dim" />
              {label}
            </span>
          ))}
        </div>
        <div className="flex">
          <div className="timeline-scale flex flex-col justify-between pr-2 text-right text-dim text-xs leading-none tabular-nums">
            <span>{domain[1]}</span>
            <span>{domain[0]}</span>
          </div>
          <div
            data-testid="chart"
            className="relative flex-1 h-24 border-y border-line cursor-crosshair touch-pan-y"
            {...getPointerHandlers(cursor, duration, isLive)}
          >
            <Lines lines={lines} limits={limits} domain={domain} duration={duration} />
            <span
              className="absolute -inset-y-px w-px -ml-px bg-ink/50 pointer-events-none"
              style={{ left: toLeft(cursor.time) }}
            />
            {values.map((point, i) =>
              point?.value === undefined ? null : (
                <span
                  key={i}
                  className="absolute size-2.5 -m-[5px] rounded-full border-2 border-card pointer-events-none"
                  style={{
                    left: toLeft(point.time),
                    top: `${getHeightShare(point.value, domain) * 100}%`,
                    backgroundColor: getSeriesColor(i),
                  }}
                />
              )
            )}
          </div>
        </div>
      </div>

      <table className="timeline-values text-sm tabular-nums">
        <thead className="text-dim text-[13px]">
          <tr>
            <th className="sr-only">Result</th>
            <th className="w-20 pb-1 text-left font-normal">
              {`At ${formatTime(cursor.time, duration)}`}
            </th>
            <th className="pb-1 text-left font-normal">{worst.label}</th>
          </tr>
        </thead>
        <tbody>
          {reports.map((report, i) => {
            const moment = moments[i];
            const value = values[i]?.value;

            return (
              <tr key={i}>
                <th scope="row" className="sr-only">
                  {report.name}
                </th>
                <td className="py-0.5 whitespace-nowrap">
                  <span className="inline-flex items-center gap-2 font-semibold">
                    <ResultMark color={getSeriesColor(i)} />
                    {value === undefined ? "–" : Math.round(value)}
                  </span>
                </td>
                <td className="py-0.5">
                  {moment ? (
                    <button
                      type="button"
                      onClick={() => onPickMoment(moment)}
                      className="group text-left whitespace-nowrap"
                    >
                      <span className="font-semibold">{worst.format(moment.value)}</span>{" "}
                      <span className="text-dim text-[13px] underline decoration-dotted underline-offset-4 group-hover:text-ink">
                        {report.getIterationCount() > 1
                          ? `iteration ${moment.iterationIndex + 1}`
                          : `at ${formatTime(moment.time, duration)}`}
                      </span>
                    </button>
                  ) : (
                    <span className="text-dim">
                      {(report.hasMeasures() ? worst.none : undefined) ?? "–"}
                    </span>
                  )}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
};
