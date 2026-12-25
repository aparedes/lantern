import { Report } from "@lantern/reporter";
import { BreakableText } from "../components/BreakableText";
import { keepUnits } from "../components/keepUnits";
import { describeFindings } from "./describeFindings";

/** What to remember of the whole report, for whoever reads nothing else. */
export const Headline = ({ reports }: { reports: Report[] }) => {
  const { headline, details } = describeFindings(reports);
  const [{ name }] = reports;
  // Nothing else on the page names the only result there is, unless the headline does
  const isNameMissing = reports.length === 1 && !headline.includes(name);

  return (
    <div className="flex flex-col gap-2 py-3">
      {isNameMissing ? (
        <p data-testid="result-name" className="font-semibold wrap-anywhere">
          <BreakableText>{name}</BreakableText>
        </p>
      ) : null}
      <h1 className="max-w-[34em] text-[clamp(1.5rem,2.7vw,2.375rem)] leading-[1.15] font-bold tracking-[-0.022em] text-balance wrap-anywhere">
        {keepUnits(headline)}
      </h1>
      {details.length > 0 ? (
        <p className="max-w-[104ch] text-dim text-[17px] text-pretty">
          {keepUnits(details.join(" "))}
        </p>
      ) : null}
    </div>
  );
};
