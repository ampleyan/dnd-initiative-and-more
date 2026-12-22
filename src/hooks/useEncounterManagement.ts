import React, { useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { Combatant, Encounter, AnimationLevel } from '../types';
import { uuid } from '../lib/utils';
import { api, ApiError } from '../api/client';

export interface EncounterManagementParams {
  savedEncounters: Encounter[];
  setSavedEncounters: React.Dispatch<React.SetStateAction<Encounter[]>>;
  currentEncounterId: string | null;
  setCurrentEncounterId: React.Dispatch<React.SetStateAction<string | null>>;
  encounterName: string;
  setEncounterName: React.Dispatch<React.SetStateAction<string>>;
  isDbAvailable: boolean;
  isEncounterActive: boolean;
  currentRound: number;
  isSaving: boolean;
  setIsSaving: React.Dispatch<React.SetStateAction<boolean>>;
  combatants: Combatant[];
  setCombatants: React.Dispatch<React.SetStateAction<Combatant[]>>;
  setActiveBackground: React.Dispatch<React.SetStateAction<string>>;
  setActiveYoutubeUrl: React.Dispatch<React.SetStateAction<string>>;
  setActiveBackgroundOpacity: React.Dispatch<React.SetStateAction<number>>;
  setActivePanelOpacity: React.Dispatch<React.SetStateAction<number>>;
  setActiveAnimationLevel: React.Dispatch<React.SetStateAction<AnimationLevel>>;
  setCurrentRound: React.Dispatch<React.SetStateAction<number>>;
  setCurrentTurnIndex: React.Dispatch<React.SetStateAction<number>>;
  setIsEncounterActive: React.Dispatch<React.SetStateAction<boolean>>;
  setShowSummary: React.Dispatch<React.SetStateAction<boolean>>;
  loadingEncounterId: string | null;
  setLoadingEncounterId: React.Dispatch<React.SetStateAction<string | null>>;
  setIsSaveEncounterModalOpen: React.Dispatch<React.SetStateAction<boolean>>;
  socketRef: React.MutableRefObject<import('socket.io-client').Socket | null>;
  fetchEncounterData: (encounterId: string) => Promise<void>;
  navigate: ReturnType<typeof useNavigate>;
  showError: (msg: string) => void;
  showSuccess: (msg: string) => void;
}

export function useEncounterManagement(params: EncounterManagementParams) {
  const {
    savedEncounters, setSavedEncounters,
    currentEncounterId, setCurrentEncounterId,
    encounterName, setEncounterName,
    isDbAvailable,
    isEncounterActive,
    currentRound,
    isSaving, setIsSaving,
    combatants, setCombatants,
    setActiveBackground,
    setActiveYoutubeUrl,
    setActiveBackgroundOpacity,
    setActivePanelOpacity,
    setActiveAnimationLevel,
    setCurrentRound,
    setCurrentTurnIndex,
    setIsEncounterActive,
    setShowSummary,
    loadingEncounterId, setLoadingEncounterId,
    setIsSaveEncounterModalOpen,
    socketRef,
    fetchEncounterData,
    navigate,
    showError,
    showSuccess,
  } = params;

  const handleNewEncounter = (keepRoute = false) => {
    setCurrentEncounterId(null);
    setEncounterName('New Encounter');
    setCombatants([]);
    setCurrentRound(1);
    setCurrentTurnIndex(0);
    setIsEncounterActive(false);
    setShowSummary(false);
    setActiveBackground('');
    setActiveYoutubeUrl('');
    if (!keepRoute) navigate('/encounters');
  };

  const handleSaveEncounter = async (name: string, overrideCombatants?: Combatant[], backgroundImage?: string, youtubeUrl?: string, folder?: string, difficulty?: string, backgroundOpacity?: number, panelOpacity?: number, soundIds?: string[], animationLevel?: AnimationLevel, huePreset?: string, campaignId?: string, prep?: Pick<Encounter, 'budget' | 'variants'>) => {
    if (isSaving) return false;
    const id = currentEncounterId || uuid();
    const combatantsToSave = overrideCombatants || combatants;
    let saved = false;

    let existing: Partial<Encounter> = {};
    if (currentEncounterId) {
      try {
        existing = await api.encounters.get(currentEncounterId);
      } catch (e) { console.error('[saveEncounter] fetch existing failed:', e); }
    }

    const newEncounter: any = {
      id,
      name,
      currentRound,
      isEncounterActive,
      backgroundImage: backgroundImage ?? existing.backgroundImage ?? '',
      youtubeUrl: youtubeUrl ?? existing.youtubeUrl ?? '',
      folder: folder ?? existing.folder ?? '',
      difficulty: difficulty ?? existing.difficulty ?? '',
      backgroundOpacity: backgroundOpacity ?? existing.backgroundOpacity ?? 0.22,
      panelOpacity: panelOpacity ?? existing.panelOpacity ?? 0.92,
      animationLevel: animationLevel ?? existing.animationLevel ?? 'minimal',
      soundIds: soundIds ?? existing.soundIds ?? [],
      huePreset: huePreset ?? existing.huePreset ?? '',
      campaignId: campaignId ?? existing.campaignId ?? null,
      ...prep,
    };

    if (isDbAvailable) {
      setIsSaving(true);
      try {
        const draft = overrideCombatants ? { ...newEncounter, combatants: combatantsToSave } : newEncounter;
        if (currentEncounterId) await api.encounters.update(id, draft);
        else await api.encounters.create({ ...draft, combatants: combatantsToSave });

        setCurrentEncounterId(id);
        setEncounterName(name);
        setActiveBackground(backgroundImage || '');
        setActiveYoutubeUrl(youtubeUrl || '');
        setActiveBackgroundOpacity(backgroundOpacity ?? 0.22);
        setActivePanelOpacity(panelOpacity ?? 0.92);
        setActiveAnimationLevel(animationLevel ?? 'minimal');

        const encounterList = await api.encounters.list();
        setSavedEncounters(encounterList);
        showSuccess('Encounter saved');
        saved = true;
      } catch (e) {
        showError(e instanceof ApiError ? e.message : 'Failed to save encounter');
      } finally {
        setIsSaving(false);
      }
    } else {
      setCurrentEncounterId(id);
      setEncounterName(name);
      saved = true;
    }

    if (!saved) return false;
    setIsSaveEncounterModalOpen(false);
    if (campaignId) navigate(`/encounters/${id}`);
    return true;
  };

  const handleImportEncounters = async (encounters: Encounter[], stayOnPage = false) => {
    if (!isDbAvailable) throw new Error('The database is unavailable.');
    for (const encounter of encounters) {
      const id = encounter.id || uuid();
      const existing = savedEncounters.find(item => item.id === id);
      const draft = { ...encounter, id, name: encounter.name, folder: encounter.folder || '', combatants: encounter.combatants ?? [] };
      if (existing) await api.encounters.update(id, draft);
      else await api.encounters.create({ ...draft, currentRound: 1, isEncounterActive: false });
    }
    setSavedEncounters(await api.encounters.list());
    if (!stayOnPage) navigate('/encounters');
  };

  const handleLoadEncounter = async (encounter: Encounter) => {
    if (loadingEncounterId === encounter.id) return;
    localStorage.setItem('lastEncounterId', encounter.id);
    setLoadingEncounterId(encounter.id);
    try {
      if (socketRef.current) {
        socketRef.current.emit('join-encounter', encounter.id);
      }
      setCurrentEncounterId(encounter.id);
      navigate(`/encounters/${encounter.id}`);
      if (isDbAvailable) {
        try {
          await fetchEncounterData(encounter.id);
        } catch (e) {
          console.error('Failed to load encounter', e);
        }
      }
    } finally {
      setLoadingEncounterId(null);
    }
  };

  const handleDeleteEncounters = async (ids: string[]): Promise<boolean> => {
    if (!ids.length) return false;
    if (!isDbAvailable) {
      showError('The database is unavailable.');
      return false;
    }
    const encounter = ids.length === 1 ? savedEncounters.find(item => item.id === ids[0]) : undefined;
    const message = encounter ? `Delete “${encounter.name}”?` : `Delete ${ids.length} encounters?`;
    if (!window.confirm(`${message} This cannot be undone.`)) return false;
    try {
      await api.encounters.bulkDelete(ids);
      setSavedEncounters(previous => previous.filter(item => !ids.includes(item.id)));
      if (ids.includes(currentEncounterId ?? '')) handleNewEncounter();
      return true;
    } catch (error) {
      showError(error instanceof Error ? error.message : 'Failed to delete encounters');
      return false;
    }
  };

  const handleUpdateEncounter = useCallback(async (id: string, updates: Partial<Encounter>) => {
    await api.encounters.update(id, updates);
    setSavedEncounters(prev => prev.map(e => e.id === id ? { ...e, ...updates } : e));
    if (currentEncounterId === id) {
      setEncounterName(prev => updates.name ?? prev);
      if (updates.backgroundImage !== undefined) setActiveBackground(updates.backgroundImage ?? '');
      if (updates.youtubeUrl !== undefined) setActiveYoutubeUrl(updates.youtubeUrl ?? '');
    }
  }, [currentEncounterId, setSavedEncounters, setEncounterName, setActiveBackground, setActiveYoutubeUrl]);

  return {
    handleSaveEncounter,
    handleImportEncounters,
    handleLoadEncounter,
    handleNewEncounter,
    handleDeleteEncounters,
    handleUpdateEncounter,
  };
}
