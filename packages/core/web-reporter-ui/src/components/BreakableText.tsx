import { Fragment } from "react";

/** A short end stays with what comes before it: "memo.apk" rather than "memo." and "apk". */
const BREAK = /([._/])(?=[a-z].{4})/gi;

/**
 * Text with a bundle id or a file name in it. There is no space to break those at: where there is
 * no room for them they break after a dot, rather than in the middle of a word.
 */
export const BreakableText = ({ children }: { children: string }) =>
  children
    .replace(BREAK, "$1\n")
    .split("\n")
    .map((part, i) => (
      <Fragment key={i}>
        {i > 0 ? <wbr /> : null}
        {part}
      </Fragment>
    ));
