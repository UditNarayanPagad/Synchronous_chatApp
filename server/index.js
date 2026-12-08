import express from "express";
import cookieParser from "cookie-parser";
import cors from "cors"
import dotenv from "dotenv";
import path from "path"
import mongoose from "mongoose";
import callRoutes from "./routes/CallRoute.js";
import authRoutes from "./routes/AuthRoute.js";
import contactRoutes from "./routes/ContactRoute.js";
import setupSocket from "./socket.js";
import messagesRoutes from "./routes/MessagesRoute.js";
import channelRoutes from "./routes/ChannelRoute.js";
import { fileURLToPath } from "url";
import Message from "./models/MessagesModel.js";
import { ChatState } from "./models/ChatState.js";

dotenv.config();

const app = express();
const port = process.env.PORT || 3001;
const databaseUrl = process.env.DATABASE_URL
const allowedOrigin = (origin, host) => {
    if (!origin || origin === process.env.ORIGIN) return true;
    try {
        return new URL(origin).host === host;
    } catch {
        return false;
    }
};

app.use((req, res, next) => {
    const origin = req.headers.origin;
    const allowed = allowedOrigin(origin, req.headers.host);
    if (!allowed && !["GET", "HEAD"].includes(req.method)) return res.sendStatus(403);
    return cors({ origin: allowed && Boolean(origin), credentials: true })(req, res, next);
});

// Resolve the __dirname equivalent in ES modules
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

app.use(cookieParser());
app.use(express.json());

// Register API routes *before* serving static files
app.use("/api/auth", authRoutes);
app.use("/api/calls", callRoutes);
app.use("/api/contacts", contactRoutes);
app.use("/api/messages", messagesRoutes);
app.use("/api/channel", channelRoutes);

// Serve uploads directories
app.use('/uploads/profiles', express.static('uploads/profiles'));
app.use('/uploads/files', express.static('uploads/files'));

// Serve static files for the client app after all other routes
app.use(express.static(path.join(__dirname, '../client/dist')));
app.get('*', (req, res) => {
    res.sendFile(path.join(__dirname, '../client/dist/index.html'));
});

try {
    await mongoose.connect(databaseUrl);
    await Promise.all([Message.init(), ChatState.init()]);
    console.log("MongoDB connected");
    const server = app.listen(port, () => console.log(`Chat server listening on port ${port}`));
    app.set("io", setupSocket(server));
} catch (error) {
    console.error("Cannot start the chat server:", error.message);
    process.exit(1);
}
