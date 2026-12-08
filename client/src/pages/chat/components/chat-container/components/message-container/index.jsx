import { useCallback, useEffect, useRef, useState } from "react";
import { Check, CheckCheck, ChevronDown, ChevronUp, Copy, Download, FileText, Pencil, Pin, Reply, Search, Trash2, X } from "lucide-react";
import MessageOptions from "@/components/chat/message-options";
import { ProfileView } from "@/components/chat/profile-view";
import { toast } from "sonner";
import moment from "moment";
import { useAppStore } from "@/store";
import { useSocket } from "@/context/SocketContext";
import { apiClient } from "@/lib/api-client";
import { chatApi, getHistory, idOf, mergeMessages } from "@/lib/chat-api";

const emojis = ["👍", "❤️", "😂", "🎉", "😮", "😢"];
const emojiNames = ["Thumbs up", "Heart", "Laugh", "Celebrate", "Surprised", "Sad"];
const safeImages = new Set(["image/png", "image/jpeg", "image/gif", "image/webp", "image/avif"]);

function unsafeExternal(url) {
  return !/^(?:\/(?!\/)|https?:\/\/)/i.test(url ?? "");
}

function attachmentUrl(message, preview = false) {
  const url = message.fileUrl;
  if (unsafeExternal(url)) return undefined;
  if (!message.attachmentId) return url;
  return `${apiClient.getUri({ url })}${preview ? "?preview=1" : ""}`;
}

function mentionParts(content, user) {
  const aliases = [user.email, user.email?.split("@")[0]].map(value => value?.toLowerCase());
  return content.split(/(@[\w.+@-]+)/g).map((part, index) =>
    index % 2 ? <mark key={index}
      className={aliases.includes(part.slice(1).toLowerCase()) ? "rounded bg-amber-300 px-0.5 text-black" : "rounded bg-purple-950 px-0.5 text-purple-100"}>{part}</mark> : part,
  );
}

async function copyText(content) {
  try {
    await navigator.clipboard.writeText(content);
  } catch {
    const active = document.activeElement;
    const input = document.createElement("textarea");
    input.value = content;
    input.readOnly = true;
    input.style.cssText = "position:fixed;left:0;top:0;opacity:0;pointer-events:none";
    document.body.appendChild(input);
    try {
      input.select();
      if (!document.execCommand("copy")) throw new Error("Copy unavailable");
    } finally {
      input.remove();
      active?.focus({ preventScroll: true });
    }
  }
}

function MessageText({ content, user, openByDefault, messageId }) {
  const [expanded, setExpanded] = useState(openByDefault);
  const lines = content.split("\n", 8);
  const firstLines = lines.slice(0, 7).join("\n");
  const characters = Array.from(firstLines);
  const truncated = lines.length > 7 || characters.length > 500;
  const excerpt = truncated ? `${characters.slice(0, 500).join("").trimEnd()}…` : content;
  const textId = `message-text-${messageId}`;
  const ToggleIcon = expanded ? ChevronUp : ChevronDown;

  return <>
    <p id={textId} className="whitespace-pre-wrap text-[0.9375rem] leading-relaxed [overflow-wrap:anywhere]">
      {mentionParts(expanded ? content : excerpt, user)}
    </p>
    {truncated && <button type="button" aria-expanded={expanded} aria-controls={textId}
      className="mt-1 inline-flex min-h-7 items-center gap-1 rounded text-sm font-semibold text-violet-200 hover:text-white focus-visible:outline focus-visible:outline-violet-300"
      onClick={() => setExpanded(value => !value)}>
      <ToggleIcon size={15} aria-hidden="true" />{expanded ? "Read less" : "Read more"}
    </button>}
  </>;
}

export default function MessageContainer({ searchOpen, onCloseSearch }) {
  const {
    selectedChatData, selectedChatType: type, userInfo, selectedChatMessages: messages,
    setSelectedChatMessages, setFileDownloading, setFileDownloadProgress,
    setReply, receiveMessage, channels, readThrough, deliveries,
  } = useAppStore();
  const id = selectedChatData._id;
  const channel = channels.find(item => item._id === id);
  const canPin = channel && [...channel.admin, ...(channel.moderators ?? [])].includes(userInfo.id);
  const socket = useSocket();
  const panel = useRef();
  const searchInput = useRef();
  const request = useRef({ generation: 0 });
  const lastRead = useRef(null);
  const following = useRef(true);
  const [visible, setVisible] = useState(!document.hidden);
  const [next, setNext] = useState(null);
  const [firstUnread, setFirstUnread] = useState(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const [query, setQuery] = useState("");
  const [results, setResults] = useState(null);
  const [nextResult, setNextResult] = useState(null);
  const [searchTerm, setSearchTerm] = useState("");
  const [jumped, setJumped] = useState(null);
  const [editing, setEditing] = useState(null);
  const [draft, setDraft] = useState("");
  const [preview, setPreview] = useState(null);

  const load = useCallback(async ({ before, around } = {}) => {
    const version = ++request.current.generation;
    const scroll = panel.current;
    const priorHeight = scroll?.scrollHeight;
    setLoading(true);
    setLoadError(false);
    try {
      const { data } = await getHistory(type, id, { before, around });
      const selected = useAppStore.getState();
      if (version !== request.current.generation || selected.selectedChatType !== type ||
          selected.selectedChatData?._id !== id) return;
      const current = selected.selectedChatMessages;
      if (type === "contact") selected.setReadThrough(id, data.readThrough);
      setSelectedChatMessages(before || !around ? mergeMessages(current, data.messages) : data.messages);
      setNext(data.next);
      if (!before && !around && data.firstUnread) setFirstUnread(previous => previous ?? data.firstUnread);
      if (before) {
        requestAnimationFrame(() => {
          if (scroll && version === request.current.generation) scroll.scrollTop += scroll.scrollHeight - priorHeight;
        });
      }
      if (around) {
        setJumped(around);
        requestAnimationFrame(() => {
          const target = document.getElementById(`message-${around}`);
          if (target && scroll?.contains(target)) {
            scroll.scrollTop += target.getBoundingClientRect().top - scroll.getBoundingClientRect().top - scroll.clientHeight / 3;
          }
        });
      }
    } catch {
      if (version === request.current.generation) setLoadError(true);
    } finally {
      if (version === request.current.generation) setLoading(false);
    }
  }, [id, type, setSelectedChatMessages]);

  useEffect(() => {
    const lifecycle = request.current;
    void load();
    return () => { lifecycle.generation++; };
  }, [load]);

  useEffect(() => {
    if (!socket || jumped) return;
    const refresh = () => void load();
    socket.on("connect", refresh);
    return () => socket.off("connect", refresh);
  }, [load, socket, jumped]);

  useEffect(() => {
    function onVisibility() {
      setVisible(!document.hidden);
    }
    document.addEventListener("visibilitychange", onVisibility);
    return () => document.removeEventListener("visibilitychange", onVisibility);
  }, []);

  const newest = messages.at(-1)?._id;
  useEffect(() => {
    if (loading || jumped || !following.current) return;
    if (panel.current) panel.current.scrollTop = panel.current.scrollHeight;
  }, [loading, newest, jumped]);

  useEffect(() => {
    if (searchOpen) searchInput.current?.focus();
    else setResults(null);
  }, [searchOpen]);

  const [atBottom, setAtBottom] = useState(true);
  useEffect(() => {
    if (!newest || !visible || loading || jumped || !atBottom || lastRead.current === newest) return;
    lastRead.current = newest;
    chatApi.post("/api/messages/read", { type, id, messageId: newest })
      .then(() => useAppStore.getState().getUnread())
      .catch(() => { if (lastRead.current === newest) lastRead.current = null; });
  }, [newest, visible, loading, jumped, atBottom, type, id]);

  async function search(event, more = false) {
    event.preventDefault();
    const q = more ? searchTerm : query.trim();
    if (!q) return;
    try {
      const { data } = await getHistory(type, id, { q, before: more ? nextResult : undefined });
      setSearchTerm(q);
      setResults(previous => more ? [...previous, ...data.messages.slice().reverse()] : data.messages.slice().reverse());
      setNextResult(data.next);
    } catch {
      toast.error("Could not search this conversation");
    }
  }

  async function mutate(message, action, fields = {}) {
    try {
      const { data } = await chatApi.patch(`/api/messages/${message._id}`, { action, ...fields });
      if (data?.message) receiveMessage(data.message, true);
      if (action === "pin") await useAppStore.getState().getChannels();
      if (action === "edit") setEditing(null);
    } catch (error) {
      toast.error(error.response?.data?.error ?? "Could not update this message");
    }
  }

  async function download(message) {
    const url = attachmentUrl(message);
    if (!url) return;
    setFileDownloading(true);
    setFileDownloadProgress(0);
    try {
      const { data } = await apiClient.get(url, {
        responseType: "blob",
        withCredentials: Boolean(message.attachmentId),
        onDownloadProgress: ({ loaded, total }) => {
          if (total) setFileDownloadProgress(Math.round(100 * loaded / total));
        },
      });
      const file = URL.createObjectURL(data);
      const link = document.createElement("a");
      let fallback = url.split(/[?#]/)[0].split("/").pop();
      try { fallback = decodeURIComponent(fallback); } catch { /* Keep an undecodable legacy name. */ }
      link.href = file;
      link.download = message.filename || fallback || "attachment";
      document.body.appendChild(link);
      link.click();
      link.remove();
      setTimeout(() => URL.revokeObjectURL(file), 1000);
    } catch {
      toast.error("Could not download the attachment");
    } finally {
      setFileDownloading(false);
    }
  }

  function renderFile(message) {
    const image = message.attachmentId ? safeImages.has(message.mimeType) :
      /\.(png|jpe?g|gif|webp|bmp|svg)(?:[?#]|$)/i.test(message.fileUrl ?? "");
    const url = attachmentUrl(message, true);
    return <div className="space-y-2">
      {image && url && <button type="button" onClick={() => setPreview(message)} aria-label="View image">
        <img className="max-h-52 rounded object-contain" src={url} alt={message.filename ?? "Attachment"} loading="lazy" />
      </button>}
      <button type="button" aria-label={`Download ${message.filename || "attachment"}`}
        className="flex w-full min-w-0 items-center gap-2 rounded-lg bg-black/20 px-2.5 py-2 text-left text-sm transition-colors hover:bg-black/35"
        onClick={() => download(message)}>
        <FileText size={17} className="shrink-0 text-violet-200" aria-hidden="true" />
        <span className="min-w-0 flex-1 [overflow-wrap:anywhere]">{message.filename || "Attachment"}</span>
        <Download size={16} className="shrink-0 text-violet-200" aria-hidden="true" />
      </button>
    </div>;
  }

  function renderMessage(message) {
    const own = idOf(message.sender) === userInfo.id;
    const cursor = type === "contact" && readThrough[id];
    const seen = cursor && (message.timeStamp < cursor.at ||
      message.timeStamp === cursor.at && message._id <= cursor.id);
    const delivered = seen || message.deliveredAt || deliveries[message._id];
    const receipt = seen ? "Read" : delivered ? "Delivered" : "Sent";
    const pinned = channel?.pinned?.includes(message._id);
    const reply = message.replyTo;
    const text = message.messageType === "text";
    const options = [];
    if (text && message.content) options.push({ label: "Copy message", icon: Copy, run: async () => {
      try {
        await copyText(message.content);
        toast.success("Message copied");
      } catch {
        toast.error("Could not copy the message");
      }
    } });
    if (own && text) options.push({ label: "Edit message", icon: Pencil, run: () => {
      setEditing(message._id);
      setDraft(message.content);
    } });
    if (own) options.push({ label: "Delete message", icon: Trash2, danger: true, run: () => {
      if (window.confirm("Delete this message?")) void mutate(message, "delete");
    } });
    if (canPin) options.push({ label: pinned ? "Unpin" : "Pin", icon: Pin,
      run: () => mutate(message, "pin", { active: !pinned }) });
    const reactions = emojis.map((emoji, index) => {
      const active = Boolean(message.reactions?.some(reaction => reaction.emoji === emoji && reaction.user === userInfo.id));
      return { emoji, active, label: emojiNames[index],
        run: () => mutate(message, "react", { emoji, active: !active }) };
    });
    return <article id={`message-${message._id}`} className={`my-2.5 flex ${own ? "justify-end" : "justify-start"}`}>
      <div className={`min-w-0 max-w-[92%] rounded-2xl border border-white/10 px-3.5 py-2 sm:max-w-[78%] lg:max-w-[min(70%,46rem)] ${own ? "rounded-br-md bg-[#38265b]" : "rounded-bl-md bg-[#282932]"} ${jumped === message._id ? "ring-2 ring-purple-300" : ""}`}>
        {!own && type === "channel" && <div className="mb-1 text-xs font-semibold text-purple-200">
          {message.sender?._id ? <ProfileView person={message.sender}>
            <button type="button" className="rounded hover:underline">
              {message.sender.firstName || message.sender.email}
            </button>
          </ProfileView> : "Former member"}
        </div>}
        {pinned && !message.deletedAt && <p className="text-xs text-purple-200">Pinned</p>}
        {reply && <blockquote className="mb-1 max-w-xs truncate border-l-2 border-purple-300 pl-2 text-xs text-zinc-200">
          {reply.deletedAt ? "Message deleted" : reply.content ?? reply.filename ?? "Message"}
        </blockquote>}
        {message.deletedAt ? <p className="italic text-zinc-300">Message deleted</p> :
          editing === message._id ? <form className="flex flex-wrap gap-2" onSubmit={event => {
            event.preventDefault();
            void mutate(message, "edit", { content: draft });
          }}>
            <textarea autoFocus aria-label="Edit message" className="w-full min-w-0 rounded bg-black/30 p-2" value={draft}
              onChange={event => setDraft(event.target.value)} maxLength={10000} required />
            <button>Save</button><button type="button" onClick={() => setEditing(null)}>Cancel</button>
          </form> : message.messageType === "file" ? renderFile(message) :
            <MessageText key={`${message._id}:${jumped === message._id}`} messageId={message._id}
              content={message.content ?? ""} user={userInfo} openByDefault={jumped === message._id} />}
        <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-zinc-300">
          <time dateTime={message.timeStamp} className="whitespace-nowrap tabular-nums text-zinc-400">
            {moment(message.timeStamp).format("LT")}{message.editedAt && !message.deletedAt ? " · edited" : ""}
          </time>
          {own && !message.deletedAt && <span role="img" aria-label={receipt} title={receipt}
            className={seen ? "text-sky-300" : "text-zinc-300"}>
            {delivered ? <CheckCheck size={16} /> : <Check size={16} />}
          </span>}
          {!message.deletedAt && <>
            <button type="button" aria-label="Reply" title="Reply" className="message-action" onClick={() => setReply(message)}>
              <Reply size={15} aria-hidden="true" />
            </button>
            <MessageOptions reactions={reactions} options={options} />
          </>}
        </div>
        {!message.deletedAt && <div className="flex gap-2">
          {emojis.map(emoji => {
            const reactions = message.reactions?.filter(reaction => reaction.emoji === emoji) ?? [];
            return reactions.length > 0 && <button key={emoji} className="rounded bg-black/25 px-1 text-xs"
              onClick={() => mutate(message, "react", { emoji, active: !reactions.some(reaction => reaction.user === userInfo.id) })}>
              {emoji} {reactions.length}
            </button>;
          })}
        </div>}
      </div>
    </article>;
  }

  function jump(messageId) {
    setResults(null);
    following.current = false;
    void load({ around: messageId });
  }

  function latest() {
    setJumped(null);
    setSelectedChatMessages([]);
    following.current = true;
    void load();
  }

  return <section className="flex min-h-0 min-w-0 flex-1 flex-col">
    {searchOpen && <form className="chat-enter flex shrink-0 items-center gap-2 border-b border-zinc-700 px-3 py-1 md:px-5"
      onSubmit={search} onKeyDown={event => { if (event.key === "Escape") onCloseSearch(); }}>
      <input ref={searchInput} type="search" aria-label="Search messages" placeholder="Search this conversation"
        className="min-w-0 flex-1 rounded-lg bg-zinc-800 px-3 py-2 text-sm" value={query} maxLength={120}
        onChange={event => setQuery(event.target.value)} />
      <button type="submit" aria-label="Search" className="chat-icon"><Search size={18} /></button>
      <button type="button" aria-label="Close search" className="chat-icon" onClick={onCloseSearch}><X size={18} /></button>
    </form>}
    {Boolean(channel?.pinned?.length) && <details className="border-b border-zinc-700 px-4 py-1 text-sm">
      <summary>Pinned messages ({channel.pinned.length})</summary>
      {channel.pinned.map((message, index) => <button key={message} className="mr-3 text-purple-300"
        onClick={() => jump(message)}>Open pin {index + 1}</button>)}
    </details>}
    {searchOpen && results && <div className="max-h-48 overflow-auto border-b border-zinc-700 px-4 py-2">
      {results.length === 0 && <p>No matching messages</p>}
      {results.map(message => <button key={message._id} onClick={() => jump(message._id)}
        className="block max-w-full truncate py-1 text-left text-sm text-purple-200">
        {moment(message.timeStamp).format("L LT")} · {message.content || message.filename}
      </button>)}
      {nextResult && <button type="button" onClick={event => search(event, true)}>More results</button>}
    </div>}
    {jumped && <button type="button" className="py-1 text-purple-200" onClick={latest}>Back to latest messages</button>}
    <div ref={panel} className="min-h-0 min-w-0 flex-1 overflow-x-hidden overflow-y-auto overscroll-contain px-3 md:px-6" onScroll={event => {
      const node = event.currentTarget;
      if (!loading && next && node.scrollTop < 20 && !following.current) void load({ before: next });
      following.current = node.scrollHeight - node.scrollTop - node.clientHeight < 40;
      setAtBottom(following.current);
    }}>
      {loadError && <button className="block py-2 text-red-200" onClick={latest}>Could not load messages. Retry</button>}
      {next && <button disabled={loading} className="mx-auto block py-2 text-sm text-purple-200"
        onClick={() => { following.current = false; void load({ before: next }); }}>Load older messages</button>}
      {loading && !messages.length && <div role="status" aria-label="Loading messages" className="space-y-3 py-4">
        <div className="h-10 w-44 max-w-[65%] rounded-xl bg-white/10 motion-safe:animate-pulse" />
        <div className="ml-auto h-11 w-56 max-w-[72%] rounded-xl bg-violet-400/15 motion-safe:animate-pulse" />
        <div className="h-9 w-32 max-w-[55%] rounded-xl bg-white/10 motion-safe:animate-pulse" />
      </div>}
      {!loading && !loadError && !messages.length && <p className="py-4 text-zinc-400">No messages yet</p>}
      {!jumped && firstUnread && !messages.some(message => message._id === firstUnread) &&
        <p className="my-3 text-center text-xs text-purple-200">Earlier unread messages are in the previous pages</p>}
      {messages.map((message, index) => <div key={message._id}>
        {(!index || !moment(message.timeStamp).isSame(messages[index - 1].timeStamp, "day")) &&
          <p className="mx-auto my-3 w-fit rounded-full border border-white/10 bg-[#23242d] px-3 py-1 text-center text-xs text-zinc-300">{moment(message.timeStamp).format("LL")}</p>}
        {!jumped && firstUnread === message._id &&
          <p className="my-3 border-t border-purple-300 pt-1 text-center text-xs text-purple-200">New messages</p>}
        {renderMessage(message)}
      </div>)}
    </div>
    {preview && <div role="dialog" aria-label="Attachment preview" className="fixed inset-0 z-50 grid place-content-center gap-3 bg-black/90 p-4">
      <img className="max-h-[78vh] max-w-full object-contain" src={attachmentUrl(preview, true)} alt={preview.filename || "Attachment"} />
      <div className="flex justify-center gap-4">
        <button onClick={() => download(preview)}>Download</button>
        <button onClick={() => setPreview(null)}>Close</button>
      </div>
    </div>}
  </section>;
}
