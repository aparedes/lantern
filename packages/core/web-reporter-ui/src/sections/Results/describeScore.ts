import { Report } from "@lantern/reporter";

/** How the scores of the reports are made. */
export const describeScore = (reports: Report[]) => {
  // Undefined for a custom score, see `getLostPoints`
  const lostPoints = reports.flatMap((report) => report.getLostPoints() ?? []);
  const hasFps = lostPoints.some(({ fps }) => fps !== undefined);
  const hasThreads = lostPoints.some(({ lockedThreads }) => lockedThreads !== undefined);

  const start = hasFps
    ? "Out of 100. Half of it is for the CPU usage: full marks up to 50% CPU, none above 366%. The other half is for the frame rate, compared with what the screen can display."
    : "Out of 100, for the CPU usage: full marks up to 50% CPU, none above 366%.";

  return [
    lostPoints.length > 0 ? start : undefined,
    hasThreads
      ? "A thread that is locked above 90% CPU then takes its share of the time off the total: an app with one locked half of the time loses half of its score."
      : undefined,
    reports.some((report) => report.getScoreType() === "custom")
      ? "A custom score comes from the test's own getScore instead, and stands for the whole run."
      : undefined,
  ]
    .filter(Boolean)
    .join(" ");
};
