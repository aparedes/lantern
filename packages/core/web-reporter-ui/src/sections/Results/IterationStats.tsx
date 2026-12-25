import { Report, sanitizeProcessName } from "@lantern/reporter";
import { BreakableText } from "../../components/BreakableText";
import { ResultMark } from "../../components/ResultMark";
import { getSeriesColor } from "../../theme/colors";
import { formatMetricNumber, MetricDefinition } from "./metrics";

/** The name goes above the figures where there is no room for it next to them. */
const ROW_CLASS_NAME =
  "grid grid-cols-3 gap-x-4 items-baseline py-1.5 @md/stats:grid-cols-[minmax(0,1fr)_7.5rem_8rem_4.5rem]";
const NAME_CLASS_NAME = "col-span-full @md/stats:col-span-1 font-normal text-left";
const FIGURE_CLASS_NAME = "font-normal text-left @md/stats:text-right";

/** How much a metric varies between the iterations of each result. Nothing for a single one. */
export const IterationStats = ({
  metric,
  reports,
}: {
  metric: MetricDefinition;
  reports: Report[];
}) => {
  // The stats of the locked time are in ms, unlike its average
  const inUnit = metric.id === "highCpu" ? { ...metric, scale: 1 / 1000 } : metric;
  const formatRange = ([from, to]: [number, number]) =>
    `${formatMetricNumber(inUnit, from)} to ${formatMetricNumber(inUnit, to)}`;

  const rows = reports.flatMap((report, i) => {
    const iterationCount = report.getIterationCount();
    const stats = iterationCount > 1 ? report.getStats()[metric.id] : undefined;
    if (!stats) return [];
    // There is nothing to tell the only result from
    const isAlone = reports.length === 1;
    const resultName = isAlone ? `${iterationCount} iterations` : report.name;

    const threads = Object.entries(
      metric.id === "highCpu" ? report.getStats().highCpu.threads : {}
    ).map(([name, threadStats]) => ({ name: sanitizeProcessName(name), stats: threadStats }));
    // A thread to itself has the values of the result
    const [onlyThread] = threads.length === 1 ? threads : [];

    return [
      {
        key: `${i}`,
        name: onlyThread ? `${resultName} (${onlyThread.name})` : resultName,
        color: isAlone ? undefined : getSeriesColor(i),
        isThread: false,
        stats,
      },
      ...(onlyThread ? [] : threads).map(({ name, stats: threadStats }) => ({
        key: `${i}-${name}`,
        name,
        color: undefined,
        isThread: true,
        stats: threadStats,
      })),
    ];
  });
  if (rows.length === 0) return null;

  return (
    <div className="@container/stats">
      {/* The roles are the ones of the elements, which lose them in a grid */}
      <table role="table" className="w-full text-sm tabular-nums">
        <thead role="rowgroup" className="text-dim">
          <tr role="row" className={ROW_CLASS_NAME}>
            <th role="columnheader" className={NAME_CLASS_NAME}>
              {`Between iterations${metric.unit ? `, in ${metric.unit}` : ""}`}
            </th>
            <th role="columnheader" className={FIGURE_CLASS_NAME}>
              Lowest to highest
            </th>
            <th role="columnheader" className={FIGURE_CLASS_NAME}>
              Standard deviation
            </th>
            <th role="columnheader" className={FIGURE_CLASS_NAME}>
              Variation
            </th>
          </tr>
        </thead>
        <tbody role="rowgroup">
          {rows.map(({ key, name, color, isThread, stats }) => (
            <tr key={key} role="row" className={ROW_CLASS_NAME}>
              <th
                scope="row"
                role="rowheader"
                className={`${NAME_CLASS_NAME} ${isThread ? "pl-4.5 text-dim" : ""}`}
              >
                <span className="flex items-baseline gap-2 wrap-anywhere">
                  {color ? <ResultMark color={color} /> : null}
                  <span>
                    <BreakableText>{name}</BreakableText>
                  </span>
                </span>
              </th>
              <td role="cell" className={FIGURE_CLASS_NAME}>
                {formatRange(stats.minMaxRange)}
              </td>
              <td role="cell" className={FIGURE_CLASS_NAME}>
                {formatRange(stats.deviationRange)}
              </td>
              <td role="cell" className={FIGURE_CLASS_NAME}>{`${stats.variationCoefficient}%`}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
};
