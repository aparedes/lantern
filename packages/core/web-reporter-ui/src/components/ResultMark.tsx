/** The color of a result, next to its name or to one of its values. */
export const ResultMark = ({ color }: { color: string }) => (
  <span
    aria-hidden="true"
    className="inline-block shrink-0 size-2.5 rounded-[3px]"
    style={{ backgroundColor: color }}
  />
);
