import { useMemo } from "react";
import { Moment, Report } from "@lantern/reporter";
import { Card } from "../../components/Card";
import { Cursor, getRun, Run } from "./cursor";
import { LineData } from "./Lines";
import { Panel } from "./Panel";
import { buildPanels, TimelinePanel } from "./panels";
import { getSeriesColor } from "../../theme/colors";
import { TimeAxis } from "./TimeAxis";

/** With more results, their ranges cover each other and the lines get lost in them. */
const MAX_RANGE_COUNT = 3;

const buildRange = ({ getValue }: TimelinePanel, report: Report): LineData["range"] => {
  const { offsets } = getRun(report);

  return report
    .getRange(getValue)
    ?.flatMap((extremes, i) =>
      extremes ? [{ time: offsets[i], lowest: extremes[0], highest: extremes[1] }] : []
    );
};

const buildLines = (panel: TimelinePanel, reports: Report[], runs: Run[]): LineData[] =>
  reports.map((report, i) => {
    const { measures, offsets } = runs[i];

    return {
      color: getSeriesColor(i),
      points: measures.map((measure, j) => ({ time: offsets[j], value: panel.getValue(measure) })),
      range: reports.length <= MAX_RANGE_COUNT ? buildRange(panel, report) : undefined,
    };
  });

/** How long the timeline has to be for the runs to fit in, in ms. */
export const getTimelineDuration = (reports: Report[], runs: Run[]) =>
  Math.max(1, ...[...runs, ...reports.map(getRun)].map(({ offsets }) => offsets.at(-1) ?? 0));

const getCaption = (reports: Report[], selectedIteration: number | undefined) => {
  if (reports.every((report) => report.getIterationCount() < 2)) return null;

  const lines = selectedIteration === undefined ? "averages" : `iteration ${selectedIteration + 1}`;

  return `The lines are ${lines}${
    reports.length <= MAX_RANGE_COUNT ? ", the shade is what all the iterations cover" : ""
  }`;
};

/** What happened when: every chart shares the same time, and the same cursor. */
export const Timeline = ({
  reports,
  runs,
  selectedIteration,
  threadNames,
  duration,
  cursor,
  isLive,
  onPickMoment,
  videos,
}: {
  /** The whole results. */
  reports: Report[];
  /** What to show of them, one per report. */
  runs: Run[];
  selectedIteration: number | undefined;
  /** The threads that get a chart of their own. */
  threadNames: string[];
  /** See `getTimelineDuration`. */
  duration: number;
  cursor: Cursor;
  isLive: boolean;
  onPickMoment: (moment: Moment) => void;
  /** Next to the charts, which they go with. */
  videos?: React.ReactNode;
}) => {
  // Memoised: the cursor moves with the pointer, and none of this moves with it
  const panels = useMemo(() => buildPanels(reports, threadNames), [reports, threadNames]);
  const linesByPanel = useMemo(
    () => panels.map((panel) => buildLines(panel, reports, runs)),
    [panels, reports, runs]
  );
  const momentsByPanel = useMemo(
    () => panels.map(({ worst }) => reports.map(worst.find)),
    [panels, reports]
  );
  return (
    <Card title="Timeline" caption={getCaption(reports, selectedIteration)}>
      <div className="flex flex-wrap gap-x-9 gap-y-6">
        <div className="@container/timeline flex-[999_1_36rem] min-w-0 flex flex-col gap-5">
          {panels.map((panel, i) => (
            <Panel
              key={panel.id}
              panel={panel}
              reports={reports}
              runs={runs}
              lines={linesByPanel[i]}
              moments={momentsByPanel[i]}
              duration={duration}
              cursor={cursor}
              isLive={isLive}
              onPickMoment={onPickMoment}
            />
          ))}
          <div className="timeline-panel -mt-4">
            <div className="flex">
              <div className="timeline-scale" />
              <div className="flex-1">
                <TimeAxis cursor={cursor} duration={duration} />
              </div>
            </div>
          </div>
        </div>
        {videos}
      </div>
    </Card>
  );
};
