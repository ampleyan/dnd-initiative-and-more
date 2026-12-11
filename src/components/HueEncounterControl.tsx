import React, { useEffect, useRef, useState } from 'react';
import { Lightbulb } from 'lucide-react';
import { api } from '../api/client';
import { DEFAULT_HUE_SCENES, HueScene, normalizeHueScenes } from '../lib/hueScenes';
import { HueSceneModal } from './HueSceneModal';

export const HUE_ENCOUNTER_PRESETS = DEFAULT_HUE_SCENES;

interface HueEncounterControlProps {
  enabled: boolean;
  preset?: string;
  onPresetChange?: (preset: string) => Promise<void> | void;
}

export const HueEncounterControl: React.FC<HueEncounterControlProps> = ({ enabled, preset, onPresetChange }) => {
  const [open, setOpen] = useState(false);
  const [scenes, setScenes] = useState<HueScene[]>(DEFAULT_HUE_SCENES);
  const [scenesReady, setScenesReady] = useState(false);
  const [applying, setApplying] = useState<string | null>(null);
  const [applied, setApplied] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const manualAttempt = useRef(0);
  const appliedPresetRef = useRef<string | null>(null);

  useEffect(() => {
    if (!enabled) {
      setScenesReady(false);
      return;
    }
    let current = true;
    api.hue.getConfig().then(config => {
      if (current) setScenes(normalizeHueScenes(config.scenes));
    }).catch(() => {}).finally(() => {
      if (current) setScenesReady(true);
    });
    return () => { current = false; };
  }, [enabled]);

  useEffect(() => {
    const selected = scenes.find(item => item.id === preset);
    if (!enabled || !scenesReady || !selected || appliedPresetRef.current === preset) return;
    appliedPresetRef.current = preset ?? null;
    let current = true;
    const attempt = manualAttempt.current;
    setError(null);
    api.hue.setSceneColor({ colors: selected.colors, hueEnabled: true }).then(result => {
      if (current && attempt === manualAttempt.current && result.skipped) setError('Select target lights in Settings before applying a scene.');
    }).catch(() => {
      if (current && attempt === manualAttempt.current) setError('Couldn’t apply the saved lighting scene.');
    });
    return () => { current = false; };
  }, [enabled, preset, scenes, scenesReady]);

  if (!enabled) return null;

  const applyPreset = async (selectedScene: HueScene) => {
    manualAttempt.current += 1;
    setApplying(selectedScene.id);
    setApplied(null);
    setError(null);
    try {
      const result = await api.hue.setSceneColor({ colors: selectedScene.colors, hueEnabled: true });
      if (result.skipped) {
        setError('Select target lights in Settings before applying a scene.');
        return false;
      }
      appliedPresetRef.current = selectedScene.id;
      setApplied(selectedScene.id);
      await onPresetChange?.(selectedScene.id);
      setOpen(false);
      return true;
    } catch {
      setError('Couldn’t apply the lighting scene. Check the selected lights and try again.');
      return false;
    } finally {
      setApplying(null);
    }
  };

  const saveImageScene = async (colors: string[]) => {
    const scene = { id: `image-${Date.now()}`, label: 'Image palette', colors };
    try {
      await api.hue.saveConfig({ scenes: [...scenes, scene] });
      setScenes(current => [...current, scene]);
      return await applyPreset(scene);
    } catch {
      return false;
    }
  };

  return <>
    <button onClick={() => setOpen(true)} title="Hue scene control" aria-label="Hue scene control" aria-expanded={open} className="flex items-center gap-1.5 rounded-lg border border-outline/20 px-2.5 py-1 text-[10px] font-bold uppercase tracking-widest text-on-surface-variant transition-colors hover:text-on-surface">
      <Lightbulb className="h-3.5 w-3.5" /><span className="hidden sm:inline">Hue</span>
    </button>
    {error && !open && <p role="status" className="text-xs text-amber-300">{error}</p>}
    {open && <HueSceneModal error={error} scenes={scenes} currentSceneId={preset} applying={applying} applied={applied} onApply={applyPreset} onSaveImage={saveImageScene} onClose={() => setOpen(false)} />}
  </>;
};
