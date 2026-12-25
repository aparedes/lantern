/** The name of a result, next to a dot in the color of its lines in the charts. */
export const ReportName = ({
  name,
  color,
  isBaseline = false,
}: {
  name: string;
  color: string;
  /** Whether the other results are compared with this one. */
  isBaseline?: boolean;
}) => (
  <div className="flex flex-row items-center gap-2">
    {/* With the line clamp for some reason, we need min-w as well when the name is big */}
    <div
      className="rounded-full min-w-[12px] w-[12px] min-h-[12px]"
      style={{ backgroundColor: color }}
    />
    <div className="text-neutral-300 text-center line-clamp-1">{name}</div>
    {isBaseline ? <div className="text-neutral-400 text-sm">baseline</div> : null}
  </div>
);
