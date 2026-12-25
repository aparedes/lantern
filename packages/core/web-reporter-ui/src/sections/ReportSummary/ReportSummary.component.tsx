import { ReportSummaryCard } from "./ReportSummaryCard";
import { getSeriesColor } from "../../theme/colors";
import { FailedReportSummaryCard } from "./FailedReportSummaryCard";
import { Report } from "@lantern/reporter";
import { haveSameDevice } from "../describeRun";
import { ReportNotes } from "./ReportNotes";

export const ReportSummary = ({ reports }: { reports: Report[] }) => {
  // Failed, or not measured yet: the card shows no figures, so there is nothing to compare
  const reportsWithFigures = reports.filter(
    (report) => report.status !== "FAILURE" && report.hasMeasures()
  );
  const baselineReport = reportsWithFigures.length > 1 ? reportsWithFigures[0] : undefined;
  const showDevice = !haveSameDevice(reports);

  return (
    <>
      <div className="flex flex-row overflow-x-scroll px-12 gap-12 w-full hide-scrollbar">
        {reports.map((report, index) => {
          const autoCenterCardsClassName = [
            index === 0 ? "ml-auto" : "",
            index === reports.length - 1 ? "mr-auto" : "",
          ].join(" ");

          const color = getSeriesColor(index);

          return (
            <div key={report.name} className={autoCenterCardsClassName}>
              {report.status === "FAILURE" ? (
                <FailedReportSummaryCard report={report} color={color} />
              ) : (
                <ReportSummaryCard
                  report={report}
                  color={color}
                  showDevice={showDevice}
                  baselineReport={baselineReport}
                />
              )}
            </div>
          );
        })}
      </div>

      <ReportNotes reports={reportsWithFigures} />
    </>
  );
};
