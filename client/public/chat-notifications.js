self.addEventListener("notificationclick", event => {
  event.notification.close();
  event.waitUntil((async () => {
    const windows = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
    const app = windows.find(window => window.id === event.notification.data?.windowId) ?? windows[0];
    if (app) {
      await app.focus();
      app.postMessage({ type: "chat-notification:open", tag: event.notification.tag });
    } else {
      await self.clients.openWindow("/chat");
    }
  })());
});

self.addEventListener("message", event => {
  if (event.data?.type === "chat-notification:identify") {
    event.ports[0]?.postMessage(event.source?.id);
  }
});
