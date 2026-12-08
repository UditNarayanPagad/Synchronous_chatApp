import { createContext, useContext, useEffect, useRef, useState } from "react";
import { Mic, MicOff, Phone, PhoneOff, Video, VideoOff } from "lucide-react";
import { useSocket } from "@/context/SocketContext";
import { personName } from "@/lib/notifications";
import { createVoiceSession } from "./voice-session";

const VoiceContext = createContext(null);
export const useVoiceCall = () => useContext(VoiceContext);

export function VoiceCallProvider({ children }) {
  const socket = useSocket();
  const session = useRef(null);
  const media = useRef(null);
  const remoteAudio = useRef(null);
  const preview = useRef(null);
  const [call, setCall] = useState(null);
  const [audioBlocked, setAudioBlocked] = useState(false);

  useEffect(() => {
    if (!socket) return;
    const controller = createVoiceSession(socket, setCall, (stream, mode) => {
      const target = mode === "video" ? media.current : remoteAudio.current;
      if (!stream) {
        if (media.current) media.current.srcObject = null;
        if (remoteAudio.current) remoteAudio.current.srcObject = null;
      }
      if (!target) return;
      target.srcObject = stream;
      setAudioBlocked(false);
      if (stream) target.play().catch(() => {
        if (target.srcObject === stream) setAudioBlocked(true);
      });
    });
    session.current = controller;
    return () => {
      controller.dispose();
      session.current = null;
    };
  }, [socket]);

  const localStream = call?.stream;
  const video = call?.mode === "video";
  useEffect(() => {
    if (preview.current) preview.current.srcObject = video ? localStream ?? null : null;
  }, [video, localStream]);
  const incoming = call?.status.startsWith("Incoming ");
  const CallIcon = video ? Video : Phone;
  return <VoiceContext.Provider value={{
    start: (contact, mode) => session.current?.start(contact, mode),
    busy: Boolean(call),
    ready: Boolean(socket),
  }}>
    {children}
    <audio ref={remoteAudio} autoPlay playsInline />
    <section hidden={!call} role="dialog" aria-label={video ? "Video call" : "Voice call"}
      className="chat-enter fixed inset-x-3 top-[max(.75rem,env(safe-area-inset-top))] z-[1100] mx-auto max-w-sm rounded-2xl border border-violet-400/30 bg-zinc-900 p-4 text-white shadow-2xl">
      {call && <div className="flex items-center gap-2">
        <div className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-violet-800"><CallIcon size={19} /></div>
        <div className="min-w-0 flex-1">
          <p className="truncate font-semibold">{personName(call.person)}</p>
          <p role="status" className="text-sm text-zinc-300">{call.status}</p>
        </div>
        {incoming && <button type="button" className="chat-icon bg-emerald-700" aria-label="Accept call"
          onClick={() => session.current?.accept()}><CallIcon size={19} /></button>}
        {call.peer && <button type="button" className="chat-icon" aria-label={call.muted ? "Unmute microphone" : "Mute microphone"}
          aria-pressed={call.muted} onClick={() => session.current?.toggleMute()}>
          {call.muted ? <MicOff size={19} /> : <Mic size={19} />}
        </button>}
        {video && call.peer && <button type="button" className="chat-icon" aria-label={call.cameraOff ? "Turn camera on" : "Turn camera off"}
          aria-pressed={call.cameraOff} onClick={() => session.current?.toggleCamera()}>
          {call.cameraOff ? <VideoOff size={19} /> : <Video size={19} />}
        </button>}
        <button type="button" className="chat-icon bg-red-800" aria-label={incoming ? "Decline call" : "End call"}
          onClick={() => session.current?.hangUp()}><PhoneOff size={19} /></button>
      </div>}
      <div className={video && call?.peer ? "relative mt-3 overflow-hidden rounded-xl bg-black" : "hidden"}>
        <video ref={media} aria-label="Remote video" autoPlay playsInline className="aspect-video w-full object-contain" />
        <video ref={preview} aria-label="Camera preview" muted autoPlay playsInline
          className={`absolute bottom-2 right-2 aspect-video w-24 rounded border border-white/30 object-cover [transform:scaleX(-1)] ${call?.cameraOff ? "invisible" : ""}`} />
      </div>
      {audioBlocked && <button type="button" className="mt-2 text-violet-200" onClick={() => {
        (video ? media.current : remoteAudio.current).play().then(() => setAudioBlocked(false)).catch(() => {});
      }}>Play call media</button>}
    </section>
  </VoiceContext.Provider>;
}
