import React, { useState } from "react";
import { Report } from "@lantern/reporter";
import { ResultMark } from "../../components/ResultMark";
import { getSeriesColor } from "../../theme/colors";
import { describeDevice, haveSameDevice } from "../describeRun";
import { DotStrip } from "./DotStrip";
import { formatChange } from "./formatChange";
import { ColumnDetails } from "./ColumnDetails";
import { describeScore } from "./describeScore";
import { IterationStats } from "./IterationStats";
import { formatMetric, formatMetricNumber, getShownMetrics, MetricDefinition } from "./metrics";
import { ScoreCell } from "./ScoreCell";
import { ShortIterationsNote } from "./ShortIterationsNote";

const DETAILS_ID = "column-details";
/** Next to the ids of the metrics. */
const SCORE_ID = "score";

const VERDICT_CLASS_NAMES = {
  better: "text-better",
  worse: "text-worse",
  similar: "text-dim",
  unclear: "text-dim",
};

/** The place of a cell, see `.results-cell` in `index.css`. */
const placeAt = (result: number, column: number) =>
  ({ "--result": result, "--column": column }) as React.CSSProperties;

/** The lowest and the highest value of all the iterations: the dots of a metric share a scale. */
const getDomain = (reports: Report[], { id }: MetricDefinition): [number, number] => {
  const values = reports.flatMap(
    (report) => report.getMetric(id)?.iterations.map(({ value }) => value) ?? []
  );

  return [Math.min(...values), Math.max(...values)];
};

/** The name of a column, that opens what there is to know about it. */
const ColumnButton = ({
  label,
  isOpen,
  onToggle,
}: {
  label: string;
  isOpen: boolean;
  onToggle: () => void;
}) => (
  <button
    type="button"
    aria-expanded={isOpen}
    aria-controls={isOpen ? DETAILS_ID : undefined}
    onClick={onToggle}
    className="text-left underline decoration-dotted decoration-dim/60 underline-offset-4 hover:text-ink aria-expanded:text-ink"
  >
    {label}
  </button>
);

const MetricCell = ({
  metric,
  report,
  selectedReport,
  baselineReport,
  children,
}: {
  metric: MetricDefinition;
  report: Report;
  selectedReport: Report;
  baselineReport?: Report;
  children: React.ReactNode;
}) => {
  const value =
    report.status === "FAILURE" ? undefined : selectedReport.getMetric(metric.id)?.average;
  if (value === undefined) return <span className="text-dim">–</span>;

  const change =
    baselineReport && baselineReport !== selectedReport
      ? selectedReport.compareWith(baselineReport, metric.id)
      : undefined;

  return (
    <>
      <div className="results-value">
        <span className="text-[1.1875rem] font-semibold tabular-nums tracking-tight whitespace-nowrap">
          {formatMetricNumber(metric, value)}
          {metric.unit ? (
            <small className="ml-0.5 text-[13px] font-normal tracking-normal text-dim">
              {metric.unit}
            </small>
          ) : null}
        </span>
        {change ? (
          <span className={`text-[13px] whitespace-nowrap ${VERDICT_CLASS_NAMES[change.verdict]}`}>
            {formatChange(change)}
          </span>
        ) : null}
      </div>
      {children}
    </>
  );
};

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
  const reportsWithFigures = selectedReports.filter(
    (report) => report.status !== "FAILURE" && report.hasMeasures()
  );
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
                  <ColumnButton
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
                  <ColumnButton
                    label={label}
                    isOpen={id === openColumnId}
                    onToggle={() => toggleColumn(id)}
                  />
                  {hint ? <div className="text-xs">{hint}</div> : null}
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
                          {report.name}
                        </div>
                        <div className="text-dim text-[13px]">
                          {baselineReport && selectedReport === baselineReport ? (
                            <div>baseline</div>
                          ) : null}
                          {deviceLine ? <div data-testid="device-specs">{deviceLine}</div> : null}
                          <ShortIterationsNote report={report} />
                        </div>
                      </div>
                    </div>
                  </div>
                  <div role="cell" className="results-cell" style={placeAt(r + 2, 2)}>
                    <ScoreCell report={selectedReport} color={color} />
                  </div>
                  {metrics.map((metric, i) => {
                    const values = report.getMetric(metric.id);

                    return (
                      <div
                        key={metric.id}
                        role="cell"
                        className="results-cell"
                        style={placeAt(r + 2, i + 3)}
                      >
                        <MetricCell
                          metric={metric}
                          report={report}
                          selectedReport={selectedReport}
                          baselineReport={baselineReport}
                        >
                          {values && values.iterations.length > 1 ? (
                            <DotStrip
                              metric={values}
                              domain={getDomain(reports, metric)}
                              color={color}
                              selectedIteration={selectedIteration}
                              onSelectIteration={onSelectIteration}
                              format={(value) => formatMetric(metric, value)}
                            />
                          ) : null}
                        </MetricCell>
                      </div>
                    );
                  })}
                </div>
              );
            })}
          </div>

          {openColumnId === SCORE_ID ? (
            <ColumnDetails
              id={DETAILS_ID}
              column={2}
              title="Score"
              explanation={scoreExplanation}
            />
          ) : null}
          {openMetric ? (
            <ColumnDetails
              id={DETAILS_ID}
              column={openMetricIndex + 3}
              title={openMetric.label}
              explanation={openMetric.explanation(refreshRate)}
            >
              <IterationStats metric={openMetric} reports={reports} />
            </ColumnDetails>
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
