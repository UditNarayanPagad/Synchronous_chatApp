import { createContext, useContext, useEffect, useRef, useState } from "react";
import { Mic, MicOff, Phone, PhoneOff } from "lucide-react";
import { useSocket } from "@/context/SocketContext";
import { personName } from "@/lib/notifications";
import { createVoiceSession } from "./voice-session";

const VoiceContext = createContext(null);
export const useVoiceCall = () => useContext(VoiceContext);

export function VoiceCallProvider({ children }) {
  const socket = useSocket();
  const session = useRef(null);
  const audio = useRef(null);
  const [call, setCall] = useState(null);
  const [audioBlocked, setAudioBlocked] = useState(false);

  useEffect(() => {
    if (!socket) return;
    const controller = createVoiceSession(socket, setCall, stream => {
      if (!audio.current) return;
      audio.current.srcObject = stream;
      setAudioBlocked(false);
      if (stream) audio.current.play().catch(() => {
        if (audio.current?.srcObject === stream) setAudioBlocked(true);
      });
    });
    session.current = controller;
    return () => {
      controller.dispose();
      session.current = null;
    };
  }, [socket]);

  const incoming = call?.status === "Incoming voice call";
  return <VoiceContext.Provider value={{
    start: contact => session.current?.start(contact),
    busy: Boolean(call),
    ready: Boolean(socket),
  }}>
    {children}
    <audio ref={audio} autoPlay playsInline />
    {call && <section role="dialog" aria-label="Voice call"
      className="chat-enter fixed inset-x-3 top-[max(.75rem,env(safe-area-inset-top))] z-[1100] mx-auto max-w-sm rounded-2xl border border-violet-400/30 bg-zinc-900 p-4 text-white shadow-2xl">
      <div className="flex items-center gap-3">
        <div className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-violet-800"><Phone size={19} /></div>
        <div className="min-w-0 flex-1">
          <p className="truncate font-semibold">{personName(call.person)}</p>
          <p role="status" className="text-sm text-zinc-300">{call.status}</p>
        </div>
        {incoming && <button type="button" className="chat-icon bg-emerald-700" aria-label="Accept call"
          onClick={() => session.current?.accept()}><Phone size={19} /></button>}
        {call.peer && <button type="button" className="chat-icon" aria-label={call.muted ? "Unmute microphone" : "Mute microphone"}
          aria-pressed={call.muted} onClick={() => session.current?.toggleMute()}>
          {call.muted ? <MicOff size={19} /> : <Mic size={19} />}
        </button>}
        <button type="button" className="chat-icon bg-red-800" aria-label={incoming ? "Decline call" : "End call"}
          onClick={() => session.current?.hangUp()}><PhoneOff size={19} /></button>
      </div>
      {audioBlocked && <button type="button" className="mt-2 text-violet-200" onClick={() => {
        audio.current.play().then(() => setAudioBlocked(false)).catch(() => {});
      }}>Play call audio</button>}
    </section>}
  </VoiceContext.Provider>;
}
