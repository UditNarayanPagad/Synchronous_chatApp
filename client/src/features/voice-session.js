import { toast } from "sonner";
import { alertUser, personName } from "@/lib/notifications";

export function createVoiceSession(socket, onChange, onRemoteMedia) {
  let call = null;

  function update(status) {
    call.status = status;
    onChange({ ...call });
  }

  function close() {
    const current = call;
    if (!current) return;
    call = null;
    clearTimeout(current.timer);
    current.notification?.close();
    current.peer?.close();
    current.stream?.getTracks().forEach(track => track.stop());
    onChange(null);
    onRemoteMedia(null);
  }

  async function request(event, payload) {
    if (!socket.connected) throw new Error("You’re offline");
    const result = await socket.timeout(8000).emitWithAck(event, payload);
    if (result.error) throw new Error(result.error);
    return result;
  }

  function hangUp() {
    if (!call) return;
    const { id } = call;
    close();
    if (socket.connected) void request("call:end", { id }).catch(() => {});
  }

  function fail(current, error) {
    if (call !== current) return;
    const message = {
      NotAllowedError: "Allow access to your microphone and, for video, your camera",
      NotFoundError: "The requested microphone or camera was not found",
      NotReadableError: "The microphone or camera is unavailable",
    }[error.name] ?? error.message;
    hangUp();
    toast.error(message || "The voice call could not connect");
  }

  async function localMedia(current) {
    if (!navigator.mediaDevices?.getUserMedia || !globalThis.RTCPeerConnection) {
      throw new Error("Calls need a supported browser and HTTPS");
    }
    const stream = await navigator.mediaDevices.getUserMedia({ audio: true, video: current.mode === "video" ? { facingMode: "user" } : false });
    if (call !== current) {
      stream.getTracks().forEach(track => track.stop());
      return false;
    }
    current.stream = stream;
    return true;
  }

  async function sendSignal(current, signal) {
    if (call !== current) return;
    try {
      await request("call:signal", { id: current.id, ...signal });
    } catch (error) {
      fail(current, error);
    }
  }

  async function applySignal(current, { description, candidate }) {
    if (call !== current) return;
    const peer = current.peer;
    if (description) {
      await peer.setRemoteDescription(description);
      for (const pending of current.candidates.splice(0)) await peer.addIceCandidate(pending);
      if (description.type === "offer") {
        await peer.setLocalDescription(await peer.createAnswer());
        await sendSignal(current, { description: peer.localDescription.toJSON() });
      }
    } else if (candidate) {
      if (peer.remoteDescription) await peer.addIceCandidate(candidate);
      else if (current.candidates.length < 100) current.candidates.push(candidate);
    }
  }

  function enqueue(current, signal) {
    if (!current.peer) {
      if (current.signals.length < 100) current.signals.push(signal);
      return;
    }
    current.chain = current.chain.then(() => applySignal(current, signal)).catch(error => fail(current, error));
  }

  function connect(current, iceServers) {
    update("Connecting…");
    current.timer = setTimeout(() => fail(current, new Error("Voice connection timed out")), 25000);
    const peer = new RTCPeerConnection({ iceServers });
    current.peer = peer;
    for (const track of current.stream.getTracks()) peer.addTrack(track, current.stream);
    peer.ontrack = event => {
      if (call === current) onRemoteMedia(event.streams[0] ?? new MediaStream([event.track]), current.mode);
    };
    peer.onicecandidate = ({ candidate }) => {
      if (candidate) void sendSignal(current, { candidate: candidate.toJSON() });
    };
    peer.onconnectionstatechange = () => {
      if (call !== current) return;
      if (peer.connectionState === "connected") {
        clearTimeout(current.timer);
        update("On call");
        void request("call:connected", { id: current.id }).catch(() => {});
      } else if (peer.connectionState === "failed") {
        fail(current, new Error("The voice connection failed"));
      } else if (peer.connectionState === "disconnected") {
        clearTimeout(current.timer);
        update("Reconnecting…");
        current.timer = setTimeout(() => fail(current, new Error("The voice connection was interrupted")), 10000);
      }
    };
    for (const signal of current.signals.splice(0)) enqueue(current, signal);
    return peer;
  }

  function begin(id, person, mode, status) {
    call = { id, person, mode, status, signals: [], candidates: [], chain: Promise.resolve(), muted: false, cameraOff: false, remoteCameraOff: false };
    onChange({ ...call });
    return call;
  }

  async function start(person, mode = "voice") {
    if (call) return;
    if (!socket.connected) {
      toast.error("You’re offline");
      return;
    }
    if (!globalThis.crypto?.randomUUID) {
      toast.error("Calls need HTTPS");
      return;
    }
    const current = begin(crypto.randomUUID(), person, mode, mode === "video" ? "Preparing camera…" : "Preparing microphone…");
    try {
      if (!await localMedia(current)) return;
      update("Ringing…");
      await request("call:start", { id: current.id, recipient: person._id, mode });
      if (call !== current && socket.connected) void request("call:end", { id: current.id }).catch(() => {});
    } catch (error) {
      fail(current, error);
    }
  }

  async function accept() {
    if (!call?.status.startsWith("Incoming ")) return;
    const current = call;
    current.notification?.close();
    update(current.mode === "video" ? "Preparing camera…" : "Preparing microphone…");
    try {
      if (!await localMedia(current)) return;
      const { iceServers } = await request("call:accept", { id: current.id });
      if (call === current) connect(current, iceServers);
    } catch (error) {
      fail(current, error);
    }
  }

  async function accepted({ id, iceServers }) {
    if (call?.id !== id) return;
    const current = call;
    try {
      const peer = connect(current, iceServers);
      await peer.setLocalDescription(await peer.createOffer());
      await sendSignal(current, { description: peer.localDescription.toJSON() });
    } catch (error) {
      fail(current, error);
    }
  }

  const handlers = {
    "call:incoming": ({ id, caller, mode = "voice" }) => {
      if (call) return;
      const current = begin(id, caller, mode, `Incoming ${mode} call`);
      current.notification = alertUser(`${mode === "video" ? "Video" : "Voice"} call from ${personName(caller)}`, { tag: `voice-call:${id}`, inApp: false });
    },
    "call:accepted": accepted,
    "call:signal": signal => {
      if (call?.id === signal.id) enqueue(call, signal);
    },
    "call:camera": ({ id, off }) => {
      if (call?.id !== id || call.mode !== "video") return;
      call.remoteCameraOff = off;
      update(call.status);
    },
    "call:ended": ({ id, reason }) => {
      if (call?.id !== id) return;
      close();
      if (reason !== "Answered elsewhere") toast.info(reason);
    },
    disconnect: () => {
      if (call) toast.error("Voice call disconnected");
      close();
    },
  };

  for (const [event, handler] of Object.entries(handlers)) socket.on(event, handler);

  return {
    start, accept, hangUp,
    toggleMute() {
      if (!call?.stream) return;
      call.muted = !call.muted;
      call.stream.getAudioTracks().forEach(track => { track.enabled = !call.muted; });
      update(call.status);
    },
    toggleCamera() {
      if (!call?.stream || call.mode !== "video") return;
      call.cameraOff = !call.cameraOff;
      call.stream.getVideoTracks().forEach(track => { track.enabled = !call.cameraOff; });
      update(call.status);
      const current = call;
      void request("call:camera", { id: current.id, off: current.cameraOff }).catch(() => {
        if (call === current) toast.error("Could not share your camera status");
      });
    },
    dispose() {
      hangUp();
      for (const [event, handler] of Object.entries(handlers)) socket.off(event, handler);
    },
  };
}
