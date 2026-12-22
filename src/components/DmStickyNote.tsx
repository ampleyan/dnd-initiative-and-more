import React from 'react';
import { Grip, Minus, StickyNote, X } from 'lucide-react';

interface DmStickyNoteProps {
  encounterId: string;
  value: string;
  onChange: (value: string) => void;
  /** During combat the note starts tucked away so it never covers the turn controls. */
  combatActive?: boolean;
}

type Position = { x: number; y: number };

function getPosition(id: string): Position {
  try {
    const saved = localStorage.getItem(`dm-sticky-position-${id}`);
    if (saved) return JSON.parse(saved) as Position;
  } catch {}
  return { x: Math.max(8, window.innerWidth - 304), y: Math.max(88, window.innerHeight - 300) };
}

export const DmStickyNote: React.FC<DmStickyNoteProps> = ({ encounterId, value, onChange, combatActive = false }) => {
  const [position, setPosition] = React.useState(() => getPosition(encounterId));
  const [collapsed, setCollapsed] = React.useState(combatActive);
  const [closed, setClosed] = React.useState(() => localStorage.getItem(`dm-sticky-closed-${encounterId}`) === 'true');
  const drag = React.useRef<{ x: number; y: number } | null>(null);

  React.useEffect(() => {
    setPosition(getPosition(encounterId));
    setClosed(localStorage.getItem(`dm-sticky-closed-${encounterId}`) === 'true');
    setCollapsed(combatActive);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [encounterId]);

  React.useEffect(() => {
    if (combatActive) setCollapsed(true);
  }, [combatActive]);

  React.useEffect(() => {
    localStorage.setItem(`dm-sticky-position-${encounterId}`, JSON.stringify(position));
  }, [encounterId, position]);

  const isExpanded = !closed && !collapsed;
  const headerButton = 'grid min-h-11 min-w-11 place-items-center rounded-lg text-on-surface-variant hover:bg-surface-container-high hover:text-on-surface';

  return (
    <div className="relative shrink-0 px-2 py-1">
      <button
        type="button"
        aria-expanded={isExpanded}
        onClick={() => {
          if (closed) {
            setClosed(false);
            localStorage.removeItem(`dm-sticky-closed-${encounterId}`);
          }
          setCollapsed(isExpanded);
        }}
        className="flex min-h-11 items-center gap-2 rounded-lg px-2 text-sm font-semibold text-on-surface hover:bg-surface-container-high"
      >
        <StickyNote className="size-4 text-amber-300" aria-hidden="true" /> DM note
        {value.trim() && <span className="size-2 rounded-full bg-amber-300" aria-label="has text" />}
      </button>
      {isExpanded && (
        <section
          className={`z-50 flex h-56 max-h-[50dvh] w-72 max-w-[calc(100vw-1rem)] flex-col overflow-auto rounded-xl border border-amber-400/40 bg-surface-container-highest text-on-surface shadow-2xl ${combatActive ? 'absolute bottom-full left-2 mb-1' : 'fixed min-h-24 min-w-60 resize'}`}
          style={combatActive ? undefined : { left: position.x, top: position.y }}
          aria-label="DM sticky note"
        >
          <div
            className={`flex items-center gap-2 border-b border-outline-variant pl-3 ${combatActive ? '' : 'cursor-move touch-none'}`}
            onPointerDown={event => {
              if (combatActive) return;
              event.currentTarget.setPointerCapture(event.pointerId);
              drag.current = { x: event.clientX - position.x, y: event.clientY - position.y };
            }}
            onPointerMove={event => {
              if (!drag.current) return;
              setPosition({
                x: Math.max(8, Math.min(window.innerWidth - 296, event.clientX - drag.current.x)),
                y: Math.max(56, Math.min(window.innerHeight - 56, event.clientY - drag.current.y)),
              });
            }}
            onPointerUp={() => { drag.current = null; }}
            onPointerCancel={() => { drag.current = null; }}
          >
            {!combatActive && <Grip className="size-4 text-on-surface-variant" aria-hidden="true" />}
            <StickyNote className="size-4 text-amber-300" aria-hidden="true" />
            <span className="flex-1 text-[11px] font-bold uppercase tracking-[0.1em] text-amber-200">DM note</span>
            <button
              type="button"
              onPointerDown={event => event.stopPropagation()}
              onClick={() => setCollapsed(true)}
              className={headerButton}
              aria-label="Minimize note"
              title="Minimize note"
            >
              <Minus className="size-4" />
            </button>
            <button
              type="button"
              onPointerDown={event => event.stopPropagation()}
              onClick={() => { setClosed(true); localStorage.setItem(`dm-sticky-closed-${encounterId}`, 'true'); }}
              className={headerButton}
              aria-label="Close note"
              title="Close note"
            >
              <X className="size-4" />
            </button>
          </div>
          <textarea
            value={value}
            onChange={event => onChange(event.target.value)}
            placeholder="Write a tip, reminder, or scene cue..."
            className="min-h-10 w-full flex-1 resize-none bg-surface-container-lowest/60 p-3 text-sm leading-relaxed text-on-surface outline-none placeholder:text-on-surface-variant/80"
            aria-label="DM note text"
          />
        </section>
      )}
    </div>
  );
};
