import { FunctionComponent } from "react";
import { Report } from "@lantern/reporter";
import { ReportName } from "./ReportName";

type Props = {
  report: Report;
  color: string;
};

export const FailedReportSummaryCard: FunctionComponent<Props> = ({ report, color }) => {
  return (
    <div className="flex flex-col items-center py-6 px-10 bg-dark-charcoal border border-gray-800 rounded-lg w-[456px] shrink-0">
      <ReportName name={report.name} color={color} />

      <div className="h-8" />

      <div className="text-6xl">❌</div>

      <div className="h-8" />
      <div className="text-neutral-300 text-center">
        {"The maximum number of retries has been exceeded for this test."}
      </div>
    </div>
  );
};
