import { Server } from "socket.io";
import jwt from "jsonwebtoken";
import cookieParser from "cookie-parser";
import { attachCalls } from "./calls.js";
import { notify, saveMessage, validId } from "./chat.js";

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

  attachCalls(io);
  return io;
}
