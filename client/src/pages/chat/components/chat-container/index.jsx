import { useState } from "react";
import { useAppStore } from "@/store";
import ChatHeader from "./components/chat-header";
import MessageBar from "./components/message-bar";
import MessageContainer from "./components/message-container";

function Conversation() {
  const [searchOpen, setSearchOpen] = useState(false);
  return (
    <main aria-label="Conversation" className="chat-pane chat-enter flex flex-col">
      <ChatHeader searchOpen={searchOpen} onSearch={() => setSearchOpen(open => !open)} />
      <MessageContainer searchOpen={searchOpen} onCloseSearch={() => setSearchOpen(false)} />
      <MessageBar />
    </main>
  );
}

export default function ChatContainer() {
  const key = useAppStore(state => `${state.selectedChatType}:${state.selectedChatData?._id}`);
  return <Conversation key={key} />;
}
