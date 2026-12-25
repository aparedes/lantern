import React, { useEffect, useRef } from "react";

/** What a column of the table means. */
export const ColumnDetails = ({
  id,
  column,
  title,
  explanation,
  children,
}: {
  id: string;
  /** Where it is in the table. */
  column: number;
  title: string;
  explanation: React.ReactNode;
  /** The figures that go with the explanation. */
  children?: React.ReactNode;
}) => {
  const ref = useRef<HTMLDivElement>(null);

  // They open below the last result, which can be out of sight
  useEffect(() => {
    ref.current?.scrollIntoView({ block: "nearest" });
  }, [title]);

  return (
    <div
      ref={ref}
      id={id}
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
