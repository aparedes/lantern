import { act, waitFor } from "@testing-library/react";
import { render } from "ink-testing-library";
import { afterAll, afterEach, beforeAll, describe, expect, it, mock, spyOn } from "bun:test";
import {
  mockMeasure,
  PerformancePollingMock,
} from "@lantern/e2e/src/utils/test/PerformancePollingMock";
import { Logger, LogLevel } from "@lantern/logger";
import { profiler } from "@lantern/profiler";
import { loadInk } from "../../server/ink";
import { ServerSocketConnectionApp } from "../../server/ServerSocketConnectionApp";
import { SocketData, SocketEvents } from "../../socket/socketInterface";
import { FakeServerSocket } from "../utils/FakeServerSocket";

const polling = new PerformancePollingMock();

spyOn(profiler, "installProfilerOnDevice").mockImplementation(async () => undefined);
spyOn(profiler, "detectDeviceRefreshRate").mockResolvedValue(60);
spyOn(profiler, "resolveDevice").mockResolvedValue({
  id: "serial",
  name: "Pixel 7",
  platform: "android",
});
spyOn(profiler, "listApps").mockResolvedValue([]);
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
    act(() => socket.receive(SocketEvents.SET_BUNDLE_ID, "com.example"));
    act(() => socket.receive(SocketEvents.START));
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
});
