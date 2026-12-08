import { useAppStore } from "@/store";
import ChatHeader from "./components/chat-header"
import MessageBar from "./components/message-bar"
import MessageContainer from "./components/message-container"

const ChatContainer = () => {
  const key = useAppStore(state => `${state.selectedChatType}:${state.selectedChatData?._id}`);
  return (
    <div className="fixed top-0 w-[100vw] h-[100vh] bg-[#1b1c25] flex flex-col md:static md:flex-1 ">
      <ChatHeader key={key}/>
      <MessageContainer key={key}/>
      <MessageBar key={key}/>
    </div>
  )
}

export default ChatContainer