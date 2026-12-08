import mongoose from "mongoose";

const callRecord = new mongoose.Schema({
  caller: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
  recipient: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
  mode: { type: String, enum: ["voice", "video"], required: true },
  outcome: { type: String, enum: ["completed", "missed", "declined", "cancelled", "failed"], required: true },
  startedAt: { type: Date, required: true },
  connectedAt: Date,
  endedAt: { type: Date, required: true },
});
callRecord.index({ caller: 1, _id: -1 });
callRecord.index({ recipient: 1, _id: -1 });

export default mongoose.model("CallRecord", callRecord);
