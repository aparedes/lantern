import { FunctionComponent, ReactNode, useMemo } from "react";
import { Collapsible } from "../../components/Collapsible";

type Props = {
  title: string;
  value: ReactNode;
  difference?: ReactNode;
  explanation?: ReactNode;
  statistics?: ReactNode;
};

export const ReportSummaryCardInfoRow: FunctionComponent<Props> = ({
  title,
  value,
  difference,
  explanation,
  statistics,
}) => {
  const collapsibleHeader = useMemo(
    () => (
      <span className="flex flex-row items-baseline mr-2">
        <span className="grow text-neutral-300">{title}</span>
        <span className="text-neutral-300 whitespace-pre">{value}</span>
        {difference}
      </span>
    ),
    [title, value, difference]
  );
  return (
    <div className="w-full border rounded-lg border-gray-800">
      <Collapsible header={collapsibleHeader}>
        <div className="text-neutral-400 text-sm">{explanation}</div>
        {!!statistics && (
          <>
            <div className="h-2" />
            <div className="text-neutral-400 text-sm">{statistics}</div>
          </>
        )}
      </Collapsible>
    </div>
  );
};
