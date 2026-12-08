import { BellOff } from "lucide-react";
import { Avatar, AvatarImage } from "@radix-ui/react-avatar";
import { getColor } from "@/lib/utils";
import { useAppStore } from "@/store";

export default function ContactList({ contacts, ischannel = false }) {
  const { selectedChatData, setSelectedChatData, setSelectedChatType, unread } = useAppStore();
  const type = ischannel ? "channel" : "contact";

  return <div className="space-y-0.5 px-2">
    {[...new Map(contacts.map(contact => [contact._id, contact])).values()].map(contact => {
      const name = ischannel ? contact.name :
        [contact.firstName, contact.lastName].filter(Boolean).join(" ") || contact.email;
      const state = unread[`${type}:${contact._id}`];
      const active = selectedChatData?._id === contact._id;
      return <button key={contact._id} type="button" aria-current={active ? "true" : undefined}
        onClick={() => {
          setSelectedChatType(type);
          setSelectedChatData(contact);
        }}
        className={`flex min-h-12 w-full items-center gap-3 rounded-lg px-3 py-2 text-left text-neutral-200 transition-colors
          ${active ? "bg-purple-900/80 hover:bg-purple-900" : "hover:bg-white/10"}`}>
        <Avatar className="h-8 w-8 shrink-0 overflow-hidden rounded-full bg-blue-200/50">
          {contact.image?.path ? <AvatarImage src={contact.image.path} alt="" className="h-full w-full object-cover" /> :
            <span aria-hidden="true" className={`flex h-full items-center justify-center rounded-full uppercase ${getColor(ischannel ? 1 : contact.color)}`}>
              {name?.[0]}
            </span>}
        </Avatar>
        <span className="min-w-0 flex-1 truncate text-sm font-semibold">{name}</span>
        {state?.muted && <BellOff size={14} className="shrink-0 text-zinc-400" aria-label="Muted" />}
        {Boolean(state?.count) && <span aria-label={`${state.count} unread`}
          className={`grid h-5 min-w-5 shrink-0 place-items-center rounded-full px-1 text-[11px] font-bold ${state.muted ? "bg-zinc-700 text-zinc-200" : "bg-violet-400 text-zinc-950"}`}>
          {state.count > 99 ? "99+" : state.count}
        </span>}
      </button>;
    })}
  </div>;
}
