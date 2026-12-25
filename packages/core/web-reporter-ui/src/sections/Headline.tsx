import { Report } from "@lantern/reporter";
import { describeFindings } from "./describeFindings";

/** What to remember of the whole report, for whoever reads nothing else. */
export const Headline = ({ reports }: { reports: Report[] }) => {
  const findings = describeFindings(reports);
  if (!findings) return null;

  return (
    <div className="flex flex-col gap-2 py-3">
      <h1 className="max-w-[34em] text-[clamp(1.5rem,2.7vw,2.375rem)] leading-[1.15] font-bold tracking-[-0.022em] text-balance wrap-anywhere">
        {findings.headline}
      </h1>
      {findings.details.length > 0 ? (
        <p className="max-w-[104ch] text-dim text-[17px] text-pretty">
          {findings.details.join(" ")}
        </p>
      ) : null}
    </div>
  );
};
