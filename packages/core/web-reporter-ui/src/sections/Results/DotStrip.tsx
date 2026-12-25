import React, { useState } from "react";
import { MetricValues } from "@lantern/reporter";

/** Of the width, in %: the first and the last dot have to fit in. */
const MARGIN = 4;

const getPosition = (value: number, [lowest, highest]: [number, number]) =>
  highest === lowest ? 50 : MARGIN + ((value - lowest) / (highest - lowest)) * (100 - 2 * MARGIN);

/**
 * One dot per iteration and a line for their average: how far apart the iterations are, and which
 * ones stand out. A click on a dot shows that iteration.
 */
export const DotStrip = ({
  metric: { average, iterations },
  domain,
  color,
  selectedIteration,
  onSelectIteration,
  format,
}: {
  metric: MetricValues;
  /** The lowest and the highest value of all the compared results: their dots share a scale. */
  domain: [number, number];
  color: string;
  selectedIteration: number | undefined;
  onSelectIteration: (index: number) => void;
  format: (value: number) => string;
}) => {
  const [hoveredIteration, setHoveredIteration] = useState<number>();

  const findNearest = (event: React.MouseEvent<HTMLElement>) => {
    const { left, width } = event.currentTarget.getBoundingClientRect();
    const pointer = ((event.clientX - left) / width) * 100;
    const getDistance = (value: number) => Math.abs(getPosition(value, domain) - pointer);

    return iterations.reduce((nearest, iteration) =>
      getDistance(iteration.value) < getDistance(nearest.value) ? iteration : nearest
    ).index;
  };

  const hovered = iterations.find(({ index }) => index === hoveredIteration);

  return (
    // Hidden from assistive technology and out of the tab order: the iteration picker says and
    // does the same with real buttons
    <div
      aria-hidden="true"
      data-testid="dots"
      className="relative h-4 cursor-pointer"
      onPointerMove={(event) => setHoveredIteration(findNearest(event))}
      onPointerLeave={() => setHoveredIteration(undefined)}
      onClick={(event) => onSelectIteration(findNearest(event))}
    >
      <svg width="100%" height="100%" className="block overflow-visible">
        <line x1={`${MARGIN}%`} x2={`${100 - MARGIN}%`} y1="50%" y2="50%" className="stroke-line" />
        {iterations.map(({ index, value }) => {
          const isSelected = index === selectedIteration;
          const isFaded = selectedIteration !== undefined && !isSelected;

          return (
            <circle
              key={index}
              cx={`${getPosition(value, domain).toFixed(1)}%`}
              cy="50%"
              r={isSelected || index === hoveredIteration ? 4.5 : 3}
              fill={color}
              fillOpacity={isSelected || index === hoveredIteration ? 1 : isFaded ? 0.3 : 0.6}
            />
          );
        })}
        <line
          x1={`${getPosition(average, domain).toFixed(1)}%`}
          x2={`${getPosition(average, domain).toFixed(1)}%`}
          y1={2}
          y2={14}
          strokeWidth={2}
          className="stroke-ink"
        />
      </svg>
      {hovered ? (
        <span
          className="absolute bottom-full z-10 mb-0.5 px-1.5 py-0.5 rounded bg-ink text-page text-xs whitespace-nowrap pointer-events-none -translate-x-1/2"
          style={{ left: `${getPosition(hovered.value, domain).toFixed(1)}%` }}
        >
          {`Iteration ${hovered.index + 1}: ${format(hovered.value)}`}
        </span>
      ) : null}
    </div>
  );
};
