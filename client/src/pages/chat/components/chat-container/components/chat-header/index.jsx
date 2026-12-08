import { ArrowLeft, Phone, Search, Settings, Video, X } from "lucide-react";
import { Avatar, AvatarImage } from "@radix-ui/react-avatar";
import { useState } from "react";
import { getColor } from "@/lib/utils";
import { personName } from "@/lib/notifications";
import { useAppStore } from "@/store";
import { useVoiceCall } from "@/features/voice-call";
import ChannelSettings from "./channel-settings";

export default function ChatHeader({ searchOpen, onSearch }) {
  const { closeChat, selectedChatType, selectedChatData } = useAppStore();
  const { start, busy, ready } = useVoiceCall();
  const [settings, setSettings] = useState(false);
  const channel = selectedChatType === "channel";
  const name = channel ? selectedChatData.name : personName(selectedChatData);
  const subtitle = channel ? "Channel" : selectedChatData.firstName ? selectedChatData.email : "Direct message";
  return <>
    <header className="flex min-h-16 min-w-0 shrink-0 items-center gap-2 border-b border-white/10 bg-[#22232d] px-2 md:px-4">
      <button type="button" className="chat-icon chat-back" aria-label="Back to chats" onClick={closeChat}><ArrowLeft size={21} /></button>
      <Avatar className="grid h-9 w-9 shrink-0 place-items-center overflow-hidden rounded-full bg-violet-900">
        {selectedChatData.image?.path ?
          <AvatarImage src={selectedChatData.image.path} alt="" className="h-full w-full object-cover" /> :
          <span className={`grid h-full w-full place-items-center rounded-full uppercase ${getColor(channel ? 1 : selectedChatData.color)}`}>
            {name?.[0]}
          </span>}
      </Avatar>
      <div className="min-w-0 flex-1">
        <h1 className="truncate text-sm font-semibold sm:text-base">{name}</h1>
        <p className="truncate text-xs text-zinc-400">{subtitle}</p>
      </div>
      {channel ?
        <button type="button" className="chat-icon" aria-label="Channel settings" title="Channel settings"
          aria-expanded={settings} onClick={() => setSettings(open => !open)}><Settings size={19} /></button> :
        <><button type="button" className="chat-icon" aria-label="Start voice call" title="Start voice call"
          disabled={!ready || busy} onClick={() => start(selectedChatData)}><Phone size={19} /></button>
        <button type="button" className="chat-icon" aria-label="Start video call" title="Start video call"
          disabled={!ready || busy} onClick={() => start(selectedChatData, "video")}><Video size={19} /></button></>}
      <button type="button" className="chat-icon" aria-label={searchOpen ? "Hide conversation search" : "Search conversation"}
        title="Search conversation" aria-expanded={searchOpen} onClick={onSearch}><Search size={20} /></button>
      <button type="button" className="chat-icon !hidden md:!inline-grid" aria-label="Close conversation"
        title="Close conversation" onClick={closeChat}><X size={20} /></button>
    </header>
    {settings && channel && <ChannelSettings />}
  </>;
}
