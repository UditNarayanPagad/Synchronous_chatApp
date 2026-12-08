import User from "./models/Usermodel.js";
import { idOf, profile, validId } from "./chat.js";

function readIceServers() {
  if (!process.env.RTC_ICE_SERVERS) return [{ urls: "stun:stun.l.google.com:19302" }];
  try {
    const servers = JSON.parse(process.env.RTC_ICE_SERVERS);
    if (Array.isArray(servers) && servers.every(server => server?.urls)) return servers;
  } catch {
    // Use the default STUN server when the configured value cannot be parsed.
  }
  console.error("RTC_ICE_SERVERS must be a JSON array of WebRTC ICE servers");
  return [{ urls: "stun:stun.l.google.com:19302" }];
}

export function attachCalls(io) {
  const calls = new Map();
  const busy = new Set();
  const iceServers = readIceServers();
  const userRoom = user => `user:${user}`;

  function end(call, reason) {
    clearTimeout(call.ringTimer);
    calls.delete(call.id);
    busy.delete(call.caller);
    busy.delete(call.recipient);
    io.to([call.callerSocket, userRoom(call.recipient)]).emit("call:ended", { id: call.id, reason });
  }

  io.on("connection", socket => {
    const user = socket.data.userId;
    const listen = (event, handler) => socket.on(event, async (payload, ack) => {
      if (typeof ack !== "function") return;
      try {
        ack(await handler(payload ?? {}));
      } catch (error) {
        console.error(error);
        ack({ error: "The call could not continue" });
      }
    });

    listen("call:start", async ({ id, recipient }) => {
      if (typeof id !== "string" || !/^[a-f0-9-]{36}$/i.test(id) || !validId(recipient) || recipient === user) {
        return { error: "Invalid call request" };
      }
      if (busy.has(user) || busy.has(recipient) || calls.has(id)) return { error: "One of you is already on a call" };
      if (!io.sockets.adapter.rooms.get(userRoom(recipient))?.size) return { error: "This contact is offline" };
      const caller = await User.findById(user).select(profile);
      if (!caller || !socket.connected || busy.has(user) || busy.has(recipient) || calls.has(id) ||
          !io.sockets.adapter.rooms.get(userRoom(recipient))?.size) {
        return { error: "This contact is unavailable" };
      }
      const call = { id, caller: idOf(caller), recipient, callerSocket: socket.id, recipientSocket: null };
      call.ringTimer = setTimeout(() => end(call, "No answer"), 45000);
      calls.set(id, call);
      busy.add(user);
      busy.add(recipient);
      io.to(userRoom(recipient)).emit("call:incoming", { id, caller });
      return {};
    });

    listen("call:accept", ({ id }) => {
      const call = calls.get(id);
      if (!call || call.recipient !== user || call.recipientSocket) return { error: "This call is no longer available" };
      call.recipientSocket = socket.id;
      clearTimeout(call.ringTimer);
      io.to(userRoom(user)).except(socket.id).emit("call:ended", { id, reason: "Answered elsewhere" });
      io.to(call.callerSocket).emit("call:accepted", { id, iceServers });
      return { iceServers };
    });

    listen("call:signal", ({ id, description, candidate }) => {
      const call = calls.get(id);
      if (!call?.recipientSocket) return { error: "Call not connected" };
      const caller = socket.id === call.callerSocket;
      if (!caller && socket.id !== call.recipientSocket) return { error: "Call not available" };
      const descriptionValid = description?.type === (caller ? "offer" : "answer") &&
        typeof description.sdp === "string" && description.sdp.length <= 32768;
      const candidateValid = typeof candidate?.candidate === "string" && candidate.candidate.length <= 2048 &&
        (candidate.sdpMid == null || typeof candidate.sdpMid === "string" && candidate.sdpMid.length < 32) &&
        (candidate.sdpMLineIndex == null || Number.isInteger(candidate.sdpMLineIndex));
      if (!descriptionValid && !candidateValid) return { error: "Invalid call signal" };
      const signal = descriptionValid
        ? { description: { type: description.type, sdp: description.sdp } }
        : { candidate: { candidate: candidate.candidate, sdpMid: candidate.sdpMid, sdpMLineIndex: candidate.sdpMLineIndex } };
      io.to(caller ? call.recipientSocket : call.callerSocket).emit("call:signal", { id, ...signal });
      return {};
    });

    listen("call:end", ({ id }) => {
      const call = calls.get(id);
      const incoming = call?.recipient === user && !call?.recipientSocket;
      if (call && (incoming || [call.callerSocket, call.recipientSocket].includes(socket.id))) {
        end(call, incoming ? "Call declined" : "Call ended");
      }
      return {};
    });

    socket.on("disconnect", () => {
      for (const call of calls.values()) {
        if ([call.callerSocket, call.recipientSocket].includes(socket.id) ||
            (!call.recipientSocket && call.recipient === user && !io.sockets.adapter.rooms.get(userRoom(user))?.size)) {
          end(call, "Call disconnected");
        }
      }
    });
  });
}
