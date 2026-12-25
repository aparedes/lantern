import { useEffect, useState } from "react";
import { Logger } from "@lantern/logger";
import { useLogSocketEvents } from "../common/useLogSocketEvents";
import { SERVER_DISCONNECT_REASON } from "../socket/protocol";
import { ClientSocketType, SocketEvents } from "../socket/socketInterface";
import { Disconnection } from "./disconnections";

/** The connection with the CLI: whether it is gone, and the errors that come through it. */
export const useConnection = (socket: ClientSocketType) => {
  useLogSocketEvents(socket);
  const [disconnection, setDisconnection] = useState<Disconnection>();
  const [error, setError] = useState<string>();

  useEffect(() => {
    const onDisconnect = (reason: string) => {
      Logger.info(`socket disconnected with reason: ${reason}`);
      setDisconnection(reason === SERVER_DISCONNECT_REASON ? "replaced" : "stopped");
    };

    socket.on(SocketEvents.DISCONNECT, onDisconnect);
    socket.on(SocketEvents.SEND_ERROR, setError);

    return () => {
      socket.off(SocketEvents.DISCONNECT, onDisconnect);
      socket.off(SocketEvents.SEND_ERROR, setError);
    };
  }, [socket]);

  useEffect(() => {
    return () => {
      socket.close();
    };
  }, [socket]);

  return { disconnection, error, dismissError: () => setError(undefined) };
};
