import { describe, it, expect } from "bun:test";
import { render, fireEvent, screen } from "@testing-library/react";
import { IterationsReporterView } from "../ReporterView";
import { TestCaseResult } from "@lantern/types";
import { getText } from "../utils/testUtils";

const before: TestCaseResult = require("../../../commands/report/src/example-reports/results1.json");
const after: TestCaseResult = require("../../../commands/report/src/example-reports/results2.json");

/** The button that opens the row `title`, in each of the cards. */
const getRows = (title: string) =>
  screen.getAllByText(title).map((element) => element.closest("button") as HTMLButtonElement);

const getRowTexts = (title: string) => getRows(title).map((row) => row.textContent);

describe("<ReporterView />", () => {
  it("renders the comparison view", () => {
    const { baseElement } = render(<IterationsReporterView results={[before, after]} />);
    expect(screen.getAllByLabelText("Score").map((score) => score.textContent)).toEqual([
      "70",
      "90",
    ]);

    fireEvent.click(screen.getByText("Other threads"));

    expect(getText(baseElement)).toMatchSnapshot();
    expect(baseElement.innerHTML).toMatchSnapshot();

    /**
     * TESTING iteration selection
     */
    fireEvent.click(screen.getByLabelText("Show each iteration individually"));

    // iteration 10
    fireEvent.click(screen.getByLabelText("See previous iteration"));
    // iteration 9
    fireEvent.click(screen.getByLabelText("See previous iteration"));
    // back to iteration 10
    fireEvent.click(screen.getByLabelText("See next iteration"));

    expect(screen.getAllByLabelText("Score")[0].textContent).toEqual("65");

    expect(getText(baseElement)).toMatchSnapshot();
    expect(baseElement.innerHTML).toMatchSnapshot();
    /**
     * =========================
     */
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

    // The failed report first: the charts are shown based on the first report's measures
    render(<IterationsReporterView results={[failed, before]} />);

    expect(
      screen.getByText("The maximum number of retries has been exceeded for this test.")
    ).toBeTruthy();
    // The charts are still there for both reports...
    expect(screen.getByText("Other threads")).toBeTruthy();
    // ...and so is the iteration selector, over the 2 failed iterations
    fireEvent.click(screen.getByLabelText("Show each iteration individually"));
    fireEvent.click(screen.getByLabelText("See next iteration"));
    // The counter is split over nested spans
    expect(
      screen.getByText(
        (_, element) => element?.tagName === "SPAN" && element.textContent === "Iteration 2/2"
      )
    ).toBeTruthy();
  });

  it("renders the comparison view with videos", () => {
    const testCaseResults: TestCaseResult[] = [
      require("../../../commands/report/src/example-reports/video/results_417dd25e-d901-4b1e-9d43-3b78305a48e2.json"),
      require("../../../commands/report/src/example-reports/video/results_c7d5d17d-42ed-4354-8b43-bb26e2d6feee.json"),
    ];

    const { baseElement } = render(<IterationsReporterView results={testCaseResults} />);
    expect(screen.getAllByLabelText("Score")[0].textContent).toEqual("51");

    expect(getText(baseElement)).toMatchSnapshot();
    expect(baseElement.innerHTML).toMatchSnapshot();
  });

  it("gives each result the same color everywhere, whatever the others are", () => {
    const getDots = () =>
      ["before", "after"].map(
        (name) =>
          (screen.getByText(name).previousElementSibling as HTMLElement).style.backgroundColor
      );
    const results = [
      { ...before, name: "before" },
      { ...after, name: "after" },
    ];

    const { baseElement, rerender } = render(<IterationsReporterView results={results} />);
    const dots = getDots();
    expect(new Set(dots).size).toBe(2);

    // The mocked charts print their options: the lines take the colors of the dots, in order
    const charts = [...baseElement.querySelectorAll(".ApexChartsMock")];
    expect(charts.length).toBeGreaterThan(2);
    charts.forEach((chart) => {
      const [, colors] = chart.textContent?.match(/"colors": (\[[^\]]*\])/) ?? [];
      expect(JSON.parse(colors).slice(0, 2)).toEqual(dots);
    });

    rerender(<IterationsReporterView results={[...results, { ...before, name: "third" }]} />);
    expect(getDots()).toEqual(dots);
  });

  describe("what was measured", () => {
    const pixel = { refreshRate: 60, platform: "android", deviceName: "Pixel 7" } as const;
    const getDescription = () => screen.getByTestId("run-description").textContent;
    const getDeviceLines = () =>
      screen.queryAllByTestId("device-specs").map((line) => line.textContent);

    it("is said once when all the results have it in common", () => {
      const { rerender } = render(
        <IterationsReporterView results={[{ ...before, specs: pixel }]} />
      );
      expect(getDescription()).toBe("Android · Pixel 7 · 60 Hz · 10 iterations");

      rerender(
        <IterationsReporterView
          results={[
            { ...before, specs: pixel },
            { ...after, specs: pixel },
          ]}
        />
      );
      expect(getDescription()).toBe("Android · Pixel 7 · 60 Hz · 10 iterations each");
      expect(getDeviceLines()).toEqual([]);

      // Still the whole run when looking at one of its iterations
      fireEvent.click(screen.getByLabelText("Show each iteration individually"));
      expect(getDescription()).toBe("Android · Pixel 7 · 60 Hz · 10 iterations each");
    });

    it("names the device in each card when the results come from different ones", () => {
      render(
        <IterationsReporterView
          results={[
            { ...before, specs: pixel },
            { ...after, specs: { refreshRate: 120, platform: "ios", deviceName: "iPhone 16 Pro" } },
          ]}
        />
      );

      expect(getDescription()).toBe("10 iterations each");
      expect(getDeviceLines()).toEqual([
        "Android · Pixel 7 · 60 Hz",
        "iOS · iPhone 16 Pro · 120 Hz",
      ]);
    });

    it("counts the iterations the averages really cover", () => {
      const shorter = { ...after, iterations: after.iterations.slice(0, 8) };
      render(<IterationsReporterView results={[before, shorter]} />);

      expect(getDescription()).toBe("8 to 10 iterations each");
      expect(screen.getByText("Showing average of 8 to 10 test iterations")).toBeTruthy();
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

      expect(getRowTexts("Average CPU usage")).toEqual([
        "Average CPU usage58.6 %",
        "Average CPU usage30.8 %−47% better",
      ]);
      // 59.7 and 59.8 FPS: this used to be a green "+0%"
      expect(getRowTexts("Average FPS")[1]).toBe("Average FPS59.8 FPSsimilar");

      // One iteration each: nothing tells how much they vary
      fireEvent.click(screen.getByLabelText("Show each iteration individually"));
      expect(getRowTexts("Average CPU usage")[1]).toBe("Average CPU usage32.1 %−22% unclear");
    });

    it("compares only the results that have values", () => {
      const notStarted = { ...before, name: "Not started", iterations: [] };
      const failed = { ...before, name: "Failed", status: "FAILURE" as const };
      const { rerender } = render(
        <IterationsReporterView results={[notStarted, failed, before, after]} />
      );

      expect(getRowTexts("Average CPU usage")).toEqual([
        "Average CPU usage-",
        "Average CPU usage58.6 %",
        "Average CPU usage30.8 %−47% better",
      ]);
      expect(screen.getByText("baseline").previousElementSibling?.textContent).toBe(before.name);

      // Nothing to compare with, so nothing to explain either
      rerender(<IterationsReporterView results={[before, failed]} />);
      expect(screen.queryByText("baseline")).toBeNull();
      expect(screen.queryByText(/“Similar”/)).toBeNull();
    });
  });

  describe("score", () => {
    const getLostPoints = () =>
      screen.getAllByTestId("lost-points").map((element) => element.textContent);

    it("says where its points went", () => {
      const { rerender } = render(<IterationsReporterView results={[before, after]} />);
      expect(getLostPoints()).toEqual([
        "29 points lost to a locked thread (RN JS Thread), 1 to CPU usage",
        "10 points lost to a locked thread (RN JS Thread)",
      ]);

      // Only the test knows how it calculates a score of its own
      rerender(<IterationsReporterView results={[{ ...before, score: 12 }, after]} />);
      expect(getLostPoints()[0]).toBe("Given by the test's own getScore");
    });

    it("fills the whole ring for 100", () => {
      const idle = {
        ...before,
        iterations: [
          {
            time: 1000,
            status: "SUCCESS" as const,
            measures: [0, 500, 1000].map((time) => ({
              cpu: { perCore: {}, perName: { "UI Thread": 0 } },
              fps: 60,
              time,
            })),
          },
        ],
      };
      const { baseElement } = render(<IterationsReporterView results={[idle]} />);
      expect(screen.getByLabelText("Score").textContent).toBe("100");
      expect(getLostPoints()).toEqual(["No points lost"]);

      // An arc that ends where it starts is not drawn, and Chrome takes 0.000006 for the same place
      const arc = baseElement.querySelector("path.stroke-success")?.getAttribute("d") ?? "";
      const [x, y] = arc.split(" ").slice(1, 3).map(Number);
      const gap = Math.hypot(x - 100, y - 10);
      expect(gap).toBeGreaterThan(0.001);
      expect(gap).toBeLessThan(0.5);
    });
  });

  describe("rows and panels", () => {
    const expectOpen = (toggle: HTMLElement, isOpen: boolean) => {
      expect(toggle.getAttribute("aria-expanded")).toBe(String(isOpen));
      // Out of sight, so out of reach: no hidden link takes the focus
      expect(toggle.nextElementSibling?.hasAttribute("inert")).toBe(!isOpen);
    };

    it("opens a row with a button, and keeps a closed one out of reach", () => {
      render(<IterationsReporterView results={[before]} />);
      const [row] = getRows("Average FPS");
      expectOpen(row, false);

      fireEvent.click(row);
      expectOpen(row, true);
      // A click on the explanation, to select some of it for instance, leaves it open
      fireEvent.click(screen.getAllByText("this video")[0]);
      expectOpen(row, true);

      expectOpen(getRows("Other threads")[0], false);
    });

    it("folds the videos with a button", () => {
      render(
        <IterationsReporterView
          results={[
            require("../../../commands/report/src/example-reports/video/results_417dd25e-d901-4b1e-9d43-3b78305a48e2.json"),
          ]}
        />
      );
      const toggle = screen.getByLabelText("Videos");
      expectOpen(toggle, true);

      fireEvent.click(toggle);
      expectOpen(toggle, false);
    });
  });

  describe("custom score", () => {
    const getScores = () =>
      screen.getAllByLabelText("Score").map((score) => {
        const type = score.parentElement?.querySelector("[data-testid=score-type]");
        return [score.textContent, type?.lastChild?.textContent];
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
      expect(getScores()).toEqual([
        ["12", "custom"],
        ["70", undefined],
      ]);

      // It covers the whole run: each iteration shows a score of its own
      fireEvent.click(screen.getByLabelText("Show each iteration individually"));
      expect(getScores()).toEqual([
        ["86", "standard"],
        ["86", undefined],
      ]);
      fireEvent.click(screen.getByLabelText("See next iteration"));
      expect(getScores()).toEqual([
        ["66", "standard"],
        ["66", undefined],
      ]);
    });
  });

  describe("uneven iterations", () => {
    const cutIterations = (iterationNumbers: number[]): TestCaseResult => ({
      ...before,
      iterations: before.iterations.map((iteration, i) =>
        iterationNumbers.includes(i + 1)
          ? { ...iteration, measures: iteration.measures.slice(0, 4) }
          : iteration
      ),
    });
    const getNotes = () =>
      screen.queryAllByTestId("short-iterations").map((note) => note.textContent);

    it("points at the iterations much shorter than the others, in the card they belong to", () => {
      const { rerender } = render(
        <IterationsReporterView results={[before, { ...cutIterations([4]), name: "cut" }]} />
      );
      expect(getNotes()).toEqual(["⚠️ Iteration 4 is much shorter than the others"]);

      rerender(<IterationsReporterView results={[cutIterations([1, 4, 10])]} />);
      expect(getNotes()).toEqual(["⚠️ Iterations 1, 4 and 10 are much shorter than the others"]);

      rerender(<IterationsReporterView results={[before]} />);
      expect(getNotes()).toEqual([]);
    });

    it("shows the same CPU averages in the summary and in the thread table", () => {
      const measure = (ui: number) => ({
        cpu: { perCore: {}, perName: { "UI Thread": ui, RenderThread: 5 } },
        time: 0,
      });
      const iterations = [[10, 30, 30, 30], [10]].map((usages) => ({
        measures: usages.map(measure),
        time: 1000,
        status: "SUCCESS" as const,
      }));

      const { baseElement } = render(
        <IterationsReporterView results={[{ name: "Uneven", status: "SUCCESS", iterations }]} />
      );
      fireEvent.click(screen.getByText("Other threads"));

      // UI thread: 25% then 10%. The averaged run would give 25% for both iterations
      const text = getText(baseElement);
      expect(text).toContain("Average CPU usage\n22.5 %");
      expect(text).toContain("UI Thread\n17.5\n");
    });
  });

  describe("device specs", () => {
    it("shows the device line and an FPS band following the refresh rate", () => {
      const withSpecs: TestCaseResult = {
        ...before,
        specs: { refreshRate: 120, platform: "android", deviceName: "Pixel 8" },
      };

      const { baseElement } = render(<IterationsReporterView results={[withSpecs]} />);

      expect(screen.getByTestId("run-description").textContent).toEqual(
        "Android · Pixel 8 · 120 Hz · 10 iterations"
      );
      expect(baseElement.innerHTML).toContain("114");
      expect(baseElement.innerHTML).toContain("Safe Zone");
      expect(baseElement.innerHTML).not.toContain('"y":57');
    });

    it("renders no device line when the result recorded no specs", () => {
      render(<IterationsReporterView results={[before]} />);

      expect(screen.queryByTestId("device-specs")).toBeNull();
      expect(screen.getByTestId("run-description").textContent).toEqual("10 iterations");
    });

    it("still renders the FPS chart when the first sample has no fps", () => {
      const withoutFirstFps: TestCaseResult = {
        ...before,
        iterations: before.iterations.map((iteration) => ({
          ...iteration,
          measures: iteration.measures.map((measure, i) => {
            if (i !== 0) return measure;
            const { fps: _fps, ...rest } = measure;
            return rest;
          }),
        })),
      };

      render(<IterationsReporterView results={[withoutFirstFps]} />);

      expect(screen.getByText("Frame rate (FPS)")).toBeTruthy();
    });
  });
});
