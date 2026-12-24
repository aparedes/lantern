import { ClientToServerEvents, ServerToClientEvents } from "../../socket/socketInterface";
import { TypedSocketBase } from "../../socket/typedSocket";

/** The server's end of a connection: records what is sent, and lets a test play the client. */
export class FakeServerSocket extends TypedSocketBase<ServerToClientEvents, ClientToServerEvents> {
  readonly emitted: [event: string, ...args: unknown[]][] = [];
  private isOpen = true;

  get connected() {
    return this.isOpen;
  }

  emit(event: string, ...args: unknown[]) {
    // Like the real one: nothing gets through once the page is gone
    if (this.isOpen) this.emitted.push([event, ...args]);
  }

  disconnect() {
    this.isOpen = false;
  }

  receive(event: string, ...args: unknown[]) {
    this.dispatch(event, args);
  }
}
