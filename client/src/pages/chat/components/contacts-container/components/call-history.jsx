import { ArrowDownLeft, ArrowUpRight, Phone, Video } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { useSocket } from "@/context/SocketContext";
import { useVoiceCall } from "@/features/voice-call";
import { chatApi } from "@/lib/chat-api";
import { personName } from "@/lib/notifications";
import { useAppStore } from "@/store";

const dateFormat = new Intl.DateTimeFormat(undefined, { dateStyle: "medium", timeStyle: "short" });
const outcomes = {
  completed: "Completed", missed: "Missed", declined: "Declined",
  cancelled: "Cancelled", failed: "Connection failed",
};

function duration(call) {
  const seconds = Math.max(0, Math.floor((Date.parse(call.endedAt) - Date.parse(call.connectedAt)) / 1000));
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
}

export default function CallHistory() {
  const user = useAppStore(state => state.userInfo.id);
  const { start, busy, ready } = useVoiceCall();
  const socket = useSocket();
  const [calls, setCalls] = useState([]);
  const [next, setNext] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const request = useRef({ revision: 0 });

  const load = useCallback(async before => {
    const revision = ++request.current.revision;
    setLoading(true);
    setError(false);
    try {
      const { data } = await chatApi.get("/api/calls", { before });
      if (revision !== request.current.revision) return;
      setCalls(previous => before ? [...previous, ...data.calls] : data.calls);
      setNext(data.next);
    } catch {
      if (revision === request.current.revision) setError(true);
    } finally {
      if (revision === request.current.revision) setLoading(false);
    }
  }, []);

  useEffect(() => {
    const lifecycle = request.current;
    const refresh = () => void load();
    refresh();
    socket?.on("call:history", refresh);
    socket?.on("connect", refresh);
    return () => {
      lifecycle.revision++;
      socket?.off("call:history", refresh);
      socket?.off("connect", refresh);
    };
  }, [socket, load]);

  return <section aria-label="Call history" className="px-2">
    {!calls.length && <p className="px-2 text-sm text-zinc-400">
      {loading ? "Loading calls…" : error ? "Could not load calls" : "No calls yet"}
    </p>}
    <ul className="space-y-1">
      {calls.map(call => {
        const outgoing = call.caller?._id === user;
        const peer = outgoing ? call.recipient : call.caller;
        const Icon = call.mode === "video" ? Video : Phone;
        const Direction = outgoing ? ArrowUpRight : ArrowDownLeft;
        const name = personName(peer);
        return <li key={call._id} className="flex min-w-0 items-center gap-1 rounded-lg p-2 hover:bg-white/5">
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-semibold">{name}</p>
            <p className={`flex items-center gap-1 text-xs ${call.outcome === "missed" && !outgoing ? "text-red-300" : "text-zinc-300"}`}>
              <Direction size={13} aria-hidden="true" className="shrink-0" />
              <span className="truncate">{outgoing ? "Outgoing" : "Incoming"} · {outcomes[call.outcome]}
                {call.connectedAt ? ` · ${duration(call)}` : ""}</span>
            </p>
            <time dateTime={call.startedAt} className="block truncate text-xs text-zinc-400">{dateFormat.format(new Date(call.startedAt))}</time>
          </div>
          <button type="button" className="chat-icon" disabled={!peer || !ready || busy}
            aria-label={`Call back ${name} by ${call.mode}`} onClick={() => start(peer, call.mode)}>
            <Icon size={18} />
          </button>
        </li>;
      })}
    </ul>
    {error && <button type="button" className="mx-2 mt-2 text-sm text-violet-200" onClick={() => load()}>Retry</button>}
    {next && !error && <button type="button" disabled={loading} className="mx-2 mt-2 text-sm text-violet-200"
      onClick={() => load(next)}>Older calls</button>}
  </section>;
}
