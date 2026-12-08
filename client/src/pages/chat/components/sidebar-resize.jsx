import { useRef } from "react";

export const sidebarWidth = {
  min: 176, max: 440, initial: 236,
  clamp: value => Math.min(440, Math.max(176, value)),
};

export default function SidebarResize({ width, onResize }) {
  const drag = useRef(null);
  return <div role="separator" tabIndex={0} aria-label="Resize conversation sidebar"
    aria-orientation="vertical" aria-valuemin={sidebarWidth.min} aria-valuemax={sidebarWidth.max}
    aria-valuenow={width} className="chat-sidebar-resize"
    onDoubleClick={() => onResize(sidebarWidth.initial)}
    onPointerDown={event => {
      if (event.button !== 0) return;
      event.currentTarget.setPointerCapture(event.pointerId);
      drag.current = { x: event.clientX, width: event.currentTarget.parentElement.getBoundingClientRect().width };
    }}
    onPointerMove={event => {
      if (drag.current) onResize(sidebarWidth.clamp(drag.current.width + event.clientX - drag.current.x));
    }}
    onLostPointerCapture={() => { drag.current = null; }}
    onKeyDown={event => {
      const sizes = { ArrowLeft: width - 16, ArrowRight: width + 16, Home: sidebarWidth.min, End: sidebarWidth.max };
      if (!(event.key in sizes)) return;
      event.preventDefault();
      onResize(sidebarWidth.clamp(sizes[event.key]));
    }} />;
}
