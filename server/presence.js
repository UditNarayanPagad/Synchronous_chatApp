import User from "./models/Usermodel.js";
import { validId } from "./chat.js";

export function attachPresence(io) {
  const pendingWrites = new Map();
  const watchRoom = user => `presence:${user}`;
  const online = user => Boolean(io.sockets.adapter.rooms.get(`user:${user}`)?.size);

  io.on("connection", socket => {
    const user = socket.data.userId;
    if (io.sockets.adapter.rooms.get(`user:${user}`)?.size === 1) {
      io.to(watchRoom(user)).emit("presence:update", { user, online: true });
    }
    let watched = null;
    let revision = 0;

    socket.on("presence:watch", async id => {
      const request = ++revision;
      if (watched) socket.leave(watchRoom(watched));
      watched = null;
      if (typeof id !== "string" || !validId(id)) return;
      id = id.toLowerCase();
      if (id === user) return;

      // Subscribe only to the open direct conversation on this connection.
      watched = id;
      socket.join(watchRoom(id));
      try {
        await pendingWrites.get(id);
        const profile = await User.findById(id).select("lastSeenAt");
        if (revision !== request || !socket.connected || !profile) return;
        socket.emit("presence:update", { user: id, online: online(id), lastSeenAt: profile.lastSeenAt });
      } catch (error) {
        console.error("Could not load presence:", error.message);
      }
    });

    socket.on("disconnect", () => {
      if (online(user)) return;
      const lastSeenAt = new Date();
      const write = User.updateOne({ _id: user }, { $max: { lastSeenAt } }).exec()
        .catch(error => console.error("Could not save last seen:", error.message))
        .finally(() => {
          if (pendingWrites.get(user) === write) pendingWrites.delete(user);
        });
      pendingWrites.set(user, write);
      io.to(watchRoom(user)).emit("presence:update", { user, online: false, lastSeenAt });
    });
  });
}
