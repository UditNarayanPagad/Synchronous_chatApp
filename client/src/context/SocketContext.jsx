import { createContext, useContext, useEffect, useState } from "react";
import { io } from "socket.io-client";
import { toast } from "sonner";
import { useAppStore } from "@/store";
import { HOST } from "@/utils/constants";

const SocketContext = createContext(null);
export const useSocket = () => useContext(SocketContext);

export const SocketProvider = ({ children }) => {
  const user = useAppStore(state => state.userInfo?.id);
  const [socket, setSocket] = useState(null);

  useEffect(() => {
    if (!user) return;
    const connection = io(HOST || undefined, { withCredentials: true });
    setSocket(connection);
    const refreshUnread = () => useAppStore.getState().getUnread().catch(console.error);
    const refreshChannels = () => useAppStore.getState().getChannels().catch(console.error);
    connection.on("connect", () => {
      refreshUnread();
      refreshChannels();
      useAppStore.getState().getContacts().catch(console.error);
    });
    connection.on("chat:message", message => {
      const state = useAppStore.getState();
      state.receiveMessage(message);
      refreshUnread();
      if (message.channelId) {
        const channel = state.channels.find(item => item._id === message.channelId);
        const aliases = [state.userInfo?.email, state.userInfo?.email?.split("@")[0]].filter(Boolean);
        const mentions = message.content?.match(/@[\w.+@-]+/g) ?? [];
        const mentioned = mentions.some(value => aliases.includes(value.slice(1).toLowerCase()));
        if (mentioned && message.sender?._id !== user && !state.unread[`channel:${message.channelId}`]?.muted) {
          toast.info(`You were mentioned in ${channel?.name ?? "a channel"}`);
        }
      }
    });
    connection.on("chat:update", message => {
      useAppStore.getState().receiveMessage(message, true);
      refreshUnread();
    });
    connection.on("chat:channels", () => {
      refreshChannels();
      refreshUnread();
    });
    connection.on("chat:state", refreshUnread);
    return () => {
      connection.disconnect();
      setSocket(null);
      useAppStore.getState().clearChatSession();
    };
  }, [user]);

  return <SocketContext.Provider value={socket}>{children}</SocketContext.Provider>;
};
