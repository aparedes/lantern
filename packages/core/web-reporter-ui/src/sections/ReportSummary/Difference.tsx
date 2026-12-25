import { MetricChange, roundToDecimal } from "@lantern/reporter";

const VERDICT_CLASS_NAMES = {
  better: "text-better",
  worse: "text-worse",
  similar: "text-neutral-400",
  unclear: "text-neutral-400",
};

const formatRatio = (ratio: number) =>
  `${ratio < 0 ? "−" : "+"}${roundToDecimal(Math.abs(ratio) * 100, 0)}%`;

/** What became of a metric since the baseline: in words, the color only repeats them. */
export const Difference = ({ change }: { change?: MetricChange }) => {
  if (!change) return null;

  const { verdict, ratio } = change;

  return (
    <span
      className={`shrink-0 min-w-24 ml-2 text-right text-sm whitespace-nowrap ${VERDICT_CLASS_NAMES[verdict]}`}
    >
      {ratio === undefined || verdict === "similar" ? "" : `${formatRatio(ratio)} `}
      {verdict}
    </span>
  );
};
