export const roundToDecimal = (value: number, decimalCount = 1) => {
  const factor = Math.pow(10, decimalCount);
  return Math.round(value * factor) / factor;
};

/**
 * Rounds `parts` to whole numbers that add up to `total`, which is what they add up to once
 * rounded themselves. The parts that lose the most when rounded down are rounded up.
 */
export const roundToSum = (parts: number[], total: number) => {
  const rounded = parts.map(Math.floor);
  const missing = total - rounded.reduce((sum, part) => sum + part, 0);

  parts
    .map((part, index) => ({ index, rest: part - rounded[index] }))
    .sort((a, b) => b.rest - a.rest)
    .slice(0, missing)
    .forEach(({ index }) => rounded[index]++);

  return rounded;
};
