import React, { useState } from "react";
import { Report } from "@lantern/reporter";
import { BreakableText } from "../../components/BreakableText";
import { keepUnits } from "../../components/keepUnits";
import { ResultMark } from "../../components/ResultMark";
import { getSeriesColor } from "../../theme/colors";
import { describeDevice, haveSameDevice } from "../describeRun";
import { describeScore } from "./describeScore";
import { IterationStats } from "./IterationStats";
import { MetricDetails } from "./MetricDetails";
import { MetricFigure } from "./MetricFigure";
import { MetricLabel } from "./MetricLabel";
import { getShownMetrics, hasFigures } from "./metrics";
import { ScoreCell } from "./ScoreCell";
import { ShortIterationsNote } from "./ShortIterationsNote";

/** Next to the ids of the metrics. */
const SCORE_ID = "score";

/** The place of a cell, see `.results-cell` in `index.css`. */
const placeAt = (result: number, column: number) =>
  ({ "--result": result, "--column": column }) as React.CSSProperties;

/** The compared results next to each other: their scores, and every metric behind them. */
export const ResultsTable = ({
  reports,
  selectedReports,
  selectedIteration,
  onSelectIteration,
}: {
  /** The whole results. */
  reports: Report[];
  /** What to show of them: the same ones, or a single iteration of each. */
  selectedReports: Report[];
  selectedIteration: number | undefined;
  onSelectIteration: (index: number) => void;
}) => {
  const [openColumnId, setOpenColumnId] = useState<string>();
  const toggleColumn = (id: string) => setOpenColumnId(id === openColumnId ? undefined : id);
  const metrics = getShownMetrics(reports);
  const openMetricIndex = metrics.findIndex(({ id }) => id === openColumnId);
  const openMetric = openMetricIndex >= 0 ? metrics[openMetricIndex] : undefined;
  const refreshRate = Math.max(...reports.map((report) => report.getRefreshRate()));
  const scoreExplanation = describeScore(reports);

  // Failed, or not measured yet: there are no figures, so there is nothing to compare
  const reportsWithFigures = selectedReports.filter(hasFigures);
  const baselineReport = reportsWithFigures.length > 1 ? reportsWithFigures[0] : undefined;
  const showDevice = !haveSameDevice(reports);
  const hasSeveralIterations = reports.some((report) => report.getIterationCount() > 1);

  return (
    <section
      aria-label="Results"
      className="@container/results min-w-0 px-4 py-5 sm:px-5.5 bg-card border border-line rounded-xl"
    >
      <div className="overflow-x-auto">
        <div
          className="results-table"
          style={
            {
              "--result-count": reports.length,
              "--metric-count": metrics.length,
            } as React.CSSProperties
          }
        >
          <div role="table" aria-label="Results">
            <div role="row">
              <div
                role="columnheader"
                className="results-cell results-cell-head results-cell-corner text-dim"
                style={placeAt(1, 1)}
              >
                Result
              </div>
              <div
                role="columnheader"
                className="results-cell results-cell-head text-dim"
                style={placeAt(1, 2)}
              >
                {scoreExplanation ? (
                  <MetricLabel
                    label="Score"
                    isOpen={openColumnId === SCORE_ID}
                    onToggle={() => toggleColumn(SCORE_ID)}
                  />
                ) : (
                  "Score"
                )}
              </div>
              {metrics.map(({ id, label, hint }, i) => (
                <div
                  key={id}
                  role="columnheader"
                  className="results-cell results-cell-head text-dim"
                  style={placeAt(1, i + 3)}
                >
                  <MetricLabel
                    label={label}
                    hint={hint}
                    isOpen={id === openColumnId}
                    onToggle={() => toggleColumn(id)}
                  />
                </div>
              ))}
            </div>

            {reports.map((report, r) => {
              const color = getSeriesColor(r);
              const selectedReport = selectedReports[r];
              const deviceLine = showDevice ? describeDevice(report.getSpecs()) : undefined;

              return (
                <div role="row" key={r}>
                  <div
                    role="rowheader"
                    className="results-cell results-cell-result"
                    style={placeAt(r + 2, 1)}
                  >
                    <div className="flex items-baseline gap-2.5">
                      <ResultMark color={color} />
                      <div className="min-w-0">
                        <div data-testid="result-name" className="font-semibold wrap-anywhere">
                          <BreakableText>{report.name}</BreakableText>
                        </div>
                        <div className="text-dim text-[13px]">
                          {baselineReport && selectedReport === baselineReport ? (
                            <div>baseline</div>
                          ) : null}
                          {deviceLine ? (
                            <div data-testid="device-specs">{keepUnits(deviceLine)}</div>
                          ) : null}
                          <ShortIterationsNote report={report} />
                        </div>
                      </div>
                    </div>
                  </div>
                  <div role="cell" className="results-cell" style={placeAt(r + 2, 2)}>
                    <ScoreCell report={selectedReport} color={color} />
                  </div>
                  {metrics.map((metric, i) => (
                    <div
                      key={metric.id}
                      role="cell"
                      className="results-cell"
                      style={placeAt(r + 2, i + 3)}
                    >
                      <MetricFigure
                        metric={metric}
                        report={report}
                        selectedReport={selectedReport}
                        baselineReport={baselineReport}
                        reports={reports}
                        color={color}
                        selectedIteration={selectedIteration}
                        onSelectIteration={onSelectIteration}
                      />
                    </div>
                  ))}
                </div>
              );
            })}
          </div>

          {openColumnId === SCORE_ID ? (
            <MetricDetails title="Score" explanation={scoreExplanation} column={2} />
          ) : null}
          {openMetric ? (
            <MetricDetails
              title={openMetric.label}
              explanation={openMetric.explanation(refreshRate)}
              column={openMetricIndex + 3}
            >
              <IterationStats metric={openMetric} reports={reports} />
            </MetricDetails>
          ) : null}
        </div>
      </div>

      {hasSeveralIterations || baselineReport ? (
        <p className="mt-1 pt-3.5 border-t border-line text-dim text-[13px]">
          {hasSeveralIterations ? "Each dot is one iteration, the line is their average. " : null}
          {baselineReport
            ? "“Similar” is a change of less than 2%. “Unclear” is one that could be chance: the iterations vary too much, or are too few, to tell."
            : null}
        </p>
      ) : null}
    </section>
  );
};
