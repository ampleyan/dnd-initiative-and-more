import React from 'react';
import { Menu, ChevronLeft, ChevronRight, UserPlus, Users, Settings, Keyboard, Undo2, Redo2, CloudOff, HeartCrack, Pencil } from 'lucide-react';
import { Routes, Route, Navigate, NavLink, useMatch } from 'react-router-dom';
import { CONDITIONS } from './constants';
import { cn } from './lib/utils';
import { useAuth } from './hooks/useAuth';
import { LoginScreen } from './components/LoginScreen';
import { ErrorBoundary } from './components/ErrorBoundary';
import { AppShell } from './components/AppShell';

// Components
import { Sidebar } from './components/Sidebar';
import { EncounterSummary } from './components/EncounterSummary';
import { EncounterCreator } from './components/EncounterCreator';

// Modals
import { RightSidebar } from './components/RightSidebar';
import { MainContent } from './components/MainContent';
import { PlayerView } from './components/PlayerView';
import { ModalsContainer } from './components/ModalsContainer';
import { ActionExecutionModal } from './components/ActionExecutionModal';
import { ActionsPickerModal, type ActionsTab } from './components/ActionsPickerModal';
import { WhatsNewModal } from './components/WhatsNewModal';
import { OnboardingModal, hasCompletedOnboarding } from './components/OnboardingModal';
import { AddEnemyModal } from './components/AddEnemyModal';
import { SessionStatsModal } from './components/SessionStatsModal';
import { HelpModal } from './components/HelpModal';
import { CommandPalette } from './components/CommandPalette';
import { useAppState } from './hooks/useAppState';
import { useSoundboard } from './hooks/useSoundboard';
import { getDisplayNames } from './lib/combatantUtils';
import { getCombatTurnShortcut, isInteractiveShortcutTarget } from './lib/combatShortcuts';
import { useHueEffects } from './hooks/useHueEffects';
import { HueEffectName, HueEffectTargets } from './lib/hueEffects';
import { Combatant, Encounter, Player, Sound, EncounterNotes, CampaignImportInput } from './types';
import { api } from './api/client';
import { SessionBoard } from './components/SessionBoard';
import { FloatingMusicPlayer } from './components/FloatingMusicPlayer';
import { DmStickyNote } from './components/DmStickyNote';
import { type OptionalFeatures } from './components/FeaturesSettings';
import { useRouterSync } from './hooks/useRouterSync';
import { useActionExecution } from './hooks/useActionExecution';
import { useToast } from './hooks/useToast';
import { usePreferences } from './hooks/usePreferences';
import type { SessionBoardHandle } from './components/SessionBoard';

const HOTKEYS = [
  { key: 'Space',   label: 'Next Turn' },
  { key: '⇧ Space', label: 'Prev Turn' },
  { key: 'D',       label: 'Damage' },
  { key: 'H',       label: 'Heal' },
  { key: 'T',       label: 'Temp HP' },
  { key: 'C',       label: 'Condition' },
  { key: '⌘Z',      label: 'Undo' },
  { key: '⌘⇧Z',     label: 'Redo' },
];

export default function App() {
  const { user, loading: authLoading, login, logout } = useAuth();
  const { preferences, loaded: preferencesLoaded, updatePreferences } = usePreferences(user);
  const [encounterSubtab, setEncounterSubtab] = React.useState<'saved' | 'recent'>('saved');
  const [creatorCampaignId, setCreatorCampaignId] = React.useState<string>();

  const {
    activeTab, setActiveTab,
    selectedCombatantId, setSelectedCombatantId,
    combatants, setCombatants,
    monsters, setMonsters,
    spells, setSpells,
    savedEncounters, setSavedEncounters,
    encounterName, setEncounterName,
    currentEncounterId, setCurrentEncounterId,
    isPlayerView, setIsPlayerView,
    isInitiativeModalOpen, setIsInitiativeModalOpen,
    currentRound, setCurrentRound,
    currentTurnIndex, setCurrentTurnIndex,
    isEncounterActive, setIsEncounterActive,
    isEditModalOpen, setIsEditModalOpen,
    isStatusModalOpen, setIsStatusModalOpen,
    isQuickActionModalOpen, setIsQuickActionModalOpen,
    isMonsterEditModalOpen, setIsMonsterEditModalOpen,
    isSaveEncounterModalOpen, setIsSaveEncounterModalOpen,
    isEncounterCreatorOpen, setIsEncounterCreatorOpen,
    isSidebarCollapsed, setIsSidebarCollapsed,
    showSummary, setShowSummary,
    navigate,
    editingCombatantId, setEditingCombatantId,
    quickActionCombatantId, setQuickActionCombatantId,
    quickActionMode, setQuickActionMode,
    editingMonsterId, setEditingMonsterId,
    isDbAvailable, setIsDbAvailable,
    encounterStats,
    socketRef,
    selectedCombatant,
    activeCombatant,
    editingCombatant,
    quickActionCombatant,
    editingMonster,
    handleDeleteCombatant,
    handleUpdateCombatant,
    handlePolymorph,
    handleRevertPolymorph,
    handleAddCompanion,
    handleNextTurn,
    handlePrevTurn,
    handleMoveCombatant,
    handleReorderCombatants,
    handleFinishInitiative,
    handleEndEncounter,
    handleCloseSummary,
    handleUpdateMonster,
    handleCopyMonster,
    handleAddMonsterToEncounter,
    handleAddPlayerToEncounter,
    handleHealAll,
    handleSaveEncounter,
    handleImportEncounters,
    handleImportMonsters,
    handleUpdateFeatureUse,
    handleRest,
    handleImportSpells,
    handleLoadEncounter,
    handleNewEncounter,
    handleDeleteEncounters,
    handleUpdateEncounter,
    handleDeleteMonster,
    handleDeleteAllMonsters,
    players, setPlayers,
    handleImportPlayer,
    handleCreatePlayer,
    handleUpdatePlayer,
    handleUpdateSpellSlot,
    handleRemovePlayer,
    activeBackground,
    activeYoutubeUrl,
    activeBackgroundOpacity,
    activePanelOpacity,
    activeSoundIds,
    activeAnimationLevel,
    addLogEntry,
    combatLog,
    pendingConChecks,
    unsyncedCount,
    retryUnsynced,
    triggerConCheck,
    clearConCheck,
    campaigns,
    activeCampaignId, setActiveCampaignId,
    sessions,
    handleCreateCampaign,
    handleUpdateCampaign,
    handleDeleteCampaign,
    handleLoadSessions,
    handleCreateSession,
    handleDeleteSession,
    handleUpdateSession,
    handleAssignEncounterToSession,
    classFeatures, classFeaturesStatus, campaignsLoading,
    handleImportClassFeatures,
    fetchData,
    fetchEncounterData,
    loadingEncounterId,
    isSaving,
    playerLog,
    playerLogVisible,
    syncPlayerLog,
    handleUndo,
    handleRedo,
    canUndo,
    canRedo,
    masterVolume, setMasterVolume,
    isMuted, setIsMuted,
  } = useAppState();

  const { showError } = useToast();
  const [noteDrafts, setNoteDrafts] = React.useState<Map<string, EncounterNotes>>(() => new Map());
  const pendingNotesRef = React.useRef(new Map<string, { notes: EncounterNotes; saving: boolean }>());
  const [sidebarView, setSidebarView] = React.useState<'details' | 'notes'>('details');
  const [isMobileRightPanelOpen, setIsMobileRightPanelOpen] = React.useState(false);
  const [actionsPicker, setActionsPicker] = React.useState<{ combatantId: string; tab: ActionsTab } | null>(null);

  const [showLog, setShowLog] = React.useState(false);
  const [showLogToPlayers, setShowLogToPlayers] = React.useState(false);
  const [showWhatsNew, setShowWhatsNew] = React.useState(false);
  const [showOnboarding, setShowOnboarding] = React.useState(false);
  const [showSessionStats, setShowSessionStats] = React.useState(false);
  const [showHelp, setShowHelp] = React.useState(false);
  const [isCommandPaletteOpen, setIsCommandPaletteOpen] = React.useState(false);
  const [isAddEnemyModalOpen, setIsAddEnemyModalOpen] = React.useState(false);
  const sessionBoardRef = React.useRef<SessionBoardHandle | null>(null);
  const { actionModal, openActionModal, closeActionModal, handleActionApply } = useActionExecution({
    combatants,
    spells,
    handleUpdateCombatant,
    handleUpdateSpellSlot,
    triggerConCheck,
    addLogEntry,
  });

  React.useEffect(() => {
    const visibleCombatantIds = new Set(combatants.filter(combatant => !combatant.hidden).map(combatant => combatant.id));
    syncPlayerLog(showLogToPlayers, showLogToPlayers ? combatLog : [], visibleCombatantIds);
  }, [showLogToPlayers, combatLog, combatants, syncPlayerLog]);

  React.useEffect(() => {
    const onCmdK = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && (e.key === 'k' || e.key === 'K')) {
        e.preventDefault();
        setIsCommandPaletteOpen(v => !v);
      }
    };
    window.addEventListener('keydown', onCmdK);
    return () => window.removeEventListener('keydown', onCmdK);
  }, []);

  React.useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!isEncounterActive || isPlayerView) return;
      if (isInteractiveShortcutTarget(e.target)) return;
      const anyModalOpen = isEditModalOpen || isStatusModalOpen || isQuickActionModalOpen || isMonsterEditModalOpen || isSaveEncounterModalOpen || isEncounterCreatorOpen || isInitiativeModalOpen || isCommandPaletteOpen || actionModal !== null || actionsPicker !== null || showSummary;
      if (anyModalOpen) return;
      const turnShortcut = getCombatTurnShortcut(e.key, e.shiftKey);
      if (turnShortcut === 'next' || e.key === 'ArrowRight') { e.preventDefault(); handleNextTurn(); }
      else if (turnShortcut === 'previous') { e.preventDefault(); handlePrevTurn(); }
      else if (e.key === 'ArrowLeft') { e.preventDefault(); handlePrevTurn(); }
      else if ((e.key === 'z' || e.key === 'Z') && (e.ctrlKey || e.metaKey) && !e.shiftKey) { e.preventDefault(); handleUndo?.(); }
      else if ((e.key === 'z' || e.key === 'Z') && (e.ctrlKey || e.metaKey) && e.shiftKey) { e.preventDefault(); handleRedo?.(); }
      else if (e.key === 'd' || e.key === 'D') {
        // The active creature usually deals the damage, so only preselect a target the DM picked.
        setQuickActionCombatantId(selectedCombatantId && selectedCombatantId !== activeCombatant?.id ? selectedCombatantId : null);
        setQuickActionMode('damage');
        setIsQuickActionModalOpen(true);
      } else if (e.key === 'h' || e.key === 'H') {
        setQuickActionCombatantId(selectedCombatantId ?? activeCombatant?.id ?? null);
        setQuickActionMode('heal');
        setIsQuickActionModalOpen(true);
      } else if (e.key === 't' || e.key === 'T') {
        setQuickActionCombatantId(selectedCombatantId ?? activeCombatant?.id ?? null);
        setQuickActionMode('tempHp');
        setIsQuickActionModalOpen(true);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isEncounterActive, isPlayerView, isEditModalOpen, isStatusModalOpen, isQuickActionModalOpen, isMonsterEditModalOpen, isSaveEncounterModalOpen, isEncounterCreatorOpen, isInitiativeModalOpen, isCommandPaletteOpen, actionModal, actionsPicker, showSummary, handleNextTurn, handlePrevTurn, handleUndo, handleRedo, activeCombatant, selectedCombatantId, setQuickActionCombatantId, setQuickActionMode, setIsQuickActionModalOpen]);

  const [sounds, setSounds] = React.useState<import('./types').Sound[]>([]);

  const {
    playingIds: activePlayingIds,
    liveSettings: activeLiveSettings,
    togglePlay: handleTogglePlay,
    stopAll: handleStopAllSounds,
    patchLive: handlePatchLive,
    setVolume: handleSetVolume,
    getAudioCtx,
    getPlaybackInfo,
    spatialMode,
  } = useSoundboard(masterVolume, isMuted, preferences.sound.spatialChannels);

  React.useEffect(() => {
    if (user) {
      fetchData();
      api.sounds.list().then(d => setSounds(Array.isArray(d) ? d : [])).catch(() => {});
    }
  }, [user]);

  // Auto-play sounds when encounter loads
  React.useEffect(() => {
    if (!activeSoundIds.length || !sounds.length) return;
    activeSoundIds.forEach(id => {
      const sound = sounds.find(s => s.id === id);
      if (sound && !activePlayingIds.has(id)) {
        handleTogglePlay(sound);
      }
    });
  }, [activeSoundIds, sounds, handleTogglePlay, activePlayingIds]);

  const handleAddSound = React.useCallback(async (data: FormData) => {
    const saved = await api.sounds.upload(data);
    // Older servers return just the new sound's ID, name and URL.
    const sound: Sound = {
      category: String(data.get('category') ?? 'custom'),
      tags: [],
      spellId: data.get('spellId')?.toString() || null,
      volume: Number(data.get('volume') ?? 0.8),
      isFavorite: 0,
      createdAt: new Date().toISOString(),
      ...saved,
    };
    setSounds(previous => [...previous.filter(item => item.id !== sound.id), sound]);
  }, []);

  const handleUpdateSound = React.useCallback(async (id: string, patch: any) => {
    await api.sounds.update(id, patch);
    setSounds(prev => prev.map(s => s.id === id ? { ...s, ...patch } : s));
  }, []);

  const handleDeleteSound = React.useCallback(async (id: string) => {
    await api.sounds.delete(id);
    setSounds(prev => prev.filter(s => s.id !== id));
  }, []);

  const handleRefreshSounds = React.useCallback(async () => {
    const fresh = await api.sounds.list();
    setSounds(Array.isArray(fresh) ? fresh : []);
  }, []);

  React.useEffect(() => {
    const root = document.documentElement;
    root.classList.toggle('theme-pink', preferences.theme === 'pink');
    root.classList.toggle('theme-light', preferences.theme === 'light');
  }, [preferences.theme]);
  const toggleTheme = React.useCallback(() =>
    updatePreferences(current => ({ ...current, theme: current.theme === 'pink' ? 'light' : 'pink' })), [updatePreferences]);

  const optionalFeatures: OptionalFeatures = preferences.optionalFeatures;
  const hueEnabled = preferences.hue.enabled;
  const haEnabled = preferences.haEnabled;
  const hueSyncScene = preferences.hue.syncSceneColor;
  const hueEnabledEffects = preferences.hue.enabledEffects as Partial<Record<HueEffectName, boolean>>;
  const hueEffectTargets = preferences.hue.effectTargets as Partial<Record<HueEffectName, HueEffectTargets>>;

  React.useEffect(() => {
    if (!preferencesLoaded) return;
    setMasterVolume(preferences.sound.masterVolume);
    setIsMuted(preferences.sound.muted);
  }, [preferencesLoaded, preferences.sound.masterVolume, preferences.sound.muted, setIsMuted, setMasterVolume]);

  const setPersistedMasterVolume = React.useCallback((value: number) => {
    setMasterVolume(value);
    updatePreferences(current => ({ ...current, sound: { ...current.sound, masterVolume: value } }));
  }, [setMasterVolume, updatePreferences]);
  const setPersistedMuted = React.useCallback((value: boolean) => {
    setIsMuted(value);
    updatePreferences(current => ({ ...current, sound: { ...current.sound, muted: value } }));
  }, [setIsMuted, updatePreferences]);

  const campaignPreferenceKey = user ? `lastCampaignId:${user.id}` : null;
  const handleSelectCampaign = React.useCallback((id: string) => {
    if (campaignPreferenceKey) localStorage.setItem(campaignPreferenceKey, id);
    navigate(`/campaigns/${id}`);
  }, [campaignPreferenceKey, navigate]);

  const handleImportCampaign = async (input: CampaignImportInput) => {
    const imported = await api.campaigns.import(input);
    await fetchData();
    handleSelectCampaign(imported.id);
  };

  const handleBackToCampaigns = React.useCallback(() => {
    navigate('/campaigns');
  }, [navigate]);

  const handleOpenEncounter = React.useCallback((enc: Encounter) => {
    navigate(`/encounters/${enc.id}`);
  }, [navigate]);

  const handleToggleHue = (v: boolean) => { updatePreferences(current => ({ ...current, hue: { ...current.hue, enabled: v } })); api.hue.saveConfig({ enabled: v }).catch(() => {}); };
  const handleToggleHa = React.useCallback((v: boolean) => { updatePreferences(current => ({ ...current, haEnabled: v })); }, [updatePreferences]);
  const handleToggleHueEffect = (name: HueEffectName, v: boolean) => {
    updatePreferences(current => ({ ...current, hue: { ...current.hue, enabledEffects: { ...current.hue.enabledEffects, [name]: v } } }));
  };
  const handleToggleHueTarget = (name: HueEffectName, target: 'players' | 'monsters', v: boolean) => {
    updatePreferences(current => ({ ...current, hue: {
      ...current.hue,
      effectTargets: { ...current.hue.effectTargets, [name]: { ...(current.hue.effectTargets[name] ?? { players: true, monsters: true }), [target]: v } },
    } }));
  };

  useHueEffects(combatLog, { 
    enabled: hueEnabled || haEnabled,
    hueEnabled,
    haEnabled,
    enabledEffects: hueEnabledEffects, 
    effectTargets: hueEffectTargets, 
    combatants, 
    spells,
    syncSceneColor: hueSyncScene,
    backgroundImage: activeBackground
  });

  const extractYoutubeId = (url: string): string | null => {
    const match = url.match(/(?:v=|youtu\.be\/|embed\/)([a-zA-Z0-9_-]{11})/);
    return match ? match[1] : null;
  };

  const youtubeId = activeYoutubeUrl ? extractYoutubeId(activeYoutubeUrl) : null;
  const [isMusicPaused, setIsMusicPaused] = React.useState(false);
  const [isMusicClosed, setIsMusicClosed] = React.useState(false);
  React.useEffect(() => { setIsMusicPaused(false); setIsMusicClosed(false); }, [youtubeId]);

  const currentEncounter = savedEncounters.find(e => e.id === currentEncounterId);
  const encounterNotes = (currentEncounterId ? noteDrafts.get(currentEncounterId) : undefined)
    ?? currentEncounter?.notes ?? { general: '', rounds: [] };

  React.useEffect(() => {
    const warnAboutUnsavedNotes = (event: BeforeUnloadEvent) => {
      if (!pendingNotesRef.current.size) return;
      event.preventDefault();
      event.returnValue = '';
    };
    window.addEventListener('beforeunload', warnAboutUnsavedNotes);
    return () => window.removeEventListener('beforeunload', warnAboutUnsavedNotes);
  }, []);

  const handleUpdateNotes = React.useCallback(async (notes: EncounterNotes) => {
    const id = currentEncounterId;
    if (!id || !currentEncounter) return;
    setNoteDrafts(prev => new Map(prev).set(id, notes));
    const pending = pendingNotesRef.current.get(id) ?? { notes, saving: false };
    pending.notes = notes;
    pendingNotesRef.current.set(id, pending);
    if (pending.saving) return;
    if (!isDbAvailable) {
      showError('Notes are not saved: the database is unavailable. Keep this page open and edit to retry.');
      return;
    }
    pending.saving = true;
    try {
      while (true) {
        const nextNotes = pending.notes;
        await api.encounters.update(id, { notes: nextNotes });
        if (pending.notes !== nextNotes) continue;
        setSavedEncounters(prev => prev.map(e => e.id === id ? { ...e, notes: nextNotes } : e));
        pendingNotesRef.current.delete(id);
        setNoteDrafts(prev => {
          const next = new Map(prev);
          next.delete(id);
          return next;
        });
        break;
      }
    } catch {
      showError(`Notes for ${currentEncounter?.name ?? 'this encounter'} could not be saved. Keep this page open and edit to retry.`);
    } finally {
      pending.saving = false;
    }
  }, [currentEncounterId, currentEncounter, isDbAvailable, setSavedEncounters, showError]);

  const sortedCombatants = React.useMemo(() =>
    [...combatants].sort((a, b) => b.initiative - a.initiative), [combatants]);
  const displayNames = React.useMemo(() =>
    getDisplayNames(sortedCombatants), [sortedCombatants]);
  const handleClearAllConditions = React.useCallback(() => {
    combatants.forEach(c => {
      if (c.conditions.length > 0) {
        handleUpdateCombatant({ ...c, conditions: [], conditionTimers: {} });
      }
    });
  }, [combatants, handleUpdateCombatant]);

  const handleImportScene = React.useCallback(async (scene: { name: string; backgroundImg: string }) => {
    if (!currentEncounterId) throw new Error('Open an encounter before applying a Foundry scene.');
    await api.encounters.update(currentEncounterId, { backgroundImage: scene.backgroundImg });
    await fetchEncounterData(currentEncounterId);
  }, [currentEncounterId, fetchEncounterData]);

  useRouterSync({
    setCurrentEncounterId,
    setActiveCampaignId,
    setIsPlayerView,
    handleLoadEncounter,
    fetchEncounterData,
    savedEncounters,
    currentEncounterId,
  });

  const isDashboard = Boolean(useMatch('/dashboard'));
  const isEncountersScreen = Boolean(useMatch('/encounters/*'));
  const isImportScreen = Boolean(useMatch('/import'));
  const isSoundboardScreen = Boolean(useMatch('/soundboard'));
  const isCampaignDetail = Boolean(useMatch('/campaigns/:campaignId'));

  if (authLoading) return <div className="min-h-screen bg-surface flex items-center justify-center"><div className="w-6 h-6 border-2 border-primary/40 border-t-primary rounded-full animate-spin" /></div>;
  if (!user) return <LoginScreen onLogin={async (username, password) => {
    const error = await login(username, password);
    if (!error && !window.location.pathname.startsWith('/player/')) navigate('/campaigns', { replace: true });
    return error;
  }} />;

  const handleCampaignAssignment = async (kind: 'encounters' | 'players', ids: string[], campaignId: string | null) => {
    await api.campaigns.assign(kind, ids, campaignId);
    if (kind === 'encounters') setSavedEncounters(await api.encounters.list());
    else setPlayers(await api.players.list());
  };

  const mainContentProps = {
    onCampaignAssignment: handleCampaignAssignment,
    onNewCampaignEncounter: (campaignId: string) => {
      handleNewEncounter(true);
      setCreatorCampaignId(campaignId);
      setIsEncounterCreatorOpen(true);
    },
    optionalFeatures,
    onToggleFeature: (feature: keyof OptionalFeatures, enabled: boolean) => {
      updatePreferences(current => ({ ...current, optionalFeatures: { ...current.optionalFeatures, [feature]: enabled } }));
      if (feature === 'ambientMusic' && enabled) {
        setIsMusicClosed(false);
        setIsMusicPaused(false);
      }
      if (feature === 'combatLog' && !enabled) {
        setShowLog(false);
        setShowLogToPlayers(false);
      }
    },
    isPlayerView,
    encounterSubtab,
    currentEncounterId,
    encounterName,
    currentRound,
    combatants,
    currentTurnIndex,
    isEncounterActive,
    savedEncounters,
    monsters,
    spells,
    handleLoadEncounter,
    setIsEncounterCreatorOpen,
    setIsInitiativeModalOpen,
    setIsSaveEncounterModalOpen,
    handleEndEncounter,
    setEditingCombatantId,
    setIsEditModalOpen,
    setIsStatusModalOpen,
    setQuickActionCombatantId,
    setIsQuickActionModalOpen,
    setQuickActionMode,
    handleAddMonsterToEncounter,
    handleAddPlayerToEncounter,
    handleHealAll,
    onRest: async (type: 'short' | 'long') => {
      await Promise.all(players.map(player => handleRest(player.id, type)));
    },
    handleClearAllConditions,
    setEditingMonsterId,
    setIsMonsterEditModalOpen,
    handleUpdateMonster,
    handleCopyMonster,
    handleDeleteMonster,
    handleDeleteAllMonsters,
    handleRemovePlayer,
    handleImportEncounters,
    handleImportMonsters,
    handleImportSpells,
    players,
    onImportPlayer: handleImportPlayer,
    onCreatePlayer: handleCreatePlayer,
    onUpdatePlayer: handleUpdatePlayer,
    onRemovePlayer: handleRemovePlayer,
    setActiveTab,
    activeBackground,
    activeBackgroundOpacity,
    activePanelOpacity,
    activeAnimationLevel,
    handlePrevTurn,
    handleNextTurn,
    handleNewEncounter,
    handleMoveCombatant,
    handleReorderCombatants,
    handleUpdateCombatant,
    handleRevertPolymorph,
    handleAddCompanion,
    handleDeleteCombatant,
    selectedCombatantId,
    setSelectedCombatantId,
    onOpenCombatantDetails: (id: string) => {
      setSelectedCombatantId(id);
      setSidebarView('details');
      setIsMobileRightPanelOpen(true);
    },
    onOpenCombatantActions: (id: string, tab: ActionsTab) => {
      setSelectedCombatantId(id);
      setActionsPicker({ combatantId: id, tab });
    },
    displayNames,
    addLogEntry,
    combatLog,
    showLog,
    showLogToPlayers,
    onToggleLogToPlayers: () => setShowLogToPlayers((v: boolean) => !v),
    pendingConChecks,
    triggerConCheck,
    clearConCheck,
    hueEnabled,
    haEnabled,
    hueSyncScene,
    hueEnabledEffects,
    hueEffectTargets,
    onToggleHue: handleToggleHue,
    onToggleHa: handleToggleHa,
    onToggleHueSyncScene: (v: boolean) => { updatePreferences(current => ({ ...current, hue: { ...current.hue, syncSceneColor: v } })); },
    onToggleHueEffect: handleToggleHueEffect,
    onToggleHueTarget: handleToggleHueTarget,
    campaigns,
    activeCampaignId,
    sessions,
    onSelectCampaign: handleSelectCampaign,
    onChangeDashboardCampaign: (id: string) => {
      setActiveCampaignId(id);
      if (campaignPreferenceKey) localStorage.setItem(campaignPreferenceKey, id);
    },
    onResumeDashboardEncounter: (id: string) => navigate(`/encounters/${id}`),
    onOpenDashboardSessionBoard: optionalFeatures.sessionBoard ? () => sessionBoardRef.current?.open() : undefined,
    preferredCampaignId: campaignPreferenceKey ? localStorage.getItem(campaignPreferenceKey) : null,
    onBackToCampaigns: handleBackToCampaigns,
    onCreateCampaign: async (name: string, desc: string, mapImage?: string) => {
      const campaign = await handleCreateCampaign(name, desc, mapImage);
      if (!campaign) throw new Error('Could not create the campaign. Try again.');
      handleSelectCampaign(campaign.id);
    },
    onUpdateCampaign: handleUpdateCampaign,
    onDeleteCampaign: async (id: string) => {
      const result = await handleDeleteCampaign(id);
      const deletedPlayers = new Set(result.deletedPlayerIds);
      setPlayers(current => current.filter(player => !deletedPlayers.has(player.id)));
      if (currentEncounterId && result.deletedEncounterIds.includes(currentEncounterId)) {
        handleNewEncounter(true);
      } else {
        setCombatants(current => current.map(combatant => combatant.playerId && deletedPlayers.has(combatant.playerId)
          ? { ...combatant, playerId: undefined }
          : combatant));
      }
      if (campaignPreferenceKey && localStorage.getItem(campaignPreferenceKey) === id) localStorage.removeItem(campaignPreferenceKey);
    },
    onCreateSession: async (name: string, date: string, notes: string) => {
      if (!activeCampaignId || !await handleCreateSession(activeCampaignId, name, date, notes)) {
        throw new Error('Could not create session.');
      }
    },
    onDeleteSession: handleDeleteSession,
    onUpdateSession: handleUpdateSession,
    onAssignEncounter: handleAssignEncounterToSession,
    onLoadSessions: handleLoadSessions,
    onOpenEncounter: handleOpenEncounter,
    onDeleteEncounters: handleDeleteEncounters,
    onUpdateEncounter: handleUpdateEncounter,
    onImportCampaign: handleImportCampaign,
    onUseSpellFromLibrary: (actor: Combatant, action: import('./types').MonsterAction) => openActionModal(action, actor),
    classFeatures, classFeaturesStatus, campaignsLoading,
    handleImportClassFeatures,
    currentUser: user,
    onLogout: logout,
    sounds,
    onAddSound: handleAddSound,
    onUpdateSound: handleUpdateSound,
    onDeleteSound: handleDeleteSound,
    onRefreshSounds: handleRefreshSounds,
    soundPlayingIds: activePlayingIds,
    encounterSoundIds: activeSoundIds,
    soundLiveSettings: activeLiveSettings,
    getPlaybackInfo,
    onTogglePlay: handleTogglePlay,
    onStopAllSounds: handleStopAllSounds,
    onPatchLive: handlePatchLive,
    onSetVolume: handleSetVolume,
    masterVolume,
    setMasterVolume: setPersistedMasterVolume,
    isMuted,
    setIsMuted: setPersistedMuted,
    getAudioCtx,
    spatialMode,
    spatialChannels: preferences.sound.spatialChannels,
    onSpatialChannelsChange: (spatialChannels: 2 | 6) => updatePreferences(current => ({ ...current, sound: { ...current.sound, spatialChannels } })),
    displayPreferences: preferences.display,
    onDisplayPreferencesChange: (display: { showOrderInName: boolean; visibleInlineActions: string[] }) => updatePreferences(current => ({ ...current, display })),
    loadingEncounterId,
    isSaving,
    handleUndo,
    handleRedo,
    canUndo,
    canRedo,
    onImportScene: currentEncounterId ? handleImportScene : undefined,
    encounterNotes,
    onUpdateNotes: handleUpdateNotes,
    onSwitchSidebarToNotes: () => setSidebarView('notes'),
    activeYoutubeUrl,
    isMusicPaused,
  };

  const compactNavigation = (
    <nav aria-label="Primary navigation" className="relative shrink-0 lg:hidden">
      <details onKeyDown={event => {
        if (event.key === 'Escape' && event.currentTarget.open) {
          event.currentTarget.open = false;
          event.currentTarget.querySelector('summary')?.focus();
        }
      }}>
        <summary aria-label="Open navigation" className="grid min-h-11 min-w-11 cursor-pointer list-none place-items-center rounded-lg text-outline hover:bg-white/10 hover:text-on-surface marker:content-none [&::-webkit-details-marker]:hidden">
          <Menu className="h-5 w-5" aria-hidden="true" />
        </summary>
        <div className="absolute left-0 top-full mt-2 max-h-[calc(100dvh-5rem)] w-52 overflow-y-auto rounded-xl border border-white/10 bg-surface-container-high p-1 shadow-xl">
          {[
            ['/dashboard', 'Home'],
            ['/encounters', 'Encounters'],
            ['/campaigns', 'Campaigns'],
            ['/monsters', 'Monsters'],
            ['/spells', 'Spells'],
            ['/abilities', 'Abilities'],
            ['/soundboard', 'Soundboard'],
            ['/import', 'Import'],
            ['/settings', 'Settings'],
          ].map(([path, label]) => (
            <NavLink key={path} to={path} onClick={event => {
              event.currentTarget.closest('details')?.removeAttribute('open');
            }} className={({ isActive }) => cn(
              "flex min-h-11 items-center rounded-lg px-3 text-sm hover:bg-white/10",
              isActive ? "text-primary" : "text-on-surface"
            )}>
              {label}
            </NavLink>
          ))}
        </div>
      </details>
    </nav>
  );

  const castWindow = (embedded: boolean) => (
    <ActionExecutionModal
      embedded={embedded}
      isOpen={actionModal !== null}
      onClose={closeActionModal}
      actor={actionModal?.actor ?? null}
      action={actionModal?.action ?? null}
      combatants={combatants}
      spellData={actionModal?.action.category === 'spell' ? spells.find(s => s.name.toLowerCase() === actionModal.action.name.toLowerCase()) : undefined}
      onApply={params => { handleActionApply(params); setActionsPicker(null); }}
      monsters={monsters}
      onPolymorph={(targetId, monster) => {
        const target = combatants.find(c => c.id === targetId);
        if (target) handlePolymorph(target, monster);
      }}
      sounds={sounds}
      onTogglePlay={handleTogglePlay}
      playingIds={activePlayingIds}
      autoplayEnabled={preferences.sound.autoplayEnabled}
      onAutoplayEnabledChange={(autoplayEnabled) => updatePreferences(current => ({ ...current, sound: { ...current.sound, autoplayEnabled } }))}
    />
  );

  const dyingCombatants = sortedCombatants.filter(combatant =>
    combatant.type === 'player' && combatant.hp.current <= 0
    && combatant.deathSaves && !combatant.deathSaves.stable && !combatant.tags.includes('dead'));
  const dmNoteEncounterId = optionalFeatures.dmNotes && isEncountersScreen ? currentEncounterId : null;
  const showAmbientMusic = optionalFeatures.ambientMusic && youtubeId && !isPlayerView && !isMusicClosed;

  return (
    <AppShell
      inert={isEncounterCreatorOpen}
      sidebar={<>
      {/* Sidebar */}
      <Sidebar
        isSidebarCollapsed={isSidebarCollapsed}
        isPlayerView={isPlayerView}
        currentEncounterId={currentEncounterId}
        isEncounterActive={isEncounterActive}
        encounterName={encounterName}
        encounterSubtab={encounterSubtab}
        setEncounterSubtab={setEncounterSubtab}
        setIsSidebarCollapsed={setIsSidebarCollapsed}
        setIsPlayerView={setIsPlayerView}
        setCombatants={setCombatants}
        setIsEncounterActive={setIsEncounterActive}
        setCurrentRound={setCurrentRound}
        setCurrentEncounterId={setCurrentEncounterId}
        setEncounterName={setEncounterName}
        setIsEncounterCreatorOpen={setIsEncounterCreatorOpen}
        handleEndEncounter={handleEndEncounter}
        onToggleLog={() => setShowLog(v => !v)}
        onShowWhatsNew={() => setShowWhatsNew(true)}
        onShowSessionStats={() => setShowSessionStats(true)}
        onShowHelp={() => setShowHelp(true)}
        onShowOnboarding={() => setShowOnboarding(true)}
        showLog={showLog}
        showCombatLog={optionalFeatures.combatLog}
        theme={preferences.theme}
        onToggleTheme={toggleTheme}
        youtubeId={optionalFeatures.ambientMusic ? youtubeId : null}
        youtubeUrl={activeYoutubeUrl}
        isMusicPaused={isMusicPaused}
        onToggleMusic={() => { setIsMusicClosed(false); setIsMusicPaused(v => !v); }}
      />
      </>}
      main={<>

      {/* Main Content */}
      <main className={cn(
        "flex-1 min-w-0 h-dvh min-h-0 flex flex-col bg-[#0A0C12] theme-pink:bg-background transition-all duration-300 ease-in-out relative overflow-hidden",
        !isPlayerView && (isEncounterActive ? "lg:ml-16" : (isSidebarCollapsed ? "lg:ml-16" : "lg:ml-56"))
      )}>
        {(!isEncounterActive || isDashboard) && !isPlayerView && (
          <div className="z-30 flex min-w-0 shrink-0 items-center gap-2 border-b border-outline-variant bg-surface-container-lowest px-2 lg:hidden">
            {compactNavigation}

          </div>
        )}
        {/* Combat Focus Header — shown only during active combat */}
        {isEncounterActive && !isPlayerView && !isDashboard && (
          <div className="sticky top-0 z-30 flex items-center justify-between gap-1 px-2 py-2 sm:gap-3 sm:px-4 bg-surface-container-lowest/95 backdrop-blur-sm border-b border-outline-variant shrink-0">
            {compactNavigation}
            <button
              onClick={() => navigate('/encounters')}
              className="hidden min-h-11 min-w-11 shrink-0 place-items-center rounded-lg text-on-surface-variant transition-colors hover:bg-white/5 hover:text-on-surface lg:grid"
              title="Back to encounters (combat keeps running)"
              aria-label="Back to encounters"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="flex items-center gap-3 min-w-0 flex-1 overflow-hidden">
              <div className="flex min-h-11 shrink-0 items-center gap-1 rounded-xl border border-outline-variant bg-surface-container px-1.5 min-[375px]:gap-2 min-[375px]:px-3" aria-label={`Round ${currentRound}`}>
                <span className="text-[10px] font-bold uppercase tracking-[0.1em] text-on-surface-variant max-[374px]:sr-only">Round</span>
                <span className="font-headline text-lg font-black tabular-nums leading-none text-primary">{currentRound}</span>
              </div>
              {sortedCombatants.length > 0 && (
                <span className="hidden shrink-0 text-xs font-semibold tabular-nums text-on-surface-variant xl:inline" title="Turn in this round">
                  Turn {Math.min(currentTurnIndex + 1, sortedCombatants.length)} of {sortedCombatants.length}
                </span>
              )}
              <span className="hidden min-w-0 shrink-[3] truncate font-headline text-base font-bold text-on-surface xl:inline">
                {activeCombatant ? (displayNames.get(activeCombatant.id) ?? activeCombatant.name) : encounterName}
              </span>
            </div>
            <div className="flex items-center gap-1 sm:gap-2 shrink-0">
              {unsyncedCount > 0 && (
                <button
                  type="button"
                  onClick={() => { void retryUnsynced(); }}
                  className="flex min-h-11 items-center gap-1.5 rounded-xl border border-error/40 bg-error/15 px-3 text-xs font-bold text-error transition-colors hover:bg-error/25"
                  title="Some changes didn't reach the server. Tap to send them again."
                >
                  <CloudOff className="size-4 shrink-0" aria-hidden="true" />
                  <span>{unsyncedCount} not saved</span>
                  <span className="underline underline-offset-2">Retry</span>
                </button>
              )}
              <button
                onClick={handleUndo}
                disabled={!canUndo}
                title="Undo (Ctrl+Z)"
                className="hidden sm:grid min-h-11 min-w-11 place-items-center rounded-lg transition-colors disabled:opacity-25 disabled:cursor-not-allowed text-outline hover:text-on-surface hover:bg-white/5"
              >
                <Undo2 className="w-4 h-4" />
              </button>
              <button
                onClick={handleRedo}
                disabled={!canRedo}
                title="Redo (Ctrl+Shift+Z)"
                className="hidden sm:grid min-h-11 min-w-11 place-items-center rounded-lg transition-colors disabled:opacity-25 disabled:cursor-not-allowed text-outline hover:text-on-surface hover:bg-white/5"
              >
                <Redo2 className="w-4 h-4" />
              </button>
              {/* Session Board quick-open */}
              {/* <button
                onClick={() => sessionBoardRef.current?.open()}
                className="p-2 rounded-lg text-outline hover:text-on-surface hover:bg-white/5 transition-colors"
                title="Session Board (Ctrl+Shift+B)"
              >
                <Settings className="w-4 h-4" />
              </button> */}

              {/* Keyboard shortcuts — hover to reveal */}
              {/* Keyboard legend: only where a keyboard is likely (fine pointer), opens on hover or focus */}
              <div className="relative group hidden lg:pointer-fine:block">
                <button className="grid min-h-11 min-w-11 place-items-center rounded-lg text-on-surface-variant hover:text-on-surface hover:bg-white/5 transition-colors" aria-label="Keyboard shortcuts" title="Keyboard shortcuts">
                  <Keyboard className="w-4 h-4" />
                </button>
                <div className="absolute top-full right-0 mt-1 bg-surface-container-highest border border-outline-variant rounded-xl px-3 py-2 space-y-1 shadow-2xl z-50 pointer-events-none opacity-0 group-hover:opacity-100 group-focus-within:opacity-100 transition-opacity">
                  {HOTKEYS.map(({ key, label }) => (
                    <div key={key} className="flex items-center gap-2">
                      <kbd className="text-xs font-mono font-bold text-on-surface bg-surface-container border border-outline-variant rounded px-1.5 py-0.5 leading-none min-w-[40px] text-center">{key}</kbd>
                      <span className="text-xs text-on-surface-variant font-medium whitespace-nowrap">{label}</span>
                    </div>
                  ))}
                </div>
              </div>

              <button
                onClick={() => setIsMobileRightPanelOpen(v => !v)}
                className="lg:hidden flex min-h-11 min-w-11 items-center justify-center gap-1.5 px-2 sm:px-3 rounded-xl bg-surface-container-high hover:bg-surface-container-highest text-on-surface font-bold text-sm transition-colors border border-white/8"
                title="Details panel"
                aria-controls="combatant-details"
                aria-expanded={isMobileRightPanelOpen}
                aria-label={isMobileRightPanelOpen ? "Close details panel" : "Open details panel"}
              >
                <Users className="w-4 h-4" />
                <span className="hidden sm:inline">Details</span>
              </button>
              <button
                onClick={() => setIsAddEnemyModalOpen(true)}
                className="hidden sm:flex min-h-11 min-w-11 items-center justify-center gap-1.5 px-3 rounded-xl bg-surface-container-high hover:bg-surface-container-highest text-on-surface font-bold text-sm transition-colors border border-white/8"
                title="Add enemy to encounter"
                aria-label="Add enemy to encounter"
              >
                <UserPlus className="w-4 h-4" />
                <span className="hidden xl:inline">Add</span>
              </button>
              <button
                type="button"
                onClick={() => setIsEncounterCreatorOpen(true)}
                className="flex min-h-11 min-w-11 items-center justify-center gap-1.5 rounded-lg px-2 text-sm font-semibold text-on-surface-variant hover:bg-surface-container-high hover:text-on-surface"
                aria-label="Edit live encounter"
                title="Edit live encounter"
              >
                <Pencil className="size-4" />
                <span className="hidden lg:inline">Edit</span>
              </button>
              <button
                onClick={handlePrevTurn}
                aria-label="Previous turn"
                title="Previous turn (Shift+Space)"
                className="grid min-h-11 min-w-11 place-items-center rounded-xl text-on-surface-variant transition-colors hover:bg-surface-container-high hover:text-on-surface"
              >
                <ChevronLeft className="w-5 h-5" />
              </button>
              <button
                onClick={handleNextTurn}
                aria-label="Next turn"
                title="Next turn (Space)"
                className="flex min-h-12 items-center gap-1 px-2 min-[375px]:px-3 sm:gap-2 sm:px-5 bg-primary hover:bg-primary/85 text-on-primary rounded-xl font-headline font-bold text-base transition-colors"
              >
                Next <ChevronRight className="w-5 h-5" />
              </button>
            </div>
          </div>
        )}

        {isEncounterActive && !isPlayerView && !isDashboard && dyingCombatants.length > 0 && (
          <div className="relative z-30 flex max-h-28 shrink-0 flex-wrap gap-2 overflow-y-auto border-b border-outline-variant bg-surface-container-lowest px-2 py-1 sm:px-4">
            {dyingCombatants.map(combatant => (
              <button
                key={combatant.id}
                type="button"
                onClick={() => document.querySelector(`[data-combatant-id="${CSS.escape(combatant.id)}"]`)?.scrollIntoView({ block: 'center', behavior: 'smooth' })}
                className="flex min-h-11 items-center gap-2 rounded-xl border border-red-400/50 bg-red-400/15 px-3 text-left text-xs font-bold text-red-200 hover:bg-red-400/25"
              >
                <HeartCrack className="size-4 shrink-0" aria-hidden="true" />
                <span>{displayNames.get(combatant.id) ?? combatant.name} is dying</span>
                <span className="shrink-0">{combatant.deathSaves!.successes} saved · {combatant.deathSaves!.failures} failed</span>
              </button>
            ))}
          </div>
        )}

        {/* Background Image */}
        {activeBackground && currentEncounterId && (
          <div 
            className="absolute inset-0 pointer-events-none transition-all duration-1000 z-0"
            style={{ 
              backgroundImage: `url(${activeBackground})`, 
              backgroundSize: 'cover', 
              backgroundPosition: 'center', 
              opacity: activeBackgroundOpacity 
            }}
          />
        )}

        {/* Content Area */}
        <div className="flex-1 flex overflow-hidden relative z-10">
          <div className={cn(
            "flex-1 overflow-y-auto custom-scrollbar",
            isEncounterActive && !isDashboard ? "p-2 pb-24" : "p-3 md:p-6 xl:p-12",
            !isPlayerView && "max-lg:pb-[max(0.75rem,env(safe-area-inset-bottom))]"
          )}>
            <ErrorBoundary label="Main Content">
              <Routes>
                <Route path="/" element={<Navigate to="/campaigns" replace />} />
                <Route path="/dashboard" element={<MainContent {...mainContentProps} activeTab="dashboard" />} />
                <Route path="/encounters" element={<MainContent {...mainContentProps} activeTab="encounters" />} />
                <Route path="/encounters/:id" element={<MainContent {...mainContentProps} activeTab="encounters" />} />
                <Route path="/campaigns" element={<MainContent {...mainContentProps} activeTab="campaigns" />} />
                <Route path="/campaigns/:id" element={<MainContent {...mainContentProps} activeTab="campaigns" />} />
                <Route path="/monsters" element={<MainContent {...mainContentProps} activeTab="monsters" />} />
                <Route path="/spells" element={<MainContent {...mainContentProps} activeTab="spells" />} />
                <Route path="/abilities" element={<MainContent {...mainContentProps} activeTab="abilities" />} />
                <Route path="/soundboard" element={<MainContent {...mainContentProps} activeTab="soundboard" />} />
                <Route path="/import" element={<MainContent {...mainContentProps} activeTab="import" />} />
                <Route path="/settings" element={<MainContent {...mainContentProps} activeTab="settings" />} />
                <Route path="/player/:id" element={
                  <PlayerView
                    combatants={combatants.filter(c => !c.hidden)}
                    isEncounterActive={isEncounterActive}
                    currentRound={currentRound}
                    backgroundImage={activeBackground}
                    backgroundOpacity={activeBackgroundOpacity}
                    panelOpacity={activePanelOpacity}
                    animationLevel={activeAnimationLevel}
                    displayNames={displayNames}
                    showOrderInName={preferences.display.showOrderInName}
                    pendingConChecks={pendingConChecks}
                    combatLog={playerLogVisible ? playerLog : undefined}
                    playerViewSettings={currentEncounter?.playerViewSettings}
                    weather={currentEncounter?.weather}
                  />
                } />
              </Routes>
            </ErrorBoundary>
          </div>
        </div>

        {/* Encounter Summary — full-page, inside main so sidebar stays visible */}
        {showSummary && !isPlayerView && (
          <div className="fixed inset-0 z-[70] overflow-y-auto bg-[#0f1419]">
            <EncounterSummary
              encounterName={encounterName}
              combatants={combatants}
              stats={encounterStats}
              onClose={handleCloseSummary}
              isDM={!isPlayerView}
              activeCampaignId={activeCampaignId}
              sessions={sessions}
              onCreateSession={async (name, date, notes) => { if (activeCampaignId) return await handleCreateSession(activeCampaignId, name, date, notes); return null; }}
              onAssignEncounter={handleAssignEncounterToSession}
              currentEncounterId={currentEncounterId}
            />
          </div>
        )}

        {/* Encounter Creator — renders inside main so sidebar stays visible */}
        <EncounterCreator
          isOpen={isEncounterCreatorOpen}
          liveRound={isEncounterActive ? currentRound : undefined}
          activeCombatantId={activeCombatant?.id}
          onApplyLive={async draft => {
            if (!currentEncounterId || !isDbAvailable) throw new Error('Reconnect to save changes to this live encounter.');
            await api.combatants.applyLiveDraft(currentEncounterId, draft);
            await fetchEncounterData(currentEncounterId);
            setSavedEncounters(previous => previous.map(encounter =>
              encounter.id === currentEncounterId ? { ...encounter, ...draft.settings } : encounter));
            setIsEncounterCreatorOpen(false);
          }}
          onClose={() => { setIsEncounterCreatorOpen(false); setCreatorCampaignId(undefined); }}
          monsters={monsters}
          onUpdateMonster={handleUpdateMonster}
          spellLibrary={spells}
          players={players}
          sounds={sounds}
          initialCombatants={combatants}
          initialParty={creatorCampaignId ? players.filter(player => player.campaignId === creatorCampaignId) : undefined}
          initialName={encounterName}
          initialFolder={savedEncounters.find(e => e.id === currentEncounterId)?.folder ?? ''}
          initialBackgroundImage={savedEncounters.find(e => e.id === currentEncounterId)?.backgroundImage || activeBackground || ''}
          initialYoutubeUrl={savedEncounters.find(e => e.id === currentEncounterId)?.youtubeUrl || activeYoutubeUrl || ''}
          initialBackgroundOpacity={savedEncounters.find(e => e.id === currentEncounterId)?.backgroundOpacity ?? 0.22}
          initialPanelOpacity={savedEncounters.find(e => e.id === currentEncounterId)?.panelOpacity ?? 0.92}
          initialAnimationLevel={savedEncounters.find(e => e.id === currentEncounterId)?.animationLevel ?? 'minimal'}
          initialSoundIds={savedEncounters.find(e => e.id === currentEncounterId)?.soundIds ?? []}
          initialHuePreset={savedEncounters.find(e => e.id === currentEncounterId)?.huePreset ?? ''}
          initialBudget={currentEncounter?.budget ?? null}
          initialVariants={Array.isArray(currentEncounter?.variants) ? currentEncounter.variants : undefined}
          existingFolders={savedEncounters.filter(e => !creatorCampaignId || e.campaignId === creatorCampaignId).map(e => e.folder ?? '').filter(Boolean)}
          onLaunch={async (updatedCombatants, name, backgroundImage, youtubeUrl, folder, difficulty, backgroundOpacity, panelOpacity, soundIds, animationLevel, huePreset, prep) => {
            const saved = await handleSaveEncounter(name, updatedCombatants, backgroundImage, youtubeUrl, folder, difficulty, backgroundOpacity, panelOpacity, soundIds, animationLevel, huePreset, creatorCampaignId, prep);
            if (!saved) throw new Error('Encounter could not be saved. Try again.');
            setCombatants(updatedCombatants);
            setEncounterName(name);
            setIsEncounterCreatorOpen(false);
            setCreatorCampaignId(undefined);
            setIsInitiativeModalOpen(true);
          }}
          onSave={async (updatedCombatants, name, backgroundImage, youtubeUrl, folder, difficulty, backgroundOpacity, panelOpacity, soundIds, animationLevel, huePreset, prep) => {
            const saved = await handleSaveEncounter(name, updatedCombatants, backgroundImage, youtubeUrl, folder, difficulty, backgroundOpacity, panelOpacity, soundIds, animationLevel, huePreset, creatorCampaignId, prep);
            if (!saved) throw new Error('Encounter could not be saved. Try again.');
            setCombatants(updatedCombatants);
            setEncounterName(name);
            setIsEncounterCreatorOpen(false);
            setCreatorCampaignId(undefined);
          }}
        />

        {!isPlayerView && (dmNoteEncounterId || showAmbientMusic) && (
          <div className={cn("relative z-30 flex shrink-0 flex-wrap items-end justify-between bg-surface-container-low", isEncountersScreen && "pb-[env(safe-area-inset-bottom)]")}>
            {dmNoteEncounterId && (
              <DmStickyNote
                encounterId={dmNoteEncounterId}
                value={encounterNotes.general}
                onChange={value => handleUpdateNotes({ ...encounterNotes, general: value })}
                combatActive={isEncounterActive}
              />
            )}
            {showAmbientMusic && (
              <div className={isEncountersScreen ? 'min-w-0 flex-1 basis-56' : 'contents'}>
                <FloatingMusicPlayer docked={isEncountersScreen} youtubeId={youtubeId} isPaused={isMusicPaused} onTogglePause={() => setIsMusicPaused(paused => !paused)} onClose={() => { setIsMusicClosed(true); setIsMusicPaused(true); }} />
              </div>
            )}
          </div>
        )}
      </main>
      </>}
      afterMain={<>

      {/* Right Sidebar - Details */}
      {!isPlayerView && (
        <ErrorBoundary label="Right Sidebar">
          <RightSidebar
            selectedCombatant={selectedCombatant || (isEncounterActive ? activeCombatant : null) || null}
            selectedDisplayName={displayNames.get(selectedCombatant?.id ?? '') ?? selectedCombatant?.name}
            setSelectedCombatantId={setSelectedCombatantId}
            isEncounterActive={isEncounterActive}
            handleNextTurn={handleNextTurn}
            setEditingCombatantId={setEditingCombatantId}
            setIsEditModalOpen={setIsEditModalOpen}
            setIsStatusModalOpen={setIsStatusModalOpen}
            setQuickActionCombatantId={setQuickActionCombatantId}
            setQuickActionMode={setQuickActionMode}
            setIsQuickActionModalOpen={setIsQuickActionModalOpen}
            currentEncounterId={currentEncounterId}
            activeTab={activeTab}
            onUseAction={openActionModal}
            onUpdate={handleUpdateCombatant}
            spellLibrary={spells}
            encounterNotes={encounterNotes}
            notesLoaded={!!currentEncounter}
            onUpdateNotes={handleUpdateNotes}
            sidebarView={sidebarView}
            onSetSidebarView={setSidebarView}
            onUseFeature={(combatantId, featureId) => {
              const c = combatants.find(x => x.id === combatantId);
              if (!c?.playerId || !c.featureUses?.[featureId]) return;
              const feat = c.featureUses[featureId];
              if (feat.used < feat.total) handleUpdateFeatureUse(c.playerId, featureId, feat.used + 1);
            }}
            isAdmin={user?.role === 'admin'}
            isMobileOpen={isMobileRightPanelOpen}
            onMobileClose={() => setIsMobileRightPanelOpen(false)}
          />
        </ErrorBoundary>
      )}

      {/* Modals */}
      <ModalsContainer
        isEditModalOpen={isEditModalOpen}
        setIsEditModalOpen={setIsEditModalOpen}
        editingCombatant={editingCombatant}
        editingCombatantDisplayName={displayNames.get(editingCombatant?.id ?? '') ?? editingCombatant?.name}
        handleUpdateCombatant={handleUpdateCombatant}
        handleDeleteCombatant={handleDeleteCombatant}
        isStatusModalOpen={isStatusModalOpen}
        setIsStatusModalOpen={setIsStatusModalOpen}
        isInitiativeModalOpen={isInitiativeModalOpen}
        setIsInitiativeModalOpen={setIsInitiativeModalOpen}
        combatants={combatants}
        handleFinishInitiative={handleFinishInitiative}
        players={players}
        handleAddPlayerToEncounter={handleAddPlayerToEncounter}
        isQuickActionModalOpen={isQuickActionModalOpen}
        setIsQuickActionModalOpen={setIsQuickActionModalOpen}
        quickActionCombatantId={quickActionCombatantId}
        quickActionMode={quickActionMode}
        triggerConCheck={triggerConCheck}
        displayNames={displayNames}
        activeCombatantId={isEncounterActive ? activeCombatant?.id : undefined}
        addLogEntry={addLogEntry}
        isSaveEncounterModalOpen={isSaveEncounterModalOpen}
        setIsSaveEncounterModalOpen={setIsSaveEncounterModalOpen}
        handleSaveEncounter={handleSaveEncounter}
        isSaving={isSaving}
        encounterName={encounterName}
        currentEncounterId={currentEncounterId}
        savedEncounters={savedEncounters}
        sounds={sounds}
        isMonsterEditModalOpen={isMonsterEditModalOpen}
        setIsMonsterEditModalOpen={setIsMonsterEditModalOpen}
        editingMonster={editingMonster}
        handleUpdateMonster={handleUpdateMonster}
        spells={spells}
      />


{/* Attacks / spells / abilities picker. It hosts the cast panel beside its list. */}
      <ActionsPickerModal
        isOpen={actionsPicker !== null}
        onClose={() => { setActionsPicker(null); closeActionModal(); }}
        combatant={combatants.find(c => c.id === actionsPicker?.combatantId) ?? null}
        initialTab={actionsPicker?.tab ?? 'attacks'}
        spellLibrary={spells}
        combatLog={combatLog}
        selected={actionModal?.action ?? null}
        onSelect={openActionModal}
        onClearSelection={closeActionModal}
        renderPanel={() => castWindow(true)}
      />

      {/* Cast window for actions started outside the picker (the side panel's rows) */}
      {actionsPicker === null && castWindow(false)}

      {/* What's New Modal */}
      <HelpModal isOpen={showHelp} onClose={() => setShowHelp(false)} />
      <WhatsNewModal isOpen={showWhatsNew} onClose={() => setShowWhatsNew(false)} />
      <OnboardingModal isOpen={showOnboarding} onClose={() => setShowOnboarding(false)} />

      <AddEnemyModal
        isOpen={isAddEnemyModalOpen}
        onClose={() => setIsAddEnemyModalOpen(false)}
        monsters={monsters}
        existingWaves={Array.from(new Set(combatants.map(c => c.waveId ?? 'default')))}
        onAdd={(monster, initiative, count, hidden, waveId) => handleAddMonsterToEncounter(monster, initiative, count, hidden, waveId)}
      />

      {/* Session Stats Modal */}
      <SessionStatsModal isOpen={showSessionStats} onClose={() => setShowSessionStats(false)} />

      <CommandPalette
        isOpen={isCommandPaletteOpen}
        onClose={() => setIsCommandPaletteOpen(false)}
        combatants={combatants}
        monsters={monsters}
        isEncounterActive={isEncounterActive}
        currentEncounterId={currentEncounterId}
        displayNames={displayNames}
        onNavigate={navigate}
        onNextTurn={handleNextTurn}
        onPrevTurn={handlePrevTurn}
        onHealAll={handleHealAll}
        onClearConditions={handleClearAllConditions}
        onAddMonster={handleAddMonsterToEncounter}
        onSelectCombatant={setSelectedCombatantId}
        onQuickDamage={(id) => { setQuickActionCombatantId(id); setQuickActionMode('damage'); setIsQuickActionModalOpen(true); }}
        onQuickHeal={(id) => { setQuickActionCombatantId(id); setQuickActionMode('heal'); setIsQuickActionModalOpen(true); }}
      />

      {!isPlayerView && optionalFeatures.sessionBoard && <SessionBoard ref={sessionBoardRef} isEncounterActive={isEncounterActive} hideTrigger={isEncounterActive || isEncounterCreatorOpen || isDashboard || isImportScreen || isSoundboardScreen || isCampaignDetail} />}
      </>}
    />
  );
}
