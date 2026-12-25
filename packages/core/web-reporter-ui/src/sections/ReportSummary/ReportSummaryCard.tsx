import { FunctionComponent } from "react";
import { Report, canComputeHighCpuUsage } from "@lantern/reporter";
import { describeDevice } from "../describeRun";
import { ReportSummaryCardInfoRow } from "./ReportSummaryCardInfoRow";
import { Score } from "../../components/Score";
import { Explanations } from "./Explanations";
import { Difference } from "./Difference";
import { LostPoints } from "./LostPoints";
import { ReportName } from "./ReportName";
import { ShortIterationsNote } from "./ShortIterationsNote";
import { SummaryStats } from "./SummaryStats";
import { ThreadStats } from "./ThreadStats";

const formatHighCpuTime = (seconds: number) => (seconds > 0 ? `${seconds} s` : "None ✅");

type Props = {
  report: Report;
  color: string;
  /** For results that do not all come from the same device: the header says it otherwise. */
  showDevice: boolean;
  /** What the report is compared with: itself for the baseline, undefined without a comparison. */
  baselineReport?: Report;
};

export const ReportSummaryCard: FunctionComponent<Props> = ({
  report,
  color,
  showDevice,
  baselineReport,
}) => {
  const displayPlaceholder = !report.hasMeasures();
  const metrics = report.getAverageMetrics();
  const isBaseline = report === baselineReport;
  const difference = (metric: Parameters<Report["compareWith"]>[1]) =>
    baselineReport && !isBaseline && !displayPlaceholder ? (
      <Difference change={report.compareWith(baselineReport, metric)} />
    ) : null;

  const shouldDisplayStats = report.getIterationCount() > 1;
  const reportStats = shouldDisplayStats ? report.getStats() : undefined;

  const averagedTestCaseResult = report.getAveragedResult();

  const deviceLine = showDevice ? describeDevice(report.getSpecs()) : undefined;

  return (
    <div className="flex flex-col items-center p-6 bg-dark-charcoal border border-gray-800 rounded-lg w-[500px] shrink-0">
      <ReportName name={report.name} color={color} isBaseline={isBaseline} />

      {deviceLine ? (
        <div className="text-neutral-400 text-sm mt-1" data-testid="device-specs">
          {deviceLine}
        </div>
      ) : null}

      {/* The note takes the gap above the score: the rows of compared cards stay aligned */}
      <div className="min-h-8">
        <ShortIterationsNote report={report} />
      </div>

      <Score report={report} />

      <div className="h-3" />
      <LostPoints report={report} />
      <div className="h-5" />

      <div className="flex flex-col gap-2 w-full">
        <ReportSummaryCardInfoRow
          title="Average Test Runtime"
          value={displayPlaceholder ? "-" : `${metrics.runtime} ms`}
          difference={difference("runtime")}
          explanation={<Explanations.AverageTestRuntimeExplanation />}
          statistics={
            reportStats ? <SummaryStats stats={reportStats.runtime} unit="ms" /> : undefined
          }
        />

        {metrics.fps !== undefined || displayPlaceholder ? (
          <ReportSummaryCardInfoRow
            title="Average FPS"
            value={displayPlaceholder ? "-" : `${metrics.fps} FPS`}
            difference={difference("fps")}
            explanation={
              <Explanations.AverageFPSExplanation refreshRate={report.getRefreshRate()} />
            }
            statistics={
              reportStats?.fps ? <SummaryStats stats={reportStats.fps} unit="FPS" /> : undefined
            }
          />
        ) : null}

        {metrics.fpsMin !== undefined ? (
          <ReportSummaryCardInfoRow
            title="Lowest FPS"
            value={`${metrics.fpsMin} FPS`}
            difference={difference("fpsMin")}
            explanation={<Explanations.LowestFPSExplanation />}
            statistics={
              reportStats?.fpsMin ? (
                <SummaryStats stats={reportStats.fpsMin} unit="FPS" />
              ) : undefined
            }
          />
        ) : null}

        <ReportSummaryCardInfoRow
          title="Average CPU usage"
          value={displayPlaceholder ? "-" : `${metrics.cpu} %`}
          difference={difference("cpu")}
          statistics={reportStats ? <SummaryStats stats={reportStats.cpu} unit="%" /> : undefined}
          explanation={<Explanations.AverageCPUUsageExplanation />}
        />

        {canComputeHighCpuUsage(averagedTestCaseResult) ? (
          <ReportSummaryCardInfoRow
            title="High CPU Usage"
            value={displayPlaceholder ? "-" : formatHighCpuTime(metrics.totalHighCpuTime)}
            difference={difference("highCpu")}
            explanation={
              <Explanations.HighCPUUsageExplanation
                refreshRate={report.getRefreshRate()}
                result={averagedTestCaseResult}
              />
            }
            statistics={
              reportStats ? (
                <>
                  <SummaryStats stats={reportStats.highCpu} unit="ms" />{" "}
                  <ThreadStats stats={reportStats.highCpu.threads} />
                </>
              ) : undefined
            }
          />
        ) : null}

        {metrics.ram !== undefined || displayPlaceholder ? (
          <ReportSummaryCardInfoRow
            title="Average RAM usage"
            value={displayPlaceholder ? "-" : `${metrics.ram} MB`}
            difference={difference("ram")}
            explanation={<Explanations.AverageRAMUsageExplanation />}
            statistics={
              reportStats?.ram ? <SummaryStats stats={reportStats.ram} unit="MB" /> : undefined
            }
          />
        ) : null}

        {metrics.ramPeak !== undefined ? (
          <ReportSummaryCardInfoRow
            title="Peak RAM usage"
            value={`${metrics.ramPeak} MB`}
            difference={difference("ramPeak")}
            explanation={<Explanations.PeakRAMUsageExplanation />}
            statistics={
              reportStats?.ramPeak ? (
                <SummaryStats stats={reportStats.ramPeak} unit="MB" />
              ) : undefined
            }
          />
        ) : null}
      </div>
    </div>
  );
};
