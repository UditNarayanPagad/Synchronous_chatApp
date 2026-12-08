import { useEffect, useRef, useState } from "react";
import { GrAttachment } from "react-icons/gr";
import { MdEmojiEmotions } from "react-icons/md";
import { IoSend } from "react-icons/io5";
import EmojiPicker from "emoji-picker-react";
import { toast } from "sonner";
import { useAppStore } from "@/store";
import { useSocket } from "@/context/SocketContext";
import { chatApi, chatKey } from "@/lib/chat-api";
import { UPLOAD_FILE_ROUTE } from "@/utils/constants";

export default function MessageBar() {
  const emojiRef = useRef();
  const fileInputRef = useRef();
  const [message, setMessage] = useState("");
  const [emojiPickerOpen, setEmojiPickerOpen] = useState(false);
  const {
    selectedChatType, selectedChatData, reply, setReply, pending, putPending, clearPending,
    receiveMessage, userInfo, fileUploading, setFileUploading, setFileUploadProgress,
  } = useAppStore();
  const socket = useSocket();
  const key = chatKey(selectedChatType, selectedChatData._id);

  useEffect(() => {
    const closePicker = event => {
      if (!emojiRef.current?.contains(event.target)) setEmojiPickerOpen(false);
    };
    document.addEventListener("mousedown", closePicker);
    return () => document.removeEventListener("mousedown", closePicker);
  }, []);

  async function send(item) {
    const isCurrentUser = () => useAppStore.getState().userInfo?.id === userInfo.id;
    if (!isCurrentUser()) return;
    putPending({ ...item, status: "Sending…" });
    try {
      if (!socket?.connected) throw new Error("Disconnected");
      const result = await socket.timeout(8000).emitWithAck(item.event, item.payload);
      if (result.error) throw new Error(result.error);
      if (!isCurrentUser()) return;
      receiveMessage(result.message);
      clearPending(item.payload.clientId);
    } catch (error) {
      if (!isCurrentUser()) return;
      putPending({ ...item, status: "Failed", error: error.message });
    }
  }

  function queue(fields) {
    const channel = selectedChatType === "channel";
    void send({
      key,
      event: channel ? "sendChannelMessage" : "sendMessage",
      label: fields.content ?? fields.filename,
      payload: {
        clientId: crypto.randomUUID(),
        [channel ? "channelId" : "recipient"]: selectedChatData._id,
        replyTo: reply?._id,
        ...fields,
      },
    });
  }

  function submit(event) {
    event.preventDefault();
    if (!message.trim()) return;
    queue({ messageType: "text", content: message.trim() });
    setMessage("");
    setReply(null);
  }

  async function upload(event) {
    const file = event.target.files[0];
    event.target.value = "";
    if (!file) return;
    setFileUploading(true);
    setFileUploadProgress(0);
    try {
      const form = new FormData();
      form.append("file", file);
      const { data } = await chatApi.post(UPLOAD_FILE_ROUTE, form, {
        onUploadProgress: ({ loaded, total }) => {
          if (total) setFileUploadProgress(Math.round(100 * loaded / total));
        },
      });
      queue({ messageType: "file", attachmentId: data.attachmentId, filename: data.filename });
      const state = useAppStore.getState();
      if (key === chatKey(state.selectedChatType, state.selectedChatData?._id)) setReply(null);
    } catch (error) {
      toast.error(error.response?.data?.error ?? "Could not upload the attachment");
    } finally {
      setFileUploading(false);
    }
  }

  return (
    <div className="shrink-0 bg-[#262626] px-3 pt-2 pb-[max(.5rem,env(safe-area-inset-bottom))] md:px-5">
      {Object.values(pending).filter(item => item.key === key).map(item => (
        <div key={item.payload.clientId} role="status" className="ml-auto mb-1 flex w-fit max-w-full items-center gap-2 rounded-lg bg-violet-950/70 px-3 py-1.5 text-sm text-zinc-200">
          <span className="min-w-0 truncate">{item.label}</span>
          <span className="shrink-0 text-xs text-violet-200" title={item.error}>{item.status}</span>
          {item.status !== "Failed" && <span aria-hidden="true"
            className="h-1.5 w-5 shrink-0 rounded-full bg-violet-300/60 motion-safe:animate-pulse" />}
          {item.status === "Failed" && <>
            <button type="button" className="text-purple-300" onClick={() => send(item)}>Retry</button>
            <button type="button" onClick={() => clearPending(item.payload.clientId)}>Dismiss</button>
          </>}
        </div>
      ))}
      {reply && <div className="mb-2 flex justify-between gap-2 text-sm text-purple-200">
        <span className="truncate">Replying to {reply.content ?? reply.filename}</span>
        <button type="button" onClick={() => setReply(null)}>Cancel</button>
      </div>}
      <form className="flex items-center gap-2" onSubmit={submit}>
        <div className="flex min-w-0 flex-1 items-center gap-3 rounded-full bg-[#3e3e3e] px-3">
          <input className="min-w-0 flex-1 bg-transparent p-2 focus:outline-none" aria-label="Message"
            placeholder={selectedChatType === "channel" ? "Message channel · @username to mention" : "Type a message"}
            maxLength={10000} value={message} onChange={event => setMessage(event.target.value)} />
          <button type="button" aria-label="Attach a file" disabled={fileUploading}
            onClick={() => fileInputRef.current.click()}><GrAttachment /></button>
          <input ref={fileInputRef} type="file" className="hidden" onChange={upload} />
          <div ref={emojiRef} className="relative">
            <button type="button" aria-label="Choose an emoji"
              onClick={() => setEmojiPickerOpen(open => !open)}><MdEmojiEmotions /></button>
            <div className="absolute bottom-8 right-0 z-20 max-w-[calc(100vw-4.5rem)] overflow-hidden">
              <EmojiPicker theme="dark" width="min(320px, calc(100vw - 6rem))" open={emojiPickerOpen} autoFocusSearch={false}
                onEmojiClick={emoji => setMessage(text => (text + emoji.emoji).slice(0, 10000))} />
            </div>
          </div>
        </div>
        <button type="submit" aria-label="Send message" disabled={!message.trim()}
          className="rounded-full bg-purple-700 p-3 disabled:opacity-50"><IoSend /></button>
      </form>
    </div>
  );
}
