import { describe, expect, it } from "bun:test";
import { render } from "@testing-library/react";
import { BreakableText } from "../src/components/BreakableText";

/** The parts of the text, between the places where it can break. */
const getParts = (text: string) => {
  const { container } = render(<BreakableText>{text}</BreakableText>);
  // What is copied from the page is still the text itself
  expect(container.textContent).toBe(text);

  return container.innerHTML.split("<wbr>");
};

describe("<BreakableText />", () => {
  it("can break after the dots of a bundle id, and in a path", () => {
    expect(getParts("com.example.shop.debug")).toEqual(["com.", "example.", "shop.", "debug"]);
    expect(getParts("reports/before_the_change")).toEqual([
      "reports/",
      "before_",
      "the_",
      "change",
    ]);
  });

  it("does not leave a short end on its own", () => {
    expect(getParts("1-before-memo.apk")).toEqual(["1-before-memo.apk"]);
    expect(getParts("com.example.shop.dev")).toEqual(["com.", "example.", "shop.dev"]);
  });

  it("leaves other texts and numbers alone", () => {
    expect(getParts("Before the change")).toEqual(["Before the change"]);
    expect(getParts("version 1.250000")).toEqual(["version 1.250000"]);
  });
});
