import Channel from "../models/ChannelModel.js";
import User from "../models/Usermodel.js";
import { ChatState } from "../models/ChatState.js";
import { channelAudience, conversation, fail, history, idOf, notify, profile, validId } from "../chat.js";

const fields = "name members admin moderators pinned createdAt updatedAt";

export async function createChannel(req, res) {
  const { name, members } = req.body;
  if (typeof name !== "string" || !name.trim() || name.length > 100 ||
      !Array.isArray(members) || !members.every(validId)) fail(400, "Invalid name or members");
  const ids = [...new Set(members)].filter(id => id !== req.userId);
  if (await User.countDocuments({ _id: { $in: ids } }) !== ids.length) fail(400, "Unknown member");
  const channel = await Channel.create({ name: name.trim(), members: ids, admin: [req.userId] });
  notify(req.app.get("io"), channelAudience(channel), "chat:channels", {});
  res.status(201).json({ channel });
}

export async function getUsersChannel(req, res) {
  const channels = await Channel.find({
    $or: [{ members: req.userId }, { admin: req.userId }],
  }).select(fields).sort({ updatedAt: -1 });
  res.json({ channels });
}

export async function getChannelMessages(req, res) {
  res.json(await history(req.userId, "channel", req.params.channelId, req.query));
}

export async function channelDetails(req, res) {
  const { channel } = await conversation(req.userId, "channel", req.params.channelId);
  const [people, state] = await Promise.all([
    User.find({ _id: { $in: channelAudience(channel) } }).select(profile),
    ChatState.findOne({ user: req.userId, conversation: `channel:${channel.id}` }),
  ]);
  res.json({
    members: people.map(user => ({
      ...user.toObject(),
      role: channel.admin.map(idOf).includes(user.id) ? "admin" :
        channel.moderators.map(idOf).includes(user.id) ? "moderator" : "member",
    })),
    pinned: channel.pinned,
    muted: Boolean(state?.muted),
  });
}

export async function manageChannel(req, res) {
  const { action, userId, active } = req.body;
  const { channel, key } = await conversation(req.userId, "channel", req.params.channelId);
  if (action === "mute") {
    if (typeof active !== "boolean") fail(400, "Invalid mute setting");
    const filter = { user: req.userId, conversation: key };
    await ChatState.updateOne(filter, { $set: { muted: active } }, { upsert: true })
      .catch(error => {
        if (error.code !== 11000) throw error;
        return ChatState.updateOne(filter, { $set: { muted: active } });
      });
    notify(req.app.get("io"), [req.userId], "chat:state", {});
    return res.sendStatus(204);
  }
  if (action === "leave") {
    if (channel.admin.map(idOf).includes(req.userId)) fail(403, "Channel admins must stay in the channel");
    const updated = await Channel.findOneAndUpdate(
      { _id: channel._id, members: req.userId, admin: { $ne: req.userId } },
      { $pull: { members: req.userId, moderators: req.userId } },
      { new: true },
    );
    if (!updated) fail(404, "Channel membership not found");
    notify(req.app.get("io"), [...channelAudience(updated), req.userId], "chat:channels", {});
    return res.sendStatus(204);
  }
  if (!validId(userId)) fail(400, "Select a user");
  if (!channel.admin.map(idOf).includes(req.userId)) fail(403, "Only admins can manage members");
  if (channel.admin.map(idOf).includes(userId)) fail(400, "Admins cannot be removed or reassigned");
  const filter = { _id: channel._id, admin: req.userId };
  let update;
  switch (action) {
    case "invite":
      if (!await User.exists({ _id: userId })) fail(404, "User not found");
      update = { $addToSet: { members: userId } };
      break;
    case "remove":
      update = { $pull: { members: userId, moderators: userId } };
      break;
    case "moderator":
      if (typeof active !== "boolean") fail(400, "Invalid role");
      filter.members = userId;
      update = active ? { $addToSet: { moderators: userId } } : { $pull: { moderators: userId } };
      break;
    default:
      fail(400, "Invalid action");
  }
  const updated = await Channel.findOneAndUpdate(filter, update, { new: true }).select(fields);
  if (!updated) fail(404, "Channel or member not found");
  notify(req.app.get("io"), [...new Set([...channelAudience(updated), userId])], "chat:channels", {});
  res.json({ channel: updated });
}
