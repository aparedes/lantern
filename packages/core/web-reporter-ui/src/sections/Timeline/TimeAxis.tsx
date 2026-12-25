import { Cursor } from "./cursor";
import { formatTime, getTimeTicks } from "./scale";

const STEPS: { [key: string]: number } = {
  ArrowLeft: -1,
  ArrowDown: -1,
  ArrowRight: 1,
  ArrowUp: 1,
  PageDown: -10,
  PageUp: 10,
};

/** The time under the charts. It is a slider as well, for the keyboard and for fingers. */
export const TimeAxis = ({ cursor, duration }: { cursor: Cursor; duration: number }) => {
  const label = formatTime(cursor.time, duration);
  const toPosition = (time: number) => ({ left: `${(time / duration) * 100}%` });

  return (
    <div className="relative h-11 text-dim text-xs tabular-nums">
      <div aria-hidden="true">
        {getTimeTicks(duration).map((tick) => (
          <span
            key={tick.time}
            className="absolute bottom-0 -translate-x-1/2 whitespace-nowrap"
            style={toPosition(tick.time)}
          >
            {tick.label}
          </span>
        ))}
      </div>
      <input
        type="range"
        aria-label="Time"
        aria-valuetext={label}
        min={0}
        max={duration}
        step="any"
        value={cursor.time}
        onChange={(event) => cursor.moveTo(Number(event.target.value))}
        onKeyDown={(event) => {
          const step = STEPS[event.key];
          if (step === undefined) return;
          event.preventDefault();
          cursor.moveBy(step);
        }}
        className="peer absolute inset-0 w-full h-full m-0 opacity-0 cursor-ew-resize"
      />
      <span
        aria-hidden="true"
        className="absolute top-1 -translate-x-1/2 px-2 py-0.5 rounded-md bg-ink text-page font-semibold whitespace-nowrap pointer-events-none peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-accent"
        style={toPosition(cursor.time)}
      >
        {label}
      </span>
    </div>
  );
};
