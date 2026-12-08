import { useEffect, useState } from "react";
import { useSocket } from "@/context/SocketContext";

export function usePresence(contact) {
  const socket = useSocket();
  const [status, setStatus] = useState(null);

  useEffect(() => {
    if (!socket || !contact) return;
    const subscribe = () => socket.emit("presence:watch", contact);
    const receive = update => {
      if (update.user === contact) setStatus(update);
    };
    const clear = () => setStatus(null);
    socket.on("connect", subscribe);
    socket.on("disconnect", clear);
    socket.on("presence:update", receive);
    if (socket.connected) subscribe();
    return () => {
      socket.off("connect", subscribe);
      socket.off("disconnect", clear);
      socket.off("presence:update", receive);
      if (socket.connected) socket.emit("presence:watch", null);
    };
  }, [contact, socket]);

  return status?.user === contact ? status : null;
}
