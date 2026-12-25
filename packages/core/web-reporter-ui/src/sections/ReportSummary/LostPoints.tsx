import { Report, sanitizeProcessName } from "@lantern/reporter";

const MAX_THREAD_NAMES = 2;

const describeLockedThreads = (report: Report) => {
  const { averageHighCpuUsage } = report.getAveragedResult();
  const names = Object.keys(averageHighCpuUsage)
    .sort((a, b) => averageHighCpuUsage[b] - averageHighCpuUsage[a])
    .map(sanitizeProcessName);
  const others = names.length - MAX_THREAD_NAMES;

  return [
    names.length > 1 ? "locked threads" : "a locked thread",
    ` (${names.slice(0, MAX_THREAD_NAMES).join(", ")}${others > 0 ? ` and ${others} more` : ""})`,
  ].join("");
};

const describeLostPoints = (report: Report) => {
  if (report.getScoreType() === "custom") return "Given by the test's own getScore";

  const lostPoints = report.getLostPoints();
  if (!lostPoints) return null;

  const parts = [
    { points: lostPoints.lockedThreads ?? 0, reason: describeLockedThreads(report) },
    { points: lostPoints.fps ?? 0, reason: "the frame rate" },
    { points: lostPoints.cpu, reason: "CPU usage" },
  ]
    .filter(({ points }) => points > 0)
    .sort((a, b) => b.points - a.points);
  if (parts.length === 0) return "No points lost";

  const [first, ...others] = parts;

  return [
    `${first.points} point${first.points > 1 ? "s" : ""} lost to ${first.reason}`,
    ...others.map(({ points, reason }) => `${points} to ${reason}`),
  ].join(", ");
};

/** Why the score is not 100. Always as high as two lines: the rows of compared cards stay aligned. */
export const LostPoints = ({ report }: { report: Report }) => (
  <div
    className="min-h-10 text-neutral-400 text-sm text-center text-balance"
    data-testid="lost-points"
  >
    {report.hasMeasures() ? describeLostPoints(report) : null}
  </div>
);
