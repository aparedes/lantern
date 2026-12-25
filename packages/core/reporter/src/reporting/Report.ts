import { TestCaseResult, AveragedTestCaseResult, TestCaseIterationResult } from "@lantern/types";
import { roundToDecimal } from "../utils/round";
import {
  average,
  averageEachIteration,
  averageTestCaseResult,
  getAveragedIterations,
  getReportedIterations,
} from "./averageIterations";
import { compareMetric, MetricChange } from "./comparison";
import { getScoreDetails, LostPoints } from "./getScore";
import { getAverageCpuUsagePerProcess, getCpuStats, getThreadsStats } from "./cpu";
import { getFpsStats, getLowestFpsStats } from "./fps";
import { getAverageTotalHighCPUUsage, getHighCpuStats } from "./highCpu";
import { IterationSummary, summarizeIteration } from "./iterationSummary";
import { getRamPeakStats, getRamStats } from "./ram";
import { getRuntimeStats } from "./runtime";
import { findShortIterations } from "./shortIterations";
import { definedValues } from "../utils/definedValues";

interface ReportMetrics {
  runtime: number;
  fps?: number;
  fpsMin?: number;
  cpu: number;
  totalHighCpuTime: number;
  ram?: number;
  ramPeak?: number;
  averageCpuUsagePerProcess: {
    cpuUsage: number;
    processName: string;
  }[];
}

export interface ReportStats {
  cpu: ReturnType<typeof getCpuStats>;
  fps: ReturnType<typeof getFpsStats>;
  fpsMin: ReturnType<typeof getLowestFpsStats>;
  highCpu: ReturnType<typeof getHighCpuStats>;
  ram: ReturnType<typeof getRamStats>;
  ramPeak: ReturnType<typeof getRamPeakStats>;
  runtime: ReturnType<typeof getRuntimeStats>;
  threads: ReturnType<typeof getThreadsStats>;
}

type ComparedMetric = Exclude<keyof ReportStats, "threads">;

/** Where to find each metric in the average of a result and in its iterations. */
const COMPARED_METRICS: {
  [metric in ComparedMetric]: {
    average: Exclude<keyof ReportMetrics, "averageCpuUsagePerProcess">;
    iteration: Exclude<keyof IterationSummary, "cpuUsagePerProcess" | "highCpuUsagePerProcess">;
    isHigherBetter?: boolean;
  };
} = {
  runtime: { average: "runtime", iteration: "time" },
  fps: { average: "fps", iteration: "fps", isHigherBetter: true },
  fpsMin: { average: "fpsMin", iteration: "fpsMin", isHigherBetter: true },
  cpu: { average: "cpu", iteration: "cpuUsage" },
  highCpu: { average: "totalHighCpuTime", iteration: "totalHighCpuUsage" },
  ram: { average: "ram", iteration: "ram" },
  ramPeak: { average: "ramPeak", iteration: "ramPeak" },
};

export class Report {
  /** The raw result, including failed iterations. */
  private result: TestCaseResult;
  /** The iterations the iteration selector goes through, see `getReportedIterations`. */
  private reportedIterations: TestCaseIterationResult[];
  /** Of the iterations the averages and the stats are computed over, see `getAveragedIterations`. */
  private iterationSummaries: IterationSummary[];
  private averagedResult: AveragedTestCaseResult;
  private averageMetrics: ReportMetrics;
  private cachedScoreDetails: ReturnType<typeof getScoreDetails> | undefined;
  private cachedStats: ReportStats | undefined;

  constructor(
    result: TestCaseResult,
    /** One iteration of a result rather than the whole of it, see `selectIteration`. */
    private isSingleIteration = false
  ) {
    this.result = result;
    this.reportedIterations = getReportedIterations(result.iterations);
    this.iterationSummaries = getAveragedIterations(result.iterations).map(summarizeIteration);
    this.averagedResult = averageTestCaseResult({
      ...result,
      iterations: this.reportedIterations,
    });
    this.averageMetrics = Report.getAverageMetrics(this.averagedResult, this.iterationSummaries);
  }

  private static getAverageMetrics(
    averagedResult: AveragedTestCaseResult,
    iterationSummaries: IterationSummary[]
  ): ReportMetrics {
    const averageTestRuntime = roundToDecimal(averagedResult.average.time, 0);
    const averageFPS = average(iterationSummaries.map((summary) => summary.fps));
    const averageCPU = average(iterationSummaries.map((summary) => summary.cpuUsage)) ?? 0;
    const averageTotalHighCPU = roundToDecimal(
      getAverageTotalHighCPUUsage(averagedResult.averageHighCpuUsage) / 1000,
      1
    );
    const averageRAM = average(iterationSummaries.map((summary) => summary.ram));
    const lowestFPS = average(iterationSummaries.map((summary) => summary.fpsMin));
    const peakRAM = average(iterationSummaries.map((summary) => summary.ramPeak));

    return {
      runtime: averageTestRuntime,
      fps: averageFPS !== undefined ? roundToDecimal(averageFPS, 1) : undefined,
      fpsMin: lowestFPS !== undefined ? roundToDecimal(lowestFPS, 1) : undefined,
      cpu: roundToDecimal(averageCPU, 1),
      totalHighCpuTime: averageTotalHighCPU,
      ram: averageRAM !== undefined ? roundToDecimal(averageRAM, 1) : undefined,
      ramPeak: peakRAM !== undefined ? roundToDecimal(peakRAM, 1) : undefined,
      averageCpuUsagePerProcess: getAverageCpuUsagePerProcess(
        averageEachIteration(averagedResult.iterations)
      ),
    };
  }

  public get name() {
    return this.result.name;
  }

  public get status() {
    return this.result.status;
  }

  /** Our own score, whether or not it is the one shown. */
  private getStandardScore() {
    this.cachedScoreDetails ??= getScoreDetails(this.averagedResult);
    return this.cachedScoreDetails;
  }

  public get score() {
    const customScore = this.isSingleIteration ? undefined : this.result.score;

    return customScore ?? this.getStandardScore().score;
  }

  /**
   * Where the points missing from `score` went. Undefined without any measure, and for a "custom"
   * score, see `getScoreType`: only the test knows how it came to that one.
   */
  public getLostPoints(): LostPoints | undefined {
    return this.getScoreType() === "custom" ? undefined : this.getStandardScore().lostPoints;
  }

  /**
   * Tells which score is shown when the test has a `getScore` of its own: that "custom" one covers
   * the whole run, so a single iteration gets our "standard" one. The two are not on the same
   * scale. Undefined for any other test: there is only our score then.
   */
  public getScoreType(): "custom" | "standard" | undefined {
    if (typeof this.result.score !== "number") return undefined;

    return this.isSingleIteration ? "standard" : "custom";
  }

  public getIterationCount() {
    return this.reportedIterations.length;
  }

  public hasMeasures() {
    return this.averagedResult.average.measures.length > 0;
  }

  public hasVideos() {
    return !!this.reportedIterations[0]?.videoInfos;
  }

  /** A report over the single reported iteration at `iterationIndex`, or over none if out of bounds. */
  public selectIteration(iterationIndex: number): Report {
    const isInBounds = iterationIndex >= 0 && iterationIndex < this.reportedIterations.length;

    return new Report(
      {
        ...this.result,
        iterations: isInBounds ? [this.reportedIterations[iterationIndex]] : [],
      },
      true
    );
  }

  /** Indexes, as for `selectIteration`, of the iterations much shorter than the others. */
  public getShortIterations() {
    return findShortIterations(this.reportedIterations);
  }

  public getAveragedResult() {
    return this.averagedResult;
  }

  public getAverageMetrics() {
    return this.averageMetrics;
  }

  public getStats(): ReportStats {
    this.cachedStats ??= {
      cpu: getCpuStats(this.iterationSummaries, this.averageMetrics.cpu),
      fps: getFpsStats(this.iterationSummaries, this.averageMetrics.fps),
      fpsMin: getLowestFpsStats(this.iterationSummaries, this.averageMetrics.fpsMin),
      highCpu: getHighCpuStats(this.iterationSummaries, this.averagedResult.averageHighCpuUsage),
      ram: getRamStats(this.iterationSummaries, this.averageMetrics.ram),
      ramPeak: getRamPeakStats(this.iterationSummaries, this.averageMetrics.ramPeak),
      runtime: getRuntimeStats(this.iterationSummaries, this.averageMetrics.runtime),
      threads: getThreadsStats(this.iterationSummaries),
    };
    return this.cachedStats;
  }

  /**
   * What became of `metric` since the baseline. Undefined when either report lacks the metric. The
   * averages compared are the rounded ones the report shows, the iterations tell chance apart.
   */
  public compareWith(baseline: Report, metric: ComparedMetric): MetricChange | undefined {
    const { average: averageKey, iteration, isHigherBetter } = COMPARED_METRICS[metric];
    const [before, after] = [baseline, this].map((report) => ({
      average: report.averageMetrics[averageKey],
      values: definedValues(report.iterationSummaries.map((summary) => summary[iteration])),
    }));
    if (before.average === undefined || after.average === undefined) return undefined;

    return compareMetric({
      baseline: { average: before.average, values: before.values },
      current: { average: after.average, values: after.values },
      isHigherBetter,
    });
  }

  /** The device the result was measured on, when the result file recorded it. */
  public getSpecs() {
    return this.result.specs;
  }

  public getRefreshRate() {
    return this.result.specs?.refreshRate ?? 60;
  }
}
