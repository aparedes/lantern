import { Report, roundToDecimal } from "@lantern/reporter";
import { describeFindings } from "./describeFindings";
import { describeRun } from "./describeRun";
import { formatChange } from "./Results/formatChange";
import { formatMetric, getShownMetrics } from "./Results/metrics";

const escapeCell = (text: string) => text.replaceAll("|", "\\|");

/** The report in a few lines, to paste in a pull request. */
export const summarizeAsMarkdown = (reports: Report[]) => {
  const findings = describeFindings(reports);
  const baseline = reports.find((report) => report.status !== "FAILURE" && report.hasMeasures());

  const rows = [
    ["", ...reports.map(({ name }) => name)],
    [":---", ...reports.map(() => "---:")],
    [
      "Score",
      ...reports.map((report) => {
        if (report.status === "FAILURE") return "Failed";
        return report.hasMeasures() ? `${roundToDecimal(report.score, 0)}` : "–";
      }),
    ],
    ...getShownMetrics(reports).map((metric) => [
      metric.hint ? `${metric.label} (${metric.hint})` : metric.label,
      ...reports.map((report) => {
        const values = report.status === "FAILURE" ? undefined : report.getMetric(metric.id);
        if (!values) return "–";

        const change =
          baseline && report !== baseline ? report.compareWith(baseline, metric.id) : undefined;

        return `${formatMetric(metric, values.average)}${change ? ` (${formatChange(change)})` : ""}`;
      }),
    ]),
  ];

  return [
    ...(findings ? [`**${findings.headline}**`] : []),
    ...(findings && findings.details.length > 0 ? [findings.details.join(" ")] : []),
    rows.map((cells) => `| ${cells.map(escapeCell).join(" | ")} |`).join("\n"),
    describeRun(reports),
  ]
    .filter(Boolean)
    .join("\n\n");
};
