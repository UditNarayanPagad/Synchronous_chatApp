import { createContext, useContext, useEffect, useRef, useState } from "react";
import { io } from "socket.io-client";
import { alertUser, personName } from "@/lib/notifications";
import { chatKey, idOf, messageKey } from "@/lib/chat-api";
import { useNavigate } from "react-router-dom";
import { useAppStore } from "@/store";
import { HOST } from "@/utils/constants";

const SocketContext = createContext(null);
export const useSocket = () => useContext(SocketContext);

export const SocketProvider = ({ children }) => {
  const navigate = useNavigate();
  const navigation = useRef(navigate);
  useEffect(() => { navigation.current = navigate; }, [navigate]);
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
      if (idOf(message.sender) === user) return;
      refreshUnread();
      if (!message.channelId) connection.emit("chat:received", message._id);
      const key = messageKey(message, user);
      if (state.unread[key]?.muted) return;
      if (!document.hidden && key === chatKey(state.selectedChatType, state.selectedChatData?._id)) return;
      const channel = state.channels.find(item => item._id === message.channelId);
      const aliases = [state.userInfo?.email, state.userInfo?.email?.split("@")[0]].filter(Boolean).map(value => value.toLowerCase());
      const mentions = message.content?.match(/@[\w.+@-]+/g) ?? [];
      const mentioned = channel && mentions.some(value => aliases.includes(value.slice(1).toLowerCase()));
      const sender = personName(message.sender);
      const title = channel ? (mentioned ? `${sender} mentioned you in ${channel.name}` : `${sender} in ${channel.name}`) : sender;
      alertUser(title, {
        body: (message.content ?? message.filename ?? "New message").slice(0, 140),
        tag: key,
        onOpen: () => {
          const current = useAppStore.getState();
          if (current.userInfo?.id !== user) return;
          const target = message.channelId
            ? current.channels.find(item => item._id === message.channelId) : message.sender;
          if (target?._id) {
            current.setSelectedChatType(message.channelId ? "channel" : "contact");
            current.setSelectedChatData(target);
          }
          navigation.current("/chat");
        },
      });
    });
    connection.on("chat:pending-delivery", ids => connection.emit("chat:received", ids));
    connection.on("chat:delivered", receipt => useAppStore.getState().setDelivered(receipt));
    connection.on("chat:read", ({ peer, ...cursor }) => useAppStore.getState().setReadThrough(peer, cursor));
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
