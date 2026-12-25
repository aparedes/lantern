import React from "react";

/** What a page without a report is about. */
export const Title = ({
  children,
  description,
}: {
  children: React.ReactNode;
  description?: React.ReactNode;
}) => (
  <div className="flex flex-col gap-2">
    <h1 className="text-[clamp(1.5rem,2.7vw,2.375rem)] leading-[1.15] font-bold tracking-[-0.022em] text-balance wrap-anywhere">
      {children}
    </h1>
    {description ? <p className="text-dim text-[17px] text-pretty">{description}</p> : null}
  </div>
);
