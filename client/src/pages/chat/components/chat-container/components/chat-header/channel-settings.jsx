import { useEffect, useState } from "react";
import { toast } from "sonner";
import { useAppStore } from "@/store";
import { chatApi } from "@/lib/chat-api";
import { GET_ALL_CONTACTS } from "@/utils/constants";

export default function ChannelSettings() {
  const channelId = useAppStore(state => state.selectedChatData._id);
  const user = useAppStore(state => state.userInfo.id);
  const currentChannel = useAppStore(state => state.channels.find(channel => channel._id === channelId));
  const [details, setDetails] = useState(null);
  const [contacts, setContacts] = useState([]);
  const [invite, setInvite] = useState("");
  const [busy, setBusy] = useState(false);
  const url = `/api/channel/${channelId}`;
  const admin = details?.members.some(member => member._id === user && member.role === "admin");

  useEffect(() => {
    let active = true;
    chatApi.get(url).then(({ data }) => { if (active) setDetails(data); })
      .catch(() => { if (active) toast.error("Could not load channel settings"); });
    return () => { active = false; };
  }, [url, currentChannel]);

  useEffect(() => {
    if (!admin) return;
    let active = true;
    chatApi.get(GET_ALL_CONTACTS).then(({ data }) => { if (active) setContacts(data.contacts); })
      .catch(() => { if (active) toast.error("Could not load contacts"); });
    return () => { active = false; };
  }, [admin]);

  async function change(action, fields) {
    setBusy(true);
    try {
      await chatApi.patch(url, { action, ...fields });
      if (action === "leave") {
        const state = useAppStore.getState();
        if (state.selectedChatData?._id === channelId) state.closeChat();
        toast.success("You left the channel");
      } else {
        const { data } = await chatApi.get(url);
        setDetails(data);
      }
      if (action === "invite") setInvite("");
      await Promise.all([useAppStore.getState().getChannels(), useAppStore.getState().getUnread()]);
    } catch (error) {
      toast.error(error.response?.data?.error ?? "Could not update this channel");
    } finally {
      setBusy(false);
    }
  }

  if (!details) return <p className="p-3 text-sm">Loading channel settings…</p>;

  const candidates = contacts.filter(contact => !details.members.some(member => member._id === contact.value));
  return <section aria-label="Channel settings" className="max-h-[45vh] overflow-auto border-b border-zinc-700 p-4 text-sm">
    <button disabled={busy} onClick={() => change("mute", { active: !details.muted })}
      className="mb-3 rounded bg-zinc-800 px-2 py-1">{details.muted ? "Unmute channel" : "Mute channel"}</button>
    {!admin && <button type="button" disabled={busy} className="ml-3 text-red-300" onClick={() => {
      if (window.confirm("Leave this channel?")) void change("leave");
    }}>Leave channel</button>}
    <h2 className="mb-2 font-semibold">Members</h2>
    <ul className="space-y-2">
      {details.members.map(member => <li key={member._id} className="flex flex-wrap items-center gap-2">
        <span>{[member.firstName, member.lastName].filter(Boolean).join(" ") || member.email}</span>
        <span className="text-zinc-400">@{member.email.split("@")[0]} · {member.role}</span>
        {admin && member.role !== "admin" && <>
          <button disabled={busy} className="text-purple-200"
            onClick={() => change("moderator", { userId: member._id, active: member.role !== "moderator" })}>
            {member.role === "moderator" ? "Make member" : "Make moderator"}
          </button>
          <button disabled={busy} className="text-red-200" onClick={() => {
            if (window.confirm(`Remove ${member.email} from this channel?`)) void change("remove", { userId: member._id });
          }}>Remove</button>
        </>}
      </li>)}
    </ul>
    {admin && candidates.length > 0 && <form className="mt-3 flex gap-2" onSubmit={event => {
      event.preventDefault();
      if (invite) void change("invite", { userId: invite });
    }}>
      <select aria-label="Choose a user to invite" className="min-w-0 rounded bg-zinc-800 p-1"
        value={invite} onChange={event => setInvite(event.target.value)}>
        <option value="">Choose a user</option>
        {candidates.map(contact => <option key={contact.value} value={contact.value}>{contact.label}</option>)}
      </select>
      <button disabled={busy || !invite} className="text-purple-200">Invite</button>
    </form>}
  </section>;
}
