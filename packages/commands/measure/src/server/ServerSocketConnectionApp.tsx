import { PerformanceMeasurer } from "@lantern/e2e";
import { Logger } from "@lantern/logger";
import { profiler, getPlatform, getDeviceSpecs } from "@lantern/profiler";
import { DeviceSpecs, Measure } from "@lantern/types";
import React, { useCallback, useEffect } from "react";
import { HostAndPortInfo } from "./components/HostAndPortInfo";
import { SocketType, SocketEvents } from "../socket/socketInterface";
import { useSocketState, updateMeasuresReducer, addNewResultReducer } from "../socket/socketState";
import { useBundleIdControls } from "./useBundleIdControls";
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
    // the ref to tell whether its run is still wanted, and would otherwise carry on and add an
    // empty result — a RESET would even repopulate the results it just cleared.
    performanceMeasureRef.current = null;
    measurer?.forceStop();
    setState({
      isMeasuring: false,
    });
  }, [setState]);

  useBundleIdControls(socket, setState, stop);

  useEffect(() => {
    const updateMeasures = (measures: Measure[]) =>
      setState((state) => updateMeasuresReducer(state, measures));
    const addNewResult = (bundleId: string, specs: DeviceSpecs) =>
      setState((state) =>
        addNewResultReducer(
          state,
          `${bundleId}${state.results.length > 0 ? ` (${state.results.length + 1})` : ""}`,
          specs
        )
      );

    socket.on(SocketEvents.START, async () => {
      setState({
        isMeasuring: true,
      });

      if (!state.bundleId) {
        Logger.error("No bundle id provided");
        return;
      }

      const measurer = new PerformanceMeasurer(state.bundleId, {
        recordOptions: {
          record: false,
        },
      });
      performanceMeasureRef.current = measurer;

      try {
        // Both can take seconds (binary push, iOS tunnel bring-up): awaited, not blocking, so
        // the terminal UI and the socket stay responsive meanwhile
        await profiler.installProfilerOnDevice();
        const specs = await getDeviceSpecs();
        // Stopped (or restarted) while we were setting up: this run is no longer wanted
        if (performanceMeasureRef.current !== measurer) return;

        addNewResult(state.bundleId, specs);
        await measurer.start(() => updateMeasures(measurer.measures || []));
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
        if (performanceMeasureRef.current === measurer) {
          setState({ isMeasuring: false });
        }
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
  }, [setState, socket, state.bundleId, stop]);

  return (
    <>
      <HostAndPortInfo url={url} platform={getPlatform()} />
    </>
  );
};
