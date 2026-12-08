import mongoose from "mongoose";
import Message from "./models/MessagesModel.js";
import Channel from "./models/ChannelModel.js";
import User from "./models/Usermodel.js";
import { Attachment, ChatState } from "./models/ChatState.js";

export const idOf = (value) => String(value?._id ?? value);
export const validId = mongoose.isObjectIdOrHexString;
export const profile = "firstName lastName email image color";

export function fail(status, message) {
  throw Object.assign(new Error(message), { status });
}

export function endpoint(handler) {
  return async (req, res, next) => {
    try {
      await handler(req, res);
    } catch (error) {
      if (!error.status) return next(error);
      res.status(error.status).json({ error: error.message });
    }
  };
}

export const channelAudience = (channel) =>
  [...new Set([...channel.admin, ...channel.members].map(idOf))];

export function notify(io, users, event, data) {
  if (io) io.to(users.map(user => `user:${user}`)).emit(event, data);
}

export async function conversation(user, type, id) {
  if (!validId(id)) fail(400, "Invalid conversation");
  if (type === "contact") {
    if (id === user || !await User.exists({ _id: id })) fail(404, "Contact not found");
    return {
      key: `contact:${id}`,
      users: [user, id],
      filter: { $or: [{ sender: user, recipient: id }, { sender: id, recipient: user }] },
    };
  }
  if (type !== "channel") fail(400, "Invalid conversation type");
  const channel = await Channel.findOne({ _id: id, $or: [{ members: user }, { admin: user }] });
  if (!channel) fail(404, "Channel not found");
  return {
    channel,
    key: `channel:${id}`,
    users: channelAudience(channel),
    filter: { $or: [{ channelId: id }, { _id: { $in: channel.messages }, channelId: null }] },
  };
}

export async function locateMessage(user, id) {
  if (!validId(id)) fail(404, "Message not found");
  const message = await Message.findById(id);
  if (!message) fail(404, "Message not found");
  const channelId = message.channelId ?? (!message.recipient &&
    (await Channel.findOne({ messages: id }).select("_id"))?._id);
  if (channelId) return { message, chat: await conversation(user, "channel", idOf(channelId)) };
  const peer = idOf(message.sender) === user ? idOf(message.recipient) : idOf(message.sender);
  if (!message.recipient || ![idOf(message.sender), idOf(message.recipient)].includes(user)) {
    fail(404, "Message not found");
  }
  return { message, chat: await conversation(user, "contact", peer) };
}

export function populate(query) {
  return query.populate("sender recipient", profile).populate("replyTo", "content filename deletedAt");
}

export function dateBoundary(message, direction) {
  return { $or: [
    { timeStamp: { [direction]: message.timeStamp } },
    { timeStamp: message.timeStamp, _id: { [direction]: message._id } },
  ] };
}

export async function deliverMessages(io, recipient, sender, ids) {
  if (!ids.length) return undefined;
  const deliveredAt = new Date();
  const result = await Message.updateMany(
    { _id: { $in: ids }, sender, recipient, deliveredAt: null },
    { $set: { deliveredAt } },
  );
  if (result.modifiedCount) {
    notify(io, [sender], "chat:delivered", { peer: recipient, ids, deliveredAt });
  }
  return result.modifiedCount ? deliveredAt : undefined;
}

export async function history(user, type, id, { before, around, q } = {}) {
  const chat = await conversation(user, type, id);
  const state = await ChatState.findOne({ user, conversation: chat.key });
  const conditions = [chat.filter];
  let target;
  if (before || around) {
    const cursor = before || around;
    if (!validId(cursor)) fail(400, "Invalid message cursor");
    target = await Message.findOne({ $and: [chat.filter, { _id: cursor }] });
    if (!target) fail(404, "Message not found");
    conditions.push(before ? dateBoundary(target, "$lt") : {
      $or: [dateBoundary(target, "$lt"), { _id: target._id }],
    });
  }
  if (q) {
    if (typeof q !== "string" || q.length > 120) fail(400, "Search is limited to 120 characters");
    const term = new RegExp(q.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "i");
    conditions.push({ deletedAt: null, $or: [{ content: term }, { filename: term }] });
  }
  const limit = 30;
  const messages = await populate(Message.find({ $and: conditions })
    .sort({ timeStamp: -1, _id: -1 }).limit(limit + 1));
  const next = messages.length > limit ? idOf(messages[limit - 1]) : null;
  const unreadFilter = { sender: { $ne: user }, deletedAt: null };
  const unread = !q && !before && !around && await Message.findOne({
    $and: [chat.filter, unreadFilter, ...(state?.lastReadAt ?
      [dateBoundary({ timeStamp: state.lastReadAt, _id: state.lastRead }, "$gt")] : [])],
  }).sort({ timeStamp: 1, _id: 1 }).select("_id");
  const peer = type === "contact" && await ChatState.findOne({ user: id, conversation: `contact:${user}` });
  const readThrough = peer?.lastReadAt ? { id: peer.lastRead, at: peer.lastReadAt } : null;
  return { messages: messages.slice(0, limit).reverse(), next, firstUnread: unread?._id, readThrough };
}

export async function saveMessage(user, type, payload) {
  const { channelId, recipient, clientId, content, messageType, replyTo, attachmentId, albumId } = payload;
  const chat = await conversation(user, type, type === "channel" ? channelId : recipient);
  if (typeof clientId !== "string" || !/^[\w-]{1,80}$/.test(clientId)) fail(400, "Invalid send ID");
  const existing = await Message.findOne({ sender: user, clientId });
  if (existing) {
    if (!await Message.exists({ $and: [chat.filter, { _id: existing._id }] })) {
      fail(409, "Send ID belongs to another conversation");
    }
    return { chat, message: await populate(Message.findById(existing._id)), created: false };
  }
  const fields = { sender: user, clientId, messageType, ...(chat.channel ?
    { channelId: chat.channel._id } : { recipient }) };
  if (replyTo) {
    if (!validId(replyTo) || !await Message.exists({ $and: [chat.filter, { _id: replyTo }] })) {
      fail(400, "Reply must reference this conversation");
    }
    fields.replyTo = replyTo;
  }
  if (messageType === "text") {
    if (typeof content !== "string" || !content.trim() || content.length > 10000) {
      fail(400, "Enter a message of up to 10,000 characters");
    }
    fields.content = content.trim();
  } else if (messageType === "file" && validId(attachmentId)) {
    const file = await Attachment.findOne({ _id: attachmentId, owner: user });
    if (!file) fail(404, "Attachment not found");
    Object.assign(fields, {
      attachmentId, filename: file.filename, mimeType: file.mimeType,
      ...(typeof albumId === "string" && /^[a-f0-9-]{36}$/i.test(albumId) ? { albumId } : {}),
      fileUrl: `/api/messages/files/${attachmentId}`,
    });
  } else {
    fail(400, "Invalid message");
  }
  let message;
  try {
    message = await Message.create(fields);
  } catch (error) {
    if (error.code === 11000) return saveMessage(user, type, payload);
    throw error;
  }
  return { chat, message: await populate(Message.findById(message._id)), created: true };
}
