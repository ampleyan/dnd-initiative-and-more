import React, { useRef, useCallback, useEffect, useState } from 'react';
import { GripHorizontal, Pause, Play, Volume2, VolumeX, X } from 'lucide-react';
import { useLocalState } from '../hooks/useLocalState';

const STORAGE_KEY = 'floatingMusicPlayer.position';
const WIDGET_W = 280;
const HEADER_H = 28;
const EXPANDED_H = 158 + HEADER_H;

function clamp(value: number, min: number, max: number) {
  return Math.max(min, Math.min(max, value));
}

function defaultPosition(): { x: number; y: number } {
  return {
    x: 16,
    y: Math.max(16, window.innerHeight - EXPANDED_H - 24),
  };
}

interface FloatingMusicPlayerProps {
  youtubeId: string;
  isPaused: boolean;
  onTogglePause: () => void;
  onClose: () => void;
  docked?: boolean;
}

export const FloatingMusicPlayer: React.FC<FloatingMusicPlayerProps> = ({ youtubeId, isPaused, onTogglePause, onClose, docked = false }) => {
  const isMobile = window.innerWidth < 768;
  const [collapsed, setCollapsed] = useState(true);
  const [muted, setMuted] = useState(false);
  // Use separate storage key on mobile so desktop positions don't pollute; pin below sticky header
  const [position, setPosition] = useLocalState<{ x: number; y: number }>(
    isMobile ? `${STORAGE_KEY}.mobile` : STORAGE_KEY,
    isMobile ? { x: window.innerWidth - WIDGET_W - 8, y: Math.max(0, window.innerHeight - HEADER_H - 70) } : defaultPosition()
  );
  const dragOffset = useRef({ x: 0, y: 0 });
  const iframeRef = useRef<HTMLIFrameElement>(null);
  const isFirstRender = useRef(true);

  useEffect(() => {
    if (isFirstRender.current) { isFirstRender.current = false; return; }
    const fn = isPaused ? 'pauseVideo' : 'playVideo';
    iframeRef.current?.contentWindow?.postMessage(
      JSON.stringify({ event: 'command', func: fn, args: [] }),
      '*',
    );
  }, [isPaused]);

  useEffect(() => { isFirstRender.current = true; }, [youtubeId]);

  const toggleMuted = () => {
    const nextMuted = !muted;
    setMuted(nextMuted);
    iframeRef.current?.contentWindow?.postMessage(
      JSON.stringify({ event: 'command', func: nextMuted ? 'mute' : 'unMute', args: [] }),
      '*',
    );
  };

  useEffect(() => {
    const clampToViewport = () => {
      setPosition(prev => {
        const maxX = Math.max(0, window.innerWidth - WIDGET_W);
        const maxY = Math.max(0, window.innerHeight - HEADER_H);
        // If mobile position got stuck at 0 (viewport wasn't ready during init), reset to bottom
        if (isMobile && prev.y < 50 && window.innerHeight > 200) {
          return { x: maxX, y: Math.max(0, window.innerHeight - HEADER_H - 70) };
        }
        return { x: clamp(prev.x, 0, maxX), y: clamp(prev.y, 0, maxY) };
      });
    };
    clampToViewport();
    window.addEventListener('resize', clampToViewport);
    return () => window.removeEventListener('resize', clampToViewport);
  }, [setPosition, isMobile]);

  const onDragStart = useCallback((e: React.PointerEvent<HTMLDivElement>) => {
    dragOffset.current = { x: e.clientX - position.x, y: e.clientY - position.y };
    (e.target as HTMLElement).setPointerCapture?.(e.pointerId);
    const onMove = (ev: PointerEvent) => {
      setPosition({
        x: clamp(ev.clientX - dragOffset.current.x, 0, window.innerWidth - WIDGET_W),
        y: clamp(ev.clientY - dragOffset.current.y, 0, window.innerHeight - HEADER_H),
      });
    };
    const onUp = () => {
      document.removeEventListener('pointermove', onMove);
      document.removeEventListener('pointerup', onUp);
    };
    document.addEventListener('pointermove', onMove);
    document.addEventListener('pointerup', onUp);
  }, [position]);

  const iframeSrc = `https://www.youtube.com/embed/${youtubeId}?autoplay=1&loop=1&playlist=${youtubeId}&enablejsapi=1&controls=1`;

  return (
    <div className={docked ? 'relative z-30 flex shrink-0 flex-col gap-1 border-t border-outline-variant/20 bg-surface-container-low px-2 py-1' : 'contents'} aria-label="Ambient music">
      <iframe
        ref={iframeRef}
        src={iframeSrc}
        tabIndex={collapsed ? -1 : undefined}
        aria-hidden={collapsed || undefined}
        className={docked && !collapsed ? 'order-last w-full max-w-[280px] self-end aspect-video rounded-lg border border-outline-variant/20' : undefined}
        style={docked && !collapsed ? undefined : !collapsed
          ? {
              position: 'fixed',
              left: position.x,
              top: position.y + HEADER_H,
              width: WIDGET_W,
              height: 158,
              border: '1px solid rgba(255,255,255,0.1)',
              borderTop: 'none',
              borderRadius: '0 0 0.75rem 0.75rem',
              zIndex: 50,
            }
          : {
              position: 'fixed',
              width: 1,
              height: 1,
              opacity: 0,
              pointerEvents: 'none',
              bottom: 0,
              left: 0,
              zIndex: -1,
              border: 'none',
            }
        }
        allow="autoplay; encrypted-media"
        title="background-music"
      />

      <div
        style={docked ? undefined : { position: 'fixed', left: position.x, top: position.y, zIndex: 50, width: WIDGET_W }}
        className={docked ? 'w-full max-w-xs self-end' : `shadow-2xl border border-white/10 ${collapsed ? 'rounded-xl overflow-hidden' : 'rounded-t-xl'}`}
      >
        <div
          onPointerDown={docked ? undefined : onDragStart}
          className={`flex items-center justify-between gap-1 rounded-lg px-2 bg-surface-container-low select-none ${docked ? "[&_button]:min-h-11 [&_button]:min-w-9 [&_button]:grid [&_button]:place-items-center" : "py-1.5 cursor-grab active:cursor-grabbing"}`}
        >
          <div className="flex items-center gap-2 min-w-0">
            {!docked && <GripHorizontal className="w-3.5 h-3.5 text-outline shrink-0" />}
            <span className="truncate text-[10px] font-bold uppercase tracking-wider text-outline">
              <span className={docked ? 'hidden min-[500px]:inline' : undefined}>Ambient </span>Music
            </span>
            {collapsed && <span className={`w-2 h-2 rounded-full shrink-0 ${isPaused ? 'bg-outline' : 'bg-emerald-400 animate-pulse'}`} />}
          </div>
          <button onClick={onTogglePause} onPointerDown={e => e.stopPropagation()} className="text-outline hover:text-on-surface p-1" aria-label={isPaused ? 'Play ambient music' : 'Pause ambient music'} title={isPaused ? 'Play' : 'Pause'}>
            {isPaused ? <Play className="w-3.5 h-3.5" /> : <Pause className="w-3.5 h-3.5" />}
          </button>
          <button onClick={toggleMuted} onPointerDown={e => e.stopPropagation()} className="text-outline hover:text-on-surface p-1" aria-label={muted ? 'Unmute ambient music' : 'Mute ambient music'} title={muted ? 'Unmute' : 'Mute'}>
            {muted ? <VolumeX className="w-3.5 h-3.5" /> : <Volume2 className="w-3.5 h-3.5" />}
          </button>
          <button
            onClick={() => setCollapsed(v => !v)}
            onPointerDown={e => e.stopPropagation()}
            className={`px-1 text-xs text-outline hover:text-on-surface ${docked ? '' : 'ml-4'}`}
            title={collapsed ? 'Expand' : 'Minimize'}
          >
            {collapsed ? '▢' : '—'}
          </button>
          <button
            onClick={onClose}
            onPointerDown={e => e.stopPropagation()}
            className="text-outline hover:text-on-surface p-1"
            aria-label="Close ambient music"
            title="Close and stop music"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>
    </div>
  );
};
