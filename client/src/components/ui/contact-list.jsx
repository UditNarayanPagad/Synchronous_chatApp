import { Avatar, AvatarImage } from "@radix-ui/react-avatar";
import { getColor } from "@/lib/utils";
import { useAppStore } from "@/store";

export default function ContactList({ contacts, ischannel = false }) {
  const { selectedChatData, setSelectedChatData, setSelectedChatType, unread } = useAppStore();
  const type = ischannel ? "channel" : "contact";

  return <div className="mt-5">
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
        className={`mb-1 flex w-full items-center gap-4 py-2 pl-10 pr-2 text-left text-neutral-200
          ${active ? "bg-purple-800 hover:bg-purple-700" : "bg-slate-800 hover:bg-slate-700"}`}>
        <Avatar className="h-8 w-8 shrink-0 overflow-hidden rounded-full bg-blue-200/50">
          {contact.image?.path ? <AvatarImage src={contact.image.path} alt="" className="h-full w-full object-cover" /> :
            <span aria-hidden="true" className={`flex h-full items-center justify-center rounded-full uppercase ${getColor(ischannel ? 1 : contact.color)}`}>
              {name?.[0]}
            </span>}
        </Avatar>
        <span className="min-w-0">
          <span className="block truncate font-semibold">{name}</span>
          {Boolean(state?.count || state?.muted) && <span className="block text-xs text-purple-200">
            {state.muted ? "Muted" : `${state.count} unread`}
          </span>}
        </span>
      </button>;
    })}
  </div>;
}
