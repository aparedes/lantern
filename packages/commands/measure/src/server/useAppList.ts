import { isDeepStrictEqual } from "node:util";
import { profiler } from "@lantern/profiler";
import { useEffect, useRef } from "react";
import { SocketType, SocketData, SocketEvents } from "../socket/socketInterface";

type AppList = Pick<SocketData, "deviceName" | "apps" | "appsError">;

const readAppList = async (): Promise<Partial<AppList>> => {
  try {
    const { name } = await profiler.resolveDevice();

    return { deviceName: name, apps: await profiler.listApps(), appsError: null };
  } catch (error) {
    // The apps known so far are still the best guess: the device may be back in a moment
    return { appsError: error instanceof Error ? error.message : "unknown error" };
  }
};

/** Tells the web app which apps there are to measure: when it connects, then whenever it asks. */
export const useAppList = (
  socket: SocketType,
  setState: (update: (state: SocketData) => SocketData) => void,
  isMeasuring: boolean
) => {
  const isListing = useRef(false);

  useEffect(() => {
    // An iOS device refuses to list its apps meanwhile
    if (isMeasuring) return;

    const listApps = async () => {
      // It can take longer than the web app waits before it asks again
      if (isListing.current) return;
      isListing.current = true;
      const appList = await readAppList();
      isListing.current = false;

      setState((state) => {
        // Listed while a run was starting: which app is open may have been refused already
        if (state.isMeasuring) return state;
        const newState = { ...state, ...appList };

        // Most of the time nothing has changed, and there is nothing to send
        return isDeepStrictEqual(newState, state) ? state : newState;
      });
    };

    socket.on(SocketEvents.LIST_APPS, listApps);
    listApps();

    return () => socket.removeAllListeners(SocketEvents.LIST_APPS);
  }, [setState, socket, isMeasuring]);
};
