import React from "react";

const VARIANT_CLASS_NAMES = {
  primary: "bg-theme-color shadow-theme-color",
  secondary: "border border-neutral-500",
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
  const enabledClassName = variant === "primary" ? "shadow-glow text-black" : "text-white";
  const classNames = [
    `text-sm font-medium px-4 py-2 rounded-sm ${VARIANT_CLASS_NAMES[variant]}`,
    disabled ? "opacity-30" : enabledClassName,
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
