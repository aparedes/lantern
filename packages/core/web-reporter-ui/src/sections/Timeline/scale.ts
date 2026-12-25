/** A round step that cuts `range` into about `count` parts. */
const getRoundStep = (range: number, count: number) => {
  const step = range / count;
  const power = 10 ** Math.floor(Math.log10(step));
  const round = [1, 2, 2.5, 5, 10].find((factor) => factor * power >= step * 0.999) ?? 10;

  return round * power;
};

/** The round numbers just around the values, e.g. 360 to 480 for 372 to 463. */
export const getRoundDomain = (lowest: number, highest: number): [number, number] => {
  // Flat values still need some height around them
  const range = highest - lowest || Math.abs(highest) || 1;
  const step = getRoundStep(range, 5);
  // 3 × 0.2 is 0.6000000000000001
  const toValue = (stepCount: number) => Number((stepCount * step).toPrecision(12));
  const bottom = Math.floor(lowest / step);
  const top = Math.max(Math.ceil(highest / step), bottom + 1);

  return [toValue(bottom), toValue(top)];
};

const TIME_STEPS = [0.5, 1, 2, 5, 10, 20, 30, 60, 120, 300, 600, 1200, 1800, 3600];
const MAX_TICK_COUNT = 8;
/** From here on, minutes read better than seconds. */
const LONG_DURATION = 120_000;

/** "3.1 s", or "12:03" on a long timeline. */
export const formatTime = (time: number, duration: number) => {
  if (duration < LONG_DURATION) return `${(time / 1000).toFixed(1)} s`;

  const seconds = Math.round(time / 1000);

  return `${Math.floor(seconds / 60)}:${`${seconds % 60}`.padStart(2, "0")}`;
};

/** Where to write the time under the charts, in ms, for a timeline of `duration` ms. */
export const getTimeTicks = (duration: number): { time: number; label: string }[] => {
  const seconds = duration / 1000;
  const step =
    TIME_STEPS.find((candidate) => seconds / candidate <= MAX_TICK_COUNT) ??
    getRoundStep(seconds, MAX_TICK_COUNT);

  return Array.from({ length: Math.floor(seconds / step) + 1 }, (_, i) => {
    const time = i * step * 1000;

    return {
      time,
      label: duration < LONG_DURATION ? `${i * step} s` : formatTime(time, duration),
    };
  });
};
