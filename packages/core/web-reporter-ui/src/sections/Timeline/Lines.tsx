import { TimelinePanel } from "./panels";

/** The coordinates of the drawing: it is stretched to the size of the chart. */
const WIDTH = 1000;
const HEIGHT = 100;

export interface LineData {
  color: string;
  points: { time: number; value: number | undefined }[];
  /** What all the iterations cover, for a line that sums up several. */
  range?: { time: number; lowest: number; highest: number }[];
}

type Point = [x: number, y: number];

const toPath = (points: Point[]) =>
  `M${points.map(([x, y]) => `${x.toFixed(1)} ${y.toFixed(2)}`).join("L")}`;

/** Several paths rather than one across a gap: nothing was measured there. */
const splitAtGaps = (points: LineData["points"]) => {
  const parts: { time: number; value: number }[][] = [[]];
  points.forEach(({ time, value }) => {
    if (value === undefined) parts.push([]);
    else parts[parts.length - 1].push({ time, value });
  });

  return parts.filter((part) => part.length > 0);
};

/** Everything in a chart that stays the same while the cursor moves. */
export const Lines = ({
  lines,
  limits,
  domain: [bottom, top],
  duration,
}: {
  lines: LineData[];
  duration: number;
} & Pick<TimelinePanel, "limits" | "domain">) => {
  const toPoint = (time: number, value: number): Point => [
    (time / duration) * WIDTH,
    getHeightShare(value, [bottom, top]) * HEIGHT,
  ];

  return (
    <svg
      viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
      preserveAspectRatio="none"
      aria-hidden="true"
      className="absolute inset-0 size-full overflow-visible"
    >
      {lines.map(({ color, range }, i) =>
        range && range.length > 0 ? (
          <path
            key={i}
            d={`${toPath([
              ...range.map(({ time, highest }) => toPoint(time, highest)),
              ...[...range].reverse().map(({ time, lowest }) => toPoint(time, lowest)),
            ])}Z`}
            fill={color}
            fillOpacity={0.16}
          />
        ) : null
      )}
      {limits.map(({ value }) => {
        const [, y] = toPoint(0, value);

        return (
          <line
            key={value}
            x1={0}
            x2={WIDTH}
            y1={y}
            y2={y}
            strokeDasharray="5 4"
            vectorEffect="non-scaling-stroke"
            className="stroke-dim"
          />
        );
      })}
      {lines.map(({ color, points }, i) => (
        <path
          key={i}
          d={splitAtGaps(points)
            .map((part) => {
              const path = part.map(({ time, value }) => toPoint(time, value));
              // A line to itself: its round ends make a dot of a measure without neighbors
              return toPath(path.length > 1 ? path : [path[0], path[0]]);
            })
            .join("")}
          fill="none"
          stroke={color}
          strokeWidth={2}
          strokeLinejoin="round"
          strokeLinecap="round"
          vectorEffect="non-scaling-stroke"
        />
      ))}
    </svg>
  );
};

/** How far down the chart a value is, from 0 at the top to 1. Never out of it. */
export const getHeightShare = (value: number, [bottom, top]: [number, number]) =>
  1 - (Math.min(Math.max(value, bottom), top) - bottom) / (top - bottom);
