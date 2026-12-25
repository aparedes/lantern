/** How many `--series-*` colors `index.css` defines. */
const SERIES_COLOR_COUNT = 8;

/**
 * One color per compared result (or per thread, for a single result), always handed out in this
 * order: the first result is blue in every report. The order matters, see `index.css`.
 */
export const seriesColors = Array.from(
  { length: SERIES_COLOR_COUNT },
  (_, i) => `var(--series-${i + 1})`
);

/** The color of the result at `index`. They start over once they are all taken. */
export const getSeriesColor = (index: number) => seriesColors[index % seriesColors.length];
