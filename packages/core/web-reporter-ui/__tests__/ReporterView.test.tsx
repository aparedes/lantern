import { describe, it, expect } from "bun:test";
import { act, render, fireEvent, screen, within } from "@testing-library/react";
import { IterationsReporterView } from "../ReporterView";
import { TestCaseResult } from "@lantern/types";
import { getText } from "../utils/testUtils";
import { buildIteration, buildResult } from "./utils/buildResult";

const before: TestCaseResult = require("../../../commands/report/src/example-reports/results1.json");
const after: TestCaseResult = require("../../../commands/report/src/example-reports/results2.json");
const withVideos: TestCaseResult[] = [
  require("../../../commands/report/src/example-reports/video/results_417dd25e-d901-4b1e-9d43-3b78305a48e2.json"),
  require("../../../commands/report/src/example-reports/video/results_c7d5d17d-42ed-4354-8b43-bb26e2d6feee.json"),
];

const getTexts = (testId: string) =>
  screen.queryAllByTestId(testId).map((element) => element.textContent);

/** What the table of the results says of a metric, one text per result. */
const getColumn = (label: string) => {
  const table = screen.getByRole("table", { name: "Results" });
  const [header, ...rows] = [...table.querySelectorAll("[role=row]")];
  const index = [...header.children].findIndex((cell) => cell.textContent?.startsWith(label));

  return rows.map((row) => row.children[index].textContent);
};

/** What a report about a single result says of a metric, next to its name. */
const getFigure = (label: string) =>
  screen.getByRole("button", { name: label }).closest("dl")?.querySelector("dd")?.textContent;

const pickIteration = (name: string) => fireEvent.click(screen.getByRole("radio", { name }));
const getPickedIteration = () =>
  screen
    .getAllByRole<HTMLInputElement>("radio")
    .find(({ checked }) => checked)
    ?.closest("label")?.textContent;

/** The lines of a chart, in the order of the results. The shades have no stroke. */
const getLines = (title: string) =>
  [
    ...within(screen.getByRole("group", { name: title }))
      .getByTestId("chart")
      .querySelectorAll("path[stroke]"),
  ].map((path) => ({ color: path.getAttribute("stroke"), path: path.getAttribute("d") ?? "" }));

/** The rows next to a chart: the value at the cursor, then the worst moment. */
const getValues = (title: string) =>
  within(screen.getByRole("group", { name: title }))
    .getAllByRole("row")
    .slice(1)
    .map((row) => [...row.querySelectorAll("td")].map((cell) => cell.textContent));

const getTimeSlider = () => screen.getByRole<HTMLInputElement>("slider", { name: "Time" });
const getCursorLabel = () => getTimeSlider().getAttribute("aria-valuetext");

/** Moves the pointer over an element, that takes `share` of its width from the left. */
const pointAt = (element: HTMLElement, share: number, type: "pointerMove" | "click") => {
  // Nothing has a size without a layout
  element.getBoundingClientRect = () => new DOMRect(100, 0, 1000, 100);
  fireEvent[type](element, { clientX: 100 + share * 1000 });
};

const getChart = (title: string) =>
  within(screen.getByRole("group", { name: title })).getByTestId("chart");

describe("<ReporterView />", () => {
  it("renders the comparison view", () => {
    const { baseElement } = render(<IterationsReporterView results={[before, after]} />);
    expect(getTexts("score")).toEqual(["70", "90"]);

    expect(getText(baseElement)).toMatchSnapshot();
    expect(baseElement.innerHTML).toMatchSnapshot();

    pickIteration("10");
    expect(getTexts("score")[0]).toBe("65");

    expect(getText(baseElement)).toMatchSnapshot();
    expect(baseElement.innerHTML).toMatchSnapshot();
  });

  it("renders the comparison view with videos", () => {
    const { baseElement } = render(<IterationsReporterView results={withVideos} />);
    expect(getTexts("score")).toEqual(["51", "39"]);

    expect(getText(baseElement)).toMatchSnapshot();
    expect(baseElement.innerHTML).toMatchSnapshot();
  });

  it("keeps the failed iterations of a test whose retries were exhausted browsable", () => {
    const failed: TestCaseResult = {
      ...before,
      name: "Failed test",
      status: "FAILURE",
      iterations: before.iterations
        .slice(0, 2)
        .map((iteration) => ({ ...iteration, status: "FAILURE" as const })),
    };

    render(<IterationsReporterView results={[failed]} />);

    // There is nothing to add to the headline: its figures would not say anything about the app
    expect(screen.getByRole("heading", { level: 1 }).textContent).toBe("Failed test failed");
    expect(screen.queryByRole("region", { name: "Results" })).toBeNull();

    // The charts are still there, for each of the 2 failed iterations
    expect(screen.getAllByRole("radio")).toHaveLength(3);
    const [{ path: averagePath }] = getLines("CPU usage");
    pickIteration("2");
    expect(getLines("CPU usage")[0].path).not.toBe(averagePath);
  });

  it("gives each result the same color everywhere, whatever the others are", () => {
    const results = ["a", "b", "c"].map((name) => ({ ...before, name }));
    const getColors = () => ({
      names: screen.getAllByTestId("result-name").map(
        (name) =>
          // The mark in front of it
          name.closest("[role=rowheader]")?.querySelector<HTMLElement>("[style]")?.style
            .backgroundColor
      ),
      lines: ["RN JS Thread", "Frame rate", "CPU usage", "Memory"].map((title) =>
        getLines(title).map(({ color }) => color)
      ),
    });

    const { rerender } = render(<IterationsReporterView results={results.slice(0, 2)} />);
    const twoColors = ["var(--series-1)", "var(--series-2)"];
    expect(getColors()).toEqual({ names: twoColors, lines: Array(4).fill(twoColors) });

    rerender(<IterationsReporterView results={results} />);
    const threeColors = [...twoColors, "var(--series-3)"];
    expect(getColors()).toEqual({ names: threeColors, lines: Array(4).fill(threeColors) });
  });

  describe("of a single result", () => {
    const getHeadline = () => screen.queryByRole("heading", { level: 1 })?.textContent;

    it("has its figures next to each other, rather than a table of one row", () => {
      const { rerender } = render(<IterationsReporterView results={[before]} />);
      expect(screen.queryByRole("table", { name: "Results" })).toBeNull();
      const results = within(screen.getByRole("region", { name: "Results" }));
      expect(results.getAllByRole("term").map((term) => term.textContent)).toEqual([
        "Score",
        "Thread lockedabove 90% CPU",
        "Average CPU",
        "Average FPS",
        "Lowest FPS",
        "Average RAM",
        "Peak RAM",
        "Test runtime",
      ]);
      expect(getFigure("Peak RAM")).toStartWith("454MB");

      rerender(<IterationsReporterView results={[before, after]} />);
      expect(screen.getByRole("table", { name: "Results" })).toBeTruthy();
      expect(screen.queryAllByRole("term")).toEqual([]);
    });

    it("explains a figure right after it", () => {
      render(<IterationsReporterView results={[before]} />);
      for (const label of ["Score", "Average CPU", "Test runtime"]) {
        const button = screen.getByRole("button", { name: label });
        fireEvent.click(button);
        expect(button.closest("dl")?.nextElementSibling).toBe(
          screen.getByRole("region", { name: label })
        );
      }

      fireEvent.click(screen.getByRole("button", { name: "Test runtime" }));
      expect(screen.queryByRole("region", { name: "Test runtime" })).toBeNull();
    });

    it("shows the figures of the picked iteration", () => {
      render(<IterationsReporterView results={[before]} />);
      expect(getFigure("Average CPU")).toStartWith("58.6%");

      pickIteration("1");
      expect(getFigure("Average CPU")).toStartWith("41.4%");
      expect(getTexts("score")).toEqual(["86"]);
    });

    it("says what its dots are, as long as it has any", () => {
      const legend = "Each dot is one iteration, the line is their average.";
      const { rerender } = render(<IterationsReporterView results={[before]} />);
      expect(screen.getByText(legend)).toBeTruthy();

      const single = { ...before, iterations: before.iterations.slice(0, 1) };
      rerender(<IterationsReporterView results={[single]} />);
      expect(screen.queryByText(legend)).toBeNull();
    });

    it("does not part a number from its unit", () => {
      render(<IterationsReporterView results={[before]} />);

      expect(getHeadline()).toBe("The RN JS Thread is locked for 6.5\u00a0s");
      expect(screen.getByText(/^On average/).textContent).toBe(
        "On average, the app runs at 59.7\u00a0FPS on a 60\u00a0Hz screen and uses 58.6% CPU."
      );
    });

    it("is named once: above the headline, unless that one does", () => {
      const { rerender } = render(<IterationsReporterView results={[before]} />);
      expect(getTexts("result-name")).toEqual([before.name]);
      expect(getHeadline()).toContain("locked for");

      rerender(<IterationsReporterView results={[{ ...before, status: "FAILURE" }]} />);
      expect(getTexts("result-name")).toEqual([]);
      expect(getHeadline()).toBe(`${before.name} failed`);

      rerender(<IterationsReporterView results={[{ ...before, iterations: [] }]} />);
      expect(getTexts("result-name")).toEqual([before.name]);
      expect(getHeadline()).toBe("Nothing was measured");
      expect(screen.queryByRole("region", { name: "Results" })).toBeNull();

      // Several ones are named by the table, and a live one by the dashboard
      rerender(<IterationsReporterView results={[before, after]} />);
      expect(getTexts("result-name")).toEqual([before.name, after.name]);
      rerender(<IterationsReporterView results={[before]} isLive />);
      expect(getTexts("result-name")).toEqual([]);
    });
  });

  describe("what was measured", () => {
    const pixel = { refreshRate: 60, platform: "android", deviceName: "Pixel 7" } as const;
    const getDescription = () => screen.getByTestId("run-description").textContent;

    it("is said once when all the results have it in common", () => {
      const { rerender } = render(
        <IterationsReporterView results={[{ ...before, specs: pixel }]} />
      );
      expect(getDescription()).toBe("Android · Pixel 7 · 60\u00a0Hz · 10 iterations");

      rerender(
        <IterationsReporterView
          results={[
            { ...before, specs: pixel },
            { ...after, specs: pixel },
          ]}
        />
      );
      expect(getDescription()).toBe("Android · Pixel 7 · 60\u00a0Hz · 10 iterations each");
      expect(getTexts("device-specs")).toEqual([]);

      // Still the whole run when looking at one of its iterations
      pickIteration("1");
      expect(getDescription()).toBe("Android · Pixel 7 · 60\u00a0Hz · 10 iterations each");
    });

    it("names the device of each result when they come from different ones", () => {
      render(
        <IterationsReporterView
          results={[
            { ...before, specs: pixel },
            { ...after, specs: { refreshRate: 120, platform: "ios", deviceName: "iPhone 16 Pro" } },
          ]}
        />
      );

      expect(getDescription()).toBe("10 iterations each");
      expect(getTexts("device-specs")).toEqual([
        "Android · Pixel 7 · 60\u00a0Hz",
        "iOS · iPhone 16 Pro · 120\u00a0Hz",
      ]);
    });

    it("leaves out what the result file does not know", () => {
      render(<IterationsReporterView results={[before]} />);

      expect(getDescription()).toBe("10 iterations");
      expect(getTexts("device-specs")).toEqual([]);
    });

    it("counts the iterations the averages really cover", () => {
      const shorter = { ...after, iterations: after.iterations.slice(0, 8) };
      render(<IterationsReporterView results={[before, shorter]} />);

      expect(getDescription()).toBe("8\u00a0to 10 iterations each");
    });

    it("leaves out a live measure that has not started", () => {
      const notStarted = { ...before, name: "Not started", iterations: [] };
      const { rerender } = render(<IterationsReporterView results={[notStarted]} />);
      expect(getDescription()).toBe("");

      rerender(<IterationsReporterView results={[notStarted, before]} />);
      expect(getDescription()).toBe("10 iterations");
    });

    it("comes with the brand only where the page does not show it already", () => {
      const { rerender } = render(<IterationsReporterView results={[before]} showBrand />);
      expect(screen.getByText("Lantern")).toBeTruthy();

      rerender(<IterationsReporterView results={[before]} />);
      expect(screen.queryByText("Lantern")).toBeNull();
    });
  });

  describe("changes since the first result", () => {
    it("praises or blames only what the iterations can tell", () => {
      render(<IterationsReporterView results={[before, after]} />);

      expect(getColumn("Average CPU")).toEqual(["58.6%", "30.8%−47% better"]);
      // 59.7 and 59.8 FPS: this used to be a green "+0%"
      expect(getColumn("Average FPS")).toEqual(["59.7", "59.8similar"]);

      // One iteration each: nothing tells how much they vary
      pickIteration("1");
      expect(getColumn("Average CPU")[1]).toBe("32.1%−22% unclear");
    });

    it("compares only the results that have values", () => {
      const notStarted = { ...before, name: "Not started", iterations: [] };
      const failed = { ...before, name: "Failed", status: "FAILURE" as const };
      const { rerender } = render(
        <IterationsReporterView results={[notStarted, failed, before, after]} />
      );

      expect(getColumn("Average CPU")).toEqual(["–", "–", "58.6%", "30.8%−47% better"]);
      expect(getColumn("Score").slice(0, 2)).toEqual([
        "–",
        "FailedThe maximum number of retries has been exceeded for this test.",
      ]);
      expect(getColumn("Result")).toEqual([
        "Not started",
        "Failed",
        `${before.name}baseline`,
        after.name,
      ]);

      // Nothing to compare with, so nothing to explain either
      rerender(<IterationsReporterView results={[before, failed]} />);
      expect(getColumn("Result")).toEqual([before.name, "Failed"]);
      expect(screen.queryByText(/“Similar”/)).toBeNull();
    });
  });

  describe("score", () => {
    it("says where its points went", () => {
      const { rerender } = render(<IterationsReporterView results={[before, after]} />);
      expect(getTexts("lost-points")).toEqual([
        "29 points lost to a locked thread (RN JS Thread), 1\u00a0to CPU usage",
        "10 points lost to a locked thread (RN JS Thread)",
      ]);

      // Only the test knows how it calculates a score of its own
      rerender(<IterationsReporterView results={[{ ...before, score: 12 }, after]} />);
      expect(getTexts("lost-points")[0]).toBe("Given by the test's own getScore");
    });

    it("has nothing to explain for 100", () => {
      const idle = Array(3).fill({ threads: { "UI Thread": 0 }, fps: 60 });
      render(<IterationsReporterView results={[buildResult("Idle", [buildIteration(idle)])]} />);

      expect(getTexts("score")).toEqual(["100"]);
      expect(getTexts("lost-points")).toEqual(["No points lost"]);
    });

    it("tells the test's own score apart from the calculated ones", () => {
      render(
        <IterationsReporterView
          results={[
            { ...before, score: 12 },
            { ...before, name: "b" },
          ]}
        />
      );
      expect(getTexts("score")).toEqual(["12", "70"]);
      expect(getTexts("score-type")).toEqual(["custom"]);

      // It covers the whole run: each iteration shows a score of its own
      pickIteration("1");
      expect(getTexts("score")).toEqual(["86", "86"]);
      expect(getTexts("score-type")).toEqual(["standard"]);
      pickIteration("2");
      expect(getTexts("score")).toEqual(["66", "66"]);
    });
  });

  describe("columns", () => {
    const getColumnButton = (name: string) => screen.getByRole("button", { name });
    const expectOpen = (name: string, isOpen: boolean) => {
      const button = getColumnButton(name);
      expect(button.getAttribute("aria-expanded")).toBe(String(isOpen));

      const details = screen.queryByRole("region", { name });
      expect(details !== null).toBe(isOpen);
      if (details) expect(button.getAttribute("aria-controls")).toBe(details.id);
    };

    it("explain a metric, one at a time", () => {
      render(<IterationsReporterView results={[before, after]} />);
      expectOpen("Average FPS", false);

      fireEvent.click(getColumnButton("Average FPS"));
      expectOpen("Average FPS", true);
      expect(screen.getByRole("link", { name: "this video" })).toBeTruthy();

      fireEvent.click(getColumnButton("Peak RAM"));
      expectOpen("Average FPS", false);
      expectOpen("Peak RAM", true);

      fireEvent.click(getColumnButton("Peak RAM"));
      expectOpen("Peak RAM", false);
    });

    it("show how much the iterations of each result vary", () => {
      const openDetails = (name: string) => {
        fireEvent.click(getColumnButton(name));
        return within(screen.getByRole("region", { name }))
          .getAllByRole("row")
          .slice(1)
          .map((row) => [...row.children].map((cell) => cell.textContent));
      };

      const result = buildResult(
        "a",
        [10, 20].map((usage) =>
          buildIteration([{ threads: { ui: usage, js: 95 } }, { threads: { ui: 95, js: 95 } }])
        )
      );
      const { rerender } = render(<IterationsReporterView results={[result]} />);

      // There is no other result to tell this one from by its name
      expect(openDetails("Average CPU")).toEqual([
        ["2 iterations", "147.5 to 152.5", "147.5 to 152.5", "1.7%"],
      ]);
      // Down to the threads, in seconds like the average
      expect(openDetails("Thread locked")).toEqual([
        ["2 iterations", "1.5 to 1.5", "1.5 to 1.5", "0%"],
        ["js", "1.0 to 1.0", "1.0 to 1.0", "0%"],
        ["ui", "0.5 to 0.5", "0.5 to 0.5", "0%"],
      ]);

      rerender(<IterationsReporterView results={[result, { ...result, name: "b" }]} />);
      expect(openDetails("Average CPU").map(([name]) => name)).toEqual(["a", "b"]);
    });

    it("explain only the kind of score that is there", () => {
      const { rerender } = render(<IterationsReporterView results={[before]} />);
      fireEvent.click(getColumnButton("Score"));
      const getExplanation = () => screen.getByRole("region", { name: "Score" }).textContent;

      expect(getExplanation()).toContain("frame rate");
      expect(getExplanation()).toContain("locked");
      expect(getExplanation()).not.toContain("getScore");

      const total = buildResult("iOS", [buildIteration([{ threads: { Total: 50 } }])]);
      rerender(<IterationsReporterView results={[total]} />);
      expect(getExplanation()).toBe(
        "ScoreOut of 100, for the CPU usage: full marks up to 50% CPU, none above 366%."
      );

      rerender(<IterationsReporterView results={[{ ...before, score: 12 }]} />);
      expect(getExplanation()).toBe(
        "ScoreA custom score comes from the test's own getScore instead, and stands for the whole run."
      );
    });
  });

  describe("iterations", () => {
    it("can be picked by their number, as far as the longest result goes", () => {
      const shorter = { ...after, iterations: after.iterations.slice(0, 2) };
      render(<IterationsReporterView results={[before, shorter]} />);
      expect(screen.getAllByRole("radio")).toHaveLength(11);
      expect(getPickedIteration()).toBe("Average");

      pickIteration("3");
      expect(getTexts("score")).toHaveLength(1);
      expect(getColumn("Average CPU")[1]).toBe("–");
    });

    it("can be picked by their dot", () => {
      const iterations = [30, 10, 20].map((usage) =>
        buildIteration([{ threads: { ui: usage, js: 0 } }])
      );
      render(<IterationsReporterView results={[buildResult("a", iterations)]} />);
      const [cpuDots] = screen.getAllByTestId("dots").slice(1);

      pointAt(cpuDots, 0.45, "pointerMove");
      expect(cpuDots.textContent).toBe("Iteration 3: 20.0%");

      pointAt(cpuDots, 0.1, "click");
      expect(getPickedIteration()).toBe("2");
      expect(getFigure("Average CPU")).toStartWith("10.0%");
    });

    it("are in sight once they are picked, even from the rest of the page", () => {
      render(<IterationsReporterView results={[before]} />);
      // Nothing has a size in the tests: this is a picker with room for three options
      const options = screen.getAllByRole("radio").map((radio) => radio.closest("label"));
      const picker = options[0]?.parentElement as HTMLElement;
      Object.defineProperty(picker, "clientWidth", { value: 120 });
      options.forEach((option, i) =>
        Object.defineProperties(option, {
          offsetLeft: { value: i * 40 },
          offsetWidth: { value: 40 },
        })
      );

      fireEvent.click(screen.getByRole("button", { name: "202 iteration 8" }));
      expect(getPickedIteration()).toBe("8");
      expect(picker.scrollLeft).toBe(7 * 40);
    });

    it("have no dots and no picker when there is a single one", () => {
      const single = { ...before, iterations: before.iterations.slice(0, 1) };
      render(<IterationsReporterView results={[single]} />);

      expect(screen.queryAllByTestId("dots")).toEqual([]);
      expect(screen.queryAllByRole("radio")).toEqual([]);
    });

    const cutIterations = (iterationNumbers: number[]): TestCaseResult => ({
      ...before,
      iterations: before.iterations.map((iteration, i) =>
        iterationNumbers.includes(i + 1)
          ? { ...iteration, measures: iteration.measures.slice(0, 4) }
          : iteration
      ),
    });

    it("are pointed at when they are much shorter than the others", () => {
      const { rerender } = render(
        <IterationsReporterView results={[before, { ...cutIterations([4]), name: "cut" }]} />
      );
      expect(getTexts("short-iterations")).toEqual([
        "⚠️ Iteration 4 is much shorter than the others",
      ]);

      rerender(<IterationsReporterView results={[cutIterations([1, 4, 10])]} />);
      expect(getTexts("short-iterations")).toEqual([
        "⚠️ Iterations 1, 4 and 10 are much shorter than the others",
      ]);

      rerender(<IterationsReporterView results={[before]} />);
      expect(getTexts("short-iterations")).toEqual([]);
    });
  });

  describe("timeline", () => {
    const js = (usages: number[]) =>
      usages.map((usage, i) => ({ threads: { js: usage, "UI Thread": 10 * i }, fps: 60 - i }));
    /** Locked from 1 s to 2 s. */
    const locked = buildResult("Locked", [buildIteration(js([10, 10, 95, 95, 95, 10, 10]))]);
    const short = buildResult("Short", [buildIteration(js([10, 20, 30]))]);

    const pickThread = (name: string) => fireEvent.click(screen.getByRole("button", { name }));

    it("reads all the charts and the threads at the same time", () => {
      render(<IterationsReporterView results={[locked, short]} />);

      pointAt(getChart("Frame rate"), 1 / 3, "pointerMove");
      expect(getCursorLabel()).toBe("1.0 s");
      expect(getValues("Frame rate").map(([value]) => value)).toEqual(["58", "58"]);
      expect(getValues("UI Thread").map(([value]) => value)).toEqual(["20", "20"]);
      expect(getValues("CPU usage").map(([value]) => value)).toEqual(["115", "50"]);
      const threads = screen.getByRole("region", { name: "Busiest threads" });
      expect(within(threads).getByRole("row", { name: /^js/ }).textContent).toEndWith("95.030.0");

      // Snaps on the measures, and leaves out a result that is over
      pointAt(getChart("CPU usage"), 0.95, "pointerMove");
      expect(getCursorLabel()).toBe("3.0 s");
      expect(getValues("Frame rate").map(([value]) => value)).toEqual(["54", "–"]);

      // The values stay, to be read
      fireEvent.pointerLeave(getChart("CPU usage"));
      expect(getCursorLabel()).toBe("3.0 s");
    });

    it("goes from measure to measure with the keyboard", () => {
      render(<IterationsReporterView results={[locked]} />);
      const press = (key: string) => {
        fireEvent.keyDown(getTimeSlider(), { key });
        return getCursorLabel();
      };

      expect(getCursorLabel()).toBe("0.0 s");
      expect(press("ArrowRight")).toBe("0.5 s");
      expect(press("ArrowUp")).toBe("1.0 s");
      expect(press("PageUp")).toBe("3.0 s");
      expect(press("ArrowLeft")).toBe("2.5 s");
      expect(press("PageDown")).toBe("0.0 s");
      expect(press("ArrowDown")).toBe("0.0 s");
    });

    it("opens on the longest lock of a thread that has a chart", () => {
      const ui = [10, 95, 95, 95, 10].map((usage) => ({ threads: { js: 0, "UI Thread": usage } }));
      render(<IterationsReporterView results={[buildResult("a", [buildIteration(ui)])]} />);

      expect(getCursorLabel()).toBe("1.0 s");
      expect(getValues("UI Thread")).toEqual([["95", "1.5 s at 1.0 s"]]);
    });

    it("goes to the worst moments, in their iteration", () => {
      const iterations = [js([10, 10, 10, 10]), js([10, 95, 95, 95]), js([10, 10, 95, 10])].map(
        buildIteration
      );
      render(<IterationsReporterView results={[buildResult("a", iterations)]} />);
      pickThread("js");
      // Picking a thread does not move the cursor
      expect(getCursorLabel()).toBe("0.0 s");
      expect(getValues("js")).toEqual([["10", "1.5 s iteration 2"]]);

      fireEvent.click(screen.getByRole("button", { name: "1.5 s iteration 2" }));
      expect(getPickedIteration()).toBe("2");
      expect(getCursorLabel()).toBe("1.0 s");
      expect(getValues("js")[0][0]).toBe("95");
    });

    it("lands on the very measure of a worst moment", () => {
      // The other result is the longer one, and none of its measures is at that time
      const shifted = {
        ...before,
        name: "Shifted",
        iterations: [
          {
            ...buildIteration([]),
            measures: [0, 400, 800, 1200, 1600].map((time, i) => ({
              cpu: { perName: { js: 0 }, perCore: {} },
              ram: i === 2 ? 300 : 200,
              time: 400 + time,
            })),
          },
        ],
      };
      const longer = buildResult("Longer", [
        buildIteration(Array(8).fill({ threads: { js: 0 }, ram: 100 })),
      ]);
      render(<IterationsReporterView results={[shifted, longer]} />);

      fireEvent.click(screen.getByRole("button", { name: "300 at 0.8 s" }));
      expect(getCursorLabel()).toBe("0.8 s");
      expect(getValues("Memory")[0][0]).toBe("300");
    });

    it("breaks its lines where nothing was measured", () => {
      const fps = [undefined, 60, 60, undefined, 30].map((value) => ({
        threads: { js: 0, ui: 0 },
        ...(value === undefined ? {} : { fps: value }),
      }));
      render(<IterationsReporterView results={[buildResult("a", [buildIteration(fps)])]} />);

      const [{ path }] = getLines("Frame rate");
      expect(path).toBe("M250.0 0.00L500.0 0.00M1000.0 100.00L1000.0 100.00");
      expect(getValues("Frame rate")).toEqual([["–", "30 at 2.0 s"]]);
    });

    it("shades what the iterations cover, as long as they can be told apart", () => {
      const countShades = () => getChart("CPU usage").querySelectorAll("path[fill-opacity]").length;
      const results = ["a", "b", "c", "d"].map((name) => ({ ...before, name }));
      const { rerender } = render(<IterationsReporterView results={results.slice(0, 3)} />);
      expect(countShades()).toBe(3);
      expect(screen.getByText(/the shade is/)).toBeTruthy();

      rerender(<IterationsReporterView results={results} />);
      expect(countShades()).toBe(0);
      expect(screen.queryByText(/the shade is/)).toBeNull();

      // Nothing to cover with a single iteration
      rerender(<IterationsReporterView results={[locked]} />);
      expect(countShades()).toBe(0);
    });

    it("follows the refresh rate of the device", () => {
      const fast = { ...before, specs: { refreshRate: 120, platform: "android" as const } };
      render(<IterationsReporterView results={[fast]} />);

      expect(screen.getByText("smooth above 114")).toBeTruthy();
    });

    describe("while measuring", () => {
      it("stays on the last measure, and goes back to it when the pointer leaves", () => {
        const { rerender } = render(<IterationsReporterView results={[short]} isLive />);
        expect(getCursorLabel()).toBe("1.0 s");
        // It could change with each measure
        expect(screen.queryByRole("heading", { level: 1 })).toBeNull();

        rerender(<IterationsReporterView results={[locked]} isLive />);
        expect(getCursorLabel()).toBe("3.0 s");

        pointAt(getChart("CPU usage"), 0, "pointerMove");
        expect(getCursorLabel()).toBe("0.0 s");
        fireEvent.pointerLeave(getChart("CPU usage"));
        expect(getCursorLabel()).toBe("3.0 s");

        rerender(<IterationsReporterView results={[locked]} />);
        expect(screen.getByRole("heading", { level: 1 })).toBeTruthy();
      });
    });
  });

  describe("threads", () => {
    const getThreadNames = () =>
      within(screen.getByRole("region", { name: "Busiest threads" }))
        .getAllByRole("rowheader")
        .map((name) => name.textContent);
    const usages = { a: 1, b: 60, c: 3, d: 40, e: 5, f: 6, "UI Thread": 0.5 };
    const busy = buildResult("Busy", [buildIteration([{ threads: usages }, { threads: usages }])]);

    it("come with the busiest first, and the others on demand", () => {
      render(<IterationsReporterView results={[busy]} />);
      expect(getThreadNames()).toEqual(["b", "d", "f", "e", "c"]);

      fireEvent.click(screen.getByRole("button", { name: "Show all 7 threads" }));
      expect(getThreadNames()).toEqual(["b", "d", "f", "e", "c", "a", "UI Thread"]);

      fireEvent.click(screen.getByRole("button", { name: "Show the 5 busiest threads" }));
      expect(getThreadNames()).toHaveLength(5);
    });

    it("can be sorted by what they do at the cursor", () => {
      const getSortedColumns = () =>
        screen
          .getAllByRole("columnheader")
          .filter((heading) => heading.getAttribute("aria-sort") === "descending")
          .map((heading) => heading.textContent?.replace(/\s↓$/, ""));
      const calm = { steady: 30, quiet: 1, early: 0, late: 0 };
      const build = (name: string, second: object, third: object) =>
        buildResult(name, [
          buildIteration([
            { threads: calm },
            { threads: { ...calm, ...second } },
            { threads: { ...calm, ...third } },
          ]),
        ]);
      const results = [build("Before", { early: 45 }, {}), build("After", {}, { late: 60 })];
      render(<IterationsReporterView results={results} />);
      expect(getThreadNames()).toEqual(["steady", "late", "early", "quiet"]);
      expect(getSortedColumns()).toEqual(["Average, % of one core"]);

      // The two that do nothing yet are in the order of their averages
      fireEvent.click(screen.getByRole("button", { name: "At 0.0 s" }));
      expect(getThreadNames()).toEqual(["steady", "quiet", "late", "early"]);

      fireEvent.keyDown(getTimeSlider(), { key: "ArrowRight" });
      expect(getThreadNames()).toEqual(["early", "steady", "quiet", "late"]);
      expect(getSortedColumns()).toEqual(["At 0.5 s"]);

      fireEvent.click(screen.getByRole("button", { name: "Average, % of one core" }));
      expect(getThreadNames()).toEqual(["steady", "late", "early", "quiet"]);
    });

    it("are sorted by the figures of the picked iteration", () => {
      const iterations = [
        { a: 50, b: 10 },
        { a: 5, b: 20 },
      ].map((threads) => buildIteration([{ threads }, { threads }]));
      render(<IterationsReporterView results={[buildResult("Changing", iterations)]} />);
      expect(getThreadNames()).toEqual(["a", "b"]);

      pickIteration("2");
      expect(getThreadNames()).toEqual(["b", "a"]);
    });

    it("get a chart when they are picked", () => {
      const getThreadCharts = () =>
        screen
          .getAllByRole("group")
          .map((chart) => chart.getAttribute("aria-label"))
          .filter((title) => title !== "CPU usage");
      render(<IterationsReporterView results={[busy]} />);
      // The one that matters most in any app
      expect(getThreadCharts()).toEqual(["UI Thread"]);

      const button = screen.getByRole("button", { name: "b" });
      expect(button.getAttribute("aria-pressed")).toBe("false");
      fireEvent.click(button);
      expect(button.getAttribute("aria-pressed")).toBe("true");
      expect(getThreadCharts()).toEqual(["UI Thread", "b"]);

      fireEvent.click(button);
      expect(getThreadCharts()).toEqual(["UI Thread"]);
    });

    it("are left out when the profiler does not tell them apart", () => {
      const total = buildResult("iOS", [buildIteration([{ threads: { Total: 50 } }])]);
      render(<IterationsReporterView results={[total]} />);

      expect(screen.queryByRole("region", { name: "Busiest threads" })).toBeNull();
      expect(screen.getByRole("group", { name: "CPU usage" })).toBeTruthy();
    });

    it("have the same averages as the results", () => {
      const iterations = [[10, 30, 30, 30], [10]].map((uiUsages) =>
        buildIteration(uiUsages.map((ui) => ({ threads: { "UI Thread": ui, RenderThread: 5 } })))
      );
      render(<IterationsReporterView results={[buildResult("Uneven", iterations)]} />);

      // UI thread: 25% then 10%. The averaged run would give 25% for both iterations
      expect(getFigure("Average CPU")).toStartWith("22.5%");
      expect(screen.getByRole("row", { name: /^UI Thread/ }).textContent).toStartWith(
        "UI Thread17.5"
      );
    });
  });

  describe("videos", () => {
    const getVideos = () => screen.queryAllByLabelText<HTMLVideoElement>(/^Video of/);

    /** Expects the videos of an iteration to be at `time`, in seconds from its first measure. */
    const expectVideosAt = (time: number, iterationIndex = 0) => {
      const videos = getVideos();
      expect(videos).toHaveLength(withVideos.length);

      withVideos.forEach(({ iterations }, i) => {
        const { videoInfos, measures } = iterations[iterationIndex];
        // A measure covers the time since the one before: the chart has it in the middle of that
        const firstMeasure = (videoInfos?.startOffset ?? 0) + measures[0].time / 2;
        expect(videos[i].currentTime - firstMeasure / 1000).toBeCloseTo(time, 3);
      });
    };
    const getCursorTime = () => Number(getTimeSlider().value) / 1000;

    it("follow the cursor of the charts, however it moves", () => {
      render(<IterationsReporterView results={withVideos} />);
      // A bit early, to see what comes before the first measure
      expectVideosAt(-0.5);

      fireEvent.keyDown(getTimeSlider(), { key: "ArrowRight" });
      expect(getCursorTime()).toBeCloseTo(0.5, 1);
      expectVideosAt(getCursorTime());

      pointAt(getChart("CPU usage"), 1, "pointerMove");
      expect(getCursorTime()).toBeGreaterThan(5);
      expectVideosAt(getCursorTime());

      fireEvent.click(screen.getByRole("button", { name: "Reset" }));
      expectVideosAt(-0.5);
    });

    it("show the worst moment of another iteration", () => {
      render(<IterationsReporterView results={withVideos} />);

      const [button] = within(screen.getByRole("group", { name: "RN JS Thread" })).getAllByRole(
        "button",
        { name: /iteration 2$/ }
      );
      fireEvent.click(button);
      expect(getPickedIteration()).toBe("2");
      expect(getCursorTime()).toBeGreaterThan(0);
      expectVideosAt(getCursorTime(), 1);
    });

    it("are the ones of the picked iteration", () => {
      render(<IterationsReporterView results={withVideos} />);
      const getPaths = () =>
        getVideos().map((video) => video.querySelector("source")?.getAttribute("src"));
      const pathsOf = (index: number) =>
        withVideos.map(({ iterations }) => iterations[index].videoInfos?.path.split("/").at(-1));

      // There is no video of an average
      const videos = getVideos()[0].closest("div")?.parentElement as HTMLElement;
      expect(within(videos).getByText("Iteration 1")).toBeTruthy();
      expect(getPaths()).toEqual(pathsOf(0));
      const [firstVideo] = getVideos();

      pickIteration("2");
      expect(getPaths()).toEqual(pathsOf(1));
      // A video that is already there would go on with the file it has loaded
      expect(getVideos()[0]).not.toBe(firstVideo);
      expect(screen.queryByText("Iteration 1")).toBeNull();
    });

    it("fold with a button", () => {
      render(<IterationsReporterView results={withVideos} />);
      fireEvent.click(screen.getByRole("button", { name: "Hide videos", expanded: true }));
      expect(getVideos()).toEqual([]);

      fireEvent.click(screen.getByRole("button", { name: "Show videos", expanded: false }));
      expect(getVideos()).toHaveLength(2);
    });
  });

  describe("copying the summary", () => {
    const setClipboard = (writeText: (text: string) => Promise<void>) =>
      Object.defineProperty(navigator, "clipboard", { value: { writeText }, configurable: true });
    const copy = async () => {
      const button = screen.getByRole("button", { name: "Copy summary" });
      await act(async () => {
        fireEvent.click(button);
      });

      return button.textContent;
    };

    it("puts the findings in the clipboard", async () => {
      const copied: string[] = [];
      setClipboard(async (text) => {
        copied.push(text);
      });
      render(<IterationsReporterView results={[before, after]} />);

      expect(await copy()).toBe("Copied");
      expect(copied).toHaveLength(1);
      // With ordinary spaces, unlike the headline of the page: this text ends up somewhere else
      expect(copied[0]).toStartWith(
        "**2-after-memo.apk locks the RN JS Thread for 2.1 s, down from 6.5 s**\n"
      );
    });

    it("says so when the browser does not allow it", async () => {
      setClipboard(() => Promise.reject(new Error("Not allowed")));
      render(<IterationsReporterView results={[before]} />);

      expect(await copy()).toBe("Copying is blocked here");
    });
  });
});
