/** How many `--series-*` colors `index.css` defines. */
const SERIES_COLOR_COUNT = 8;

/**
 * The color of the compared result at `index`: always handed out in this order, so the first
 * result is blue in every report. They start over once they are all taken.
 */
export const getSeriesColor = (index: number) =>
  `var(--series-${(index % SERIES_COLOR_COUNT) + 1})`;
