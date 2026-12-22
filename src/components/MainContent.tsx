import React from 'react';
import { Link } from 'react-router-dom';
import { motion, AnimatePresence, Reorder, useDragControls } from 'motion/react';
import type { DragControls } from 'motion/react';
import { Users, Save, Square, Monitor, ChevronLeft, ChevronRight, ExternalLink, ArrowLeft, Play, Edit2, Heart, UserPlus, Swords, Sparkles, AlertTriangle, Plus, Trash2, Music, Undo2, Redo2, MoreHorizontal, Coffee, CloudRain, SlidersHorizontal, Tag, Check, EyeOff, ChevronUp, ChevronDown } from 'lucide-react';
import { ConfirmButton } from './ConfirmButton';
import { TurnCommandCenter } from './TurnCommandCenter';
import { CombatantRow } from './CombatantRow';
import { ParticipantControls } from './ParticipantControls';
import { FeaturesSettings, DEFAULT_FEATURES, type OptionalFeatures } from './FeaturesSettings';
import { AoEActionBar } from './AoEActionBar';
import { MultiTargetDamageModal } from './MultiTargetDamageModal';
import { CombatLog } from './CombatLog';
import { EncounterVault } from './EncounterVault';
import { MonsterTraitRepair } from './MonsterTraitRepair';
import { ImportScreen } from './ImportScreen';
import { PlayerView } from './PlayerView';
import { DmStickyNote } from './DmStickyNote';
import { MonsterLibrary } from './MonsterLibrary';
import { HueSettingsPanel } from './HueSettingsPanel';
import { HueEncounterControl } from './HueEncounterControl';
import { HomeAssistantSettingsPanel } from './HomeAssistantSettingsPanel';
import { FoundrySettingsPanel } from './FoundrySettingsPanel';
import { SpatialSettingsPanel } from './SpatialSettingsPanel';
import { UsersSettings } from './UsersSettings';
import { BackupPanel } from './BackupPanel';
import { AuthUser } from '../hooks/useAuth';
import { HueEffectName, HueEffectTargets } from '../lib/hueEffects';
import { CampaignView } from './CampaignView';
import type { CampaignImportInput } from '../types';
import type { AssignCampaign } from './CampaignAssignment';
import { SessionView } from './SessionView';
import { SpellsScreen } from './SpellsScreen';
import { AbilitiesScreen } from './AbilitiesScreen';
import { SoundboardScreen } from './SoundboardScreen';
import { EditMonsterModal } from './EditMonsterModal';
import { AddMonsterDrawer } from './AddMonsterDrawer';
import { DashboardView } from './DashboardView';
import { DraggableSoundpad } from './DraggableSoundpad';
import { AnimationLevel, Combatant, Encounter, MonsterTemplate, MonsterAction, Spell, Player, LogEntry, Campaign, Session, ClassFeature, EncounterNotes, type CombatantUpdateOptions } from '../types';
import { api, ApiError } from '../api/client';
import { useToast } from '../hooks/useToast';
import { getCombatantLayout, evaluateWaveAvailability, deriveTurnLedger } from '../lib/combatantUtils';
import { DEFAULT_PLAYER_VIEW_SETTINGS, PLAYER_VIEW_PRESETS, applyPreset, type PlayerViewPreset } from '../lib/playerViewSettings';
import { buildSceneStartCommands, normalizeSceneStartConfig, type SceneStartConfig } from '../lib/sceneStart';
import { cn } from '../lib/utils';

type NoteToken =
  | { type: 'text'; text: string }
  | { type: 'action'; text: string; actor: Combatant; action: MonsterAction };

function tokenizeNote(note: string, combatants: Combatant[], activeCombatantId?: string): NoteToken[] {
  const entries: { name: string; actor: Combatant; action: MonsterAction }[] = [];
  for (const c of combatants) {
    for (const a of [...(c.actions ?? []), ...(c.abilities ?? []), ...(c.spells ?? [])]) {
      if (a.name && a.name.length >= 3) entries.push({ name: a.name, actor: c, action: a });
    }
  }
  if (entries.length === 0) return [{ type: 'text', text: note }];

  // Deduplicate: prefer active combatant's version, then first occurrence
  const seen = new Map<string, { actor: Combatant; action: MonsterAction }>();
  for (const e of entries) {
    const key = e.name.toLowerCase();
    if (!seen.has(key) || e.actor.id === activeCombatantId) seen.set(key, e);
  }

  // Sort by name length descending so longer names match before substrings
  const sorted = [...seen.entries()].sort((a, b) => b[0].length - a[0].length);
  const pattern = new RegExp(
    sorted.map(([k]) => k.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|'),
    'gi'
  );

  const tokens: NoteToken[] = [];
  let lastIndex = 0;
  for (const match of note.matchAll(pattern)) {
    if (match.index! > lastIndex) tokens.push({ type: 'text', text: note.slice(lastIndex, match.index) });
    const key = match[0].toLowerCase();
    const entry = seen.get(key)!;
    tokens.push({ type: 'action', text: match[0], actor: entry.actor, action: entry.action });
    lastIndex = match.index! + match[0].length;
  }
  if (lastIndex < note.length) tokens.push({ type: 'text', text: note.slice(lastIndex) });
  return tokens.length > 0 ? tokens : [{ type: 'text', text: note }];
}

interface DraggableCombatantRowProps {
  id: string;
  children: (dragControls: DragControls) => React.ReactNode;
}

const DraggableCombatantRow: React.FC<DraggableCombatantRowProps> = ({ id, children }) => {
  const dragControls = useDragControls();
  return (
    <Reorder.Item
      value={id}
      dragListener={false}
      dragControls={dragControls}
      as="div"
    >
      {children(dragControls)}
    </Reorder.Item>
  );
};

const ResetDbPanel: React.FC = () => {
  const [confirm, setConfirm] = React.useState(false);
  const [loading, setLoading] = React.useState(false);
  const [done, setDone] = React.useState(false);
  const { showError } = useToast();

  const handleReset = async () => {
    setLoading(true);
    try {
      await api.db.reset();
      setDone(true);
      setConfirm(false);
      setTimeout(() => window.location.reload(), 1200);
    } catch (e) {
      showError(e instanceof ApiError ? e.message : 'Database reset failed');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="space-y-3 rounded-xl border border-error/30 bg-surface-container-low p-4">
      <div className="flex items-center gap-2">
        <Trash2 className="w-4 h-4 text-red-400" />
        <h3 className="text-base font-bold text-on-surface">Database reset</h3>
      </div>
      <p className="text-xs text-on-surface-variant leading-relaxed">
        Removes campaigns, sessions, encounters, characters, monsters, spells, class features, and sounds. User accounts and app settings are preserved.
      </p>
      {done ? (
        <p className="text-xs text-emerald-400 font-bold">✓ Database cleared — reloading…</p>
      ) : confirm ? (
        <div className="flex flex-wrap items-center gap-2">
          <span className="min-w-36 text-sm text-error font-bold flex-1">Are you sure? This cannot be undone.</span>
          <button
            onClick={() => setConfirm(false)}
            disabled={loading}
            className="px-3 py-1.5 rounded-lg text-xs font-bold bg-surface-container-high text-on-surface-variant hover:text-on-surface transition-colors"
          >
            Cancel
          </button>
          <button
            onClick={handleReset}
            disabled={loading}
            className="px-3 py-1.5 rounded-lg text-xs font-bold bg-red-600 text-white hover:bg-red-500 disabled:opacity-50 transition-colors flex items-center gap-1.5"
          >
            {loading ? 'Resetting…' : 'Reset database now'}
          </button>
        </div>
      ) : (
        <button
          onClick={() => setConfirm(true)}
          className="flex min-h-11 items-center gap-2 rounded-lg border border-error/40 px-3 text-sm font-bold text-error hover:bg-error/10"
        >
          <Trash2 className="w-3.5 h-3.5" />
          Reset database
        </button>
      )}
    </div>
  );
};

interface MainContentProps {
  isPlayerView: boolean;
  activeTab: 'dashboard' | 'monsters' | 'players' | 'encounters' | 'spells' | 'archive' | 'settings' | 'import' | 'campaigns' | 'abilities' | 'soundboard';
  encounterSubtab: 'saved' | 'recent';
  currentEncounterId: string | null;
  encounterName: string;
  currentRound: number;
  combatants: Combatant[];
  currentTurnIndex: number;
  isEncounterActive: boolean;
  savedEncounters: Encounter[];
  monsters: MonsterTemplate[];
  spells: Spell[];
  handleLoadEncounter: (enc: Encounter) => void;
  loadingEncounterId?: string | null;
  isSaving?: boolean;
  handleUndo?: () => void;
  handleRedo?: () => void;
  canUndo?: boolean;
  canRedo?: boolean;
  setIsEncounterCreatorOpen: (open: boolean) => void;
  setIsInitiativeModalOpen: (open: boolean) => void;
  setIsSaveEncounterModalOpen: (open: boolean) => void;
  handleEndEncounter: () => void;
  setEditingCombatantId: (id: string) => void;
  setIsEditModalOpen: (open: boolean) => void;
  setIsStatusModalOpen: (open: boolean) => void;
  setQuickActionCombatantId: (id: string | null) => void;
  setIsQuickActionModalOpen: (open: boolean) => void;
  setQuickActionMode: (mode: 'damage' | 'heal' | 'tempHp') => void;
  handleAddMonsterToEncounter: (monster: MonsterTemplate) => void;
  handleAddPlayerToEncounter: (player: Player) => void;
  handleHealAll: () => void;
  onRest?: (type: 'short' | 'long') => Promise<void>;
  handleClearAllConditions: () => void;
  setEditingMonsterId: (id: string) => void;
  setIsMonsterEditModalOpen: (open: boolean) => void;
  handleUpdateMonster: (updated: MonsterTemplate) => void;
  handleCopyMonster: (monster: MonsterTemplate) => void;
  handleDeleteMonster: (id: string) => void;
  handleDeleteAllMonsters: () => void;
  handleRemovePlayer: (id: string) => Promise<void>;
  handleImportMonsters: (monsters: MonsterTemplate[], stayOnPage?: boolean) => void | Promise<void>;
  handleImportSpells: (spells: Spell[], stayOnPage?: boolean) => void | Promise<void>;
  handleImportEncounters: (encounters: Encounter[], stayOnPage?: boolean) => void | Promise<void>;
  players: Player[];
  onImportPlayer: (dndBeyondId: string, cobaltSession?: string) => Promise<any>;
  onCreatePlayer?: (data: Partial<Player>) => Promise<Player>;
  onUpdatePlayer: (id: string, updates: Partial<Player>) => Promise<any>;
  onRemovePlayer: (id: string) => Promise<void>;
  setActiveTab: (tab: 'dashboard' | 'monsters' | 'players' | 'encounters' | 'spells' | 'archive' | 'settings' | 'import' | 'campaigns' | 'abilities' | 'soundboard') => void;
  classFeatures?: ClassFeature[];
  onImportClassFeatures?: (features: ClassFeature[]) => void | Promise<void>;
  currentUser?: AuthUser | null;
  onLogout?: () => void;
  campaigns?: Campaign[];
  onCampaignAssignment?: AssignCampaign;
  onNewCampaignEncounter?: (campaignId: string) => void;
  activeCampaignId?: string | null;
  campaignsLoading?: boolean;
  preferredCampaignId?: string | null;
  classFeaturesStatus?: 'loading' | 'ready' | 'error';
  sessions?: Session[];
  onSelectCampaign?: (id: string) => void;
  onChangeDashboardCampaign?: (id: string) => void;
  onResumeDashboardEncounter?: (id: string) => void;
  onOpenDashboardSessionBoard?: () => void;
  onBackToCampaigns?: () => void;
  onCreateCampaign?: (name: string, description: string, mapImage?: string) => Promise<void>;
  onUpdateCampaign?: (id: string, updates: Partial<Pick<Campaign, 'name' | 'description' | 'mapImage'>>) => Promise<void>;
  onDeleteCampaign?: (id: string) => Promise<void>;
  onCreateSession?: (name: string, date: string, notes: string) => Promise<void>;
  onDeleteSession?: (id: string) => Promise<void>;
  onUpdateSession?: (id: string, updates: Partial<Pick<Session, 'name' | 'date' | 'notes'>>) => Promise<void>;
  onAssignEncounter?: (encounterId: string, sessionId: string | null) => Promise<void>;
  onLoadSessions?: (campaignId: string) => Promise<boolean | void>;
  onOpenEncounter?: (enc: Encounter) => void;
  onUpdateEncounter?: (id: string, updates: Partial<Encounter>) => Promise<void>;
  handlePrevTurn: () => void;
  handleNextTurn: () => void;
  handleNewEncounter: (keepRoute?: boolean) => void;
  handleMoveCombatant: (id: string, direction: 'up' | 'down') => void;
  handleReorderCombatants: (newOrderIds: string[]) => void;
  handleUpdateCombatant: (updated: Combatant, options?: CombatantUpdateOptions) => void;
  handleRevertPolymorph?: (combatant: Combatant) => void;
  handleAddCompanion?: (ownerId: string, template: { name: string; hp: number; ac: number; avatar?: string; subtitle?: string; stats?: Combatant['stats'] }) => void;
  handleDeleteCombatant?: (id: string | string[]) => void;
  selectedCombatantId?: string | null;
  setSelectedCombatantId: (id: string | null) => void;
  onOpenCombatantDetails?: (id: string) => void;
  onOpenCombatantActions?: (id: string, tab: 'attacks' | 'spells' | 'abilities') => void;
  activeBackground?: string;
  activeBackgroundOpacity?: number;
  activePanelOpacity?: number;
  activeAnimationLevel?: AnimationLevel;
  displayNames: Map<string, string>;
  addLogEntry?: (entry: Omit<LogEntry, 'id' | 'round'>) => void;
  combatLog?: LogEntry[];
  showLog?: boolean;
  showLogToPlayers?: boolean;
  onToggleLogToPlayers?: () => void;
  pendingConChecks?: Record<string, number>;
  triggerConCheck?: (combatantId: string, dc: number) => void;
  clearConCheck?: (combatantId: string) => void;
  hueEnabled?: boolean;
  hueSyncScene?: boolean;
  hueEnabledEffects?: Partial<Record<HueEffectName, boolean>>;
  hueEffectTargets?: Partial<Record<HueEffectName, HueEffectTargets>>;
  onToggleHue?: (v: boolean) => void;
  haEnabled?: boolean;
  onToggleHa?: (v: boolean) => void;
  onToggleHueSyncScene?: (v: boolean) => void;
  onToggleHueEffect?: (name: HueEffectName, v: boolean) => void;
  onToggleHueTarget?: (name: HueEffectName, target: 'players' | 'monsters', v: boolean) => void;
  onUseSpellFromLibrary?: (actor: Combatant, action: import('../types').MonsterAction) => void;
  onDeleteEncounters?: (ids: string[]) => Promise<boolean>;
  onImportCampaign?: (input: CampaignImportInput) => Promise<void>;
  sounds?: import('../types').Sound[];
  onAddSound?: (data: FormData) => Promise<void>;
  onUpdateSound?: (id: string, patch: Partial<Pick<import('../types').Sound, 'name' | 'category' | 'tags' | 'spellId' | 'volume' | 'isFavorite'>>) => Promise<void>;
  onDeleteSound?: (id: string) => Promise<void>;
  onRefreshSounds?: () => Promise<void>;
  soundPlayingIds?: Set<string>;
  encounterSoundIds?: string[];
  soundLiveSettings?: Record<string, import('../hooks/useSoundboard').LiveSettings>;
  getPlaybackInfo?: (id: string) => import('../hooks/useSoundboard').PlaybackInfo | null;
  onTogglePlay?: (sound: import('../types').Sound) => void;
  onStopAllSounds?: () => void;
  onPatchLive?: (id: string, patch: any) => void;
  onSetVolume?: (id: string, volume: number) => void;
  masterVolume?: number;
  setMasterVolume?: (v: number) => void;
  isMuted?: boolean;
  setIsMuted?: (v: boolean) => void;
  spatialMode?: import('../hooks/useSoundboard').SpatialMode;
  getAudioCtx?: () => AudioContext;
  spatialChannels?: 2 | 6;
  onSpatialChannelsChange?: (count: 2 | 6) => void;
  displayPreferences?: { showOrderInName: boolean; visibleInlineActions: string[] };
  onDisplayPreferencesChange?: (preferences: { showOrderInName: boolean; visibleInlineActions: string[] }) => void;
  onImportScene?: (scene: { name: string; backgroundImg: string }) => void | Promise<void>;
  encounterNotes?: EncounterNotes;
  onUpdateNotes?: (notes: EncounterNotes) => void;
  onSwitchSidebarToNotes?: () => void;
  optionalFeatures?: OptionalFeatures;
  onToggleFeature?: (feature: keyof OptionalFeatures, enabled: boolean) => void;
  activeYoutubeUrl?: string;
  isMusicPaused?: boolean;
}

export const MainContent: React.FC<MainContentProps> = ({
  isPlayerView,
  activeTab,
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
  loadingEncounterId,
  isSaving,
  handleUndo,
  handleRedo,
  canUndo,
  canRedo,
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
  onRest,
  handleClearAllConditions,
  setEditingMonsterId,
  setIsMonsterEditModalOpen,
  handleUpdateMonster,
  handleCopyMonster,
  handleDeleteMonster,
  handleDeleteAllMonsters,
  handleRemovePlayer,
  handleImportMonsters,
  handleImportSpells,
  handleImportEncounters,
  players,
  onImportPlayer,
  onCreatePlayer,
  onUpdatePlayer,
  onRemovePlayer,
  setActiveTab,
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
  onOpenCombatantDetails,
  onOpenCombatantActions,
  activeBackground,
  activeBackgroundOpacity,
  activePanelOpacity,
  activeAnimationLevel,
  displayNames,
  addLogEntry,
  combatLog,
  showLog,
  showLogToPlayers,
  onToggleLogToPlayers,
  pendingConChecks,
  triggerConCheck,
  clearConCheck,
  hueEnabled,
  hueSyncScene,
  hueEnabledEffects,
  hueEffectTargets,
  onToggleHue,
  haEnabled,
  onToggleHa,
  onToggleHueSyncScene,
  onToggleHueEffect,
  onToggleHueTarget,
  campaigns,
  activeCampaignId,
  campaignsLoading,
  preferredCampaignId,
  classFeaturesStatus,
  sessions,
  onSelectCampaign,
  onChangeDashboardCampaign,
  onResumeDashboardEncounter,
  onOpenDashboardSessionBoard,
  onBackToCampaigns,
  onCreateCampaign,
  onCampaignAssignment,
  onNewCampaignEncounter,
  onUpdateCampaign,
  onDeleteCampaign,
  onCreateSession,
  onDeleteSession,
  onUpdateSession,
  onAssignEncounter,
  onLoadSessions,
  onOpenEncounter,
  onUpdateEncounter,
  onUseSpellFromLibrary,
  onDeleteEncounters,
  onImportCampaign,
  classFeatures,
  onImportClassFeatures,
  currentUser,
  onLogout,
  sounds,
  onAddSound,
  onUpdateSound,
  onDeleteSound,
  onRefreshSounds,
  soundPlayingIds,
  encounterSoundIds,
  soundLiveSettings,
  getPlaybackInfo,
  onTogglePlay,
  onStopAllSounds,
  onPatchLive,
  onSetVolume,
  masterVolume,
  setMasterVolume,
  isMuted,
  setIsMuted,
  spatialMode,
  getAudioCtx,
  spatialChannels = 2,
  onSpatialChannelsChange,
  displayPreferences,
  onDisplayPreferencesChange,
  onImportScene,
  encounterNotes,
  onUpdateNotes,
  onSwitchSidebarToNotes,
  optionalFeatures = DEFAULT_FEATURES,
  onToggleFeature,
  activeYoutubeUrl,
  isMusicPaused,
}) => {
  const selectedCampaign = campaigns?.find(c => c.id === activeCampaignId);
  const currentEncounter = savedEncounters?.find((e: any) => e.id === currentEncounterId);
  const dmNotes = currentEncounter?.description;
  const { showError } = useToast();
  const [changingWave, setChangingWave] = React.useState<string | null>(null);
  const waveEncounterRef = React.useRef(currentEncounterId);
  React.useEffect(() => { waveEncounterRef.current = currentEncounterId; }, [currentEncounterId]);

  const [turnStartedAt, setTurnStartedAt] = React.useState(() => Date.now());
  React.useEffect(() => {
    setTurnStartedAt(Date.now());
  }, [currentTurnIndex]);

  const prevActiveRef = React.useRef(isEncounterActive);
  React.useEffect(() => {
    const wasActive = prevActiveRef.current;
    prevActiveRef.current = isEncounterActive;
    if (!isEncounterActive || wasActive || !currentEncounterId || !onUpdateEncounter || !currentEncounter) return;
    const config = normalizeSceneStartConfig(currentEncounter.sceneStart);
    const commands = buildSceneStartCommands(currentEncounter, config);
    if (commands.length === 0) return;
    const updates: Partial<Encounter> = {};
    for (const cmd of commands) {
      if (cmd.type === 'background') updates.backgroundImage = cmd.value as string;
      else if (cmd.type === 'music') updates.musicUrl = cmd.value as string;
      else if (cmd.type === 'hue') updates.huePreset = cmd.value as string;
      else if (cmd.type === 'playerView') updates.playerViewSettings = cmd.value as Encounter['playerViewSettings'];
      else if (cmd.type === 'weather') updates.weather = cmd.value as Encounter['weather'];
    }
    onUpdateEncounter(currentEncounterId, updates);
  }, [isEncounterActive]);

  const changeWaveVisibility = async (waveId: string, hidden: boolean) => {
    if (!currentEncounterId || changingWave !== null) return;
    const encounterId = currentEncounterId;
    setChangingWave(waveId);
    try {
      if (hidden) await api.encounters.concealWave(encounterId, waveId);
      else await api.encounters.revealWave(encounterId, waveId);
      const refreshed = await api.encounters.get(encounterId);
      if (waveEncounterRef.current === encounterId) await handleLoadEncounter(refreshed);
    } catch (error) {
      showError(error instanceof Error ? error.message : 'Could not update wave visibility');
    } finally {
      setChangingWave(null);
    }
  };

  const [dmNotesOpen, setDmNotesOpen] = React.useState(() => {
    if (!currentEncounterId) return false;
    return !localStorage.getItem(`dm-notes-dismissed-${currentEncounterId}`);
  });
  const [roundCueOpen, setRoundCueOpen] = React.useState(true);

  React.useEffect(() => {
    setRoundCueOpen(true);
  }, [currentEncounterId]);

  const [isAddMonsterOpen, setIsAddMonsterOpen] = React.useState(false);
  const [encounterEditMonster, setEncounterEditMonster] = React.useState<import('../types').MonsterTemplate | null>(null);
  const [isEndConfirmOpen, setIsEndConfirmOpen] = React.useState(false);
  const [isSoundpadOpen, setIsSoundpadOpen] = React.useState(false);

  const [showOrderInName, setShowOrderInName] = React.useState(() => displayPreferences?.showOrderInName ?? false);

  const toggleOrderInName = (v: boolean) => {
    setShowOrderInName(v);
    onDisplayPreferencesChange?.({ showOrderInName: v, visibleInlineActions: displayPreferences?.visibleInlineActions ?? [] });
  };

  const [multiSelectMode, setMultiSelectMode] = React.useState(false);
  const [selectedCombatantIds, setSelectedCombatantIds] = React.useState<Set<string>>(new Set());
  const [isMultiTargetOpen, setIsMultiTargetOpen] = React.useState(false);
  const [showToolbarOverflow, setShowToolbarOverflow] = React.useState(false);
  const toolbarOverflowRef = React.useRef<HTMLDivElement>(null);

  React.useEffect(() => {
    if (!showToolbarOverflow) return;
    const handleClick = (e: MouseEvent) => {
      if (!toolbarOverflowRef.current?.contains(e.target as Node)) setShowToolbarOverflow(false);
    };
    document.addEventListener('mousedown', handleClick);
    return () => document.removeEventListener('mousedown', handleClick);
  }, [showToolbarOverflow]);

  const toggleCombatantSelect = (id: string) => {
    setSelectedCombatantIds(prev => {
      const next = new Set(prev);
      next.has(id) ? next.delete(id) : next.add(id);
      return next;
    });
  };

  const clearMultiSelect = () => {
    setSelectedCombatantIds(new Set());
    setMultiSelectMode(false);
  };

  const ALL_INLINE_ACTIONS = ['companion', 'moveUp', 'moveDown', 'edit', 'conditions', 'damage', 'heal'] as const;
  type InlineAction = typeof ALL_INLINE_ACTIONS[number];

  const [visibleInlineActions, setVisibleInlineActions] = React.useState<Set<InlineAction>>(() =>
    new Set((displayPreferences?.visibleInlineActions.length ? displayPreferences.visibleInlineActions : ALL_INLINE_ACTIONS) as InlineAction[])
  );

  React.useEffect(() => {
    if (!displayPreferences) return;
    setShowOrderInName(displayPreferences.showOrderInName);
    setVisibleInlineActions(new Set((displayPreferences.visibleInlineActions.length ? displayPreferences.visibleInlineActions : ALL_INLINE_ACTIONS) as InlineAction[]));
  }, [displayPreferences]);

  const toggleInlineAction = (action: InlineAction) => {
    setVisibleInlineActions(prev => {
      const next = new Set(prev);
      next.has(action) ? next.delete(action) : next.add(action);
      onDisplayPreferencesChange?.({ showOrderInName, visibleInlineActions: [...next] });
      return next;
    });
  };

  const combatLayout = React.useMemo(() => {
    const { mainSorted, companionsByOwner: companionMap, allSorted } = getCombatantLayout(combatants);
    return { mainSorted, companionMap, allSorted, mainIds: mainSorted.map(c => c.id) };
  }, [combatants]);

  // Keep the acting creature on screen: each turn change brings its row into view.
  const activeTurnId = isEncounterActive ? combatLayout.allSorted[currentTurnIndex]?.id : undefined;
  React.useEffect(() => {
    if (!activeTurnId || isPlayerView) return;
    const row = document.querySelector<HTMLElement>(`[data-combatant-id="${CSS.escape(activeTurnId)}"]`);
    if (!row) return;
    const reduceMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    row.scrollIntoView?.({ block: 'nearest', behavior: reduceMotion ? 'auto' : 'smooth' });
  }, [activeTurnId, isPlayerView]);

  const showWaves = combatants.some(c => c.type === 'monster') && (
    new Set(combatants.filter(c => c.type === 'monster').map(c => c.waveId ?? 'default')).size > 1
    || combatants.some(c => c.type === 'monster' && c.hidden)
  );
  const hiddenMonsterCount = combatants.filter(c => c.type === 'monster' && c.hidden).length;
  const wavesList = (() => {
                    const rawWaves = currentEncounter?.waves ?? [];
                    const evaluatedWaves = evaluateWaveAvailability(rawWaves, combatants, currentRound);
                    return Array.from(new Set(combatants.filter(c => c.type === 'monster').map(c => c.waveId ?? 'default'))).map(waveId => {
                      const members = combatants.filter(c => c.type === 'monster' && (c.waveId ?? 'default') === waveId);
                      const hiddenCount = members.filter(c => c.hidden).length;
                      const livingCount = members.filter(c => c.hp.current > 0).length;
                      const status = livingCount === 0
                        ? 'Defeated'
                        : hiddenCount === members.length
                          ? 'Hidden'
                          : hiddenCount === 0
                            ? 'Revealed'
                            : 'Partially revealed';
                      const waveData = evaluatedWaves.find(w => w.id === waveId);
                      const isAvailable = hiddenCount > 0 && waveData?.available === true;
                      return (
                        <div key={waveId} className="flex items-center gap-2 flex-wrap">
                          <span className="text-sm text-on-surface">{waveId === 'default' ? 'Main group' : waveId} <span className="text-on-surface-variant">· {status}</span></span>
                          {isAvailable && (
                            <span className="inline-flex items-center gap-1 text-xs font-bold text-emerald-300" title="This wave's trigger has been met">
                              <span className="size-1.5 rounded-full bg-emerald-400" aria-hidden="true" /> Available
                            </span>
                          )}
                          <ConfirmButton
                            aria-label={`Reveal ${waveId === 'default' ? 'main group' : waveId}`}
                            disabled={changingWave !== null || hiddenCount === 0}
                            onConfirm={() => changeWaveVisibility(waveId, false)}
                            confirmLabel={`Show ${hiddenCount} on the TV?`}
                            armedClassName="border-primary bg-primary text-on-primary hover:bg-primary"
                            className="min-h-11 rounded-xl border border-primary/50 px-3 text-sm font-bold text-primary hover:bg-primary/10 disabled:cursor-not-allowed disabled:opacity-40"
                          >Reveal</ConfirmButton>
                          <button
                            aria-label={`Conceal ${waveId === 'default' ? 'main group' : waveId}`}
                            disabled={changingWave !== null || hiddenCount === members.length}
                            onClick={() => changeWaveVisibility(waveId, true)}
                            className="min-h-11 rounded-xl border border-outline-variant px-3 text-sm font-bold text-on-surface hover:bg-surface-container-high disabled:cursor-not-allowed disabled:opacity-40"
                          >Hide</button>
                        </div>
                      );
                    });
                  })();

  const toolbarContent = (() => {
                    const hueControl = (currentEncounterId && <HueEncounterControl
                    key={currentEncounterId}
                    enabled={hueEnabled ?? false}
                    preset={currentEncounter?.huePreset}
                    onPresetChange={currentEncounterId && onUpdateEncounter
                      ? preset => onUpdateEncounter(currentEncounterId, { huePreset: preset })
                      : undefined}
                  />);
                    const weatherControl = (currentEncounterId && onUpdateEncounter && currentEncounter && <label className="flex items-center gap-2 rounded-lg border border-outline/25 px-3 py-2 text-xs font-bold text-on-surface-variant hover:text-on-surface">
                    <CloudRain className="h-3.5 w-3.5" />
                    <span className="hidden sm:inline">Weather</span>
                    <select
                      aria-label="Weather"
                      value={currentEncounter.weather ?? 'none'}
                      onChange={e => onUpdateEncounter(currentEncounterId, { weather: e.target.value as Encounter['weather'] })}
                      className="max-w-24 bg-transparent text-xs font-bold text-on-surface outline-none"
                    >
                      <option value="none">None</option>
                      <option value="snow">Snow</option>
                      <option value="rain">Rain</option>
                      <option value="storm">Storm</option>
                      <option value="ash">Ash</option>
                      <option value="fog">Fog</option>
                      <option value="motes">Motes</option>
                      <option value="leaves">Leaves</option>
                      <option value="sand">Sand</option>
                    </select>
                  </label>);
                    const pvSettings = currentEncounter?.playerViewSettings ?? DEFAULT_PLAYER_VIEW_SETTINGS;
    const setPv = (next: Partial<typeof pvSettings>) => {
      if (currentEncounterId && onUpdateEncounter) onUpdateEncounter(currentEncounterId, { playerViewSettings: { ...pvSettings, ...next } });
    };
    const PRESET_HELP: Record<PlayerViewPreset, string> = {
      tactical: 'Everything except exact monster HP, which shows in bands.',
      cinematic: 'Names only: no order, no numbers. Defeated creatures leave the screen.',
      mystery: 'Monsters stay nameless and unreadable; the party is fully shown.',
      boss: 'Boss HP in bands; other monsters show no HP or AC.',
    };
    const sameDisclosure = (x: typeof pvSettings.party, y: typeof pvSettings.party) =>
      x.showName === y.showName && x.showAc === y.showAc && x.showConditions === y.showConditions && x.hpMode === y.hpMode;
    const activePreset = (['tactical', 'cinematic', 'mystery', 'boss'] as PlayerViewPreset[]).find(preset => {
      const p = applyPreset(preset);
      return sameDisclosure(p.party, pvSettings.party) && sameDisclosure(p.monsters, pvSettings.monsters) && sameDisclosure(p.bosses, pvSettings.bosses)
        && p.showInitiativeOrder === pvSettings.showInitiativeOrder && p.showRoundTurnBanner === pvSettings.showRoundTurnBanner && p.defeatedCombatants === pvSettings.defeatedCombatants;
    });
    const pvSwitch = (label: string, checked: boolean, onChange: (value: boolean) => void) => (
      <label className="flex min-h-11 cursor-pointer items-center gap-2 rounded-lg px-1 text-sm text-on-surface hover:bg-surface-container">
        <input type="checkbox" checked={checked} onChange={e => onChange(e.target.checked)} className="size-4 accent-[var(--color-primary)]" />
        {label}
      </label>
    );
    const pvSelect = 'min-h-11 w-full rounded-lg border border-outline-variant bg-surface-container px-2 text-sm text-on-surface';
    const playerViewBody = currentEncounterId && onUpdateEncounter && (
      <div className="space-y-3">
        <fieldset className="space-y-1.5">
          <legend className="mb-1 text-xs font-bold text-on-surface-variant">Preset</legend>
          <div className="grid grid-cols-2 gap-1.5">
            {(['tactical', 'cinematic', 'mystery', 'boss'] as PlayerViewPreset[]).map(preset => (
              <button
                key={preset}
                type="button"
                aria-pressed={activePreset === preset}
                onClick={() => onUpdateEncounter(currentEncounterId, { playerViewSettings: applyPreset(preset, pvSettings.spotlight) })}
                className={cn('min-h-11 rounded-lg border px-2 text-sm font-semibold capitalize transition-colors',
                  activePreset === preset ? 'border-primary/60 bg-primary/15 text-primary' : 'border-outline-variant text-on-surface hover:bg-surface-container')}
              >
                {preset}
              </button>
            ))}
          </div>
          <p className="text-xs leading-relaxed text-on-surface-variant">{activePreset ? PRESET_HELP[activePreset] : 'Custom: set what each group shows below.'}</p>
        </fieldset>
        {(['party', 'monsters', 'bosses'] as const).map(role => {
          const disclosure = pvSettings[role];
          const setRole = (next: Partial<typeof disclosure>) => setPv({ [role]: { ...disclosure, ...next } });
          return (
            <fieldset key={role} className="space-y-1 border-t border-outline-variant/60 pt-2">
              <legend className="pt-2 text-xs font-bold capitalize text-on-surface">{role === 'bosses' ? 'Bosses (legendary)' : role}</legend>
              <div className="grid grid-cols-3 gap-1">
                {pvSwitch('Name', disclosure.showName, v => setRole({ showName: v }))}
                {pvSwitch('AC', disclosure.showAc, v => setRole({ showAc: v }))}
                {pvSwitch('Conditions', disclosure.showConditions, v => setRole({ showConditions: v }))}
              </div>
              <select aria-label={`${role} HP`} value={disclosure.hpMode} onChange={e => setRole({ hpMode: e.target.value as typeof disclosure.hpMode })} className={pvSelect}>
                <option value="hidden">HP hidden</option>
                <option value="banded">HP as a band (healthy, bloodied…)</option>
                <option value="exact">Exact HP</option>
              </select>
            </fieldset>
          );
        })}
        <fieldset className="space-y-1 border-t border-outline-variant/60 pt-2">
          <legend className="pt-2 text-xs font-bold text-on-surface">Screen</legend>
          <div className="grid grid-cols-2 gap-1">
            {pvSwitch('Initiative order', pvSettings.showInitiativeOrder, v => setPv({ showInitiativeOrder: v }))}
            {pvSwitch('Round banner', pvSettings.showRoundTurnBanner, v => setPv({ showRoundTurnBanner: v }))}
          </div>
          <select aria-label="Defeated creatures" value={pvSettings.defeatedCombatants} onChange={e => setPv({ defeatedCombatants: e.target.value as 'dim' | 'hide' })} className={pvSelect}>
            <option value="dim">Dim defeated creatures</option>
            <option value="hide">Hide defeated creatures</option>
          </select>
          <label className="block space-y-1 pt-1">
            <span className="text-xs font-bold text-on-surface-variant">Spotlight</span>
            <select
              value={pvSettings.spotlight?.combatantId ?? ''}
              onChange={e => setPv({ spotlight: e.target.value ? { combatantId: e.target.value } : undefined })}
              className={pvSelect}
            >
              <option value="">Nobody</option>
              {combatants.filter(c => !c.hidden).map(c => <option key={c.id} value={c.id}>{displayNames?.get(c.id) ?? c.name}</option>)}
            </select>
          </label>
        </fieldset>
        <button
          type="button"
          onClick={() => navigator.clipboard?.writeText(`${window.location.origin}/player/${currentEncounterId}`)}
          className="flex min-h-11 w-full items-center gap-2 rounded-lg border border-outline-variant px-3 text-left text-sm text-on-surface hover:bg-surface-container"
        >
          <ExternalLink className="size-4 shrink-0 text-on-surface-variant" aria-hidden="true" />
          Copy player view link
        </button>
      </div>
    );
    const playerViewControl = (inline: boolean) => playerViewBody && (
      <details className={cn(inline ? 'w-full rounded-xl border border-outline-variant' : 'relative')}>
        <summary className={cn('flex min-h-11 cursor-pointer list-none items-center gap-2 rounded-xl px-3 text-sm font-semibold text-on-surface-variant hover:text-on-surface [&::-webkit-details-marker]:hidden', !inline && 'border border-outline-variant')}>
          <Monitor className="size-4" aria-hidden="true" />
          What players see
          {activePreset && <span className="ml-auto text-xs font-normal capitalize text-on-surface-variant">{activePreset}</span>}
        </summary>
        <div className={cn(inline ? 'px-3 pb-3' : 'absolute right-0 z-30 mt-1 max-h-[70dvh] w-80 overflow-y-auto rounded-xl border border-outline-variant bg-surface-container-highest p-3 shadow-2xl')}>
          {playerViewBody}
        </div>
      </details>
    );
                    const showNumberControl = (
                      <label className="flex min-h-11 cursor-pointer select-none items-center gap-2 text-sm font-semibold text-on-surface-variant hover:text-on-surface">
                        <input type="checkbox" checked={showOrderInName} onChange={e => toggleOrderInName(e.target.checked)} className="size-4 accent-[var(--color-primary)]" />
                        Show turn number in names
                      </label>
                    );
                    const rowButtonControls = (
                      <fieldset className="space-y-0.5">
                        <legend className="text-[10px] font-bold uppercase tracking-[0.1em] text-on-surface-variant">Buttons on each row</legend>
                        {([
                          { id: 'conditions', title: 'Conditions' },
                          { id: 'damage', title: 'Damage' },
                          { id: 'heal', title: 'Heal' },
                        ] as { id: InlineAction; title: string }[]).map(({ id, title }) => (
                          <label key={id} className="flex min-h-11 cursor-pointer items-center gap-2 text-sm text-on-surface">
                            <input type="checkbox" checked={visibleInlineActions.has(id)} onChange={() => toggleInlineAction(id)} className="size-4 accent-[var(--color-primary)]" />
                            {title}
                          </label>
                        ))}
                      </fieldset>
                    );
                    return (
                      <>
                        {!isEncounterActive && <>{hueControl}{currentEncounterId && onUpdateEncounter && currentEncounter && <details className="relative">
                    <summary className="cursor-pointer rounded-lg border border-outline/25 px-3 py-2 text-xs font-bold text-on-surface-variant hover:text-on-surface">Scene start</summary>
                    <div className="absolute right-0 z-30 mt-1 w-60 space-y-2 rounded-xl border border-outline/20 bg-surface-container-highest p-3 shadow-xl">
                      <p className="text-[10px] font-black uppercase text-on-surface-variant tracking-wider">Auto-apply on combat start</p>
                      {([
                        ['applyBackground', 'Background image', !!currentEncounter.backgroundImage],
                        ['applyMusic', 'Music URL', !!currentEncounter.musicUrl],
                        ['applyHuePreset', 'Hue preset', !!currentEncounter.huePreset],
                        ['applyPlayerView', 'Player view settings', !!currentEncounter.playerViewSettings],
                        ['applyWeather', 'Weather', !!currentEncounter.weather && currentEncounter.weather !== 'none'],
                      ] as [keyof SceneStartConfig, string, boolean][]).map(([key, label, hasValue]) => {
                        const config = normalizeSceneStartConfig(currentEncounter.sceneStart);
                        return (
                          <label key={key} className={cn('flex items-center gap-2 text-xs cursor-pointer', !hasValue && 'opacity-40 cursor-not-allowed')}>
                            <input
                              type="checkbox"
                              disabled={!hasValue}
                              checked={config[key]}
                              onChange={e => {
                                const next: SceneStartConfig = { ...normalizeSceneStartConfig(currentEncounter.sceneStart), [key]: e.target.checked };
                                onUpdateEncounter(currentEncounterId!, { sceneStart: next });
                              }}
                            />
                            <span className={hasValue ? 'text-on-surface' : 'text-on-surface-variant'}>{label}</span>
                            {!hasValue && <span className="text-[10px] text-on-surface-variant ml-auto">not set</span>}
                          </label>
                        );
                      })}
                    </div>
                  </details>}{weatherControl}{playerViewControl(false)}</>}
                        <div className="sm:hidden">{isEncounterActive && (handleUndo || handleRedo) && (
                    <div className="flex items-center gap-1">
                      <button
                        onClick={handleUndo}
                        disabled={!canUndo}
                        title="Undo last HP change"
                        className="grid min-h-11 min-w-11 place-items-center rounded-lg border border-outline/20 text-on-surface-variant disabled:opacity-25 hover:text-on-surface hover:border-outline/40 transition-colors disabled:cursor-not-allowed"
                      >
                        <Undo2 className="w-3.5 h-3.5" />
                      </button>
                      <button
                        onClick={handleRedo}
                        disabled={!canRedo}
                        title="Redo"
                        className="grid min-h-11 min-w-11 place-items-center rounded-lg border border-outline/20 text-on-surface-variant disabled:opacity-25 hover:text-on-surface hover:border-outline/40 transition-colors disabled:cursor-not-allowed"
                      >
                        <Redo2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  )}</div>
                        <button
                    onClick={() => {
                      const next = !multiSelectMode;
                      setMultiSelectMode(next);
                      if (!next) setSelectedCombatantIds(new Set());
                    }}
                    aria-pressed={multiSelectMode}
                    className={`flex min-h-11 items-center gap-1.5 rounded-xl border px-3 text-sm font-semibold transition-colors ${
                      multiSelectMode
                        ? 'bg-primary/15 border-primary/50 text-primary'
                        : 'border-outline-variant text-on-surface-variant hover:text-on-surface'
                    }`}
                  >
                    {multiSelectMode ? 'Cancel selection' : 'Select several'}
                  </button>
                  {multiSelectMode && handleDeleteCombatant && <button
                    disabled={!combatants.some(c => selectedCombatantIds.has(c.id))}
                    onClick={() => {
                      const ids = combatants.filter(c => selectedCombatantIds.has(c.id)).map(c => c.id);
                      if (!confirm(`Remove ${ids.length} selected participants from this encounter? Library entries will be kept.`)) return;
                      handleDeleteCombatant(ids);
                      clearMultiSelect();
                    }}
                    className="flex items-center gap-1.5 rounded-lg border border-red-400/30 px-3 py-2 text-xs font-bold text-red-400 hover:bg-red-400/10 disabled:opacity-40"
                  ><Trash2 className="h-4 w-4" /> Remove selected ({combatants.filter(c => selectedCombatantIds.has(c.id)).length})</button>}
                        <details className="relative" data-table-menu>
                          <summary className="flex min-h-11 cursor-pointer list-none items-center gap-1.5 rounded-xl border border-outline-variant px-3 text-sm font-semibold text-on-surface-variant hover:text-on-surface [&::-webkit-details-marker]:hidden">
                            <SlidersHorizontal className="size-4" aria-hidden="true" />
                            {isEncounterActive ? 'Room & layout' : 'Layout'}
                          </summary>
                          <div className="absolute right-0 z-40 mt-1 max-h-[75dvh] w-96 max-w-[calc(100vw-2rem)] space-y-4 overflow-y-auto rounded-xl border border-outline-variant bg-surface-container-highest p-3 shadow-2xl">
                            {isEncounterActive && (
                              <section aria-label="Room" className="space-y-2">
                                <h3 className="text-sm font-bold text-on-surface">Room</h3>
                                <p className="text-xs text-on-surface-variant">Lights, weather and the TV.</p>
                                <div className="flex flex-wrap items-center gap-2">{hueControl}{weatherControl}</div>
                                {playerViewControl(true)}
                              </section>
                            )}
                            <section aria-label="Layout" className={cn('space-y-1', isEncounterActive && 'border-t border-outline-variant/60 pt-3')}>
                              <h3 className="text-sm font-bold text-on-surface">Layout</h3>
                              <p className="text-xs text-on-surface-variant">How this tablet shows the roster.</p>
                              {showNumberControl}
                              {rowButtonControls}
                            </section>
                          </div>
                        </details>
                      </>
                    );
                  })();

  return (
    <>
    <AnimatePresence mode="wait">
      {isPlayerView ? (
        <PlayerView
          combatants={combatants.filter(c => !c.hidden)}
          isEncounterActive={isEncounterActive}
          currentRound={currentRound}
          backgroundImage={activeBackground}
          backgroundOpacity={activeBackgroundOpacity}
          panelOpacity={activePanelOpacity}
          animationLevel={activeAnimationLevel}
          displayNames={displayNames}
          showOrderInName={showOrderInName}
          pendingConChecks={pendingConChecks}
        />

      ) : (
        <motion.div
          key="dm-view"
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -20 }}
          className="space-y-4"
        >
          {optionalFeatures.dmNotes && activeTab === 'encounters' && currentEncounterId && encounterNotes && onUpdateNotes && (
            <DmStickyNote
              encounterId={currentEncounterId}
              value={encounterNotes.general}
              onChange={value => onUpdateNotes({ ...encounterNotes, general: value })}
              combatActive={isEncounterActive}
            />
          )}
          {activeTab === 'encounters' && !currentEncounterId && (
            <EncounterVault
              encounters={savedEncounters}
              players={players}
              campaigns={campaigns}
              onCampaignAssignment={onCampaignAssignment}
              onLoadEncounter={handleLoadEncounter}
              loadingEncounterId={loadingEncounterId}
              onNewEncounter={() => {
                handleNewEncounter();
                setIsEncounterCreatorOpen(true);
              }}
              onUpdateEncounter={onUpdateEncounter}
              onDeleteEncounters={onDeleteEncounters}
              sounds={sounds}
              filter={encounterSubtab}
            />
          )}

          {activeTab === 'encounters' && currentEncounterId && (
            <>
            <div className="space-y-3">
              <div className={cn('flex items-center justify-between gap-2 flex-wrap', isEncounterActive ? 'mb-0' : 'mb-3 sm:gap-4')}>
                <div className="flex min-w-0 items-center gap-3">
                  {isEncounterActive && showWaves && (
                    <details className="relative" data-waves-menu>
                      <summary className="flex min-h-11 cursor-pointer list-none items-center gap-2 rounded-xl border border-outline-variant px-3 text-sm font-semibold text-on-surface-variant hover:text-on-surface [&::-webkit-details-marker]:hidden">
                        <EyeOff className="size-4" aria-hidden="true" />
                        Waves{hiddenMonsterCount > 0 && <span className="text-on-surface"> · {hiddenMonsterCount} hidden</span>}
                      </summary>
                      <div className="absolute left-0 z-40 mt-1 w-[26rem] max-w-[calc(100vw-2rem)] space-y-2 rounded-xl border border-outline-variant bg-surface-container-highest p-3 shadow-2xl">
                        <p className="text-xs text-on-surface-variant">Hidden monsters stay off the TV until you reveal their wave.</p>
                        <div className="flex flex-col gap-2">{wavesList}</div>
                      </div>
                    </details>
                  )}
                  {!isEncounterActive && (
                    <button
                      onClick={() => { setActiveTab('encounters'); handleNewEncounter(); }}
                      title="New Encounter"
                      aria-label="New encounter"
                      className="grid min-h-11 min-w-11 place-items-center bg-surface-container-high hover:bg-surface-container-highest text-on-surface rounded-xl transition-colors"
                    >
                      <Plus className="w-5 h-5" />
                    </button>
                  )}
                  {!isEncounterActive && <>
                  <button
                    onClick={() => setActiveTab('encounters')}
                    title="Back to Encounters"
                    aria-label="Back to encounters"
                    className="grid min-h-11 min-w-11 place-items-center bg-surface-container-high hover:bg-surface-container-highest text-on-surface rounded-xl transition-colors"
                  >
                    <ArrowLeft className="w-5 h-5" />
                  </button>
                  <h2 className={cn('font-headline font-bold text-on-surface', isEncounterActive ? 'text-xl' : 'text-xl sm:text-3xl')}>{encounterName}</h2>
                  <button
                    onClick={() => window.open(`${window.location.origin}/player/${currentEncounterId}`, '_blank', 'noopener')}
                    aria-label="Open player view"
                    title="Open player view"
                    className="grid min-h-11 min-w-11 place-items-center bg-surface-container-high hover:bg-surface-container-highest text-on-surface rounded-xl transition-colors"
                  >
                    <ExternalLink className="w-5 h-5" />
                  </button>
                  <p className="text-on-surface-variant text-sm">Round {currentRound}</p>
                  </>}
                </div>
                <div className="flex gap-2 flex-wrap items-center justify-end">
                  {isEncounterActive && toolbarContent}
                  {!isEncounterActive && (
                    <button type="button" onClick={() => setIsEncounterCreatorOpen(true)}
                      className="flex min-h-11 items-center gap-2 rounded-lg border border-outline-variant px-3 text-sm font-semibold text-on-surface hover:bg-surface-container-high">
                      <Edit2 className="size-4" aria-hidden="true" />
                      Edit encounter
                    </button>
                  )}
                  {!isEncounterActive && (
                    <button
                      onClick={() => setIsInitiativeModalOpen(true)}
                      className="flex min-h-11 items-center gap-1.5 rounded-xl bg-primary px-4 text-sm font-bold text-on-primary transition-colors hover:bg-primary-container"
                    >
                      <Play className="w-4 h-4" />
                      Start
                    </button>
                  )}

                  {/* Overflow menu — secondary actions */}
                  <div className="relative" ref={toolbarOverflowRef}>
                    <button
                      onClick={() => setShowToolbarOverflow(v => !v)}
                      title="More actions"
                      aria-label="More encounter actions"
                      className={`grid min-h-11 min-w-11 place-items-center rounded-xl font-bold text-sm transition-colors ${
                        showToolbarOverflow
                          ? 'bg-surface-container-highest text-on-surface'
                          : 'bg-surface-container-high hover:bg-surface-container-highest text-on-surface-variant hover:text-on-surface'
                      }`}
                    >
                      <MoreHorizontal className="w-4 h-4" />
                    </button>
                    {showToolbarOverflow && (() => {
                      const item = 'flex w-full min-h-11 items-center gap-3 px-4 text-left text-sm text-on-surface transition-colors hover:bg-surface-container';
                      const icon = 'size-4 shrink-0 text-on-surface-variant';
                      const hurt = combatants.filter(c => c.hp.current < c.hp.max).length;
                      const conditioned = combatants.filter(c => c.conditions.length > 0 || c.concentratingOn).length;
                      const close = () => setShowToolbarOverflow(false);
                      return (
                      <div className="absolute right-0 top-full z-50 mt-1.5 min-w-60 overflow-hidden rounded-xl border border-outline-variant bg-surface-container-highest py-1 shadow-2xl">
                        <ConfirmButton
                          disabled={hurt === 0}
                          onConfirm={() => { handleHealAll(); close(); }}
                          confirmLabel={<><Heart className="size-4 shrink-0 text-emerald-400" aria-hidden="true" />Heal {hurt} to full? Tap again</>}
                          armedClassName="bg-surface-container"
                          className={cn(item, 'disabled:opacity-40')}
                        >
                          <Heart className={icon} aria-hidden="true" />
                          Heal all to full
                        </ConfirmButton>
                        {onRest && (
                          <>
                            <button onClick={async () => { await onRest('short'); close(); }} className={item}>
                              <Coffee className={icon} aria-hidden="true" />
                              Short rest
                            </button>
                            <button onClick={async () => { await onRest('long'); close(); }} className={item}>
                              <Coffee className={icon} aria-hidden="true" />
                              Long rest
                            </button>
                          </>
                        )}
                        <ConfirmButton
                          disabled={conditioned === 0}
                          onConfirm={() => { handleClearAllConditions(); close(); }}
                          confirmLabel={<><Tag className="size-4 shrink-0 text-red-300" aria-hidden="true" />Clear conditions on {conditioned}? Tap again</>}
                          armedClassName="bg-surface-container"
                          className={cn(item, 'disabled:opacity-40')}
                        >
                          <Tag className={icon} aria-hidden="true" />
                          Clear all conditions
                        </ConfirmButton>
                        <div className="my-1 h-px bg-outline-variant/40" />
                        {isEncounterActive && (
                          <button onClick={() => { setIsInitiativeModalOpen(true); close(); }} className={item}>
                            <Users className={icon} aria-hidden="true" />
                            Re-roll initiative…
                          </button>
                        )}
                        <button onClick={() => { setIsSaveEncounterModalOpen(true); close(); }} className={item}>
                          <Save className={icon} aria-hidden="true" />
                          Save encounter
                        </button>
                        <div className="my-1 h-px bg-outline-variant/40" />
                        {!isEncounterActive && onDeleteEncounters && (
                          <button type="button" className={cn(item, 'text-error')}
                            onClick={() => { close(); void onDeleteEncounters([currentEncounterId]); }}>
                            <Trash2 className={icon} aria-hidden="true" />
                            Delete encounter
                          </button>
                        )}
                        {optionalFeatures.playerViewTools && (
                          <button onClick={() => { window.open(`${window.location.origin}/player/${currentEncounterId}`, '_blank', 'noopener'); close(); }} className={item}>
                            <Monitor className={icon} aria-hidden="true" />
                            Open player view
                          </button>
                        )}
                        {optionalFeatures.soundpad && (
                          <button onClick={() => { setIsSoundpadOpen(true); close(); }} className={item}>
                            <Music className={icon} aria-hidden="true" />
                            Soundpad
                          </button>
                        )}
                        {optionalFeatures.combatLog && optionalFeatures.playerViewTools && (
                          <button role="menuitemcheckbox" aria-checked={showLogToPlayers} onClick={() => { onToggleLogToPlayers(); close(); }} className={item}>
                            <span className={cn('grid size-4 shrink-0 place-items-center rounded border-2 transition-colors', showLogToPlayers ? 'border-primary bg-primary text-on-primary' : 'border-outline')}>
                              {showLogToPlayers && <Check className="size-3" strokeWidth={3} aria-hidden="true" />}
                            </span>
                            Show combat log to players
                          </button>
                        )}
                      </div>
                      );
                    })()}
                  </div>

                  {isEncounterActive && (
                    <button
                      onClick={() => setIsEndConfirmOpen(true)}
                      className="flex min-h-11 items-center gap-1.5 rounded-xl border border-red-400/40 px-3 text-sm font-semibold text-red-300 transition-colors hover:bg-red-400/10"
                    >
                      <Square className="size-3.5 fill-current" aria-hidden="true" />
                      End combat
                    </button>
                  )}
                </div>
              </div>

              {!isEncounterActive && showWaves && (
                <div className="flex flex-wrap items-center gap-x-4 gap-y-2 rounded-xl border border-outline-variant bg-surface-container-low px-3 py-2">
                  <span className="text-xs font-bold text-on-surface-variant">Waves</span>
                  {wavesList}
                </div>
              )}

              {dmNotes && (
                <div className="mb-4 rounded-2xl border border-amber-500/20 bg-amber-500/5 overflow-hidden">
                  <button
                    className="w-full flex items-center justify-between px-4 py-2.5 text-left hover:bg-amber-500/10 transition-colors"
                    onClick={() => {
                      const next = !dmNotesOpen;
                      setDmNotesOpen(next);
                      if (!next && currentEncounterId) {
                        localStorage.setItem(`dm-notes-dismissed-${currentEncounterId}`, '1');
                      }
                    }}
                  >
                    <span className="text-[10px] font-black uppercase tracking-widest text-amber-400/80">DM Notes</span>
                    {dmNotesOpen ? <ChevronUp className="size-4 text-on-surface-variant" aria-hidden="true" /> : <ChevronDown className="size-4 text-on-surface-variant" aria-hidden="true" />}
                  </button>
                  {dmNotesOpen && (
                    <div className="px-4 pb-3">
                      <p className="text-xs text-amber-200/60 italic leading-relaxed">{dmNotes}</p>
                    </div>
                  )}
                </div>
              )}

              {isEncounterActive && (() => {
                const active = combatLayout.allSorted[currentTurnIndex];
                if (!active) return null;
                const ledgerItems = deriveTurnLedger({
                  combatants: combatLayout.allSorted,
                  currentTurnIndex,
                  currentRound,
                  lairActionsEnabled: currentEncounter?.lairActionsEnabled,
                  waves: currentEncounter?.waves,
                });
                return (
                  <TurnCommandCenter
                    currentRound={currentRound}
                    activeCombatant={active}
                    nextCombatant={[...combatLayout.allSorted.slice(currentTurnIndex + 1), ...combatLayout.allSorted.slice(0, currentTurnIndex)]
                      .find(combatant => combatant.type === 'player' || combatant.hp.current > 0)}
                    displayNames={displayNames}
                    onUseAction={onUseSpellFromLibrary}
                    onOpenSpells={onOpenCombatantActions ? () => onOpenCombatantActions(active.id, 'spells') : undefined}
                    onOpenHpPad={(mode) => {
                      setQuickActionMode(mode);
                      setQuickActionCombatantId(mode === 'heal' ? active.id : (selectedCombatantId && selectedCombatantId !== active.id ? selectedCombatantId : null));
                      setIsQuickActionModalOpen(true);
                    }}
                    onUpdateCombatant={handleUpdateCombatant}
                    addLogEntry={addLogEntry}
                    sortedCombatants={combatLayout.allSorted}
                    currentTurnIndex={currentTurnIndex}
                    lairActionsEnabled={currentEncounter?.lairActionsEnabled}
                    ledgerItems={ledgerItems}
                  />
                );
              })()}

              <div className="space-y-2">
                {!isEncounterActive && <div className="flex items-center justify-end gap-2 sm:gap-4 flex-wrap">
                  {!isEncounterActive && <ParticipantControls key={`participants-${currentEncounterId ?? 'unsaved'}`} players={players} combatants={combatants} onAddPlayer={handleAddPlayerToEncounter} onAddMonsters={() => setIsAddMonsterOpen(true)} />}
                  {!isEncounterActive && toolbarContent}
                </div>}
                {(() => {
                  const roundNote = encounterNotes?.rounds.find(r => r.round === currentRound);
                  const note = roundNote?.text ?? '';
                  if (!isEncounterActive || (!note.trim() && !roundNote?.readout?.trim())) return null;
                  const activeCombatantId = combatLayout.allSorted[currentTurnIndex]?.id;
                  const tokens = onUseSpellFromLibrary
                    ? tokenizeNote(note, combatants, activeCombatantId)
                    : [{ type: 'text' as const, text: note }];
                  return (
                    <section className="mx-2 mb-2 overflow-hidden rounded-lg border border-amber-400/30 bg-amber-500/5">
                      <button
                        type="button"
                        aria-expanded={roundCueOpen}
                        onClick={() => setRoundCueOpen(open => !open)}
                        className="flex min-h-11 w-full items-center justify-between px-3 text-left text-xs font-bold text-amber-200 hover:bg-amber-500/10"
                      >
                        <span>Round {currentRound} cues</span>
                        <span>{roundCueOpen ? 'Hide' : 'Show'}</span>
                      </button>
                      {roundCueOpen && <div className="space-y-2 border-t border-amber-400/20 p-2">
                    {roundNote?.readout?.trim() && (
                      <div className="px-3 py-2 rounded-lg bg-sky-500/5 border border-sky-400/30 flex items-start gap-2">
                        <span className="text-sky-300 text-xs font-bold shrink-0">R{currentRound} · Readout</span>
                        <p className="flex-1 text-xs text-on-surface leading-relaxed whitespace-pre-wrap">{roundNote.readout}</p>
                        <button onClick={() => onSwitchSidebarToNotes?.()} className="-my-2 min-h-11 shrink-0 rounded-lg px-2 text-xs font-semibold text-sky-300 hover:text-on-surface">Edit</button>
                      </div>
                    )}
                    {note.trim() && (
                    <div className="px-3 py-2 rounded-lg bg-amber-500/5 border border-amber-400/30 text-sm text-on-surface shrink-0 flex items-start gap-2">
                      <span className="text-amber-300 text-xs font-bold shrink-0 mt-0.5">R{currentRound} · NPC actions</span>
                      <span className="flex-1 text-xs leading-relaxed">
                        {tokens.map((tok, i) =>
                          tok.type === 'text' ? (
                            <span key={i} className="whitespace-pre-wrap">{tok.text}</span>
                          ) : (
                            <button
                              key={i}
                              onClick={() => onUseSpellFromLibrary!(tok.actor, tok.action)}
                              className="inline-flex items-center gap-0.5 px-1 py-0.5 rounded bg-primary/15 border border-primary/25 text-primary font-bold hover:bg-primary/25 transition-colors leading-none align-baseline mx-0.5"
                              title={`${tok.actor.name}: ${tok.action.name}`}
                            >
                              {tok.text}
                            </button>
                          )
                        )}
                      </span>
                      <button
                        onClick={() => onSwitchSidebarToNotes?.()}
                        className="-my-2 min-h-11 shrink-0 rounded-lg px-2 text-xs font-semibold text-on-surface-variant transition-colors hover:text-on-surface"
                      >
                        Edit
                      </button>
                    </div>
                    )}
                      </div>}
                    </section>
                  );
                })()}
                {(() => {
                  const { mainSorted, companionMap, allSorted, mainIds } = combatLayout;
                  return (
                    <Reorder.Group
                      axis="y"
                      values={mainIds}
                      onReorder={handleReorderCombatants}
                      className="@container/roster min-w-0 space-y-2"
                      as="div"
                    >
                      {mainSorted.map((combatant, index) => {
                        const companions = companionMap.get(combatant.id) ?? [];
                        const ownerIdx = allSorted.findIndex(c => c.id === combatant.id);
                        const anyActive = isEncounterActive && (
                          ownerIdx === currentTurnIndex ||
                          companions.some(cp => allSorted.findIndex(c => c.id === cp.id) === currentTurnIndex)
                        );
                        const isActive = isEncounterActive && ownerIdx === currentTurnIndex;
                        return (
                          <DraggableCombatantRow
                            key={combatant.id}
                            id={combatant.id}
                          >
                            {(dragControls) => (
                              <CombatantRow
                                combatant={combatant}
                                isActive={isActive}
                                queueIndex={index + 1}
                                onEdit={() => { setEditingCombatantId(combatant.id); setIsEditModalOpen(true); }}
                                onStatus={() => { setEditingCombatantId(combatant.id); setIsStatusModalOpen(true); }}
                                onQuickAction={(mode) => { setQuickActionMode(mode ?? 'damage'); setQuickActionCombatantId(combatant.id); setIsQuickActionModalOpen(true); }}
                                onUpdate={handleUpdateCombatant}
                                onMoveUp={() => handleMoveCombatant(combatant.id, 'up')}
                                onMoveDown={() => handleMoveCombatant(combatant.id, 'down')}
                                onSelect={() => setSelectedCombatantId(combatant.id)}
                                onOpenDetails={() => (onOpenCombatantDetails ?? setSelectedCombatantId)(combatant.id)}
                                onOpenActions={onOpenCombatantActions ? (tab) => onOpenCombatantActions(combatant.id, tab) : undefined}
                                isPanelSelected={selectedCombatantId === combatant.id}
                                displayName={displayNames.get(combatant.id)}
                                showOrderInName={showOrderInName}
                                visibleInlineActions={visibleInlineActions}
                                addLogEntry={addLogEntry}
                                pendingConCheckDc={pendingConChecks?.[combatant.id]}
                                onConCheckDismiss={() => clearConCheck?.(combatant.id)}
                                onConCheckFail={() => {
                                  if (combatant.concentrationTargets) {
                                    for (const [targetId, appliedConditions] of Object.entries(combatant.concentrationTargets)) {
                                      const target = combatants.find(c => c.id === targetId);
                                      if (target && appliedConditions.length > 0) {
                                        handleUpdateCombatant({ ...target, conditions: target.conditions.filter(c => !appliedConditions.includes(c)) });
                                      }
                                    }
                                  }
                                  handleUpdateCombatant({ ...combatant, concentratingOn: undefined, concentrationTargets: undefined, conditions: combatant.conditions.filter(c => c !== 'concentrating') });
                                  clearConCheck?.(combatant.id);
                                }}
                                companions={companionMap.get(combatant.id)}
                                monsters={monsters}
                                onRevertPolymorph={handleRevertPolymorph}
                                onAddCompanion={handleAddCompanion && combatant.type === 'player' ? (t) => handleAddCompanion(combatant.id, t) : undefined}
                                onCompanionHp={(companionId) => { setQuickActionMode('damage'); setQuickActionCombatantId(companionId); setIsQuickActionModalOpen(true); }}
                                onRemoveCompanion={handleDeleteCombatant}
                                onRemove={handleDeleteCombatant ? () => handleDeleteCombatant(combatant.id) : undefined}
                                onEditLibrary={combatant.type === 'monster' ? () => {
                                  const tpl = monsters.find(m => m.name.toLowerCase() === combatant.name.toLowerCase());
                                  if (tpl) setEncounterEditMonster(tpl);
                                } : undefined}
                                groupActive={anyActive}
                                multiSelectMode={multiSelectMode}
                                isSelected={selectedCombatantIds.has(combatant.id)}
                                onToggleSelect={() => toggleCombatantSelect(combatant.id)}
                                dragControls={dragControls}
                                turnStartedAt={isActive ? turnStartedAt : undefined}
                              />
                            )}
                          </DraggableCombatantRow>
                        );
                      })}
                    </Reorder.Group>
                  );
                })()}
              </div>
              {optionalFeatures.combatLog && showLog && combatLog && (
                <div className="mt-4 p-4 bg-surface-container-low rounded-2xl border border-white/5">
                  <h4 className="text-[10px] uppercase font-bold text-on-surface-variant mb-3 tracking-widest">Combat Log</h4>
                  <CombatLog entries={combatLog} />
                </div>
              )}
            </div>
            {isAddMonsterOpen && (
              <AddMonsterDrawer
                monsters={monsters}
                onAdd={handleAddMonsterToEncounter}
                onClose={() => setIsAddMonsterOpen(false)}
              />
            )}
            <EditMonsterModal
              isOpen={!!encounterEditMonster}
              onClose={() => setEncounterEditMonster(null)}
              monster={encounterEditMonster}
              onSave={(updated) => {
                handleUpdateMonster(updated);
                combatants
                  .filter(c => c.type === 'monster' && c.name.toLowerCase() === updated.name.toLowerCase())
                  .forEach(c => handleUpdateCombatant({
                    ...c,
                    actions: updated.actions ?? [],
                    abilities: updated.abilities ?? [],
                    spells: updated.spells ?? [],
                    stats: { ...updated.stats },
                    ac: updated.ac,
                    speed: updated.speed,
                    subtitle: `${updated.type} · CR ${updated.cr}`,
                  }));
                setEncounterEditMonster(null);
              }}
              spellLibrary={spells}
            />
            <AoEActionBar
              selectedCombatants={combatants.filter(c => selectedCombatantIds.has(c.id))}
              onApply={(updates, isDamage) => { updates.forEach(u => handleUpdateCombatant(u, { isDamage })); clearMultiSelect(); }}
              onApplyKeepSelection={updates => { updates.forEach(u => handleUpdateCombatant(u)); }}
              onClear={clearMultiSelect}
              onPerTarget={() => setIsMultiTargetOpen(true)}
            />
            <MultiTargetDamageModal
              isOpen={isMultiTargetOpen}
              onClose={() => setIsMultiTargetOpen(false)}
              combatants={combatants.filter(c => selectedCombatantIds.has(c.id))}
              onApply={(updates, isDamage) => { updates.forEach(u => handleUpdateCombatant(u, { isDamage })); clearMultiSelect(); setIsMultiTargetOpen(false); }}
            />
            </>
          )}

          {activeTab === 'monsters' && (
            <MonsterLibrary
              monsters={monsters}
              players={players}
              spells={spells}
              classFeatures={classFeatures}
              campaigns={campaigns}
              onCampaignAssignment={onCampaignAssignment}
              destinationName={currentEncounterId || combatants.length ? encounterName : undefined}
              onAddToEncounter={handleAddMonsterToEncounter}
              onAddPlayer={handleAddPlayerToEncounter}
              onEdit={(id) => { setEditingMonsterId(id); setIsMonsterEditModalOpen(true); }}
              onCopy={handleCopyMonster}
              onDelete={handleDeleteMonster}
              onDeleteAll={handleDeleteAllMonsters}
              onRemovePlayer={handleRemovePlayer}
              onUpdatePlayer={onUpdatePlayer}
              isSaving={isSaving}
            />
          )}

          {activeTab === 'dashboard' && (
            <DashboardView
              isEncounterActive={isEncounterActive}
              currentEncounterId={currentEncounterId}
              encounterName={encounterName}
              currentRound={currentRound}
              combatants={combatants}
              savedEncounters={savedEncounters}
              players={players}
              campaigns={campaigns}
              activeCampaignId={activeCampaignId ?? preferredCampaignId}
              sessions={sessions}
              activeSoundCount={soundPlayingIds?.size}
              hasAmbientMusic={Boolean(activeYoutubeUrl)}
              isMusicPaused={isMusicPaused}
              setActiveTab={setActiveTab}
              onNewEncounter={campaignId => {
                if (campaignId && onNewCampaignEncounter) onNewCampaignEncounter(campaignId);
                else {
                  handleNewEncounter(true);
                  setIsEncounterCreatorOpen(true);
                }
              }}
              onChangeCampaign={onChangeDashboardCampaign}
              onResumeEncounter={onResumeDashboardEncounter}
              onLoadSessions={onLoadSessions}
              onOpenSessionBoard={onOpenDashboardSessionBoard}
              onSelectCampaign={onSelectCampaign}
              handleLoadEncounter={handleLoadEncounter}
              onUpdateSession={onUpdateSession}
            />
          )}


          {activeTab === 'spells' && (
            <SpellsScreen
              spells={spells}
              combatants={combatants}
              onUseSpell={onUseSpellFromLibrary}
            />
          )}

          {activeTab === 'abilities' && (
            classFeaturesStatus === 'loading' ? <p role="status">Loading class features…</p>
              : classFeaturesStatus === 'error' ? <p role="alert">Couldn’t load class features. Reload to try again.</p>
              : <AbilitiesScreen features={classFeatures ?? []} />
          )}


          {/* Soundpad floating panel */}
          <DraggableSoundpad
            isOpen={optionalFeatures.soundpad && isSoundpadOpen}
            onClose={() => setIsSoundpadOpen(false)}
            sounds={sounds}
            spells={spells}
            onAddSound={onAddSound}
            onUpdateSound={onUpdateSound}
            onDeleteSound={onDeleteSound}
            onRefreshSounds={onRefreshSounds}
            soundPlayingIds={soundPlayingIds}
            soundLiveSettings={soundLiveSettings}
            getPlaybackInfo={getPlaybackInfo}
            onTogglePlay={onTogglePlay}
            onStopAllSounds={onStopAllSounds}
            onPatchLive={onPatchLive}
            onSetVolume={onSetVolume}
            masterVolume={masterVolume}
            setMasterVolume={setMasterVolume}
            isMuted={isMuted}
            setIsMuted={setIsMuted}
          />

          <div 
            className={
              activeTab === 'soundboard'
                ? "block"
                : "hidden"
            }
          >
            <div className="overflow-y-auto custom-scrollbar">
              <SoundboardScreen
                sounds={sounds ?? []}
                spells={spells}
                onAdd={onAddSound ?? (async () => {})}
                onUpdate={onUpdateSound ?? (async () => {})}
                onDelete={onDeleteSound ?? (async () => {})}
                onRefresh={onRefreshSounds ?? (async () => {})}
                playingIds={soundPlayingIds ?? new Set()}
                encounterSoundIds={encounterSoundIds}
                liveSettings={soundLiveSettings ?? {}}
                getPlaybackInfo={getPlaybackInfo}
                onTogglePlay={onTogglePlay ?? (() => {})}
                onStopAll={onStopAllSounds ?? (() => {})}
                onPatchLive={onPatchLive ?? (() => {})}
                onSetVolume={onSetVolume ?? (() => {})}
                masterVolume={masterVolume}
                isMuted={isMuted}
                onMasterVolumeChange={setMasterVolume}
                onMuteToggle={setIsMuted}
              />
            </div>
          </div>

          {activeTab === 'import' && (
            <ImportScreen
              onImportMonsters={handleImportMonsters}
              onImportSpells={handleImportSpells}
              onImportEncounters={handleImportEncounters}
              onImportScene={onImportScene}
              currentEncounterId={currentEncounterId}
              onCancel={() => setActiveTab('encounters')}
              players={players}
              onImportPlayer={onImportPlayer}
              onCreatePlayer={onCreatePlayer}
              onUpdatePlayer={onUpdatePlayer}
              onRemovePlayer={onRemovePlayer}
              monsters={monsters}
              spells={spells}
              classFeatures={classFeatures ?? []}
              onImportEncountersFromAdventure={handleImportEncounters}
              onImportCampaign={onImportCampaign}
              onImportClassFeatures={onImportClassFeatures}
              existingEncounters={savedEncounters}
            />
          )}

          {activeTab === 'settings' && (
            <div className="@container/settings mx-auto max-w-7xl space-y-8 px-1 py-3 sm:px-4 sm:py-6">
              <header className="border-b border-outline-variant/20 pb-5">
                <h2 className="font-headline text-2xl font-bold tracking-tight text-on-surface">Settings</h2>
              </header>

              <section className="space-y-3" aria-labelledby="table-settings-heading">
                <h3 id="table-settings-heading" className="text-[10px] font-black uppercase tracking-widest text-on-surface-variant">Your table</h3>
                <div className="space-y-3">
                  {onToggleFeature && <FeaturesSettings features={optionalFeatures} onChange={onToggleFeature} />}
                  {currentUser && onLogout && <UsersSettings currentUser={currentUser} onLogout={onLogout} />}
                </div>
              </section>

              <section className="space-y-3" aria-labelledby="connections-heading">
                <h3 id="connections-heading" className="text-[10px] font-black uppercase tracking-widest text-on-surface-variant">Connections</h3>
                <div className="space-y-3">
                  <details className="rounded-2xl border border-amber-400/20 bg-surface-container-low overflow-hidden shadow-[inset_3px_0_0_0_rgba(251,191,36,0.65)]">
                    <summary className="flex cursor-pointer select-none list-none items-center justify-between gap-3 px-5 py-4">
                      <span className="text-sm font-bold text-on-surface">Philips Hue</span>
                      <span className="text-xs text-on-surface-variant">{hueEnabled ? 'Effects enabled' : 'Effects off'}</span>
                    </summary>
                    <div className="border-t border-amber-400/10 p-4">
                      <HueSettingsPanel
                        enabled={hueEnabled ?? false}
                        onToggleEnabled={onToggleHue ?? (() => {})}
                        syncSceneColorEnabled={hueSyncScene ?? false}
                        onToggleSyncScene={onToggleHueSyncScene ?? (() => {})}
                        enabledEffects={hueEnabledEffects ?? {}}
                        onToggleEffect={onToggleHueEffect ?? (() => {})}
                        effectTargets={hueEffectTargets ?? {}}
                        onToggleTarget={onToggleHueTarget ?? (() => {})}
                      />
                    </div>
                  </details>
                  <details id="foundry" open={window.location.hash === '#foundry' || undefined} className="rounded-2xl border border-outline-variant/20 bg-surface-container-low overflow-hidden">
                    <summary className="flex cursor-pointer select-none list-none items-center justify-between gap-3 px-5 py-4">
                      <span className="text-sm font-bold text-on-surface">Foundry VTT</span>
                      <span className="text-xs text-on-surface-variant">Configure or test</span>
                    </summary>
                    <div className="border-t border-outline-variant/10 p-4">
                      <FoundrySettingsPanel />
                      <Link to="/import?source=foundry" className="mt-3 inline-flex min-h-11 items-center rounded-lg border border-outline-variant px-3 text-sm font-semibold">Import from Foundry</Link>
                    </div>
                  </details>
                  <HomeAssistantSettingsPanel enabled={haEnabled ?? false} onToggleEnabled={onToggleHa ?? (() => {})} />
                </div>
              </section>

              <section className="space-y-3" aria-labelledby="system-heading">
                <h3 id="system-heading" className="text-[10px] font-black uppercase tracking-widest text-on-surface-variant">System</h3>
                <div className="grid grid-cols-1 items-start gap-3 @[54rem]/settings:grid-cols-2 [&>*]:min-w-0">
                  <div className="rounded-2xl border border-outline-variant/20 bg-surface-container-low p-4">
                    <SpatialSettingsPanel
                      audioCtx={getAudioCtx ? getAudioCtx() : null}
                      spatialMode={spatialMode ?? 'stereo'}
                      channelCount={spatialChannels}
                      onChannelCountChange={onSpatialChannelsChange ?? (() => {})}
                    />
                  </div>
                  <BackupPanel />
                </div>
                <details className="rounded-2xl border border-outline-variant/20 bg-surface-container-low">
                  <summary className="cursor-pointer px-4 py-3 text-sm font-bold">Maintenance</summary>
                  <MonsterTraitRepair />
                </details>
                {currentUser?.role === 'admin' && <ResetDbPanel />}
              </section>
            </div>
          )}

          {activeTab === 'campaigns' && !activeCampaignId && (
            <CampaignView
              campaigns={campaigns ?? []}
              players={players}
              loading={campaignsLoading}
              preferredCampaignId={preferredCampaignId}
              isEncounterActive={isEncounterActive}
              currentEncounterName={encounterName}
              currentEncounterId={currentEncounterId}
              onSelectCampaign={onSelectCampaign ?? (() => {})}
              onCreateCampaign={onCreateCampaign ?? (async () => {})}
              onUpdateCampaign={onUpdateCampaign ?? (async () => {})}
              onDeleteCampaign={onDeleteCampaign ?? (async () => {})}
            />
          )}

          {activeTab === 'campaigns' && activeCampaignId && !selectedCampaign && (
            campaignsLoading ? <p role="status">Loading campaign…</p> : (
              <div role="status">
                <p>Campaign unavailable.</p>
                <button onClick={onBackToCampaigns} className="text-primary underline">Back to campaigns</button>
              </div>
            )
          )}
          {activeTab === 'campaigns' && selectedCampaign && (
            <SessionView
              key={selectedCampaign.id}
              campaign={selectedCampaign}
              campaigns={campaigns ?? []}
              onCampaignAssignment={onCampaignAssignment}
              onNewCampaignEncounter={onNewCampaignEncounter}
              onCreateCharacter={onCreatePlayer}
              sessions={sessions ?? []}
              players={players}
              allEncounters={savedEncounters}
              isEncounterActive={isEncounterActive}
              currentEncounterId={currentEncounterId}
              onOpenSessionBoard={onOpenDashboardSessionBoard}
              onBack={onBackToCampaigns ?? (() => {})}
              onCreateSession={onCreateSession ?? (async () => {})}
              onDeleteSession={onDeleteSession ?? (async () => {})}
              onDeleteCampaign={onDeleteCampaign}
              onDeleteEncounters={onDeleteEncounters}
              onDeleteCharacter={onRemovePlayer}
              onUpdateSession={onUpdateSession ?? (async () => {})}
              onUpdateCampaign={onUpdateCampaign ?? (async () => {})}
              onAssignEncounter={onAssignEncounter ?? (async () => {})}
              onLoadSessions={onLoadSessions}
              onOpenEncounter={onOpenEncounter ?? (() => {})}
              onUpdateEncounter={onUpdateEncounter ?? (async () => {})}
              sounds={sounds ?? []}
            />
          )}
        </motion.div>
      )}
    </AnimatePresence>

    <AnimatePresence>
      {isEndConfirmOpen && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-4">
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => setIsEndConfirmOpen(false)}
            className="absolute inset-0 bg-black/70 backdrop-blur-sm"
          />
          <motion.div
            initial={{ opacity: 0, scale: 0.95, y: 10 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.95, y: 10 }}
            className="relative w-full max-w-sm bg-surface-container rounded-2xl border border-red-500/20 p-6 shadow-2xl shadow-black/50"
          >
            <div className="flex flex-col items-center text-center gap-3 mb-6">
              <div className="w-12 h-12 rounded-full bg-red-500/10 border border-red-500/20 flex items-center justify-center">
                <AlertTriangle className="w-6 h-6 text-red-400" />
              </div>
              <div>
                <h2 className="text-lg font-headline font-bold text-on-surface">End Combat?</h2>
                <p className="text-sm text-on-surface-variant mt-1">This ends initiative and opens the encounter results. Turn order and round count will reset.</p>
              </div>
            </div>
            <div className="flex gap-3">
              <button
                onClick={() => setIsEndConfirmOpen(false)}
                className="flex-1 py-2.5 rounded-xl border border-outline-variant/30 text-on-surface-variant font-bold text-sm hover:bg-surface-container-high transition-colors"
              >
                Cancel
              </button>
              <button
                onClick={() => { setIsEndConfirmOpen(false); handleEndEncounter(); }}
                className="flex-1 py-2.5 rounded-xl bg-red-600 hover:bg-red-500 text-white font-bold text-sm transition-all active:scale-95 shadow-lg shadow-red-900/30"
              >
                End Combat
              </button>
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>

    </>
  );
};
