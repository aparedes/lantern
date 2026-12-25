import { Report } from "@lantern/reporter";

const describeScore = (reports: Report[]) => {
  const lostPoints = reports.flatMap((report) => report.getLostPoints() ?? []);
  if (lostPoints.length === 0) return null;

  const start = lostPoints.some(({ fps }) => fps !== undefined)
    ? "The score averages CPU usage and frame rate"
    : "The score depends on CPU usage";
  const end = lostPoints.some(({ lockedThreads }) => lockedThreads !== undefined)
    ? ", then takes off the share of time a thread is locked above 90% CPU."
    : ".";

  return start + end;
};

/** What the cards of `reports` leave unexplained, said once for all of them. */
export const ReportNotes = ({ reports }: { reports: Report[] }) => {
  const scoreNote = describeScore(reports);

  return (
    <div className="flex flex-col gap-1 max-w-4xl mx-auto px-8 pt-6 text-neutral-400 text-sm text-center text-balance">
      {scoreNote ? <p>{scoreNote}</p> : null}
      {reports.length > 1 ? (
        <p>
          “Similar” is a change of less than 2%. “Unclear” is one that could be chance: the
          iterations vary too much, or are too few, to tell.
        </p>
      ) : null}
    </div>
  );
};
