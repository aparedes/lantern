import { afterEach, describe, expect, it, jest } from "bun:test";
import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { AppInfo, Measure, TestCaseResult } from "@lantern/types";
import { SERVER_DISCONNECT_REASON, TRANSPORT_CLOSE_REASON } from "../../socket/protocol";
import { SocketData, SocketEvents } from "../../socket/socketInterface";
import { MeasureWebApp } from "../../webapp/MeasureWebApp";
import { FakeClientSocket } from "../utils/FakeSocket";

const apps: AppInfo[] = [
  { bundleId: "com.example.shop", name: "Shop", isRunning: true },
  { bundleId: "org.mozilla.firefox", name: "Firefox", isRunning: false },
];

const idle: SocketData = {
  isMeasuring: false,
  bundleId: null,
  results: [],
  platform: "ios",
  deviceName: "iPhone 15 Pro",
  apps,
  appsError: null,
};

const measures: Measure[] = [500, 1000].map((time) => ({
  cpu: { perName: { "Main Thread": 95 }, perCore: {} },
  fps: 60,
  ram: 100,
  time,
}));

const buildResult = (name: string, resultMeasures = measures): TestCaseResult => ({
  name,
  status: "SUCCESS",
  iterations:
    resultMeasures.length > 0 ? [{ measures: resultMeasures, time: 1000, status: "SUCCESS" }] : [],
});

const measured: SocketData = {
  ...idle,
  bundleId: "com.example.shop",
  results: [buildResult("com.example.shop")],
};

const renderWebApp = (state?: SocketData, socket = new FakeClientSocket()) => {
  const { unmount } = render(<MeasureWebApp socket={socket} />);
  const receive = (event: string, ...args: unknown[]) => act(() => socket.receive(event, ...args));
  if (state) receive(SocketEvents.UPDATE_STATE, state);
  // What it has asked for since then
  const start = socket.emitted.length;

  return { socket, unmount, receive, getSent: () => socket.emitted.slice(start) };
};

const getTitle = () => screen.queryByRole("heading", { level: 1 })?.textContent;
/** The report has a header of its own, inside of the main part of the page. */
const getBar = () => {
  const [bar, ...others] = [...document.querySelectorAll("header")].filter(
    (header) => !header.closest("main")
  );
  expect(others).toHaveLength(0);

  return within(bar);
};
const getButtons = () =>
  getBar()
    .queryAllByRole("button")
    .map(({ textContent }) => textContent);
const click = (name: string) => fireEvent.click(screen.getByRole("button", { name }));
const choose = (name: string) => fireEvent.click(screen.getByRole("option", { name }));

const SHOP = "Shop com.example.shop";
const FIREFOX = "Firefox org.mozilla.firefox";

describe("<MeasureWebApp />", () => {
  it("asks for the state, that may have been sent before the page could listen", () => {
    const { socket, receive } = renderWebApp();
    expect(socket.emitted).toEqual([[SocketEvents.REQUEST_STATE]]);
    expect(getTitle()).toBe("Which app do you want to measure?");
    expect(screen.queryByTestId("device")).toBeNull();
    expect(document.title).toBe("Lantern");

    receive(SocketEvents.UPDATE_STATE, idle);
    expect(screen.getByTestId("device").textContent).toBe("iOS · iPhone 15 Pro");
    expect(screen.getAllByRole("option")).toHaveLength(2);
    expect(document.title).toBe("Lantern · iOS");
  });

  it("starts measuring the chosen app without waiting for the CLI", () => {
    const { getSent } = renderWebApp(idle);
    choose(SHOP);

    expect(getSent()).toEqual([[SocketEvents.START, "com.example.shop"]]);
    expect(getTitle()).toBe("Waiting for Shop");
    // So that a second click cannot start a second run
    expect(screen.queryAllByRole("option")).toEqual([]);
    expect(getButtons()).toEqual(["Stop measuring"]);
  });

  it("shows the measures as they come, until it is told to stop", () => {
    const { getSent, receive } = renderWebApp(idle);
    choose(SHOP);
    const running = {
      ...measured,
      isMeasuring: true,
      results: [buildResult("com.example.shop", [])],
    };
    receive(SocketEvents.UPDATE_STATE, running);
    expect(getTitle()).toBe("Waiting for Shop");

    receive(SocketEvents.ADD_MEASURES, measures);
    expect(getBar().getByText("Measuring")).toBeTruthy();
    expect(getBar().getByText("Shop")).toBeTruthy();
    expect(screen.getByTestId("score")).toBeTruthy();
    // There is nothing to conclude yet
    expect(getTitle()).toBeUndefined();

    click("Stop measuring");
    expect(getSent().at(-1)).toEqual([SocketEvents.STOP]);
    receive(SocketEvents.UPDATE_STATE, measured);
    expect(getTitle()).toContain("locked for");
    expect(getButtons()).toEqual(["Clear results", "Measure another app", "Measure again"]);
  });

  it("ignores measures that come before the state they belong to", () => {
    const { receive } = renderWebApp();
    receive(SocketEvents.ADD_MEASURES, measures);

    expect(getTitle()).toBe("Which app do you want to measure?");
  });

  it("measures the same app again next to the results there are", () => {
    const { getSent } = renderWebApp(measured);
    click("Measure again");

    expect(getSent()).toEqual([[SocketEvents.START, "com.example.shop"]]);
    expect(getBar().getByText("Waiting for")).toBeTruthy();
    // The new run is left out as long as it has nothing to show, and the others are not live
    expect(screen.getAllByTestId("score")).toHaveLength(1);
    expect(getTitle()).toContain("locked for");
  });

  it("measures another app next to the results there are", () => {
    const { getSent } = renderWebApp(measured);
    click("Measure another app");
    const dialog = screen.getByRole("dialog", { name: "Measure another app" });
    expect(within(dialog).getAllByRole("option")).toHaveLength(2);

    choose(FIREFOX);
    expect(getSent()).toEqual([[SocketEvents.START, "org.mozilla.firefox"]]);
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(getBar().getByText("Firefox")).toBeTruthy();
    expect(screen.getAllByTestId("score")).toHaveLength(1);
  });

  it("changes nothing when no other app is chosen", () => {
    const { getSent } = renderWebApp(measured);
    click("Measure another app");
    click("Close");

    expect(screen.queryByRole("dialog")).toBeNull();
    expect(getSent()).toEqual([]);
  });

  it("names the app to measure again once there are several", () => {
    const { receive } = renderWebApp({
      ...measured,
      results: [buildResult("com.example.shop"), buildResult("com.example.shop (2)")],
    });
    expect(getButtons()).toContain("Measure again");

    receive(SocketEvents.UPDATE_STATE, {
      ...measured,
      bundleId: "org.mozilla.firefox",
      results: [buildResult("com.example.shop"), buildResult("org.mozilla.firefox")],
    });
    expect(getButtons()).toContain("Measure Firefox again");
  });

  it("starts over", () => {
    const { getSent, receive } = renderWebApp(measured);
    click("Clear results");
    expect(getSent()).toEqual([[SocketEvents.RESET]]);

    receive(SocketEvents.UPDATE_STATE, { ...measured, results: [] });
    expect(getTitle()).toBe("Which app do you want to measure?");
  });

  it("keeps an error on top of the page until it is closed", () => {
    const { receive } = renderWebApp(measured);
    receive(SocketEvents.SEND_ERROR, "The profiler stopped");

    const dialog = screen.getByRole("dialog", { name: "Something went wrong" });
    expect(dialog.textContent).toContain("The profiler stopped");
    click("Close");
    expect(screen.queryByRole("dialog")).toBeNull();

    // The same one can come again
    receive(SocketEvents.SEND_ERROR, "The profiler stopped");
    expect(screen.getByRole("dialog", { name: "Something went wrong" })).toBeTruthy();
  });

  it("hangs up when it goes away", () => {
    const { socket, unmount } = renderWebApp(idle);
    expect(socket.connected).toBe(true);

    unmount();
    expect(socket.connected).toBe(false);
  });

  describe("the open app", () => {
    const waitFor = (time: number) => act(() => jest.advanceTimersByTime(time));
    afterEach(() => {
      jest.useRealTimers();
    });

    it("is asked for as long as there is an app to choose", () => {
      jest.useFakeTimers();
      const { getSent, receive } = renderWebApp(idle);
      waitFor(6000);
      expect(getSent()).toEqual([[SocketEvents.LIST_APPS], [SocketEvents.LIST_APPS]]);

      receive(SocketEvents.UPDATE_STATE, measured);
      waitFor(6000);
      expect(getSent()).toHaveLength(2);

      click("Measure another app");
      waitFor(3000);
      expect(getSent()).toHaveLength(3);
    });

    it("is not asked for before there is a connection: the CLI tells it by itself then", () => {
      jest.useFakeTimers();
      class ConnectingSocket extends FakeClientSocket {
        get connected() {
          return false;
        }
      }
      const { getSent } = renderWebApp(idle, new ConnectingSocket());

      waitFor(6000);
      expect(getSent()).toEqual([]);
    });
  });

  describe("without the CLI", () => {
    it("tells whether it was stopped or taken over by another page", () => {
      const stopped = renderWebApp(idle);
      stopped.receive(SocketEvents.DISCONNECT, TRANSPORT_CLOSE_REASON);
      expect(getTitle()).toBe("Lantern is not running any more");
      expect(screen.queryAllByRole("option")).toEqual([]);
      stopped.unmount();

      const replaced = renderWebApp(idle);
      replaced.receive(SocketEvents.DISCONNECT, SERVER_DISCONNECT_REASON);
      expect(getTitle()).toBe("Lantern is open in another tab");
      expect(screen.queryAllByRole("option")).toEqual([]);
    });

    it("keeps the results, but offers nothing that it cannot do", () => {
      const { receive } = renderWebApp(measured);
      click("Measure another app");
      receive(SocketEvents.DISCONNECT, TRANSPORT_CLOSE_REASON);

      expect(screen.queryByRole("dialog")).toBeNull();
      expect(getButtons()).toEqual([]);
      expect(getBar().getByText(/^Lantern is not running any more\. Start it again/)).toBeTruthy();
      expect(screen.getByTestId("score")).toBeTruthy();
    });
  });
});
