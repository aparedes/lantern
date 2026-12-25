import { useEffect, useState } from "react";
import { Report } from "@lantern/reporter";
import { TestCaseResult } from "@lantern/types";
import { LanternIcon } from "../components/icons/LanternIcon";
import { QuietButton } from "../components/QuietButton";
import { keepUnits } from "../components/keepUnits";
import { exportRawDataToZIP } from "../../utils/reportRawDataExport";
import { describeRun } from "./describeRun";
import { summarizeAsMarkdown } from "./summarizeAsMarkdown";

const COPY_LABELS = {
  idle: "Copy summary",
  copied: "Copied",
  failed: "Copying is blocked here",
};
/** For how long the button says what became of the click. */
const COPY_FEEDBACK_DURATION = 2000;

const CopySummaryButton = ({ reports }: { reports: Report[] }) => {
  const [state, setState] = useState<keyof typeof COPY_LABELS>("idle");

  useEffect(() => {
    if (state === "idle") return;
    const timeout = setTimeout(() => setState("idle"), COPY_FEEDBACK_DURATION);

    return () => clearTimeout(timeout);
  }, [state]);

  const copy = async () => {
    try {
      // Only there on a page the browser trusts: a local file, localhost or https
      await navigator.clipboard.writeText(summarizeAsMarkdown(reports));
      setState("copied");
    } catch {
      setState("failed");
    }
  };

  return (
    <QuietButton onClick={copy}>
      <span aria-live="polite">{COPY_LABELS[state]}</span>
    </QuietButton>
  );
};

export const TopBar = ({
  results,
  reports,
  showBrand,
}: {
  results: TestCaseResult[];
  reports: Report[];
  /** For a page that does not say where it comes from otherwise. */
  showBrand?: boolean;
}) => (
  <header className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
    <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
      {showBrand ? (
        <>
          <LanternIcon className="text-accent" />
          <span className="font-bold">Lantern</span>
        </>
      ) : null}
      <span className="text-dim" data-testid="run-description">
        {keepUnits(describeRun(reports))}
      </span>
    </div>
    <div className="flex flex-wrap gap-2.5">
      <CopySummaryButton reports={reports} />
      <QuietButton onClick={() => exportRawDataToZIP(results)}>Download data</QuietButton>
    </div>
  </header>
);
