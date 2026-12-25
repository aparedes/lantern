import { Report, roundToDecimal } from "@lantern/reporter";
import { keepUnits } from "../../components/keepUnits";
import { describeLostPoints, getLostPoints } from "../describeLostPoints";

const SCORE_TYPE_EXPLANATIONS = {
  custom: "Given by the test's own getScore, for the whole run",
  standard: "Lantern's own score: the custom one covers the whole run, not a single iteration",
};

/** The score as a share of 100 points, followed by the ones each cause took away. */
const ScoreBar = ({ report, color }: { report: Report; color: string }) => (
  <div aria-hidden="true" className="flex gap-0.5 h-2 rounded overflow-hidden bg-line">
    <span style={{ width: `${report.score}%`, backgroundColor: color }} />
    {getLostPoints(report).map(({ part, points }, i) => (
      <span
        key={part}
        className="min-w-0.5"
        style={{ flexGrow: points, flexBasis: 0, backgroundColor: `var(--lost-${i + 1})` }}
      />
    ))}
  </div>
);

export const ScoreCell = ({ report, color }: { report: Report; color: string }) => {
  if (report.status === "FAILURE") {
    return (
      <>
        <div className="mb-2 text-2xl font-semibold text-worse">Failed</div>
        <p className="text-dim text-sm">
          The maximum number of retries has been exceeded for this test.
        </p>
      </>
    );
  }

  if (!report.hasMeasures()) return <span className="text-dim">–</span>;

  const scoreType = report.getScoreType();

  return (
    <div className="results-score">
      <div>
        <div
          data-testid="score"
          className="text-[2.875rem] leading-none font-bold tracking-[-0.035em] tabular-nums"
        >
          {roundToDecimal(report.score, 0)}
        </div>
        {scoreType ? (
          <div
            data-testid="score-type"
            title={SCORE_TYPE_EXPLANATIONS[scoreType]}
            className="mt-1 text-dim text-sm"
          >
            {scoreType}
          </div>
        ) : null}
      </div>
      <div className="flex-1 min-w-0 flex flex-col gap-2">
        <ScoreBar report={report} color={color} />
        <p data-testid="lost-points" className="text-dim text-[13px] leading-snug">
          {keepUnits(describeLostPoints(report))}
        </p>
      </div>
    </div>
  );
};
