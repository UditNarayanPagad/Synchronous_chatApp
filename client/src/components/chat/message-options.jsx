import { useEffect, useRef, useState } from "react";
import { Ellipsis, SmilePlus } from "lucide-react";

export default function MessageOptions({ reactions, options }) {
  const area = useRef(null);
  const trigger = useRef(null);
  const [open, setOpen] = useState(null);

  useEffect(() => {
    if (!open) return;
    const handleOutside = event => {
      if (!area.current?.contains(event.target)) setOpen(null);
    };
    document.addEventListener("pointerdown", handleOutside);
    return () => document.removeEventListener("pointerdown", handleOutside);
  }, [open]);

  function toggle(event, name) {
    trigger.current = event.currentTarget;
    setOpen(previous => previous === name ? null : name);
  }

  function close(focus = true) {
    setOpen(null);
    if (focus) trigger.current?.focus({ preventScroll: true });
  }

  return <div ref={area} className="flex w-fit max-w-full flex-col"
    onKeyDown={event => {
      if (open && event.key === "Escape") {
        event.stopPropagation();
        close();
      }
    }}
    onBlur={event => {
      if (open && !event.currentTarget.contains(event.relatedTarget)) close(false);
    }}>
    <div className="flex items-center gap-1">
      <button type="button" aria-label="React" title="React" className="message-action"
        aria-expanded={open === "reactions"} onClick={event => toggle(event, "reactions")}><SmilePlus size={16} /></button>
      {options.length > 0 && <button type="button" aria-label="More message options" title="More message options"
        className="message-action" aria-expanded={open === "options"} onClick={event => toggle(event, "options")}><Ellipsis size={18} /></button>}
    </div>
    {open === "reactions" && <div role="group" aria-label="Choose a reaction"
      className="flex flex-wrap rounded-lg border border-white/10 bg-zinc-950/75 p-1">
      {reactions.map(({ emoji, label, active, run }) =>
        <button key={emoji} type="button" aria-label={label} aria-pressed={active}
          className="message-action text-base" onClick={() => { close(); run(); }}>{emoji}</button>)}
    </div>}
    {open === "options" && <div role="group" aria-label="Message options"
      className="flex flex-wrap gap-1 rounded-lg border border-white/10 bg-zinc-950/75 p-1">
      {options.map(({ label, run, danger, icon: Icon }) =>
        <button key={label} type="button" className={`message-action !inline-flex gap-1.5 px-2 ${danger ? "!text-red-300" : ""}`}
          onClick={() => { close(); run(); }}><Icon size={14} aria-hidden="true" />{label}</button>)}
    </div>}
  </div>;
}
