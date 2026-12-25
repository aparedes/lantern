import { act, waitFor } from "@testing-library/react";
import { render } from "ink-testing-library";
import { afterAll, afterEach, beforeAll, describe, expect, it, mock, spyOn } from "bun:test";
import {
  MOCK_START_DELAY,
  mockMeasure,
  PerformancePollingMock,
} from "@lantern/e2e/src/utils/test/PerformancePollingMock";
import { Logger, LogLevel } from "@lantern/logger";
import { profiler } from "@lantern/profiler";
import { AppInfo } from "@lantern/types";
import { loadInk } from "../../server/ink";
import { ServerSocketConnectionApp } from "../../server/ServerSocketConnectionApp";
import { SocketData, SocketEvents } from "../../socket/socketInterface";
import { FakeServerSocket } from "../utils/FakeSocket";

const polling = new PerformancePollingMock();

const install = spyOn(profiler, "installProfilerOnDevice").mockResolvedValue(undefined);
spyOn(profiler, "detectDeviceRefreshRate").mockResolvedValue(60);
spyOn(profiler, "resolveDevice").mockResolvedValue({
  id: "serial",
  name: "Pixel 7",
  platform: "android",
});

const APPS: AppInfo[] = [{ bundleId: "com.example", name: "com.example", isRunning: true }];
const listApps = spyOn(profiler, "listApps").mockResolvedValue(APPS);

spyOn(profiler, "startSession").mockImplementation(polling.start);

Logger.setLogLevel(LogLevel.SILENT);

const getErrors = ({ emitted }: FakeServerSocket) =>
  emitted.filter(([event]) => event === SocketEvents.SEND_ERROR).map(([, message]) => message);

const getState = ({ emitted }: FakeServerSocket) =>
  emitted.filter(([event]) => event === SocketEvents.UPDATE_STATE).at(-1)?.[1] as SocketData;

describe("ServerSocketConnectionApp", () => {
  let cli: ReturnType<typeof render> | undefined;

  beforeAll(async () => {
    await loadInk();
  });
  afterEach(() => {
    act(() => cli?.unmount());
    cli = undefined;
    // A run still going would pass for the one the next test starts
    polling.end("the test is over");
    polling.reset();
    listApps.mockReset();
    listApps.mockResolvedValue(APPS);
    install.mockResolvedValue(undefined);
  });
  afterAll(() => mock.restore());

  /** A page connects, replacing the one connected so far (if any) */
  const connect = () => {
    const socket = new FakeServerSocket();
    const app = <ServerSocketConnectionApp socket={socket} url="http://localhost:3000" />;
    act(() => {
      if (cli) cli.rerender(app);
      else cli = render(app);
    });

    return socket;
  };

  const startMeasuring = async (socket: FakeServerSocket) => {
    act(() => socket.receive(SocketEvents.START, "com.example"));
    await waitFor(() => expect(polling.isStarted()).toBe(true));
  };

  const EXIT_REASON = "lantern-android-profiler exited unexpectedly (code 255)";
  const EXIT_ERROR = `The profiler stopped while it was measuring: ${EXIT_REASON}`;

  it("reports a profiler exiting on its own, keeps its measures and can start again", async () => {
    const socket = connect();
    await startMeasuring(socket);
    act(() => polling.emit(mockMeasure(500)));
    expect(getErrors(socket)).toEqual([]);

    act(() => polling.end(EXIT_REASON));

    await waitFor(() => expect(getErrors(socket)).toEqual([EXIT_ERROR]));
    await waitFor(() => expect(getState(socket).isMeasuring).toBe(false));
    const [result] = getState(socket).results;
    expect(result.iterations[0].measures.map(({ time }) => time)).toEqual([0, 500]);
    // What runs next to the profiler (atrace) must not get in the way of the next run
    expect(polling.sessions[0].disposeCalls).toBe(1);

    await startMeasuring(socket);

    expect(getState(socket).isMeasuring).toBe(true);
    expect(getState(socket).results.map(({ name }) => name)).toEqual([
      "com.example",
      "com.example (2)",
    ]);
    expect(getErrors(socket)).toHaveLength(1);
  });

  it("reports it to the page connected by then", async () => {
    const socket = connect();
    await startMeasuring(socket);

    // The page gets reloaded while measuring
    socket.disconnect();
    const reloaded = connect();
    expect(getState(reloaded).isMeasuring).toBe(true);
    act(() => polling.end(EXIT_REASON));

    await waitFor(() => expect(getErrors(reloaded)).toEqual([EXIT_ERROR]));
    await waitFor(() => expect(getState(reloaded).isMeasuring).toBe(false));
  });

  it("reports nothing when the run is stopped on request", async () => {
    const socket = connect();
    await startMeasuring(socket);

    act(() => socket.receive(SocketEvents.STOP));
    await waitFor(() => expect(getState(socket).isMeasuring).toBe(false));
    await act(async () => {
      await polling.sessions[0].ended;
    });

    expect(polling.sessions[0].disposeCalls).toBe(1);
    expect(getErrors(socket)).toEqual([]);
  });

  it("knows what the run going on is measured on", async () => {
    const socket = connect();
    await startMeasuring(socket);

    expect(getState(socket)).toMatchObject({
      isMeasuring: true,
      bundleId: "com.example",
      results: [
        {
          name: "com.example",
          specs: { refreshRate: 60, platform: "android", deviceName: "Pixel 7" },
        },
      ],
    });
  });

  it("leaves nothing of a run that is stopped before its first measure", async () => {
    polling.emitsMeasureOnStart = false;
    const socket = connect();
    await startMeasuring(socket);
    expect(getState(socket).results).toHaveLength(1);

    act(() => socket.receive(SocketEvents.STOP));

    await waitFor(() => expect(getState(socket).isMeasuring).toBe(false));
    expect(getState(socket).results).toEqual([]);
  });

  it("does not take the last measures of a run for the ones of the next", async () => {
    const socket = connect();
    await startMeasuring(socket);
    const [firstSession] = polling.sessions;
    act(() => socket.receive(SocketEvents.STOP));

    polling.emitsMeasureOnStart = false;
    act(() => socket.receive(SocketEvents.START, "com.other"));
    await waitFor(() => expect(polling.sessions).toHaveLength(2));
    act(() => firstSession.emit(mockMeasure(500)));

    act(() => socket.receive(SocketEvents.REQUEST_STATE));
    expect(
      getState(socket).results.map(({ name, iterations }) => [name, iterations.length])
    ).toEqual([
      ["com.example", 1],
      ["com.other", 0],
    ]);
  });

  it("measures nothing when it is stopped before the profiler is ready", async () => {
    const { promise, resolve } = Promise.withResolvers<void>();
    install.mockReturnValue(promise);
    const socket = connect();
    act(() => socket.receive(SocketEvents.START, "com.example"));
    act(() => socket.receive(SocketEvents.STOP));

    await act(async () => {
      resolve();
      await Bun.sleep(MOCK_START_DELAY * 2);
    });

    expect(polling.sessions).toEqual([]);
    expect(getState(socket)).toMatchObject({ isMeasuring: false, results: [] });
  });

  it("goes on with a run when the one before it, stopped meanwhile, fails", async () => {
    const { promise, reject } = Promise.withResolvers<void>();
    install.mockReturnValueOnce(promise);
    const socket = connect();
    act(() => socket.receive(SocketEvents.START, "com.other"));
    act(() => socket.receive(SocketEvents.STOP));
    await startMeasuring(socket);

    await act(async () => {
      reject(new Error("no space left on device"));
      await Bun.sleep(0);
    });

    expect(getErrors(socket)).toEqual(["no space left on device"]);
    expect(getState(socket).isMeasuring).toBe(true);
    expect(getState(socket).results.map(({ name }) => name)).toEqual(["com.example"]);
  });

  it("starts over on request, even while measuring", async () => {
    const socket = connect();
    await startMeasuring(socket);

    act(() => socket.receive(SocketEvents.RESET));

    await waitFor(() => expect(getState(socket).results).toEqual([]));
    expect(getState(socket).isMeasuring).toBe(false);
    expect(polling.sessions[0].disposeCalls).toBe(1);
  });

  describe("apps", () => {
    const countStates = ({ emitted }: FakeServerSocket) =>
      emitted.filter(([event]) => event === SocketEvents.UPDATE_STATE).length;
    const waitForList = async (count: number) => {
      await waitFor(() => expect(listApps).toHaveBeenCalledTimes(count));
      // The answer of the device has to make its way to the page
      await act(async () => {
        await Promise.allSettled(listApps.mock.results.map(({ value }) => value));
      });
    };

    it("are listed as soon as a page is there", async () => {
      const socket = connect();
      expect(getState(socket)).toMatchObject({ deviceName: null, apps: null });
      await waitForList(1);

      expect(getState(socket)).toMatchObject({ deviceName: "Pixel 7", apps: APPS });
    });

    it("are listed again when the page asks, that only hears of what is new", async () => {
      const socket = connect();
      await waitForList(1);
      const count = countStates(socket);

      act(() => socket.receive(SocketEvents.LIST_APPS));
      await waitForList(2);
      expect(countStates(socket)).toBe(count);

      const otherApps = [{ ...APPS[0], isRunning: false }];
      listApps.mockResolvedValue(otherApps);
      act(() => socket.receive(SocketEvents.LIST_APPS));
      await waitForList(3);
      expect(countStates(socket)).toBe(count + 1);
      expect(getState(socket).apps).toEqual(otherApps);
    });

    it("are not asked for as long as the device has not answered", async () => {
      const { promise, resolve } = Promise.withResolvers<AppInfo[]>();
      listApps.mockReturnValue(promise);
      const socket = connect();
      await waitFor(() => expect(listApps).toHaveBeenCalledTimes(1));

      act(() => socket.receive(SocketEvents.LIST_APPS));
      act(() => socket.receive(SocketEvents.LIST_APPS));
      resolve(APPS);
      await waitForList(1);
      expect(getState(socket).apps).toEqual(APPS);

      act(() => socket.receive(SocketEvents.LIST_APPS));
      await waitForList(2);
    });

    it("stay the ones known so far when the device does not answer any more", async () => {
      const socket = connect();
      await waitForList(1);

      listApps.mockRejectedValue(new Error("device not found"));
      act(() => socket.receive(SocketEvents.LIST_APPS));
      await waitForList(2);
      expect(getState(socket)).toMatchObject({ apps: APPS, appsError: "device not found" });
      // The page shows it next to the apps: it is not in the way of anything
      expect(getErrors(socket)).toEqual([]);

      listApps.mockResolvedValue(APPS);
      act(() => socket.receive(SocketEvents.LIST_APPS));
      await waitForList(3);
      expect(getState(socket)).toMatchObject({ apps: APPS, appsError: null });
    });

    it("are left alone during a run, and listed again after it", async () => {
      const socket = connect();
      await waitForList(1);
      await startMeasuring(socket);

      act(() => socket.receive(SocketEvents.LIST_APPS));
      expect(listApps).toHaveBeenCalledTimes(1);

      act(() => socket.receive(SocketEvents.STOP));
      await waitForList(2);
    });

    it("are not taken from a device that has started to measure", async () => {
      const socket = connect();
      await waitForList(1);
      const { promise, resolve } = Promise.withResolvers<AppInfo[]>();
      listApps.mockReturnValue(promise);
      act(() => socket.receive(SocketEvents.LIST_APPS));
      await waitFor(() => expect(listApps).toHaveBeenCalledTimes(2));

      await startMeasuring(socket);
      resolve([]);
      await waitForList(2);
      act(() => socket.receive(SocketEvents.REQUEST_STATE));
      expect(getState(socket).apps).toEqual(APPS);
    });
  });
});
