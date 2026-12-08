import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Ellipsis, SmilePlus } from "lucide-react";

export default function MessageOptions({ reactions, options }) {
  const area = useRef(null);
  const popup = useRef(null);
  const trigger = useRef(null);
  const [open, setOpen] = useState(null);

  useLayoutEffect(() => {
    if (!open || !popup.current || !trigger.current) return;
    const position = () => {
      if (!popup.current || !trigger.current) return;
      const anchor = trigger.current.getBoundingClientRect();
      const { width, height } = popup.current.getBoundingClientRect();
      const left = Math.max(8, Math.min(anchor.right - width, window.innerWidth - width - 8));
      const top = anchor.bottom + height + 8 < window.innerHeight
        ? anchor.bottom + 4 : Math.max(8, anchor.top - height - 4);
      Object.assign(popup.current.style, { left: `${left}px`, top: `${top}px` });
    };
    position();
    popup.current.querySelector("button")?.focus({ preventScroll: true });
    window.addEventListener("resize", position);
    window.addEventListener("scroll", position, true);
    return () => {
      window.removeEventListener("resize", position);
      window.removeEventListener("scroll", position, true);
    };
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const outside = event => {
      if (!area.current?.contains(event.target) && !popup.current?.contains(event.target)) setOpen(null);
    };
    document.addEventListener("pointerdown", outside);
    document.addEventListener("focusin", outside);
    return () => {
      document.removeEventListener("pointerdown", outside);
      document.removeEventListener("focusin", outside);
    };
  }, [open]);

  function toggle(event, name) {
    trigger.current = event.currentTarget;
    setOpen(previous => previous === name ? null : name);
  }

  function close() {
    setOpen(null);
    trigger.current?.focus({ preventScroll: true });
  }

  return <div ref={area} className="flex shrink-0 items-center gap-0.5"
    onKeyDown={event => {
      if (open && event.key === "Escape") {
        event.stopPropagation();
        close();
      }
    }}>
    <button type="button" aria-label="React" title="React" className="message-action"
      aria-expanded={open === "reactions"} onClick={event => toggle(event, "reactions")}><SmilePlus size={15} /></button>
    {options.length > 0 && <button type="button" aria-label="More message options" title="More message options"
      className="message-action" aria-expanded={open === "options"} onClick={event => toggle(event, "options")}><Ellipsis size={17} /></button>}
    {open && createPortal(<div ref={popup} role="group" aria-label={open === "reactions" ? "Choose a reaction" : "Message options"}
      className={`fixed z-[80] max-w-[calc(100vw-16px)] rounded-xl border border-white/10 bg-[#23242c] p-1 text-sm text-zinc-100 shadow-2xl ${open === "reactions" ? "flex flex-wrap" : "grid min-w-40"}`}>
      {open === "reactions" ? reactions.map(({ emoji, label, active, run }) =>
        <button key={emoji} type="button" aria-label={label} aria-pressed={active}
          className="message-action text-lg" onClick={() => { close(); run(); }}>{emoji}</button>) :
        options.map(({ label, run, danger, icon: Icon }) =>
          <button key={label} type="button" className={`flex min-h-9 items-center gap-2 rounded-lg px-2.5 text-left hover:bg-white/10 focus-visible:bg-white/10 ${danger ? "text-red-300" : ""}`}
            onClick={() => { close(); run(); }}><Icon size={15} aria-hidden="true" />{label}</button>)}
    </div>, document.body)}
  </div>;
}
