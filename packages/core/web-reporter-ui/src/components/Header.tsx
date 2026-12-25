import React, { FunctionComponent, useEffect, useRef } from "react";
import { LanternIcon } from "./icons/LanternIcon";
import { MoreVertIcon } from "./icons/SvgIcon";

export type MenuOption = {
  label: string;
  icon: React.JSX.Element;
  onClick: () => void;
};

type HeaderProps = {
  /** What was measured, in one line. */
  description: string;
  /** For a page that does not say where it comes from otherwise. */
  showBrand?: boolean;
  menuOptions: MenuOption[];
};

export const Header: FunctionComponent<HeaderProps> = ({ description, showBrand, menuOptions }) => (
  <div className="flex flex-row items-center justify-between gap-6 pl-8 pr-6 py-2">
    <div className="flex flex-row flex-wrap items-center gap-x-3 gap-y-1">
      {showBrand ? (
        <>
          <LanternIcon className="text-theme-color" />
          <span className="text-white font-bold">Lantern</span>
        </>
      ) : null}
      <span className="text-neutral-400 text-sm" data-testid="run-description">
        {description}
      </span>
    </div>
    <Menu options={menuOptions} />
  </div>
);

const Menu = ({ options }: { options: MenuOption[] }) => {
  const [open, setOpen] = React.useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  // A click anywhere else, or Escape, dismisses the menu — what a modal popover did for us before.
  useEffect(() => {
    if (!open) return;

    const onPointerDown = (event: MouseEvent) => {
      if (!containerRef.current?.contains(event.target as Node)) setOpen(false);
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);

    return () => {
      document.removeEventListener("mousedown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [open]);

  if (options.length === 0) {
    return null;
  }

  return (
    <div ref={containerRef} className="relative shrink-0">
      <button
        type="button"
        id="report-menu-button"
        aria-controls={open ? "report-menu" : undefined}
        aria-haspopup="true"
        aria-expanded={open ? "true" : undefined}
        aria-label="Report menu"
        onClick={() => setOpen((wasOpen) => !wasOpen)}
        className="block p-2 rounded-full text-neutral-300 hover:bg-white/10"
      >
        <MoreVertIcon />
      </button>
      {open ? (
        <ul
          id="report-menu"
          role="menu"
          aria-labelledby="report-menu-button"
          className="absolute right-0 top-0 z-50 min-w-48 py-2 rounded bg-white text-black shadow-lg"
        >
          {options.map((option: MenuOption) => (
            <li key={option.label} role="none">
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  option.onClick();
                  setOpen(false);
                }}
                className="flex items-center gap-3 w-full px-4 py-1.5 text-left hover:bg-black/5 focus-visible:-outline-offset-2 focus-visible:outline-black"
              >
                <span className="text-neutral-600">{option.icon}</span>
                <span>{option.label}</span>
              </button>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
};
