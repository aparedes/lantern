import { PerformanceMeasurer } from "@lantern/e2e";
import { Logger } from "@lantern/logger";
import { profiler, getPlatform, getDeviceSpecs } from "@lantern/profiler";
import React, { useCallback, useEffect } from "react";
import { HostAndPortInfo } from "./components/HostAndPortInfo";
import { SocketType, SocketEvents } from "../socket/socketInterface";
import {
  endRunReducer,
  setSpecsReducer,
  startRunReducer,
  updateMeasuresReducer,
  useSocketState,
} from "../socket/socketState";
import { useAppList } from "./useAppList";
import { useLogSocketEvents } from "../common/useLogSocketEvents";

export const ServerSocketConnectionApp = ({ socket, url }: { socket: SocketType; url: string }) => {
  useLogSocketEvents(socket);
  const [state, setState] = useSocketState(socket, getPlatform());
  const performanceMeasureRef = React.useRef<PerformanceMeasurer | null>(null);
  // A run outlives the connection it was started from (the page can be reloaded meanwhile): what
  // goes wrong with it is reported to the page connected by then
  const currentSocketRef = React.useRef(socket);
  useEffect(() => {
    currentSocketRef.current = socket;
  }, [socket]);

  const stop = useCallback(async () => {
    const measurer = performanceMeasureRef.current;
    // Cleared, not just stopped: a START still waiting on the install or the refresh rate checks
    // the ref to tell whether its run is still wanted, and would otherwise carry on. A measure
    // still on its way does the same: the last result is not the one of its run any more.
    performanceMeasureRef.current = null;
    measurer?.forceStop();
    setState(endRunReducer);
  }, [setState]);

  useAppList(socket, setState, state.isMeasuring);

  useEffect(() => {
    socket.on(SocketEvents.START, async (bundleId) => {
      setState((state) => startRunReducer(state, bundleId));

      const measurer = new PerformanceMeasurer(bundleId, {
        recordOptions: {
          record: false,
        },
      });
      performanceMeasureRef.current = measurer;
      const isWanted = () => performanceMeasureRef.current === measurer;

      try {
        // Both can take seconds (binary push, iOS tunnel bring-up): awaited, not blocking, so
        // the terminal UI and the socket stay responsive meanwhile
        await profiler.installProfilerOnDevice();
        const specs = await getDeviceSpecs();
        // Stopped (or restarted) while we were setting up
        if (!isWanted()) return;

        setState((state) => setSpecsReducer(state, specs));
        await measurer.start(() => {
          if (isWanted()) setState((state) => updateMeasuresReducer(state, measurer.measures));
        });
        // Rejects when the profiler never reports a first measure or exits early
        await measurer.waitUntilMeasuring();
        // Rejects when it exits later on: nothing else would tell that no more measures will come
        await measurer.waitUntilStopped();
      } catch (error) {
        // What runs next to the profiler (atrace) outlives it, and would disturb the next run
        measurer.forceStop();
        const message = error instanceof Error ? error.message : String(error);
        Logger.error(message);
        currentSocketRef.current.emit(SocketEvents.SEND_ERROR, message);
        if (isWanted()) setState(endRunReducer);
      }
    });

    socket.on(SocketEvents.STOP, stop);

    socket.on(SocketEvents.RESET, () => {
      stop();
      setState({
        results: [],
      });
    });

    return () => {
      socket.removeAllListeners(SocketEvents.START);
      socket.removeAllListeners(SocketEvents.STOP);
      socket.removeAllListeners(SocketEvents.RESET);
    };
  }, [setState, socket, stop]);

  return (
    <>
      <HostAndPortInfo url={url} platform={getPlatform()} />
    </>
  );
};
