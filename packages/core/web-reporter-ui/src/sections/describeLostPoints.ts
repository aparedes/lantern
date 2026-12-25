import { Report, sanitizeProcessName } from "@lantern/reporter";

const MAX_THREAD_NAMES = 2;

/** The threads that were locked, the longest first. */
export const getLockedThreads = (report: Report) => {
  const { averageHighCpuUsage } = report.getAveragedResult();

  return Object.keys(averageHighCpuUsage).sort(
    (a, b) => averageHighCpuUsage[b] - averageHighCpuUsage[a]
  );
};

const describeLockedThreads = (report: Report) => {
  const names = getLockedThreads(report).map(sanitizeProcessName);
  const others = names.length - MAX_THREAD_NAMES;

  return [
    names.length > 1 ? "locked threads" : "a locked thread",
    ` (${names.slice(0, MAX_THREAD_NAMES).join(", ")}${others > 0 ? ` and ${others} more` : ""})`,
  ].join("");
};

export type ScorePart = "lockedThreads" | "fps" | "cpu";

/** What cost some points, the most expensive first. Empty for a score that is not ours. */
export const getLostPoints = (report: Report): { part: ScorePart; points: number }[] => {
  const { lockedThreads = 0, fps = 0, cpu = 0 } = report.getLostPoints() ?? {};

  return [
    { part: "lockedThreads" as const, points: lockedThreads },
    { part: "fps" as const, points: fps },
    { part: "cpu" as const, points: cpu },
  ]
    .filter(({ points }) => points > 0)
    .sort((a, b) => b.points - a.points);
};

/** Why the score is not 100, in a sentence. */
export const describeLostPoints = (report: Report) => {
  if (report.getScoreType() === "custom") return "Given by the test's own getScore";

  const reasons = {
    lockedThreads: () => describeLockedThreads(report),
    fps: () => "the frame rate",
    cpu: () => "CPU usage",
  };
  const [first, ...others] = getLostPoints(report);
  if (!first) return "No points lost";

  return [
    `${first.points} point${first.points > 1 ? "s" : ""} lost to ${reasons[first.part]()}`,
    ...others.map(({ part, points }) => `${points} to ${reasons[part]()}`),
  ].join(", ");
};
