import React, {
  FunctionComponent,
  PropsWithChildren,
  useCallback,
  useEffect,
  useState,
} from "react";
import { ArrowDownIcon } from "./icons/ArrowDownIcon";

type Props = PropsWithChildren<{
  /** Goes in a button: only phrasing content (`span`, not `div`). */
  header: React.ReactNode;
  className?: string;
  /** Horizontal padding, of the header and of the children. */
  paddingClassName?: string;
  unmountOnExit?: boolean;
}>;

type COLLAPSE_STATE = "EXPANDING" | "COLLAPSING" | "COLLAPSED" | "EXPANDED";

const TRANSITION_DURATION = 300;

const useCollapsible = (unmountOnExit: boolean) => {
  const [collapseState, setCollapseState] = useState<COLLAPSE_STATE>("COLLAPSED");

  const toggleIsExpanded = useCallback(() => {
    if (collapseState === "COLLAPSED") {
      setCollapseState("EXPANDING");
    } else if (collapseState === "EXPANDED") {
      setCollapseState("COLLAPSING");
    }
  }, [collapseState]);

  useEffect(() => {
    // This runs in the browser: `NodeJS.Timeout` would be the wrong type here.
    let timeout: ReturnType<typeof setTimeout> | undefined;

    if (collapseState === "EXPANDING") {
      setCollapseState("EXPANDED");
    } else if (collapseState === "COLLAPSING") {
      timeout = setTimeout(() => setCollapseState("COLLAPSED"), TRANSITION_DURATION);
    }

    return () => {
      clearTimeout(timeout);
    };
  }, [collapseState]);

  return {
    isExpanded: collapseState === "EXPANDED",
    showChildren: unmountOnExit
      ? ["EXPANDING", "EXPANDED", "COLLAPSING"].includes(collapseState)
      : true,
    toggleIsExpanded,
  };
};

export const Collapsible: FunctionComponent<Props> = ({
  header,
  className,
  paddingClassName = "px-6",
  children,
  unmountOnExit = false,
}) => {
  const { isExpanded, showChildren, toggleIsExpanded } = useCollapsible(unmountOnExit);

  return (
    <div className={className}>
      <button
        type="button"
        aria-expanded={isExpanded}
        onClick={toggleIsExpanded}
        className={`flex flex-row w-full items-center py-4 rounded-lg text-left cursor-pointer focus-visible:-outline-offset-2 ${paddingClassName}`}
      >
        <span className="flex-1">{header}</span>
        <ArrowDownIcon
          className={`${isExpanded ? "rotate-180" : "rotate-0"} shrink-0 transition-transform ease-linear`}
        />
      </button>

      {/* A grid row can be animated from nothing to the height of its content, whatever it is */}
      <div
        className={`grid transition-[grid-template-rows] duration-300 ${
          isExpanded ? "grid-rows-[1fr]" : "grid-rows-[0fr]"
        }`}
        // Out of sight, so out of reach too: the children can hold links and checkboxes
        inert={!isExpanded}
      >
        <div className="overflow-hidden">
          {showChildren ? <div className={`pb-4 ${paddingClassName}`}>{children}</div> : null}
        </div>
      </div>
    </div>
  );
};
