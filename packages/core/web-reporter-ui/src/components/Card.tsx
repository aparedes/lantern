import React from "react";

/** One of the blocks of the page. */
export const Card = ({
  title,
  caption,
  children,
  className = "",
}: {
  title: string;
  /** How to read it, in a few words. */
  caption?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
}) => (
  <section
    aria-label={title}
    className={`min-w-0 px-4 py-5 sm:px-5.5 bg-card border border-line rounded-xl ${className}`}
  >
    <div className="flex flex-wrap items-baseline gap-x-4 gap-y-1 mb-4">
      <h2 className="text-[17px] font-semibold">{title}</h2>
      {caption ? <p className="text-dim text-sm">{caption}</p> : null}
    </div>
    {children}
  </section>
);
