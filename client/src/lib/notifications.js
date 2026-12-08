import { toast } from "sonner";

export const personName = person =>
  [person?.firstName, person?.lastName].filter(Boolean).join(" ") || person?.email || "Someone";

const openActions = new Map();
let worker;
let listening = false;

async function notificationWorker() {
  if (!navigator.serviceWorker) return undefined;
  worker ??= navigator.serviceWorker.register("/chat-notifications.js").catch(error => {
    worker = undefined;
    throw error;
  });
  await worker;
  if (!listening) {
    listening = true;
    navigator.serviceWorker.addEventListener("message", ({ data }) => {
      if (data?.type !== "chat-notification:open") return;
      openActions.get(data.tag)?.();
      openActions.delete(data.tag);
    });
  }
  return navigator.serviceWorker.ready;
}

export async function enableBrowserAlerts() {
  const permission = await Notification.requestPermission();
  if (permission === "granted") await notificationWorker().catch(() => {});
  return permission;
}

async function identifyWindow(registration) {
  const channel = new MessageChannel();
  return new Promise(resolve => {
    const done = id => {
      clearTimeout(timer);
      channel.port1.close();
      resolve(id);
    };
    const timer = setTimeout(() => done(undefined), 400);
    channel.port1.onmessage = event => done(event.data);
    registration.active.postMessage({ type: "chat-notification:identify" }, [channel.port2]);
  });
}

export function alertUser(title, { body, tag, onOpen, inApp = true } = {}) {
  if (!document.hidden && inApp) {
    toast.info(title, { description: body, action: onOpen && { label: "Open", onClick: onOpen } });
  }
  if (!document.hidden || globalThis.Notification?.permission !== "granted") return;
  try {
    const notification = new Notification(title, { body, tag });
    notification.onclick = () => {
      window.focus();
      onOpen?.();
      notification.close();
    };
    return notification;
  } catch {
    // Mobile browsers can require notifications to be displayed by a service worker.
    let closed = false;
    if (onOpen) {
      openActions.set(tag, onOpen);
      if (openActions.size > 100) openActions.delete(openActions.keys().next().value);
    }
    const display = notificationWorker().then(async registration => {
      if (!registration || closed) return;
      const windowId = await identifyWindow(registration);
      if (closed) return;
      await registration.showNotification(title, { body, tag, data: { windowId } });
      return registration;
    }).catch(() => undefined);
    return { close() {
      closed = true;
      openActions.delete(tag);
      void display.then(async registration => {
        const notifications = await registration?.getNotifications({ tag });
        notifications?.forEach(notification => notification.close());
      }).catch(() => {});
    } };
  }
}
