import { io } from "socket.io-client";

import { SOCKET_URL } from "./config";

export function createSocketClient(token) {
  return io(SOCKET_URL, {
    transports: ["websocket"],
    auth: { token },
    withCredentials: true,
  });
}
