import { useEffect, useRef } from "react";
import { Report } from "@lantern/reporter";
import { BreakableText } from "../components/BreakableText";
import { ResultMark } from "../components/ResultMark";
import { getSeriesColor } from "../theme/colors";

const IterationPicker = ({
  iterationCount,
  selectedIteration,
  onSelectIteration,
}: {
  iterationCount: number;
  selectedIteration: number | undefined;
  onSelectIteration: (index: number | undefined) => void;
}) => {
  const optionsRef = useRef<HTMLDivElement>(null);

  // A phone has no room for all the options, and the rest of the page can pick an iteration too
  useEffect(() => {
    const options = optionsRef.current;
    const picked = options?.children[selectedIteration === undefined ? 0 : selectedIteration + 1];
    if (!options || !(picked instanceof HTMLElement)) return;
    options.scrollLeft = picked.offsetLeft - (options.clientWidth - picked.offsetWidth) / 2;
  }, [selectedIteration]);

  return (
    <fieldset className="flex items-center gap-3 min-w-0">
      <legend className="sr-only">Iteration</legend>
      <span aria-hidden="true" className="text-dim">
        Iteration
      </span>
      <div
        ref={optionsRef}
        className="relative flex border border-line rounded-lg bg-card overflow-x-auto hide-scrollbar"
      >
        {[undefined, ...Array.from({ length: iterationCount }, (_, i) => i)].map((index) => (
          <label key={index ?? "average"} className="relative not-first:border-l border-line">
            <input
              type="radio"
              name="iteration"
              checked={index === selectedIteration}
              onChange={() => onSelectIteration(index)}
              className="peer absolute inset-0 opacity-0 cursor-pointer"
            />
            <span className="block min-w-9 px-2.5 py-1 text-center tabular-nums peer-hover:bg-line peer-checked:bg-ink peer-checked:text-page peer-focus-visible:outline-2 peer-focus-visible:-outline-offset-2 peer-focus-visible:outline-accent">
              {index === undefined ? "Average" : index + 1}
            </span>
          </label>
        ))}
      </div>
    </fieldset>
  );
};

/** What the whole page shows: always in reach, and so is the color of each result. */
export const Toolbar = ({
  reports,
  ...pickerProps
}: {
  reports: Report[];
} & React.ComponentProps<typeof IterationPicker>) => {
  const hasSeveralResults = reports.length > 1;
  const hasSeveralIterations = pickerProps.iterationCount > 1;
  if (!hasSeveralResults && !hasSeveralIterations) return null;

  return (
    <div className="page-toolbar flex flex-wrap items-center justify-between gap-x-6 gap-y-2.5">
      <ul className="flex flex-wrap gap-x-5 gap-y-1">
        {hasSeveralResults
          ? reports.map(({ name }, i) => (
              <li key={i} className="flex items-baseline gap-2 wrap-anywhere">
                <ResultMark color={getSeriesColor(i)} />
                <span>
                  <BreakableText>{name}</BreakableText>
                </span>
              </li>
            ))
          : null}
      </ul>
      {hasSeveralIterations ? <IterationPicker {...pickerProps} /> : null}
    </div>
  );
};
