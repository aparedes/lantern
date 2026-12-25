import {
  ClientToServerEvents,
  ServerToClientEvents,
  SocketLifecycleEvents,
} from "../../socket/socketInterface";
import { SocketEventMap, TypedSocketBase } from "../../socket/typedSocket";

/** One end of a connection: records what is sent, and lets a test play the other end. */
class FakeSocket<
  EmitEvents extends SocketEventMap,
  ListenEvents extends SocketEventMap,
> extends TypedSocketBase<EmitEvents, ListenEvents> {
  readonly emitted: [event: string, ...args: unknown[]][] = [];
  private isOpen = true;

  get connected() {
    return this.isOpen;
  }

  emit(event: string, ...args: unknown[]) {
    // Like the real ones: nothing gets through once the other end is gone
    if (this.isOpen) this.emitted.push([event, ...args]);
  }

  disconnect() {
    this.isOpen = false;
  }

  receive(event: string, ...args: unknown[]) {
    this.dispatch(event, args);
  }
}

export class FakeServerSocket extends FakeSocket<ServerToClientEvents, ClientToServerEvents> {}

export class FakeClientSocket extends FakeSocket<
  ClientToServerEvents,
  ServerToClientEvents & SocketLifecycleEvents
> {
  close() {
    this.disconnect();
  }
}
