import { Router } from "express";
import CallRecord from "../models/CallRecord.js";
import { endpoint, fail, profile, validId } from "../chat.js";
import { verifyToken } from "../middlewares/AuthMiddleware.js";

const router = Router();
router.get("/", verifyToken, endpoint(async (req, res) => {
  const { before } = req.query;
  if (before && !validId(before)) fail(400, "Invalid call history cursor");
  const records = await CallRecord.find({
    $or: [{ caller: req.userId }, { recipient: req.userId }],
    ...(before ? { _id: { $lt: before } } : {}),
  }).sort({ _id: -1 }).limit(31).populate("caller recipient", profile);
  const calls = records.slice(0, 30);
  res.json({ calls, next: records.length > 30 ? calls.at(-1).id : null });
}));

export default router;
