import React from "react";

/** For what is there when needed, but is not what the page is about. */
export const QuietButton = ({
  children,
  onClick,
  ...ariaProps
}: {
  children: React.ReactNode;
  onClick: () => void;
} & React.AriaAttributes) => (
  <button
    type="button"
    onClick={onClick}
    className="px-3 py-1.5 border border-line rounded-lg bg-card text-sm whitespace-nowrap hover:border-dim"
    {...ariaProps}
  >
    {children}
  </button>
);
