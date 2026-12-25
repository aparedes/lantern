export const DETAILS_ID = "metric-details";

/** The name of a metric, or of the score, that opens what there is to know about it. */
export const MetricLabel = ({
  label,
  hint,
  isOpen,
  onToggle,
}: {
  label: string;
  hint?: string;
  isOpen: boolean;
  onToggle: () => void;
}) => (
  <>
    <button
      type="button"
      aria-expanded={isOpen}
      aria-controls={isOpen ? DETAILS_ID : undefined}
      onClick={onToggle}
      className="text-left underline decoration-dotted decoration-dim/60 underline-offset-4 hover:text-ink aria-expanded:text-ink"
    >
      {label}
    </button>
    {hint ? <div className="text-xs">{hint}</div> : null}
  </>
);
