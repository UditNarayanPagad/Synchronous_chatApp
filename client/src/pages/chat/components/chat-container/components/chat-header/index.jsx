import { ArrowLeft, Phone, Search, Settings, Video, X } from "lucide-react";
import { ProfileAvatar, ProfileView } from "@/components/chat/profile-view";
import { useState } from "react";
import { personName } from "@/lib/notifications";
import { useAppStore } from "@/store";
import { usePresence } from "@/features/use-presence";
import { useVoiceCall } from "@/features/voice-call";
import ChannelSettings from "./channel-settings";

const lastSeenFormat = new Intl.DateTimeFormat(undefined, { dateStyle: "medium", timeStyle: "short" });

export default function ChatHeader({ searchOpen, onSearch }) {
  const { closeChat, selectedChatType, selectedChatData } = useAppStore();
  const { start, busy, ready } = useVoiceCall();
  const [settings, setSettings] = useState(false);
  const channel = selectedChatType === "channel";
  const name = channel ? selectedChatData.name : personName(selectedChatData);
  const presence = usePresence(channel ? null : selectedChatData._id);
  let subtitle = channel ? "Channel" : selectedChatData.firstName ? selectedChatData.email : "Direct message";
  if (presence) {
    subtitle = presence.online ? "Online" : presence.lastSeenAt
      ? `Last seen ${lastSeenFormat.format(new Date(presence.lastSeenAt))}` : "Offline";
  }
  return <>
    <header className="flex min-h-16 min-w-0 shrink-0 items-center gap-2 border-b border-white/10 bg-[#22232d] px-2 md:px-4">
      <button type="button" className="chat-icon chat-back" aria-label="Back to chats" onClick={closeChat}><ArrowLeft size={21} /></button>
      {channel ? <div className="flex min-w-0 flex-1 items-center gap-2">
        <ProfileAvatar person={{ firstName: name }} className="h-9 w-9" />
        <div className="min-w-0">
          <h1 className="truncate text-sm font-semibold sm:text-base">{name}</h1>
          <p className="truncate text-xs text-zinc-400">{subtitle}</p>
        </div>
      </div> : <ProfileView person={selectedChatData}>
        <button type="button" aria-label={`View profile for ${name}`} title="View profile"
          className="flex min-w-0 flex-1 items-center gap-2 rounded-lg py-1 text-left hover:bg-white/5">
          <ProfileAvatar person={selectedChatData} className="h-9 w-9" />
          <div className="min-w-0">
            <h1 className="truncate text-sm font-semibold sm:text-base">{name}</h1>
            <p role="status" title={subtitle} className={`truncate text-xs ${presence?.online ? "text-emerald-300" : "text-zinc-400"}`}>
              {presence?.online && <span aria-hidden="true" className="mr-1 inline-block h-1.5 w-1.5 rounded-full bg-emerald-400" />}
              {subtitle}
            </p>
          </div>
        </button>
      </ProfileView>}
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
