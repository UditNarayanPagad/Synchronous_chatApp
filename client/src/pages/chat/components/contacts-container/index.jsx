import { useEffect, useState } from "react";
import CallHistory from "./components/call-history";
import NewDm from "./components/new-dm";
import ProfileInfo from "./components/profile-info";
import { useAppStore } from "@/store";
import ContactList from "@/components/ui/contact-list";
import NotificationControl from "./components/notification-control";
import CreateChannel from "./components/create-channel";

const ContactsContainer = () => {
  const [view, setView] = useState("chats");
  const { directMesagesContacts, getContacts, channels, getChannels, getUnread } = useAppStore();

  useEffect(() => {
    Promise.all([getContacts(), getChannels(), getUnread()]).catch(console.error);
  }, [getContacts, getChannels, getUnread]);

  return (
    <div className="flex h-full min-h-0 min-w-0 flex-col bg-[#1b1c24]">
      <div className="flex shrink-0 items-center justify-between gap-1 border-b border-white/10 px-4">
        <Logo />
        <NotificationControl />
      </div>
      <nav aria-label="Sidebar" className="flex shrink-0 gap-1 border-b border-white/10 px-2 py-2">
        {["chats", "calls"].map(tab => <button type="button" key={tab} aria-pressed={view === tab}
          className={`flex-1 rounded-md px-2 py-1.5 text-sm capitalize ${view === tab ? "bg-violet-900 text-white" : "text-zinc-300 hover:bg-white/10"}`}
          onClick={() => setView(tab)}>{tab}</button>)}
      </nav>
      <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain py-4">
        {view === "calls" ? <CallHistory /> : <>
        <section aria-label="Direct messages" className="mb-6">
          <div className="mb-2 flex items-center justify-between px-4">
            <Title text="Direct Messages" />
            <NewDm />
          </div>
          <ContactList contacts={directMesagesContacts} />
        </section>
        <section aria-label="Channels">
          <div className="mb-2 flex items-center justify-between px-4">
            <Title text="Channels" />
            <CreateChannel />
          </div>
          <ContactList contacts={channels} ischannel />
        </section>
        </>}
      </div>
      <ProfileInfo />
    </div>
  );
};

export default ContactsContainer;

const Logo = () => {
  return (
    <div className="flex min-w-0 items-center gap-1 py-4">
      <svg
        id="logo-38"
        width="42"
        height="28"
        viewBox="0 0 78 32"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
      >
        {" "}
        <path
          d="M55.5 0H77.5L58.5 32H36.5L55.5 0Z"
          className="ccustom"
          fill="#8338ec"
        ></path>{" "}
        <path
          d="M35.5 0H51.5L32.5 32H16.5L35.5 0Z"
          className="ccompli1"
          fill="#975aed"
        ></path>{" "}
        <path
          d="M19.5 0H31.5L12.5 32H0.5L19.5 0Z"
          className="ccompli2"
          fill="#a16ee8"
        ></path>{" "}
      </svg>
      <span className="truncate text-lg font-semibold">Syncronus</span>
    </div>
  );
};

const Title = ({ text }) => {
  return (
    <h6 className="uppercase tracking-widest text-neutral-300 text-opacity-90 font-medium text-xs">
      {text}
    </h6>
  );
};
