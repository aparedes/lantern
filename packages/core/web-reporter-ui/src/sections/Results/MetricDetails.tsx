import React, { useEffect, useRef } from "react";
import { DETAILS_ID } from "./MetricLabel";

/** What a metric, or the score, means. */
export const MetricDetails = ({
  title,
  explanation,
  column,
  children,
}: {
  title: string;
  explanation: React.ReactNode;
  /** Where it is in the table, for the one of several results. */
  column?: number;
  /** The figures that go with the explanation. */
  children?: React.ReactNode;
}) => {
  const ref = useRef<HTMLDivElement>(null);

  // They open below the results, which can be out of sight
  useEffect(() => {
    ref.current?.scrollIntoView({ block: "nearest" });
  }, [title]);

  return (
    <div
      ref={ref}
      id={DETAILS_ID}
      role="region"
      aria-label={title}
      className="results-details grid gap-x-10 gap-y-4 lg:grid-cols-2 py-4 border-t border-line"
      style={{ "--column": column } as React.CSSProperties}
    >
      <div className="max-w-[68ch] text-sm">
        <h3 className="mb-1 font-semibold">{title}</h3>
        <p className="text-dim">{explanation}</p>
      </div>
      {children}
    </div>
  );
};
