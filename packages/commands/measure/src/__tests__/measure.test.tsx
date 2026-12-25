import "@lantern/e2e/src/utils/test/mockChildProcess";
import {
  emitMeasures,
  perfProfilerMock,
  aTraceMock,
} from "@lantern/e2e/src/utils/test/mockEmitMeasures";
import {
  fireEvent,
  render as webRender,
  screen,
  waitFor,
  act,
  within,
} from "@testing-library/react";
import { render as cliRender } from "ink-testing-library";
import { ServerApp } from "../server/ServerApp";
import { loadInk } from "../server/ink";
import { open } from "@lantern/shell";
import * as shell from "@lantern/shell";
import { matchSnapshot } from "@lantern/web-reporter-ui/utils/testUtils";
import { removeCLIColors } from "./utils/removeCLIColors";
import { LogLevel, Logger } from "@lantern/logger";
import { DEFAULT_PORT } from "../server/constants";
import { ClientSocket } from "../socket/clientSocket";
import { MeasureWebApp } from "../webapp/MeasureWebApp";
import { describe, test, expect, beforeAll, spyOn } from "bun:test";

spyOn(shell, "open").mockImplementation(() => undefined);

// Set me to LogLevel.DEBUG to see the debug logs
Logger.setLogLevel(LogLevel.SILENT);

/** What the CLI sends changes the page at any time: in a test, React has to be told. */
class WebAppSocket extends ClientSocket {
  protected dispatch(event: string, args: unknown[]) {
    act(() => super.dispatch(event, args));
  }
}

describe("lantern measure interactive", () => {
  beforeAll(async () => {
    // `runServerApp` normally does this before rendering; these tests render `ServerApp`
    // themselves, so they have to pull ink in on their own. See `server/ink.ts`.
    await loadInk();
  });

  const expectWebAppToBeOpened = () =>
    waitFor(() => expect(open).toHaveBeenCalledWith(`http://localhost:${DEFAULT_PORT}`));

  const setupCli = (customPort = DEFAULT_PORT) => {
    // `ink-testing-library` drives its own React reconciler and doesn't wrap mount/unmount
    // in `act`, which React 19 warns about once @testing-library/react has switched the
    // process into an act environment — so wrap them here.
    let cli!: ReturnType<typeof cliRender>;
    act(() => {
      cli = cliRender(<ServerApp port={customPort} />);
    });
    const { lastFrame, unmount } = cli;

    const closeCli = async () => {
      act(() => unmount());
      // Seems like we need to wait for the useEffect cleanup to happen
      await new Promise((resolve) => setTimeout(resolve, 0));
    };

    return {
      closeCli,
      expectCliOutput: () => expect(removeCLIColors(lastFrame())),
    };
  };

  const setupWebApp = async (port = DEFAULT_PORT) => {
    const socket = new WebAppSocket(`http://localhost:${port}`);
    const view = webRender(<MeasureWebApp socket={socket} />);
    // The first attempt to connect can come before the server is there: the client only retries
    // after its backoff, which can outlast the 1s default timeout of `findBy*`
    const device = await screen.findByTestId("device", {}, { timeout: 10000 });

    return {
      device,
      closeWebApp: view.unmount,
      expectWebAppToMatchSnapshot: (snapshotName: string) => matchSnapshot(view, snapshotName),
    };
  };

  test("it displays measures", async () => {
    const { closeCli, expectCliOutput } = setupCli();
    const { closeWebApp, device, expectWebAppToMatchSnapshot } = await setupWebApp();
    await expectWebAppToBeOpened();

    expectCliOutput().toMatchInlineSnapshot(`
      "
       Lantern web app running on: http://localhost:${DEFAULT_PORT}
       Platform: Android
      "
    `);

    // The apps of the device make their way to the page, the open one first
    await screen.findByRole("option", { name: "com.other" });
    expect(device.textContent).toBe("Android · Pixel 7");
    expectWebAppToMatchSnapshot("Web app to choose an app in");

    // Choosing the open app starts measuring it
    const openApps = screen.getByRole("group", { name: "Open on Pixel 7" });
    fireEvent.click(within(openApps).getByRole("option", { name: "com.example" }));
    screen.getByRole("heading", { name: /^Waiting for/ });
    expectWebAppToMatchSnapshot("Web app with no measures yet");

    // Simulate measures being emitted on the device
    act(() => emitMeasures());

    // We should now see 1000ms of measures: 3 measures at 0/500/1000ms
    await screen.findByText("Busiest threads");
    expect(screen.getByText("Test runtime").closest("dl")?.textContent).toContain("1.00s");
    // Find the score!
    expect(screen.getByTestId("score").textContent).toBe("47");

    expectWebAppToMatchSnapshot("Web app with measures");

    // Stop measuring: only then is there something to conclude
    expect(screen.queryByRole("heading", { level: 1 })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Stop measuring" }));
    expect((await screen.findByRole("heading", { level: 1 })).textContent).toContain("locked for");
    await waitFor(() => expect(aTraceMock.kill).toHaveBeenCalled());
    await waitFor(() => expect(perfProfilerMock.kill).toHaveBeenCalled());

    // Start over
    fireEvent.click(screen.getByRole("button", { name: "Clear results" }));
    await screen.findByRole("heading", { name: "Which app do you want to measure?" });

    // Close apps
    await closeCli();
    await screen.findByRole("heading", { name: "Lantern is not running any more" });
    closeWebApp();
  });

  test("it handles the --port flag correctly", async () => {
    // Must be >= 1024: lower ports are privileged on Linux, and CI runners are not root.
    const customPort = 4001;

    const { closeCli, expectCliOutput } = setupCli(customPort);

    const { closeWebApp } = await setupWebApp(customPort);

    const expectWebAppToBeOpenedOnCustomPort = () =>
      waitFor(() => expect(open).toHaveBeenCalledWith(`http://localhost:${customPort}`));
    await expectWebAppToBeOpenedOnCustomPort();

    expectCliOutput().toMatchInlineSnapshot(`
    "
     Lantern web app running on: http://localhost:${customPort}
     Platform: Android
    "
  `);

    // Close apps
    await closeCli();
    closeWebApp();
  });
});
