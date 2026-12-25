import { MetricChange, roundToDecimal } from "@lantern/reporter";

export const formatPercentage = (ratio: number) => `${roundToDecimal(Math.abs(ratio) * 100, 0)}%`;

/** What became of a metric since the baseline, e.g. "−47% better" or "similar". */
export const formatChange = ({ verdict, ratio }: MetricChange) =>
  ratio === undefined || verdict === "similar"
    ? verdict
    : `${ratio < 0 ? "−" : "+"}${formatPercentage(ratio)} ${verdict}`;
