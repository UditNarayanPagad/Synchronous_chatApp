import { Bell } from "lucide-react";
import { useState } from "react";
import { enableBrowserAlerts } from "@/lib/notifications";
import { useAppStore } from "@/store";

export default function NotificationControl() {
  const unread = useAppStore(state => state.unread);
  const total = Object.values(unread).reduce((sum, item) => sum + (item.muted ? 0 : item.count), 0);
  const [permission, setPermission] = useState(globalThis.Notification?.permission);
  return <details className="relative shrink-0">
    <summary aria-label={`Notifications, ${total} unread messages`} className="chat-icon relative cursor-pointer list-none">
      <Bell size={19} />
      {total > 0 && <span className="absolute right-1 top-1 h-2 w-2 rounded-full bg-violet-400" />}
    </summary>
    <section className="chat-enter absolute right-0 top-full z-30 w-56 rounded-xl border border-white/10 bg-zinc-900 p-3 text-sm shadow-xl">
      <h2 className="font-semibold">Notifications</h2>
      <p className="mt-1 text-zinc-300">{total ? `${total} unread ${total === 1 ? "message" : "messages"}` : "You’re caught up"}</p>
      {permission === "default" ? <button type="button" className="mt-3 rounded bg-violet-800 px-2 py-1"
        onClick={() => enableBrowserAlerts().then(setPermission).catch(() => setPermission(undefined))}>
        Enable browser alerts
      </button> : <p className="mt-2 text-xs text-zinc-400">
        {permission === "granted" ? "Browser alerts enabled while the app is open."
          : permission === "denied" ? "Browser alerts are blocked in site settings." : "In-app alerts are active."}
      </p>}
    </section>
  </details>;
}
