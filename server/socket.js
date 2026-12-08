import { Server } from "socket.io";
import jwt from "jsonwebtoken";
import cookieParser from "cookie-parser";
import { attachPresence } from "./presence.js";
import { attachCalls } from "./calls.js";
import Message from "./models/MessagesModel.js";
import { deliverMessages, notify, saveMessage, validId } from "./chat.js";

export default function setupSocket(server) {
  const io = new Server(server, {
    cors: { origin: process.env.ORIGIN || false, credentials: true },
    allowRequest(req, done) {
      const origin = req.headers.origin;
      const expected = process.env.ORIGIN;
      try {
        done(null, !origin || origin === expected || new URL(origin).host === req.headers.host);
      } catch {
        done(null, false);
      }
    },
  });

  io.engine.use(cookieParser());
  io.use((socket, next) => {
    try {
      const token = socket.request.cookies?.jwt;
      const { userId } = jwt.verify(token, process.env.JWT_KEY);
      if (!validId(userId)) throw new Error("Invalid user");
      socket.data.userId = userId;
      next();
    } catch {
      next(new Error("Authentication required"));
    }
  });

  io.on("connection", (socket) => {
    const user = socket.data.userId;
    socket.join(`user:${user}`);
    async function syncDeliveries() {
      const pending = await Message.find({ recipient: user, deliveredAt: null, deletedAt: null })
        .sort({ _id: -1 }).limit(100).select("_id");
      if (pending.length) socket.emit("chat:pending-delivery", pending.map(message => message.id));
    }

    socket.on("chat:received", async payload => {
      const batch = Array.isArray(payload);
      const ids = batch ? payload : [payload];
      if (!ids.length || ids.length > 100 || !ids.every(validId)) return;
      try {
        const messages = await Message.find({ _id: { $in: ids }, recipient: user, deliveredAt: null }).select("sender");
        const bySender = new Map();
        for (const message of messages) {
          const sender = message.sender.toString();
          if (!bySender.has(sender)) bySender.set(sender, []);
          bySender.get(sender).push(message._id);
        }
        await Promise.all([...bySender].map(([sender, pending]) => deliverMessages(io, user, sender, pending)));
        if (batch && ids.length === 100) await syncDeliveries();
      } catch (error) {
        console.error("Could not record message delivery:", error.message);
      }
    });
    syncDeliveries().catch(error => console.error("Could not sync deliveries:", error.message));
    for (const [event, type] of [["sendMessage", "contact"], ["sendChannelMessage", "channel"]]) {
      socket.on(event, async (payload, ack) => {
        if (typeof ack !== "function") return;
        try {
          const { chat, message, created } = await saveMessage(user, type, payload ?? {});
          if (created) notify(io, chat.users, "chat:message", message);
          ack({ message });
        } catch (error) {
          if (!error.status) console.error(error);
          ack({ error: error.status ? error.message : "Could not send the message" });
        }
      });
    }
  });

  attachPresence(io);
  attachCalls(io);
  return io;
}
