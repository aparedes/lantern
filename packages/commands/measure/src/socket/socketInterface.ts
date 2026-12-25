import { AppInfo, Measure, Platform, TestCaseResult } from "@lantern/types";
import type { TypedSocket } from "./typedSocket";

export interface SocketData {
  isMeasuring: boolean;
  /** The app of the last run, the one going on included. */
  bundleId: string | null;
  /** While measuring, the last one is the result of the run going on. */
  results: TestCaseResult[];
  platform: Platform;
  /** What tells the device apart from another one, e.g. "Pixel 7". Null until it has answered. */
  deviceName: string | null;
  /** What can be measured, see `Profiler.listApps`. Null until the device has answered. */
  apps: AppInfo[] | null;
  /** Why the apps could not be listed the last time. */
  appsError: string | null;
}

export interface ServerToClientEvents {
  updateState: (state: SocketData) => void;
  /**
   * Measures appended to the single iteration of the last result since the previous
   * `updateState` / `addMeasures` on this connection.
   */
  addMeasures: (measures: Measure[]) => void;
  sendError(error: unknown): void;
}

export interface ClientToServerEvents {
  start: (bundleId: string) => void;
  stop: () => void;
  reset: () => void;
  /** Asks for an up-to-date list of the apps: which one is open changes all the time. */
  listApps: () => void;
  /**
   * Asks for a full `updateState`. Sent by the web app once its listeners are registered: the
   * state the server pushes on connect can land before that, and deltas alone never catch up.
   */
  requestState: () => void;
}

/**
 * Connection lifecycle, dispatched locally by the web app client (never sent over the wire).
 * socket.io reserved the same two event names, so listeners did not have to change.
 */
export interface SocketLifecycleEvents {
  connect: () => void;
  disconnect: (reason: string) => void;
}

/** The measure server's end of the connection with the (single) web app client. */
export type SocketType = TypedSocket<ServerToClientEvents, ClientToServerEvents>;

/** The web app's end of the same connection. */
export type ClientSocketType = TypedSocket<
  ClientToServerEvents,
  ServerToClientEvents & SocketLifecycleEvents
> & {
  /** Closes the connection for good — no reconnection attempt follows. */
  close(): void;
};

export enum SocketEvents {
  START = "start",
  STOP = "stop",
  RESET = "reset",
  LIST_APPS = "listApps",
  REQUEST_STATE = "requestState",
  UPDATE_STATE = "updateState",
  ADD_MEASURES = "addMeasures",
  SEND_ERROR = "sendError",
  CONNECT = "connect",
  DISCONNECT = "disconnect",
}
