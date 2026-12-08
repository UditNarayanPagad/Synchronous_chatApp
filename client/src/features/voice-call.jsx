import { createContext, useContext, useEffect, useRef, useState } from "react";
import { Maximize, Minimize, Mic, MicOff, Phone, PhoneOff, Video, VideoOff } from "lucide-react";
import { ProfileAvatar } from "@/components/chat/profile-view";
import { useSocket } from "@/context/SocketContext";
import { personName } from "@/lib/notifications";
import { createVoiceSession } from "./voice-session";

const VoiceContext = createContext(null);
export const useVoiceCall = () => useContext(VoiceContext);

export function VoiceCallProvider({ children }) {
  const socket = useSocket();
  const session = useRef(null);
  const media = useRef(null);
  const callPanel = useRef(null);
  const remoteAudio = useRef(null);
  const preview = useRef(null);
  const [call, setCall] = useState(null);
  const [audioBlocked, setAudioBlocked] = useState(false);
  const [expanded, setExpanded] = useState(false);

  function restoreCall() {
    setExpanded(false);
    if (document.fullscreenElement === callPanel.current) {
      void document.exitFullscreen?.().catch(() => {});
    }
  }

  function toggleFullscreen() {
    if (expanded) {
      restoreCall();
      return;
    }
    setExpanded(true);
    void callPanel.current?.requestFullscreen?.().catch(() => {});
  }

  useEffect(() => {
    let native = false;
    const onFullscreen = () => {
      if (document.fullscreenElement === callPanel.current) native = true;
      else if (native) {
        native = false;
        setExpanded(false);
      }
    };
    const onEscape = event => {
      if (event.key === "Escape" && !document.fullscreenElement) setExpanded(false);
    };
    document.addEventListener("fullscreenchange", onFullscreen);
    document.addEventListener("keydown", onEscape);
    return () => {
      document.removeEventListener("fullscreenchange", onFullscreen);
      document.removeEventListener("keydown", onEscape);
    };
  }, []);

  useEffect(() => {
    if (!socket) return;
    const controller = createVoiceSession(socket, current => {
      if (!current) restoreCall();
      setCall(current);
    }, (stream, mode) => {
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
    <section ref={callPanel} hidden={!call} role="dialog" aria-label={video ? "Video call" : "Voice call"}
      className={`chat-enter fixed z-[1100] bg-zinc-900 text-white shadow-2xl ${expanded ?
        "inset-0 flex h-dvh w-full flex-col gap-2 overflow-hidden p-3 pt-[max(.75rem,env(safe-area-inset-top))] sm:p-5" :
        "inset-x-3 top-[max(.75rem,env(safe-area-inset-top))] mx-auto max-w-md rounded-2xl border border-violet-400/30 p-3"} ${!call ? "!hidden" : ""}`}>
      {call && <div className="flex shrink-0 items-center gap-1 sm:gap-2">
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
        {video && call.peer && <button type="button" className="chat-icon" aria-label={expanded ? "Exit full screen" : "Full screen"}
          title={expanded ? "Exit full screen" : "Full screen"} onClick={toggleFullscreen}>
          {expanded ? <Minimize size={19} /> : <Maximize size={19} />}
        </button>}
        <button type="button" className="chat-icon bg-red-800" aria-label={incoming ? "Decline call" : "End call"}
          onClick={() => session.current?.hangUp()}><PhoneOff size={19} /></button>
      </div>}
      <div className={video && call?.peer ?
        `relative overflow-hidden rounded-xl bg-black ${expanded ? "min-h-0 flex-1" : "mt-3 aspect-video"}` : "hidden"}>
        <video ref={media} aria-label="Remote video" autoPlay playsInline
          className={`absolute inset-0 h-full w-full object-contain ${call?.remoteCameraOff ? "invisible" : ""}`} />
        {call?.remoteCameraOff && <div className="absolute inset-0 grid place-items-center bg-[#1d162c] p-3">
          <div className="min-w-0 max-w-full text-center">
            <ProfileAvatar person={call.person} className={`mx-auto ${expanded ? "h-24 w-24 text-3xl" : "h-14 w-14 text-lg"}`} />
            <p className="mt-2 truncate text-sm font-semibold">{personName(call.person)}</p>
            <p className="text-xs text-zinc-300">Camera off</p>
          </div>
        </div>}
        <video ref={preview} aria-label="Camera preview" muted autoPlay playsInline
          className={`absolute bottom-2 right-2 aspect-video w-20 sm:w-28 rounded border border-white/30 object-cover [transform:scaleX(-1)] ${call?.cameraOff ? "invisible" : ""}`} />
      </div>
      {audioBlocked && <button type="button" className="mt-2 text-violet-200" onClick={() => {
        (video ? media.current : remoteAudio.current).play().then(() => setAudioBlocked(false)).catch(() => {});
      }}>Play call media</button>}
    </section>
  </VoiceContext.Provider>;
}
