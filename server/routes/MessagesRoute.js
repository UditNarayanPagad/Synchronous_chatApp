import { Router } from "express";
import { randomUUID } from "node:crypto";
import { mkdir, rename, unlink } from "node:fs/promises";
import path from "node:path";
import mongoose from "mongoose";
import multer from "multer";
import { verifyToken } from "../middlewares/AuthMiddleware.js";
import Message from "../models/MessagesModel.js";
import Channel from "../models/ChannelModel.js";
import { Attachment, ChatState } from "../models/ChatState.js";
import {
  conversation, dateBoundary, deliverMessages, endpoint, fail, history, idOf, locateMessage, notify, populate, validId,
} from "../chat.js";

const router = Router();
const storageRoot = path.resolve(process.env.CHAT_UPLOAD_DIR || "private-attachments");
const imageTypes = new Set(["image/png", "image/jpeg", "image/gif", "image/webp", "image/avif"]);
const upload = multer({
  storage: multer.diskStorage({
    destination(req, file, done) {
      mkdir(storageRoot, { recursive: true }).then(() => done(null, storageRoot), done);
    },
    filename(req, file, done) {
      done(null, `upload-${randomUUID()}`);
    },
  }),
  limits: { fileSize: 25 * 1024 * 1024, files: 1 },
});

router.use(verifyToken);

router.post("/getMessages", endpoint(async (req, res) => {
  const result = await history(req.userId, "contact", req.body.id, req.body);
  const incoming = result.messages.filter(message =>
    idOf(message.recipient) === req.userId && !message.deliveredAt);
  const deliveredAt = await deliverMessages(
    req.app.get("io"), req.userId, req.body.id, incoming.map(message => message._id),
  );
  if (deliveredAt) incoming.forEach(message => { message.deliveredAt = deliveredAt; });
  res.json(result);
}));

router.post("/upload-file", (req, res, next) => {
  upload.single("file")(req, res, error => {
    if (error instanceof multer.MulterError) {
      return res.status(400).json({ error: error.code === "LIMIT_FILE_SIZE" ?
        "Attachments are limited to 25 MB" : "Select one file to upload" });
    }
    next(error);
  });
}, endpoint(async (req, res) => {
  if (!req.file) fail(400, "Choose an attachment");
  const file = new Attachment({
    owner: req.userId,
    filename: Buffer.from(req.file.originalname, "latin1").toString("utf8")
      .replace(/[\x00-\x1f\x7f/\\]/g, "_") || "attachment",
    mimeType: req.file.mimetype,
  });
  const destination = path.join(storageRoot, idOf(file));
  let temporary = req.file.path;
  try {
    await rename(temporary, destination);
    temporary = destination;
    await file.save();
  } catch (error) {
    await unlink(temporary).catch(() => {});
    throw error;
  }
  res.json({ attachmentId: file.id, filename: file.filename, filePath: `/api/messages/files/${file.id}` });
}));

router.get("/files/:id", endpoint(async (req, res) => {
  if (!validId(req.params.id)) fail(404, "Attachment not found");
  const file = await Attachment.findById(req.params.id);
  if (!file) fail(404, "Attachment not found");
  if (idOf(file.owner) !== req.userId) {
    const messages = await Message.find({ attachmentId: file._id, deletedAt: null }).select("_id");
    let allowed = false;
    for (const message of messages) {
      try {
        await locateMessage(req.userId, message.id);
        allowed = true;
        break;
      } catch (error) {
        if (error.status !== 404) throw error;
      }
    }
    if (!allowed) fail(404, "Attachment not found");
  }
  res.set({ "X-Content-Type-Options": "nosniff", "Cache-Control": "private, no-store" });
  const diskPath = path.join(storageRoot, idOf(file));
  if (req.query.preview === "1" && imageTypes.has(file.mimeType)) {
    return res.type(file.mimeType).sendFile(diskPath);
  }
  res.type("application/octet-stream").download(diskPath, file.filename);
}));

router.get("/unread", endpoint(async (req, res) => {
  const user = new mongoose.Types.ObjectId(req.userId);
  const [states, senders, channels] = await Promise.all([
    ChatState.find({ user }),
    Message.distinct("sender", { recipient: user }),
    Channel.find({ $or: [{ members: user }, { admin: user }] }),
  ]);
  const statesByKey = new Map(states.map(state => [state.conversation, state]));
  const targets = [
    ...senders.map(sender => [`contact:${sender}`, { sender, recipient: user }]),
    ...channels.map(channel => [`channel:${channel.id}`, {
      $or: [{ channelId: channel._id }, { _id: { $in: channel.messages }, channelId: null }],
      sender: { $ne: user },
    }]),
  ];
  const pairs = await Promise.all(targets.map(async ([key, filter]) => {
    const state = statesByKey.get(key);
    const boundary = state?.lastReadAt ?
      [dateBoundary({ timeStamp: state.lastReadAt, _id: state.lastRead }, "$gt")] : [];
    const count = await Message.countDocuments({ $and: [filter, { deletedAt: null }, ...boundary] });
    return [key, { count, muted: Boolean(state?.muted) }];
  }));
  res.json({ unread: Object.fromEntries(pairs) });
}));

router.post("/read", endpoint(async (req, res) => {
  const { type, id, messageId } = req.body;
  const chat = await conversation(req.userId, type, id);
  if (!validId(messageId)) fail(400, "Invalid message");
  const message = await Message.findOne({ $and: [chat.filter, { _id: messageId }] });
  if (!message) fail(404, "Message not found");
  const cursor = { user: req.userId, conversation: chat.key };
  try {
    await ChatState.updateOne(cursor, { $setOnInsert: cursor }, { upsert: true });
  } catch (error) {
    if (error.code !== 11000) throw error;
  }
  const updated = await ChatState.updateOne({
    ...cursor,
    $or: [
      { lastReadAt: null },
      { lastReadAt: { $lt: message.timeStamp } },
      { lastReadAt: message.timeStamp, lastRead: { $lt: message._id } },
    ],
  }, { $set: { lastReadAt: message.timeStamp, lastRead: message._id } });
  const io = req.app.get("io");
  if (type === "contact" && updated.modifiedCount) {
    notify(io, [id], "chat:read", { peer: req.userId, id: message._id, at: message.timeStamp });
  }
  notify(io, [req.userId], "chat:state", {});
  res.sendStatus(204);
}));

const reactions = new Set(["👍", "❤️", "😂", "🎉", "😮", "😢"]);
router.patch("/:id", endpoint(async (req, res) => {
  const { action, content, emoji, active } = req.body;
  const { message, chat } = await locateMessage(req.userId, req.params.id);
  const owner = idOf(message.sender) === req.userId;
  const manages = chat.channel && [...chat.channel.admin, ...chat.channel.moderators].map(idOf).includes(req.userId);
  const filter = { _id: message._id, deletedAt: null };
  let update;
  switch (action) {
    case "edit":
      if (!owner || message.messageType !== "text") fail(403, "Only the author can edit a text message");
      if (typeof content !== "string" || !content.trim() || content.length > 10000) fail(400, "Invalid message text");
      update = { $set: { content: content.trim(), editedAt: new Date() } };
      break;
    case "delete":
      if (!owner) fail(403, "Only the author can delete this message");
      update = {
        $set: { deletedAt: new Date(), reactions: [] },
        $unset: { content: 1, filename: 1, fileUrl: 1, mimeType: 1, attachmentId: 1, replyTo: 1 },
      };
      break;
    case "react": {
      if (!reactions.has(emoji) || typeof active !== "boolean") fail(400, "Invalid reaction");
      const reaction = { user: req.userId, emoji };
      update = active ? { $addToSet: { reactions: reaction } } : { $pull: { reactions: reaction } };
      break;
    }
    case "pin":
      if (!manages) fail(403, "Only channel admins and moderators can pin messages");
      if (message.deletedAt) fail(404, "Message was deleted");
      await Channel.updateOne({ _id: chat.channel._id }, active ?
        { $addToSet: { pinned: message._id } } : { $pull: { pinned: message._id } });
      notify(req.app.get("io"), chat.users, "chat:channels", {});
      return res.sendStatus(204);
    default:
      fail(400, "Invalid action");
  }
  const updated = await populate(Message.findOneAndUpdate(filter, update, { new: true }));
  if (!updated) fail(404, "Message was deleted");
  if (action === "delete" && chat.channel) {
    await Channel.updateOne({ _id: chat.channel._id }, { $pull: { pinned: message._id } });
    notify(req.app.get("io"), chat.users, "chat:channels", {});
  }
  const data = { ...updated.toObject(), channelId: chat.channel?._id };
  notify(req.app.get("io"), chat.users, "chat:update", data);
  res.json({ message: data });
}));

export default router;
