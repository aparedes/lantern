import React from "react";

const VARIANT_CLASS_NAMES = {
  primary: "bg-accent text-page",
  secondary: "border border-dim text-ink",
};

export const Button = ({
  children,
  onClick,
  disabled,
  className,
  icon,
  variant = "primary",
}: {
  children: React.ReactNode;
  onClick: (event: React.MouseEvent<HTMLElement>) => void;
  disabled?: boolean;
  className?: string;
  icon?: React.ReactNode;
  /** `secondary` stands back next to a primary button. */
  variant?: "primary" | "secondary";
}) => {
  const classNames = [
    `text-sm font-medium px-4 py-2 rounded-lg ${VARIANT_CLASS_NAMES[variant]}`,
    disabled ? "opacity-30" : "",
    className || "",
    icon ? "flex items-center" : "",
  ];

  return (
    <button onClick={onClick} disabled={disabled} className={`${classNames.join(" ")}`}>
      {icon && <span className="mr-1">{icon}</span>}
      {children}
    </button>
  );
};
