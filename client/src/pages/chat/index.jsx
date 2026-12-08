import { useAppStore } from "@/store";
import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { toast } from "sonner";
import ContactsContainer from "./components/contacts-container";
import EmptyChatConatiner from "./components/empty-chat-container";
import SidebarResize, { sidebarWidth } from "./components/sidebar-resize";
import ChatContainer from "./components/chat-container";

const Chat = () => {
  const {
    userInfo,
    selectedChatType,
    fileUploading,
    fileDownloading,
    fileUploadProgress,
    fileDownloadProgress,
  } = useAppStore();
  const navigate = useNavigate();
  const [width, setWidth] = useState(() => {
    try {
      const saved = Number(localStorage.getItem("chat-sidebar-width"));
      if (saved > 0 && Number.isFinite(saved)) return sidebarWidth.clamp(saved);
    } catch { /* The sidebar still works without local storage. */ }
    return sidebarWidth.initial;
  });
  useEffect(() => {
    try { localStorage.setItem("chat-sidebar-width", String(width)); }
    catch { /* Preferences are optional. */ }
  }, [width]);
  useEffect(() => {
    if (!userInfo.profileSetup) {
      toast("Please setup profile to continue.");
      navigate("/profile");
    }
  }, [userInfo, navigate]);
   
  return (
    <div className={`chat-layout ${selectedChatType ? "chat-layout--open" : ""}`} style={{ "--chat-sidebar-width": `${width}px` }}>
      {fileUploading && <div className="fixed top-0 z-[1000] left-0 h-[100vh] w-[100vw] backdrop-blur-lg flex items-center justify-center ">
        <h5 className="text-5xl animate-pulse"> Uploading file </h5>
        {fileUploadProgress}%
      </div> }
      {fileDownloading && <div className="fixed top-0 z-[1000] left-0 h-[100vh] w-[100vw] backdrop-blur-lg flex items-center justify-center ">
        <h5 className="text-5xl animate-pulse"> Downloading file </h5>
        {fileDownloadProgress}%
      </div> }
      <aside className="chat-sidebar"><ContactsContainer /><SidebarResize width={width} onResize={setWidth} /></aside>
      {selectedChatType === undefined ? (
        <EmptyChatConatiner />
      ) : (
        <ChatContainer />
      )}
    </div>
  );
};

export default Chat;
