import React from "react";

export type SvgIconProps = {
  /** Icon size in px; `"inherit"` follows the surrounding font size like MUI's `fontSize="inherit"`. */
  size?: number | "inherit";
  /** Accessible name; icons without one are decorative and hidden from assistive technology. */
  title?: string;
} & Omit<React.SVGProps<SVGSVGElement>, "width" | "height">;

/**
 * Renders a Material Design icon path (24x24 viewBox) with `currentColor`, which is all the UI
 * ever used from `@mui/icons-material` — pulling that package in cost the whole `@mui/material`
 * SvgIcon/emotion stack in the bundle. Path data is from Material Icons (Apache 2.0).
 */
export const SvgIcon = ({
  size = 24,
  title,
  path,
  ...svgProps
}: SvgIconProps & { path: string }) => (
  <svg
    width={size === "inherit" ? "1em" : size}
    height={size === "inherit" ? "1em" : size}
    viewBox="0 0 24 24"
    fill="currentColor"
    aria-hidden={title ? undefined : true}
    role={title ? "img" : undefined}
    {...svgProps}
  >
    {title ? <title>{title}</title> : null}
    <path d={path} />
  </svg>
);

const material = (path: string) => {
  const Icon = (props: SvgIconProps) => <SvgIcon path={path} {...props} />;
  return Icon;
};

export const PlayArrowIcon = material("M8 5v14l11-7z");
export const SearchIcon = material(
  "M15.5 14h-.79l-.28-.27C15.41 12.59 16 11.11 16 9.5 16 5.91 13.09 3 9.5 3S3 5.91 3 9.5 5.91 16 9.5 16c1.61 0 3.09-.59 4.23-1.57l.27.28v.79l5 4.99L20.49 19zm-6 0C7.01 14 5 11.99 5 9.5S7.01 5 9.5 5 14 7.01 14 9.5 11.99 14 9.5 14"
);
export const StopIcon = material("M6 6h12v12H6z");
