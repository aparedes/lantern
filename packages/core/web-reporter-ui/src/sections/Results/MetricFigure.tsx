import { Report } from "@lantern/reporter";
import { DotStrip } from "./DotStrip";
import { formatChange } from "./formatChange";
import { formatMetric, formatMetricNumber, MetricDefinition } from "./metrics";

const VERDICT_CLASS_NAMES = {
  better: "text-better",
  worse: "text-worse",
  similar: "text-dim",
  unclear: "text-dim",
};

/** The lowest and the highest value of all the iterations: the dots of a metric share a scale. */
const getDomain = (reports: Report[], { id }: MetricDefinition): [number, number] => {
  const values = reports.flatMap(
    (report) => report.getMetric(id)?.iterations.map(({ value }) => value) ?? []
  );

  return [Math.min(...values), Math.max(...values)];
};

/** A metric of a result: its value, what became of it, and how much the iterations vary. */
export const MetricFigure = ({
  metric,
  report,
  selectedReport,
  baselineReport,
  reports,
  color,
  selectedIteration,
  onSelectIteration,
}: {
  metric: MetricDefinition;
  report: Report;
  /** What to show of the result: all of it, or a single iteration. */
  selectedReport: Report;
  /** What to compare it with, if anything. */
  baselineReport?: Report;
  /** All the results. */
  reports: Report[];
  color: string;
  selectedIteration: number | undefined;
  onSelectIteration: (index: number) => void;
}) => {
  const value =
    report.status === "FAILURE" ? undefined : selectedReport.getMetric(metric.id)?.average;
  if (value === undefined) return <span className="text-dim">–</span>;

  const values = report.getMetric(metric.id);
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
      {values && values.iterations.length > 1 ? (
        <DotStrip
          metric={values}
          domain={getDomain(reports, metric)}
          color={color}
          selectedIteration={selectedIteration}
          onSelectIteration={onSelectIteration}
          format={(dotValue) => formatMetric(metric, dotValue)}
        />
      ) : null}
    </>
  );
};
