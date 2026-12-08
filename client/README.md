# React + Vite

This template provides a minimal setup to get React working in Vite with HMR and some ESLint rules.

Currently, two official plugins are available:

- [@vitejs/plugin-react](https://github.com/vitejs/vite-plugin-react/blob/main/packages/plugin-react/README.md) uses [Babel](https://babeljs.io/) for Fast Refresh
- [@vitejs/plugin-react-swc](https://github.com/vitejs/vite-plugin-react-swc) uses [SWC](https://swc.rs/) for Fast Refresh

## Browser notifications and calls

The Notifications menu enables system alerts while the app is open in a browser tab. Browsers require HTTPS (or localhost) and permission to display these alerts. Muted channels suppress alerts while retaining unread counts.

One-to-one voice and video calls use WebRTC for media and the authenticated Socket.IO connection for call signaling. Open direct messages and choose the handset or camera icon. Both people need microphone access, video also needs camera access, and the deployed app must use HTTPS. The Calls tab lists activity and lets you call back. Call history stores timestamps and outcomes. It does not record media.

The server uses a public STUN server by default. Set the server's `RTC_ICE_SERVERS` to a JSON array of ICE server configurations to use your own STUN or TURN service, such as coturn. TURN provides a media relay where a direct connection is blocked. Use browser-scoped TURN credentials and rotate them because browsers receive the ICE configuration. An empty array uses local candidates only.
