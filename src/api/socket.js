import { io } from "socket.io-client";

const SOCKET_URL = (import.meta.env.VITE_API_URL || "http://localhost:5000/api").replace(/\/api\/?$/, "");

export function createSocketClient(token) {
  return io(SOCKET_URL, {
    transports: ["websocket"],
    auth: { token },
    withCredentials: true,
  });
}
