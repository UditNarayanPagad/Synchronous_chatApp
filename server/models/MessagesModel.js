import mongoose from "mongoose";

const messageSchema = new mongoose.Schema({
    sender:{
        type: mongoose.Schema.Types.ObjectId,
        ref: "User",
        required: true,
    },
    recipient:{
        type: mongoose.Schema.Types.ObjectId,
        ref: "User",
        required: false,
    },
    messageType:{
        type: String,
        enum: ["text","file"],
        required: true,
    },
    content:{
        type: String,
        required: function(){
            return this.messageType === "text";
        },
    },
    fileUrl:{
        type: String,
        required: function(){
            return this.messageType === "file";
        }, 
    },
    filename:{
        type: String,
    },
    channelId: { type: mongoose.Schema.Types.ObjectId, ref: "Channels" },
    clientId: String,
    attachmentId: mongoose.Schema.Types.ObjectId,
    albumId: String,
    mimeType: String,
    replyTo: { type: mongoose.Schema.Types.ObjectId, ref: "Messages" },
    reactions: [{ _id: false, user: mongoose.Schema.Types.ObjectId, emoji: String }],
    editedAt: Date,
    deliveredAt: Date,
    deletedAt: Date,
    timeStamp:{
        type: Date,
        default: Date.now,
    },
});

messageSchema.index({ sender: 1, clientId: 1 }, {
    unique: true,
    partialFilterExpression: { clientId: { $type: "string" } },
});
messageSchema.index({ channelId: 1, timeStamp: -1, _id: -1 });
messageSchema.index({ recipient: 1, sender: 1, timeStamp: -1, _id: -1 });
messageSchema.index({ attachmentId: 1 });

const Message = mongoose.model("Messages",messageSchema);
export default Message;