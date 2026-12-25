import { Measure } from "@lantern/types";
import { useEffect, useState } from "react";
import { ClientSocketType, SocketData, SocketEvents } from "../socket/socketInterface";
import { appendMeasuresReducer, startRunReducer } from "../socket/socketState";

/** What the CLI knows, undefined until it has said so, and what can be asked of it. */
export const useMeasures = (socket: ClientSocketType) => {
  const [state, setState] = useState<SocketData>();

  useEffect(() => {
    // A delta can only follow a full state on the same connection; one arriving first is
    // ignored, and the full state requested below brings this client up to date
    const addMeasures = (measures: Measure[]) =>
      setState((current) => (current ? appendMeasuresReducer(current, measures) : current));

    socket.on(SocketEvents.UPDATE_STATE, setState);
    socket.on(SocketEvents.ADD_MEASURES, addMeasures);
    // The state the server sends on connect may have arrived before these listeners existed
    socket.emit(SocketEvents.REQUEST_STATE);

    return () => {
      socket.off(SocketEvents.UPDATE_STATE, setState);
      socket.off(SocketEvents.ADD_MEASURES, addMeasures);
    };
  }, [socket]);

  return {
    state,
    start: (bundleId: string) => {
      // Without waiting for the CLI to say so: a second click would start a second run
      setState((current) => (current ? startRunReducer(current, bundleId) : current));
      socket.emit(SocketEvents.START, bundleId);
    },
    stop: () => socket.emit(SocketEvents.STOP),
    reset: () => socket.emit(SocketEvents.RESET),
    refreshApps: () => {
      // Nothing to catch up on later: the CLI lists the apps by itself when the page connects
      if (socket.connected) socket.emit(SocketEvents.LIST_APPS);
    },
  };
};
