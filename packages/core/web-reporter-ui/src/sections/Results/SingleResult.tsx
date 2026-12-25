import React, { Fragment, useState } from "react";
import { Report } from "@lantern/reporter";
import { getSeriesColor } from "../../theme/colors";
import { describeScore } from "./describeScore";
import { IterationStats } from "./IterationStats";
import { MetricDetails } from "./MetricDetails";
import { MetricFigure } from "./MetricFigure";
import { MetricLabel } from "./MetricLabel";
import { getShownMetrics } from "./metrics";
import { ScoreCell } from "./ScoreCell";
import { ShortIterationsNote } from "./ShortIterationsNote";

/** Next to the ids of the metrics. */
const SCORE_ID = "score";

/** A result on its own, with nothing to compare it with: its score and what is behind it. */
export const SingleResult = ({
  report,
  selectedReport,
  selectedIteration,
  onSelectIteration,
}: {
  report: Report;
  /** What to show of it: all of it, or a single iteration. */
  selectedReport: Report;
  selectedIteration: number | undefined;
  onSelectIteration: (index: number) => void;
}) => {
  const [openId, setOpenId] = useState<string>();
  const toggle = (id: string) => setOpenId(id === openId ? undefined : id);
  const metrics = getShownMetrics([report]);
  const scoreExplanation = describeScore([report]);
  const color = getSeriesColor(0);

  return (
    <section
      aria-label="Results"
      className="@container/results min-w-0 px-4 py-5 sm:px-5.5 bg-card border border-line rounded-xl"
    >
      <div
        className="single-result"
        style={{ "--metric-count": metrics.length } as React.CSSProperties}
      >
        <dl className="single-result-score">
          <dt className="text-dim text-sm">
            {scoreExplanation ? (
              <MetricLabel
                label="Score"
                isOpen={openId === SCORE_ID}
                onToggle={() => toggle(SCORE_ID)}
              />
            ) : (
              "Score"
            )}
          </dt>
          <dd>
            <ScoreCell report={selectedReport} color={color} />
          </dd>
        </dl>
        {openId === SCORE_ID ? (
          <MetricDetails title="Score" explanation={scoreExplanation} />
        ) : null}
        {metrics.map((metric) => (
          <Fragment key={metric.id}>
            <dl>
              <dt className="text-dim text-sm">
                <MetricLabel
                  label={metric.label}
                  hint={metric.hint}
                  isOpen={openId === metric.id}
                  onToggle={() => toggle(metric.id)}
                />
              </dt>
              <dd>
                <MetricFigure
                  metric={metric}
                  report={report}
                  selectedReport={selectedReport}
                  reports={[report]}
                  color={color}
                  selectedIteration={selectedIteration}
                  onSelectIteration={onSelectIteration}
                />
              </dd>
            </dl>
            {openId === metric.id ? (
              <MetricDetails
                title={metric.label}
                explanation={metric.explanation(report.getRefreshRate())}
              >
                <IterationStats metric={metric} reports={[report]} />
              </MetricDetails>
            ) : null}
          </Fragment>
        ))}
      </div>
      {report.getIterationCount() > 1 ? (
        <div className="mt-5 pt-3.5 border-t border-line text-dim text-[13px]">
          <ShortIterationsNote report={report} />
          <p>Each dot is one iteration, the line is their average.</p>
        </div>
      ) : null}
    </section>
  );
};
