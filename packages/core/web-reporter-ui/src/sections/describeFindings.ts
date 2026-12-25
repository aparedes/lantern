import { Metric, MetricChange, Report, sanitizeProcessName } from "@lantern/reporter";
import { getLockedThreads, getLostPoints, ScorePart } from "./describeLostPoints";
import { haveSameDevice } from "./describeRun";
import { formatPercentage } from "./Results/formatChange";
import { formatMetric, METRICS } from "./Results/metrics";

/** What a report comes down to: the finding that matters most, then the others. */
export interface Findings {
  headline: string;
  details: string[];
}

const joinWords = (words: string[]) =>
  words.length > 1 ? `${words.slice(0, -1).join(", ")} and ${words.at(-1)}` : (words[0] ?? "");

const capitalize = (text: string) => `${text.charAt(0).toUpperCase()}${text.slice(1)}`;

const format = (report: Report, metricId: Metric) => {
  const metric = METRICS.find(({ id }) => id === metricId);
  const values = report.getMetric(metricId);

  return metric && values ? formatMetric(metric, values.average) : "–";
};

const nameThread = (name: string) => {
  const threadName = sanitizeProcessName(name);

  return /thread$/i.test(threadName) ? `the ${threadName}` : `the ${threadName} thread`;
};

/** The locked threads of all the reports together: by its name when it is the same one. */
const nameLockedThreads = (reports: Report[], several: string) => {
  const names = new Set(reports.flatMap(getLockedThreads));

  return names.size === 1 ? nameThread([...names][0]) : several;
};

/** The thread behind most of the locked time, when there are several. */
const describeMainThread = (report: Report) => {
  const { averageHighCpuUsage } = report.getAveragedResult();
  const [longest, ...others] = getLockedThreads(report);
  const isMost =
    others.length > 0 &&
    averageHighCpuUsage[longest] >
      others.reduce((total, name) => total + averageHighCpuUsage[name], 0);

  return isMost ? [`Mostly ${nameThread(longest)}.`] : [];
};

const describeAverages = (report: Report) => {
  const frameRate = report.getMetric("fps")
    ? `runs at ${format(report, "fps")} FPS on a ${report.getRefreshRate()} Hz screen and `
    : "";

  return `On average, the app ${frameRate}uses ${format(report, "cpu")} CPU.`;
};

const describeSingleReport = (report: Report): Findings => {
  if (report.getScoreType() === "custom") {
    return {
      headline: `${report.name} scores ${Math.round(report.score)}`,
      details: ["That score comes from the test's own getScore.", describeAverages(report)],
    };
  }

  const [mostExpensive] = getLostPoints(report);
  switch (mostExpensive?.part) {
    case "lockedThreads":
      return {
        headline: capitalize(
          `${nameLockedThreads([report], "threads")} ${
            getLockedThreads(report).length > 1 ? "are" : "is"
          } locked for ${format(report, "highCpu")}`
        ),
        details: [...describeMainThread(report), describeAverages(report)],
      };
    case "fps":
      return {
        headline: `The app runs at ${format(report, "fps")} FPS on a ${report.getRefreshRate()} Hz screen`,
        details: [`It uses ${format(report, "cpu")} CPU on average.`],
      };
    case "cpu":
      return {
        headline: `The app uses ${format(report, "cpu")} CPU on average`,
        details: report.getMetric("fps")
          ? [`It runs at ${format(report, "fps")} FPS on a ${report.getRefreshRate()} Hz screen.`]
          : [],
      };
    default:
      return { headline: "No points lost", details: [describeAverages(report)] };
  }
};

/** The metric that each part of the score depends on. */
const METRIC_BY_SCORE_PART = { lockedThreads: "highCpu", fps: "fps", cpu: "cpu" } as const;

/** What to call the metrics in a sentence, and which ones say about the same thing. */
const SUBJECTS: { subject: string; metricIds: Metric[] }[] = [
  { subject: "locked time", metricIds: ["highCpu"] },
  { subject: "CPU usage", metricIds: ["cpu"] },
  { subject: "the frame rate", metricIds: ["fps", "fpsMin"] },
  { subject: "memory", metricIds: ["ram", "ramPeak"] },
  { subject: "the test runtime", metricIds: ["runtime"] },
];

type Changes = Map<Metric, MetricChange>;

const isClear = (change: MetricChange | undefined) =>
  change?.verdict === "better" || change?.verdict === "worse";

/** The clear change that weighs the most in the score, or else the first one of the table. */
const findMainChange = (baseline: Report, report: Report, changes: Changes): Metric | undefined => {
  const getPoints = (of: Report, scorePart: ScorePart) =>
    getLostPoints(of).find(({ part }) => part === scorePart)?.points ?? 0;
  const [heaviest] = (["lockedThreads", "fps", "cpu"] as const)
    .map((part) => ({
      metricId: METRIC_BY_SCORE_PART[part],
      weight: Math.abs(getPoints(report, part) - getPoints(baseline, part)),
    }))
    .filter(({ metricId, weight }) => weight > 0 && isClear(changes.get(metricId)))
    .sort((a, b) => b.weight - a.weight);

  return heaviest?.metricId ?? METRICS.find(({ id }) => isClear(changes.get(id)))?.id;
};

const describeMainChange = (baseline: Report, report: Report, metricId: Metric): Findings => {
  const { name } = report;
  const [before, after] = [format(baseline, metricId), format(report, metricId)];
  const [valueBefore, valueAfter] = [baseline, report].map(
    (of) => of.getMetric(metricId)?.average ?? 0
  );
  const since = `${valueAfter < valueBefore ? "down" : "up"} from ${before}`;

  switch (metricId) {
    case "highCpu": {
      const threads = nameLockedThreads([baseline, report], "its threads");
      if (valueAfter === 0) {
        return {
          headline: `${name} no longer locks ${threads}`,
          details: [`${baseline.name} does for ${before}.`],
        };
      }

      return {
        headline: `${name} locks ${threads} for ${after}${valueBefore === 0 ? "" : `, ${since}`}`,
        details:
          valueBefore === 0
            ? [`${baseline.name} never does.`]
            : describeMainThread(valueAfter > valueBefore ? report : baseline),
      };
    }
    case "cpu":
      return { headline: `${name} uses ${after} CPU, ${since}`, details: [] };
    case "fps":
      return { headline: `${name} runs at ${after} FPS, ${since}`, details: [] };
    case "fpsMin":
      return { headline: `${name} never goes below ${after} FPS, ${since}`, details: [] };
    case "ram":
      return { headline: `${name} uses ${after} of memory, ${since}`, details: [] };
    case "ramPeak":
      return { headline: `${name} peaks at ${after} of memory, ${since}`, details: [] };
    case "runtime":
      return { headline: `${name} runs the test in ${after}, ${since}`, details: [] };
  }
};

/** "CPU usage is down 47% and the test runtime is up 11%.", for all but the main change. */
const describeOtherChanges = (changes: Changes, mainMetricId: Metric | undefined) => {
  const others = SUBJECTS.filter(
    ({ metricIds }) => !metricIds.some((metricId) => metricId === mainMetricId)
  );
  const clearChanges = others.flatMap(({ subject, metricIds }) => {
    const change = metricIds.map((id) => changes.get(id)).find(isClear);
    if (!change) return [];

    return [
      change.ratio === undefined
        ? `${subject} is ${change.verdict}`
        : `${subject} is ${change.ratio < 0 ? "down" : "up"} ${formatPercentage(change.ratio)}`,
    ];
  });
  const unchanged = others.filter(
    ({ metricIds }) =>
      metricIds.some((id) => changes.has(id)) && !metricIds.some((id) => isClear(changes.get(id)))
  );

  return [
    ...(clearChanges.length > 0 ? [`${capitalize(joinWords(clearChanges))}.`] : []),
    ...(mainMetricId !== undefined && unchanged.length > 0
      ? [`No clear change in ${joinWords(unchanged.map(({ subject }) => subject))}.`]
      : []),
  ];
};

const describeNoChange = (baseline: Report, report: Report, changes: Changes): Findings => {
  if ([baseline, report].some((of) => of.getIterationCount() < 2)) {
    return {
      headline: `Too few iterations to compare ${baseline.name} with ${report.name}`,
      details: ["A single one is not enough to tell a change from chance."],
    };
  }

  const isUnclear = [...changes.values()].some(({ verdict }) => verdict === "unclear");

  return {
    headline: `No clear difference between ${baseline.name} and ${report.name}`,
    details: [
      isUnclear
        ? "The iterations vary too much, or are too few, to tell a change from chance."
        : "Every metric changes by less than 2%.",
    ],
  };
};

const compareTwoReports = (baseline: Report, report: Report): Findings => {
  const changes: Changes = new Map(
    METRICS.flatMap(({ id }) => {
      const change = report.compareWith(baseline, id);
      return change ? [[id, change] as const] : [];
    })
  );
  const mainMetricId = findMainChange(baseline, report, changes);
  const main =
    mainMetricId === undefined
      ? describeNoChange(baseline, report, changes)
      : describeMainChange(baseline, report, mainMetricId);

  return {
    headline: main.headline,
    details: [...main.details, ...describeOtherChanges(changes, mainMetricId)],
  };
};

const rankReports = (reports: Report[]): Findings => {
  const [baseline] = reports;
  const getScore = (report: Report) => Math.round(report.score);
  const highest = Math.max(...reports.map(getScore));
  const best = reports.filter((report) => getScore(report) === highest);
  // Each test counts in its own way: the scores are not on the same scale
  const isComparable = new Set(reports.map((report) => report.getScoreType())).size === 1;

  if (!isComparable) {
    return {
      headline: `${reports.length} results compared with ${baseline.name}`,
      details: ["Some of the scores come from the test's own getScore, so they do not compare."],
    };
  }
  if (best.length === reports.length) {
    return { headline: `All ${reports.length} results score ${highest}`, details: [] };
  }

  return {
    headline: `${joinWords(best.map(({ name }) => name))} ${
      best.length > 1 ? "score" : "scores"
    } best, with ${highest}`,
    details: best.includes(baseline)
      ? ["It is the baseline: none of the others does better."]
      : [`The baseline, ${baseline.name}, scores ${getScore(baseline)}.`],
  };
};

/** The findings of the whole results, not of one of their iterations. */
export const describeFindings = (reports: Report[]): Findings | undefined => {
  const failed = reports.filter((report) => report.status === "FAILURE");
  const measured = reports.filter((report) => report.status !== "FAILURE" && report.hasMeasures());

  if (failed.length > 0) {
    return {
      headline: `${joinWords(failed.map(({ name }) => name))} failed`,
      details: ["The test was retried as many times as allowed, and never went through."],
    };
  }
  if (measured.length === 0) return undefined;
  if (measured.length === 1) return describeSingleReport(measured[0]);

  const findings =
    measured.length === 2 ? compareTwoReports(measured[0], measured[1]) : rankReports(measured);

  return haveSameDevice(measured)
    ? findings
    : {
        ...findings,
        details: [
          ...findings.details,
          "The results come from different devices, which can explain a part of it.",
        ],
      };
};
