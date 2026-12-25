import { AveragedTestCaseResult, TestCaseIterationResult } from "@lantern/types";
import { roundToDecimal, roundToSum } from "../utils/round";
import { average, averageEachIteration, getAveragedIterations } from "./averageIterations";
import { getAverageCpuUsage } from "./cpu";
import { getAverageFPSUsage } from "./fps";
import { canComputeHighCpuUsage, getThreadLockedRatio } from "./highCpu";

/**
 * Linear fit of the points (50, 100), (200, 50), (300, 15) — the original link
 * (https://www.mathcelebrity.com/3ptquad.php?p1=50%2C100&p2=200%2C50&p3=300%2C15&pl=Calculate+Equation)
 * asked for a quadratic, but the coefficients kept here describe a straight line.
 * Clamped to [0, 100].
 */
const calculateCpuScore = (x: number) => Math.min(Math.max(0, -0.31666666666667 * x + 116), 100);

const clampToPercentage = (value: number) => Math.min(Math.max(0, value), 100);

/**
 * Share of the run (in [0, 1]) during which at least one thread was locking its CPU: the
 * per-iteration fraction of "locked" polls, averaged over the iterations.
 */
const getTimePercentageThreadlocked = (iterations: TestCaseIterationResult[]) => {
  const ratios = iterations.map((iteration) => getThreadLockedRatio(iteration.measures));

  return Math.min(Math.max(0, average(ratios) ?? 0), 1);
};

/** What each part of the score took off the 100 points, rounded so as to add up. */
export interface LostPoints {
  cpu: number;
  /** Undefined without any FPS sample: the score does without them. */
  fps?: number;
  /** Undefined when the threads are not told apart: there is no knowing whether one was locked. */
  lockedThreads?: number;
}

export const getScoreDetails = (
  result: AveragedTestCaseResult
): { score: number; lostPoints?: LostPoints } => {
  if (result.average.measures.length === 0) return { score: 0 };

  const averagedIterations = getAveragedIterations(result.iterations);
  // The averaged run stands in for the iterations when the result does not carry them
  const iterations = averagedIterations.length > 0 ? averagedIterations : [result.average];
  const iterationAverages = averageEachIteration(iterations);
  const averageUIFPS = getAverageFPSUsage(iterationAverages);
  const averageCPUUsage = getAverageCpuUsage(iterationAverages);

  const hasFps = averageUIFPS !== undefined;
  const hasThreads = canComputeHighCpuUsage(result);

  const cpuScore = calculateCpuScore(averageCPUUsage);
  const fpsScore = hasFps
    ? clampToPercentage((averageUIFPS * 100) / (result?.specs?.refreshRate ?? 60))
    : undefined;
  const averageScore = average([cpuScore, fpsScore]) ?? 0;
  const timePercentageThreadlocked = hasThreads ? getTimePercentageThreadlocked(iterations) : 0;

  const score = roundToDecimal(
    clampToPercentage(averageScore * (1 - timePercentageThreadlocked)),
    0
  );

  // The locked time takes its share of what the CPU usage and the FPS left
  const averagedCount = hasFps ? 2 : 1;
  const [cpu, fps, lockedThreads] = roundToSum(
    [
      (100 - cpuScore) / averagedCount,
      (100 - (fpsScore ?? 100)) / averagedCount,
      averageScore * timePercentageThreadlocked,
    ],
    100 - score
  );

  return {
    score,
    lostPoints: {
      cpu,
      ...(hasFps ? { fps } : {}),
      ...(hasThreads ? { lockedThreads } : {}),
    },
  };
};

export const getScore = (result: AveragedTestCaseResult) => getScoreDetails(result).score;
