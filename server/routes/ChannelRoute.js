import { Router } from "express";
import { verifyToken } from "../middlewares/AuthMiddleware.js";
import {
  channelDetails, createChannel, getUsersChannel, getChannelMessages, manageChannel,
} from "../controllers/ChannelController.js";
import { endpoint } from "../chat.js";

const router = Router();
router.use(verifyToken);
router.post("/createChannel", endpoint(createChannel));
router.get("/getUsersChannel", endpoint(getUsersChannel));
router.get("/getChannelMessages/:channelId", endpoint(getChannelMessages));
router.get("/:channelId", endpoint(channelDetails));
router.patch("/:channelId", endpoint(manageChannel));
export default router;
