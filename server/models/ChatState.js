import mongoose from "mongoose";

const chatState = new mongoose.Schema({
  user: { type: mongoose.Schema.Types.ObjectId, required: true },
  conversation: { type: String, required: true },
  lastRead: mongoose.Schema.Types.ObjectId,
  lastReadAt: Date,
  muted: { type: Boolean, default: false },
});
chatState.index({ user: 1, conversation: 1 }, { unique: true });

export const ChatState = mongoose.model("ChatState", chatState);
export const Attachment = mongoose.model("Attachment", new mongoose.Schema({
  owner: { type: mongoose.Schema.Types.ObjectId, required: true },
  filename: { type: String, required: true },
  mimeType: String,
}));
