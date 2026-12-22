import { createPortal } from 'react-dom';
import React, { useState, useMemo, useEffect, useRef, useCallback } from 'react';
import {
  Search,
  Filter,
  Plus,
  Pencil,
  X,
  Image as ImageIcon,
  Music,
  User,
  CheckCircle2,
  MapPin,
  ChevronLeft,
  BookOpen,
  Swords,
  Settings2,
  Users,
  Zap,
  TrendingUp,
  Shield,
  Layers,
  Check,
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { cn, uuid } from '../lib/utils';
import type { LiveEncounterDraft, LiveEncounterSettings } from '../lib/liveEncounterDraft';
import { sortWithCompanions } from '../lib/combatantUtils';
import { EditMonsterModal } from './EditMonsterModal';
import { ImagePickerModal } from './ImagePickerModal';
import { AnimationLevel, Combatant, Encounter, EncounterBudget, EncounterVariant, MonsterTemplate, Player, Sound, Spell } from '../types';
import { calculateEncounterBudget } from '../lib/encounterBudget';
import { CR_TABLE } from '../constants/crTable';
import { AvatarImg } from './AvatarImg';
import { CR_ORDER, THRESHOLDS, crToXP, monsterMultiplier, parseLevel } from '../lib/encounterScaling';
import { ScaleEncounterModal } from './ScaleEncounterModal';
import { api } from '../api/client';
import { DEFAULT_HUE_SCENES, HueScene, normalizeHueScenes } from '../lib/hueScenes';

interface EncounterCreatorProps {
  isOpen: boolean;
  liveRound?: number;
  activeCombatantId?: string;
  onApplyLive?: (draft: LiveEncounterDraft) => Promise<void>;
  onClose: () => void;
  monsters: MonsterTemplate[];
  onUpdateMonster: (monster: MonsterTemplate) => void;
  spellLibrary: Spell[];
  players: Player[];
  sounds?: Sound[];
  initialCombatants?: Combatant[];
  initialParty?: Player[];
  initialName?: string;
  initialFolder?: string;
  initialBackgroundImage?: string;
  initialYoutubeUrl?: string;
  initialBackgroundOpacity?: number;
  initialPanelOpacity?: number;
  initialAnimationLevel?: AnimationLevel;
  initialSoundIds?: string[];
  initialHuePreset?: string;
  existingFolders?: string[];
  initialBudget?: EncounterBudget | null;
  initialVariants?: EncounterVariant[];
  onLaunch: (combatants: Combatant[], name: string, backgroundImage: string, youtubeUrl: string, folder: string, difficulty?: string, backgroundOpacity?: number, panelOpacity?: number, soundIds?: string[], animationLevel?: AnimationLevel, huePreset?: string, prep?: Pick<Encounter, 'budget' | 'variants'>) => void | Promise<void>;
  onSave: (combatants: Combatant[], name: string, backgroundImage: string, youtubeUrl: string, folder: string, difficulty?: string, backgroundOpacity?: number, panelOpacity?: number, soundIds?: string[], animationLevel?: AnimationLevel, huePreset?: string, prep?: Pick<Encounter, 'budget' | 'variants'>) => void | Promise<void>;
}

function calcDifficulty(monsters: Combatant[], partyPlayers: Player[]): {
  label: string; color: string; adjustedXP: number; partyThresholds: [number,number,number,number]; multiplierUsed: number;
} | null {
  if (monsters.length === 0 || partyPlayers.length === 0) return null;

  const partySize = partyPlayers.length;
  const avgLevel = Math.max(1, Math.round(
    partyPlayers.reduce((s, p) => s + Math.max(p.level ?? 0, parseLevel(p.subtitle)), 0) / partySize
  ));
  const base = THRESHOLDS[Math.min(20, avgLevel)] ?? THRESHOLDS[1];
  const partyThresholds: [number,number,number,number] = base.map(t => t * partySize) as [number,number,number,number];

  const rawXP = monsters.reduce((sum, m) => {
    const match = m.subtitle?.match(/CR\s*([\d/]+)/);
    return sum + crToXP(match?.[1] ?? '0');
  }, 0);
  const multiplierUsed = monsterMultiplier(monsters.length);
  const adjustedXP = Math.round(rawXP * multiplierUsed);

  let label = 'Trivial'; let color = 'text-outline';
  if (adjustedXP >= partyThresholds[3]) { label = 'Deadly'; color = 'text-red-400'; }
  else if (adjustedXP >= partyThresholds[2]) { label = 'Hard'; color = 'text-orange-400'; }
  else if (adjustedXP >= partyThresholds[1]) { label = 'Medium'; color = 'text-yellow-400'; }
  else if (adjustedXP >= partyThresholds[0]) { label = 'Easy'; color = 'text-green-400'; }

  return { label, color, adjustedXP, partyThresholds, multiplierUsed };
}

function parseYoutubeId(url: string): string | null {
  if (!url) return null;
  const watchMatch = url.match(/[?&]v=([^&#]+)/);
  if (watchMatch) return watchMatch[1];
  const shortMatch = url.match(/youtu\.be\/([^?&#]+)/);
  if (shortMatch) return shortMatch[1];
  return null;
}

function toPlayerCombatant(player: Player): Combatant {
  return {
    id: uuid(),
    playerId: player.id,
    name: player.name,
    type: 'player',
    initiative: 0,
    hp: { current: Math.min(player.hp_current ?? player.hp_max, player.hp_max), max: player.hp_max },
    ac: player.ac,
    speed: player.speed,
    subtitle: player.subtitle,
    avatar: player.avatar,
    conditions: [],
    tags: [],
    stats: { ...player.stats },
    actions: player.actions ?? [],
    abilities: player.abilities ?? [],
    spells: player.spells ?? [],
    spellIds: player.spellIds,
    featureIds: player.featureIds,
    spellSlots: player.spellSlots,
    featureUses: player.featureUses,
  };
}

export const EncounterCreator: React.FC<EncounterCreatorProps> = ({
  isOpen,
  liveRound,
  activeCombatantId,
  onApplyLive,
  onClose,
  monsters,
  onUpdateMonster,
  spellLibrary,
  players,
  sounds = [],
  initialCombatants = [],
  initialParty,
  initialName,
  initialFolder = '',
  initialBackgroundImage = '',
  initialYoutubeUrl = '',
  initialBackgroundOpacity = 0.22,
  initialPanelOpacity = 0.92,
  initialAnimationLevel,
  initialSoundIds = [],
  initialHuePreset = '',
  existingFolders = [],
  initialBudget = null,
  initialVariants = [],
  onLaunch,
  onSave,
}) => {
  const live = liveRound !== undefined;
  const dialogRef = useRef<HTMLDialogElement>(null);
  const librarySearchRef = useRef<HTMLInputElement>(null);
  const [submitting, setSubmitting] = useState(false);
  const [saveError, setSaveError] = useState('');
  const baseline = useRef<{ roster: Combatant[]; settings: LiveEncounterSettings; budget: EncounterBudget | null; variants: EncounterVariant[] } | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [sourceFilter, setSourceFilter] = useState<string>('');
  const [visibleCount, setVisibleCount] = useState(30);
  const sentinelRef = useRef<HTMLDivElement>(null);
  const [libraryTab, setLibraryTab] = useState<'monsters' | 'players'>('monsters');
  const [mobileView, setMobileView] = useState<'library' | 'roster' | 'settings'>(() => 
    initialCombatants.length === 0 ? 'library' : 'roster'
  );
  const [currentCombatants, setCurrentCombatants] = useState<Combatant[]>(initialCombatants);
  const [encounterName, setEncounterName] = useState(initialName || 'New Encounter');
  const [backgroundImageUrl, setBackgroundImageUrl] = useState(initialBackgroundImage);
  const [imagePickerOpen, setImagePickerOpen] = useState(false);
  const [youtubeUrl, setYoutubeUrl] = useState(initialYoutubeUrl);
  const [backgroundOpacity, setBackgroundOpacity] = useState(initialBackgroundOpacity);
  const [panelOpacity, setPanelOpacity] = useState(initialPanelOpacity);
  const [animationLevel, setAnimationLevel] = useState<AnimationLevel>(initialAnimationLevel ?? 'minimal');
  const [folder, setFolder] = useState(initialFolder);
  const [selectedSoundIds, setSelectedSoundIds] = useState<string[]>(initialSoundIds);
  const [hueScenes, setHueScenes] = useState<HueScene[]>(DEFAULT_HUE_SCENES);
  const [huePreset, setHuePreset] = useState(initialHuePreset);
  const [monsterEditor, setMonsterEditor] = useState<{ scope: 'library' | 'roster'; monster: MonsterTemplate } | null>(null);
  const [scaleModalOpen, setScaleModalOpen] = useState(false);
  const [budgetDifficulty, setBudgetDifficulty] = useState<EncounterBudget['targetDifficulty']>(initialBudget?.targetDifficulty ?? 'medium');
  const [budgetDmAdjustment, setBudgetDmAdjustment] = useState<number>(initialBudget?.dmAdjustment ?? 0);
  const [variants, setVariants] = useState<EncounterVariant[]>(initialVariants);
  const [variantName, setVariantName] = useState('');
  const [applyConfirmVariantId, setApplyConfirmVariantId] = useState<string | null>(null);
  const uniqueFolders = Array.from(new Set(existingFolders.filter(Boolean))).sort();

  useEffect(() => {
    if (isOpen) {
      const party = !live && initialParty ? initialParty.map(toPlayerCombatant) : initialCombatants;
      const roster = live ? sortWithCompanions(party) : party;
      baseline.current = {
        roster,
        budget: initialBudget,
        variants: initialVariants,
        settings: {
          name: initialName || 'New Encounter', backgroundImage: initialBackgroundImage, youtubeUrl: initialYoutubeUrl,
          folder: initialFolder, backgroundOpacity: initialBackgroundOpacity, panelOpacity: initialPanelOpacity,
          soundIds: initialSoundIds, animationLevel: initialAnimationLevel ?? 'minimal', huePreset: initialHuePreset,
        },
      };
      setSaveError('');
      setAnimationLevel(initialAnimationLevel ?? 'minimal');
      setCurrentCombatants(roster);
      setEncounterName(initialName || 'New Encounter');
      setBackgroundImageUrl(initialBackgroundImage);
      setYoutubeUrl(initialYoutubeUrl);
      setFolder(initialFolder);
      setBackgroundOpacity(initialBackgroundOpacity);
      setPanelOpacity(initialPanelOpacity);
      setSelectedSoundIds(initialSoundIds);
      setHuePreset(initialHuePreset);
      setSearchQuery('');
      setSourceFilter('');
      setVisibleCount(30);
      setLibraryTab('monsters');
      setMonsterEditor(null);
      setMobileView(roster.length === 0 && !live ? 'library' : 'roster');
      setBudgetDifficulty(initialBudget?.targetDifficulty ?? 'medium');
      setBudgetDmAdjustment(initialBudget?.dmAdjustment ?? 0);
      setVariants(initialVariants);
      setVariantName('');
      setApplyConfirmVariantId(null);
    }
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    api.hue.getConfig().then(config => setHueScenes(normalizeHueScenes(config.scenes))).catch(() => setHueScenes(DEFAULT_HUE_SCENES));
  }, [isOpen]);


  const allSources = useMemo(() => {
    const set = new Set<string>();
    monsters.forEach(m => { if (m.source) set.add(m.source); });
    return Array.from(set).sort();
  }, [monsters]);

  const filteredLibrary = useMemo(() => {
    return monsters.filter(m => {
      const matchesSearch = m.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
        m.type.toLowerCase().includes(searchQuery.toLowerCase());
      const matchesSource = !sourceFilter || m.source === sourceFilter;
      return matchesSearch && matchesSource;
    });
  }, [monsters, searchQuery, sourceFilter]);

  const visibleMonsters = useMemo(() => filteredLibrary.slice(0, visibleCount), [filteredLibrary, visibleCount]);

  const loadMore = useCallback(() => {
    setVisibleCount(prev => Math.min(prev + 30, filteredLibrary.length));
  }, [filteredLibrary.length]);

  useEffect(() => {
    setVisibleCount(30);
  }, [searchQuery, sourceFilter]);

  useEffect(() => {
    const sentinel = sentinelRef.current;
    if (!sentinel) return;
    const observer = new IntersectionObserver(entries => {
      if (entries[0].isIntersecting) loadMore();
    }, { threshold: 0.1 });
    observer.observe(sentinel);
    return () => observer.disconnect();
  }, [loadMore, libraryTab]);

  const addMonster = (monster: MonsterTemplate) => {
    const newCombatant: Combatant = {
      id: Math.random().toString(36).substr(2, 9),
      name: monster.name,
      type: 'monster',
      initiative: live ? 10 : 0,
      hp: { current: monster.hp, max: monster.hp },
      ac: monster.ac,
      speed: monster.speed,
      subtitle: `${monster.type} • CR ${monster.cr}`,
      avatar: monster.avatar ?? monster.image,
      conditions: [],
      tags: monster.tags ? [...monster.tags] : [],
      stats: { ...monster.stats },
      vulnerabilities: monster.vulnerabilities ? [...monster.vulnerabilities] : [],
      resistances: monster.resistances ? [...monster.resistances] : [],
      damageImmunities: monster.damageImmunities ? [...monster.damageImmunities] : [],
      conditionImmunities: monster.conditionImmunities ? [...monster.conditionImmunities] : [],
      actions: monster.actions ? [...monster.actions] : [],
      abilities: monster.abilities ? [...monster.abilities] : [],
      spells: monster.spells ? [...monster.spells] : [],
    };
    setCurrentCombatants(prev => [...prev, newCombatant]);
  };

  const editRosterMonster = (combatant: Combatant) => {
    const cr = combatant.subtitle.match(/\bCR\s*([\d/]+)/i)?.[1] ?? '';
    setMonsterEditor({
      scope: 'roster',
      monster: {
        id: combatant.id,
        name: combatant.name,
        ac: combatant.ac,
        speed: combatant.speed,
        stats: combatant.stats,
        avatar: combatant.avatar,
        tags: combatant.tags,
        vulnerabilities: combatant.vulnerabilities,
        resistances: combatant.resistances,
        damageImmunities: combatant.damageImmunities,
        conditionImmunities: combatant.conditionImmunities,
        abilities: combatant.abilities,
        spells: combatant.spells,
        actions: combatant.actions,
        type: combatant.subtitle.replace(/\s*[•·]?\s*\bCR\s*[\d/]+\s*$/i, ''),
        cr,
        description: '',
        image: combatant.avatar,
        hp: combatant.hp.max,
      },
    });
  };

  const saveMonster = (updated: MonsterTemplate) => {
    if (!monsterEditor) return;
    if (monsterEditor.scope === 'library') {
      onUpdateMonster(updated);
    } else {
      setCurrentCombatants(prev => prev.map(combatant => {
        if (combatant.id !== updated.id) return combatant;
        return {
          ...combatant,
          name: updated.name,
          hp: {
            max: updated.hp,
            current: combatant.hp.current === combatant.hp.max
              ? updated.hp
              : Math.min(combatant.hp.current, updated.hp),
          },
          ac: updated.ac,
          speed: updated.speed,
          subtitle: updated.cr === monsterEditor.monster.cr
            ? combatant.subtitle
            : [updated.type, updated.cr && `CR ${updated.cr}`].filter(Boolean).join(' • '),
          avatar: updated.avatar ?? updated.image,
          stats: updated.stats,
          tags: updated.tags ?? [],
          vulnerabilities: updated.vulnerabilities,
          resistances: updated.resistances,
          damageImmunities: updated.damageImmunities,
          conditionImmunities: updated.conditionImmunities,
          abilities: updated.abilities,
          spells: updated.spells,
          actions: updated.actions,
        };
      }));
    }
    setMonsterEditor(null);
  };

  const addPlayer = (player: Player) => {
    const alreadyAdded = currentCombatants.some(c => c.playerId === player.id || c.id === `player-${player.id}`);
    if (alreadyAdded) {
      if (live) return;
      setCurrentCombatants(prev => prev.filter(c => c.playerId !== player.id && c.id !== `player-${player.id}`));
      return;
    }
    const newCombatant = toPlayerCombatant(player);
    setCurrentCombatants(prev => [...prev, newCombatant]);
  };

  const removeCombatant = (id: string) => {
    setCurrentCombatants(prev => prev.filter(c => c.id !== id));
  };

  const addAllPlayers = () => {
    const newCombatants: Combatant[] = players
      .filter(p => !currentCombatants.some(c => c.playerId === p.id || c.id === `player-${p.id}`))
      .map(toPlayerCombatant);
    if (newCombatants.length > 0) setCurrentCombatants(prev => [...prev, ...newCombatants]);
  };

  const updateCombatantCR = (id: string, newCR: string) => {
    setCurrentCombatants(prev => prev.map(c => {
      if (c.id !== id) return c;
      const updatedSubtitle = c.subtitle?.replace(/CR\s*[\d/]+/, `CR ${newCR}`) ?? c.subtitle;
      const crStats = CR_TABLE[newCR];
      const newHp = crStats ? Math.round((crStats.hpMin + crStats.hpMax) / 2) : c.hp.max;
      const newAc = crStats ? crStats.acSuggested : c.ac;
      return { ...c, subtitle: updatedSubtitle, ac: newAc, hp: { current: newHp, max: newHp } };
    }));
  };

  const difficulty = useMemo(() => {
    const monsterCombatants = currentCombatants.filter(c => c.type !== 'player' && !c.isFriendly);
    return calcDifficulty(monsterCombatants, players);
  }, [currentCombatants, players]);

  const currentBudget = useMemo<EncounterBudget | null>(() => {
    if (players.length === 0) return null;
    return {
      partySize: players.length,
      partyLevels: players.map(p => p.level ?? Math.max(1, parseLevel(p.subtitle ?? ''))),
      targetDifficulty: budgetDifficulty,
      dmAdjustment: budgetDmAdjustment || undefined,
    };
  }, [players, budgetDifficulty, budgetDmAdjustment]);

  const budgetResult = useMemo(() => {
    if (!currentBudget) return null;
    return calculateEncounterBudget(currentBudget, currentCombatants.filter(c => c.type !== 'player' && !c.isFriendly));
  }, [currentBudget, currentCombatants]);

  const saveVariant = () => {
    if (!variantName.trim()) return;
    const variant: EncounterVariant = { id: uuid(), name: variantName.trim(), combatants: currentCombatants, createdAt: new Date().toISOString() };
    setVariants(prev => [...prev, variant]);
    setVariantName('');
  };

  const applyVariant = (variantId: string) => {
    const variant = variants.find(v => v.id === variantId);
    if (variant) setCurrentCombatants(variant.combatants);
    setApplyConfirmVariantId(null);
  };

  const deleteVariant = (variantId: string) => {
    const next = variants.filter(v => v.id !== variantId);
    setVariants(next);
  };

  const handleScaleApply = (changes: { id: string; hp: number; ac: number }[]) => {
    const newCombatants = currentCombatants.map(c => {
      const change = changes.find(ch => ch.id === c.id);
      if (!change) return c;
      return { ...c, hp: { current: change.hp, max: change.hp }, ac: change.ac };
    });
    setCurrentCombatants(newCombatants);
    setScaleModalOpen(false);
  };

  const youtubeId = parseYoutubeId(youtubeUrl);
  const canSaveEncounter = currentCombatants.length > 0 && encounterName.trim().length > 0;

  const roster = currentCombatants;

  const settings: LiveEncounterSettings = {
    name: encounterName.trim(), backgroundImage: backgroundImageUrl, youtubeUrl, folder,
    backgroundOpacity, panelOpacity, soundIds: selectedSoundIds, animationLevel, huePreset,
  };

  const requestClose = () => {
    if (submitting) return;
    const original = baseline.current;
    const budgetChanged = budgetDifficulty !== (original?.budget?.targetDifficulty ?? 'medium')
      || budgetDmAdjustment !== (original?.budget?.dmAdjustment ?? 0);
    const changed = original && (
      JSON.stringify(currentCombatants) !== JSON.stringify(original.roster)
      || JSON.stringify(settings) !== JSON.stringify(original.settings)
      || JSON.stringify(variants) !== JSON.stringify(original.variants)
      || budgetChanged
    );
    if (!changed || window.confirm('Discard unsaved encounter changes?')) onClose();
  };

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!isOpen || !dialog?.showModal) return;
    const returnFocus = document.activeElement;
    dialog.showModal();
    return () => {
      if (dialog.open) dialog.close();
      if (returnFocus instanceof HTMLElement && returnFocus.isConnected) returnFocus.focus();
    };
  }, [isOpen]);

  const openLibrary = () => {
    setMobileView('library');
    requestAnimationFrame(() => librarySearchRef.current?.focus());
  };

  const submit = async (launch = false) => {
    if (!canSaveEncounter || submitting) return;
    setSubmitting(true);
    setSaveError('');
    try {
      if (live && onApplyLive && baseline.current) {
        const originalSettings = baseline.current.settings;
        const changes = Object.fromEntries(Object.entries(settings).filter(([key, value]) =>
          JSON.stringify(value) !== JSON.stringify(originalSettings[key as keyof LiveEncounterSettings])
        ));
        await onApplyLive({ original: baseline.current.roster, roster: currentCombatants, settings: changes });
      } else {
        await (launch ? onLaunch : onSave)(
          currentCombatants, encounterName.trim(), backgroundImageUrl, youtubeUrl, folder,
          difficulty?.label, backgroundOpacity, panelOpacity, selectedSoundIds, animationLevel, huePreset,
          { budget: currentBudget, variants },
        );
      }
    } catch (error) {
      setSaveError(error instanceof Error ? error.message : 'Could not save encounter. Try again.');
    } finally {
      setSubmitting(false);
    }
  };

  if (!isOpen) return null;

  return createPortal(
    <dialog
      ref={dialogRef}
      open={typeof HTMLDialogElement !== 'undefined' && !HTMLDialogElement.prototype.showModal ? true : undefined}
      aria-labelledby="encounter-editor-title"
      aria-modal="true"
      onCancel={event => {
        event.preventDefault();
        requestClose();
      }}
      className="fixed inset-0 z-[100] m-0 max-h-none max-w-none flex-col bg-surface-container-lowest text-on-surface open:flex not-open:hidden"
      style={{ width: '100%', height: '100dvh' }}
    >
      <header className="shrink-0 border-b border-outline-variant bg-surface-container-low px-4 sm:px-6">
        <div className="flex min-h-16 flex-wrap items-center gap-x-3 gap-y-2 py-2">
          <button type="button" disabled={submitting} onClick={requestClose}
            className="grid min-h-11 min-w-11 place-items-center rounded-lg text-on-surface-variant hover:bg-surface-container-high disabled:opacity-50"
            aria-label={live ? 'Back to combat' : 'Close encounter editor'}>
            <ChevronLeft className="size-5" />
          </button>
          <div className="flex min-w-0 flex-1 items-baseline gap-2">
            <h1 id="encounter-editor-title" className="truncate font-headline text-lg font-bold text-on-surface">
              {live ? 'Edit live encounter' : initialCombatants.length ? 'Edit encounter' : 'Create encounter'}
            </h1>
            {live && <span className="shrink-0 text-sm font-semibold tabular-nums text-on-surface-variant">Round {liveRound}</span>}
          </div>
          <label className="flex w-full items-center gap-2 text-sm text-on-surface-variant sm:w-auto">
            Name
            <input value={encounterName} onChange={event => setEncounterName(event.target.value)}
              className="min-h-11 min-w-0 flex-1 rounded-lg border border-outline-variant bg-surface-container px-3 text-on-surface focus-visible:outline-2 focus-visible:outline-primary sm:w-52" />
          </label>
        </div>
      </header>

      <nav aria-label="Encounter editor sections" className="flex shrink-0 border-b border-outline-variant bg-surface-container-low px-3 sm:px-6">
        {([
          { key: 'roster', icon: Swords, label: 'Roster' },
          { key: 'library', icon: BookOpen, label: 'Library' },
          { key: 'settings', icon: Settings2, label: 'Settings' },
        ] as const).map(({ key, icon: Icon, label }) => (
          <button key={key} type="button" onClick={() => key === 'library' ? openLibrary() : setMobileView(key)}
            aria-pressed={mobileView === key}
            className={cn(
              'flex min-h-11 flex-1 items-center justify-center gap-2 border-b-2 px-3 text-sm font-semibold transition-colors hover:bg-surface-container-high sm:flex-none sm:px-5',
              mobileView === key ? 'border-primary text-on-surface' : 'border-transparent text-on-surface-variant',
              key === 'settings' && 'xl:hidden',
            )}>
            <Icon className="size-4" aria-hidden="true" />
            {label}
          </button>
        ))}
      </nav>

      <div className="flex min-h-0 flex-1 overflow-hidden">
        {/* Left Column: Library Explorer */}
        <aside aria-label="Combatant library" className={cn("min-w-0 flex-col border-r border-outline-variant bg-surface-container-low xl:flex xl:w-72 xl:flex-none 2xl:w-80", mobileView === 'library' ? "flex flex-1 lg:flex-none lg:w-80" : mobileView === 'roster' ? "hidden lg:flex lg:w-80" : "hidden")}>
          <div className="space-y-3 border-b border-outline-variant p-4">
            {/* Tab toggle */}
            <div className="flex gap-1 bg-white/5 rounded-lg p-1">
              <button
                onClick={() => setLibraryTab('monsters')}
                className={`flex-1 py-1.5 text-[10px] font-black uppercase tracking-wide rounded-md transition-all ${
                  libraryTab === 'monsters' ? 'bg-white/10 text-on-surface' : 'text-outline hover:text-on-surface'
                }`}
              >Monsters</button>
              <button
                onClick={() => setLibraryTab('players')}
                className={`flex-1 py-1.5 text-[10px] font-black uppercase tracking-wide rounded-md transition-all ${
                  libraryTab === 'players' ? 'bg-white/10 text-on-surface' : 'text-outline hover:text-on-surface'
                }`}
              >Players</button>
            </div>

            {libraryTab === 'monsters' && (
              <div className="space-y-2">
                <div className="relative">
                  <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-outline/40" />
                  <input
                    type="text"
                    ref={librarySearchRef}
                    placeholder="Search compendium..."
                    className="w-full bg-white/5 border border-white/5 rounded-lg pl-10 pr-4 py-2.5 text-sm focus:ring-1 focus:ring-primary outline-none transition-all"
                    value={searchQuery}
                    onChange={e => setSearchQuery(e.target.value)}
                  />
                </div>
                {allSources.length > 0 && (
                  <div className="relative">
                    <Filter className="absolute left-3 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-outline/40 pointer-events-none" />
                    <select
                      value={sourceFilter}
                      onChange={e => setSourceFilter(e.target.value)}
                      className="w-full bg-white/5 border border-white/5 rounded-lg pl-9 pr-4 py-2 text-xs text-outline focus:ring-1 focus:ring-primary outline-none transition-all appearance-none cursor-pointer"
                    >
                      <option value="">All sources</option>
                      {allSources.map(s => <option key={s} value={s}>{s}</option>)}
                    </select>
                  </div>
                )}
              </div>
            )}
          </div>

          {libraryTab === 'players' && players.length > 0 && (
            <div className="px-4 pb-2 shrink-0">
              <button
                onClick={addAllPlayers}
                className="w-full flex items-center justify-center gap-2 py-2 rounded-lg bg-primary/10 hover:bg-primary/20 text-primary text-xs font-bold border border-primary/20 transition-all"
              >
                <Users className="w-3.5 h-3.5" /> Add All Players
              </button>
            </div>
          )}

          {libraryTab === 'monsters' ? (
            <div className="flex-1 overflow-y-auto p-4 space-y-3 custom-scrollbar">
              {visibleMonsters.map(monster => (
                <div key={monster.id} className="flex items-center gap-2 rounded-lg border border-outline-variant bg-surface-container p-2">
                  <AvatarImg src={monster.avatar ?? monster.image} name={monster.name} className="size-8 shrink-0 rounded-md border border-outline-variant" />
                  <div className="flex-1 min-w-0">
                    <h4 className="text-sm font-bold text-on-surface truncate">{monster.name}</h4>
                    <p className="truncate text-xs text-on-surface-variant" title={monster.type}>CR {monster.cr} · {monster.type}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setMonsterEditor({ scope: 'library', monster })}
                    aria-label={`Edit ${monster.name} in library`}
                    title="Edit library template"
                    className="grid min-h-11 min-w-11 place-items-center rounded-lg text-on-surface-variant hover:bg-surface-container-high shrink-0"
                  >
                    <Pencil className="w-4 h-4" />
                  </button>
                  <button
                    aria-label={`Add ${monster.name} to encounter`}
                    onClick={() => addMonster(monster)}
                    className="flex min-h-11 items-center gap-1.5 px-3 py-1.5 bg-primary/10 hover:bg-primary text-primary hover:text-on-primary rounded-lg border border-primary/20 transition-all font-bold text-[10px] uppercase tracking-wide shrink-0"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Add</span>
                  </button>
                </div>
              ))}
              <div ref={sentinelRef} className="h-1" />
            </div>
          ) : (
            <div className="flex-1 overflow-y-auto p-4 space-y-3 custom-scrollbar">
              {players.length === 0 ? (
                <div className="text-center py-12 space-y-2">
                  <p className="text-xs text-outline opacity-60">No players in roster.</p>
                  <p className="text-[10px] text-outline opacity-40">Import characters from the D&D Beyond tab.</p>
                </div>
              ) : (
                players.map(player => {
                  const isAdded = currentCombatants.some(c => c.playerId === player.id || c.id === `player-${player.id}`);
                  return (
                    <div
                      key={player.id}
                      className={`group flex items-center gap-3 p-3 rounded-xl border transition-all ${
                        isAdded
                          ? 'bg-green-500/10 border-green-500/20 hover:border-green-500/40'
                          : 'bg-white/5 border-transparent hover:border-white/10 hover:bg-white/10'
                      }`}
                    >
                      {player.avatar ? (
                        <img src={player.avatar} alt={player.name} className="w-12 h-12 rounded-lg border border-white/10 object-cover" />
                      ) : (
                        <div className="w-12 h-12 rounded-lg bg-primary/20 flex items-center justify-center border border-white/10">
                          <User className="w-5 h-5 text-primary" />
                        </div>
                      )}
                      <div className="flex-1 min-w-0">
                        <h4 className="text-sm font-bold text-on-surface truncate">{player.name}</h4>
                        <p className="text-[10px] text-outline truncate">{player.subtitle || 'No class info'}</p>
                        <p className="text-[10px] text-outline opacity-60">HP {player.hp_max} • AC {player.ac}</p>
                      </div>
                      <button
                        onClick={() => addPlayer(player)}
                        disabled={live && isAdded}
                        aria-label={isAdded && !live ? `Remove ${player.name} from encounter` : `Add ${player.name} to encounter`}
                        className={cn(
                          "flex items-center gap-1.5 px-3 py-1.5 rounded-lg border transition-all font-bold text-[10px] uppercase tracking-wide shrink-0",
                          isAdded 
                            ? "bg-surface-container-high text-on-surface border-outline-variant"
                            : "bg-primary/10 hover:bg-primary text-primary hover:text-on-primary border-primary/20"
                        )}
                      >
                        {isAdded ? (
                          <><CheckCircle2 className="w-3.5 h-3.5" /> Added</>
                        ) : (
                          <><Plus className="w-3.5 h-3.5" /> Add</>
                        )}
                      </button>
                    </div>
                  );
                })
              )}
            </div>
          )}
        </aside>

        {/* Center Column: Current Combatants */}
        <section aria-label="Encounter roster" className={cn("relative min-w-0 flex-col bg-surface-container-lowest xl:flex xl:flex-1", mobileView === 'roster' ? "flex flex-1" : mobileView === 'library' ? "hidden lg:flex lg:flex-1" : "hidden")}>
          <div className="p-4 sm:p-8 flex-1 overflow-y-auto custom-scrollbar">
            <div className="mx-auto max-w-3xl space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-baseline gap-2">
                  <h2 className="font-headline text-xl font-bold text-on-surface">Roster</h2>
                  <span className="text-sm tabular-nums text-on-surface-variant">{roster.length}</span>
                </div>
                <button type="button" onClick={openLibrary}
                  className="flex min-h-11 items-center gap-2 rounded-lg border border-outline-variant px-3 text-sm font-semibold text-on-surface hover:bg-surface-container-high">
                  <Plus className="size-4" aria-hidden="true" /> Add combatant
                </button>
                {!live && (
                  <div className="flex flex-wrap items-center gap-2">
                    {difficulty && <span className={cn('text-sm font-semibold', difficulty.color)}>{difficulty.label} · {difficulty.adjustedXP.toLocaleString()} XP</span>}
                    {roster.some(c => c.type !== 'player') && (
                      <button type="button" onClick={() => setScaleModalOpen(true)}
                        className="flex min-h-11 items-center gap-2 rounded-lg border border-outline-variant px-3 text-sm font-semibold text-on-surface hover:bg-surface-container-high">
                        <TrendingUp className="size-4" /> Scale difficulty
                      </button>
                    )}
                  </div>
                )}
              </div>

              {roster.length === 0 && (
                <div className="rounded-xl border border-dashed border-outline-variant px-4 py-8 text-center">
                  <p className="text-sm text-on-surface-variant">Add monsters or players from the library to build your roster.</p>
                  <button type="button" onClick={openLibrary}
                    className="mt-2 min-h-11 rounded-lg px-3 text-sm font-semibold text-primary hover:bg-surface-container-high lg:hidden">Open library</button>
                </div>
              )}

              <div className="space-y-2">
                <AnimatePresence mode="popLayout">
                  {roster.map(c => (
                    <motion.div
                      key={c.id}
                      layout
                      initial={{ opacity: 0, y: 20 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, scale: 0.95 }}
                      className={cn(
                        'grid min-w-0 grid-cols-[minmax(0,1fr)_auto] items-center gap-x-2 gap-y-1 rounded-xl border border-outline-variant bg-surface-container p-2 sm:grid-cols-[auto_minmax(0,1fr)_auto_auto] sm:gap-x-3',
                        live && c.id === activeCombatantId && 'border-primary/60 bg-primary/8',
                      )}
                    >
                      {/* Portrait */}
                      <AvatarImg
                        src={c.avatar}
                        name={c.name}
                        className="hidden size-10 shrink-0 rounded-lg border border-outline-variant sm:block"
                      />

                      {/* Name + subtitle */}
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2 mb-0.5 flex-wrap">
                          <h3 className="text-sm sm:text-base font-headline font-bold text-on-surface leading-snug break-words">{c.name}</h3>
                          <span className={cn(
                            "px-1.5 py-0.5 rounded text-[8px] font-black uppercase tracking-widest shrink-0",
                            c.isFriendly ? 'text-emerald-400' : 'text-on-surface-variant'
                          )}>
                            {c.type === 'player' ? 'Player' : c.isFriendly ? 'Friendly' : 'Monster'}
                          </span>
                        </div>
                        {live && c.id === activeCombatantId && <p className="text-xs font-semibold text-primary">Current turn</p>}
                        {c.subtitle && (
                          <p className="text-[10px] text-outline italic truncate">{c.subtitle}</p>
                        )}
                      </div>

                      {/* Stats */}
                      <div className="flex items-center justify-end gap-3 text-on-surface">
                        {live && !c.ownerId && (
                          <label className="text-xs font-semibold text-on-surface-variant">
                            Init
                            <input type="number" aria-label={`Initiative for ${c.name}`} value={c.initiative}
                              onChange={event => {
                                const initiative = event.currentTarget.valueAsNumber || 0;
                                setCurrentCombatants(previous => previous.map(entry => entry.id === c.id ? { ...entry, initiative } : entry));
                              }}
                              className="block min-h-9 w-12 rounded-md border border-outline-variant bg-surface-container-low px-1 text-center text-sm font-bold tabular-nums text-on-surface focus-visible:outline-2 focus-visible:outline-primary" />
                          </label>
                        )}
                        {!live && c.type !== 'player' && (() => {
                          const crMatch = c.subtitle?.match(/CR\s*([\d/]+)/);
                          const currentCR = crMatch?.[1] ?? '1';
                          return (
                            <div className="hidden sm:block">
                              <p className="text-[8px] font-black uppercase tracking-[0.2em] text-outline opacity-40 mb-0.5">CR</p>
                              <select
                                value={currentCR}
                                aria-label={`Challenge rating for ${c.name}`}
                                onChange={e => updateCombatantCR(c.id, e.target.value)}
                                className="min-h-8 rounded-md border border-outline-variant bg-surface-container-high px-1.5 text-xs font-bold text-on-surface focus-visible:outline-2 focus-visible:outline-primary cursor-pointer"
                              >
                                {!CR_ORDER.includes(currentCR) && <option value={currentCR}>{currentCR}</option>}
                                {CR_ORDER.map(cr => (
                                  <option key={cr} value={cr}>{cr}</option>
                                ))}
                              </select>
                            </div>
                          );
                        })()}
                        <div className="text-center">
                          <p className="text-xs font-semibold text-on-surface-variant">AC</p>
                          <p className="text-sm font-headline font-black text-on-surface">{c.ac}</p>
                        </div>
                        <div className="text-center">
                          <p className="text-xs font-semibold text-on-surface-variant">HP</p>
                          <p className="font-headline text-sm font-bold tabular-nums">{c.hp.current}/{c.hp.max}</p>
                        </div>
                      </div>

                      <div className="col-span-full flex items-center justify-end gap-1 border-t border-outline-variant/60 sm:col-span-1 sm:border-t-0 sm:pl-1">
                      {c.type !== 'player' && (
                        <button
                          onClick={() => setCurrentCombatants(prev => prev.map(x => x.id === c.id ? { ...x, isFriendly: !x.isFriendly } : x))}
                          title={c.isFriendly ? 'Remove friendly' : 'Mark as friendly'}
                          className={cn(
                            "grid min-h-11 min-w-11 place-items-center rounded-lg transition-colors",
                            c.isFriendly
                              ? "bg-emerald-500/20 border border-emerald-500/40 text-emerald-400"
                              : "text-on-surface-variant hover:bg-surface-container-high"
                          )}
                        >
                          <Shield className="w-4 h-4" />
                        </button>
                      )}
                      {c.type !== 'player' && (
                        <button
                          type="button"
                          onClick={() => editRosterMonster(c)}
                          aria-label={`Edit ${c.name} in encounter`}
                          title="Edit encounter monster"
                          className="grid min-h-11 min-w-11 place-items-center rounded-lg text-on-surface-variant hover:bg-surface-container-high hover:text-on-surface"
                        >
                          <Pencil className="w-4 h-4" />
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => removeCombatant(c.id)}
                        disabled={live && (c.id === activeCombatantId || roster.some(entry => entry.id === activeCombatantId && entry.ownerId === c.id))}
                        aria-label={`Remove ${c.name} from encounter`}
                        title="Remove from encounter"
                        className="grid min-h-11 min-w-11 place-items-center rounded-lg text-on-surface-variant hover:bg-surface-container-high hover:text-error disabled:opacity-30"
                      >
                        <X className="w-4 h-4" />
                      </button>
                      </div>
                    </motion.div>
                  ))}
                </AnimatePresence>
              </div>
            </div>
          </div>

        </section>

        {/* Right Column: Atmosphere & Ambience */}
        <aside aria-labelledby="encounter-settings-title" className={cn(
          "min-w-0 flex-col overflow-y-auto overscroll-contain bg-surface-container-low custom-scrollbar xl:flex xl:w-72 xl:flex-none xl:border-l xl:border-outline-variant 2xl:w-80",
          mobileView === 'settings' ? "flex flex-1" : "hidden",
        )}>
          <div className="mx-auto w-full max-w-2xl space-y-5 p-4 sm:p-8 xl:p-4">
            <h2 id="encounter-settings-title" className="font-headline text-lg font-bold text-on-surface">Encounter settings</h2>
            <details className="rounded-xl border border-outline-variant p-4">
              <summary className="cursor-pointer text-sm font-semibold">Scene &amp; atmosphere</summary>
              <div className="mt-4 space-y-8">
            <section className="space-y-4">
              <div className="flex items-center gap-2 text-outline">
                <MapPin className="w-4 h-4" />
                <span className="text-base font-bold text-on-surface">Location / Group</span>
              </div>
              <input
                type="text"
                placeholder="e.g. Undermountain, Act 1, Session 3..."
                value={folder}
                onChange={e => setFolder(e.target.value)}
                list="ec-folder-suggestions"
                className="w-full bg-white/5 border border-white/5 rounded-lg px-3 py-2.5 text-sm focus:ring-1 focus:ring-primary outline-none transition-all"
              />
              {uniqueFolders.length > 0 && (
                <datalist id="ec-folder-suggestions">
                  {uniqueFolders.map(f => <option key={f} value={f} />)}
                </datalist>
              )}
              {uniqueFolders.length > 0 && (
                <div className="flex flex-wrap gap-1.5">
                  {uniqueFolders.map(f => (
                    <button
                      key={f}
                      type="button"
                      onClick={() => setFolder(f)}
                      className={`px-2.5 py-1 rounded-full text-[10px] font-bold border transition-all ${
                        folder === f
                          ? 'bg-primary/15 border-primary/30 text-primary'
                          : 'bg-white/5 border-white/10 text-outline hover:text-on-surface'
                      }`}
                    >
                      {f}
                    </button>
                  ))}
                </div>
              )}
            </section>

            <section className="space-y-4">
              <div className="flex items-center gap-2 text-outline">
                <ImageIcon className="w-4 h-4" />
                <span className="text-base font-bold text-on-surface">Atmosphere</span>
              </div>

              <div>
                <label className="mb-2 block text-sm font-semibold text-on-surface-variant">Background Image URL</label>
                <div className="flex gap-2">
                  <input
                    type="text"
                    placeholder="https://..."
                    value={backgroundImageUrl}
                    onChange={e => setBackgroundImageUrl(e.target.value)}
                    className="flex-1 bg-white/5 border border-white/5 rounded-lg px-3 py-2.5 text-sm focus:ring-1 focus:ring-primary outline-none transition-all"
                  />
                  <button
                    type="button"
                    onClick={() => setImagePickerOpen(true)}
                    className="px-3 py-2 bg-white/5 border border-white/5 rounded-lg hover:bg-white/10 transition-colors text-outline hover:text-on-surface shrink-0"
                    title="Search images"
                  >
                    <Search className="w-4 h-4" />
                  </button>
                </div>
              </div>

              {backgroundImageUrl && (
                <div className="rounded-lg overflow-hidden border border-white/10 aspect-video">
                  <img
                    src={backgroundImageUrl}
                    alt="Background preview"
                    className="w-full h-full object-cover"
                    onError={e => { (e.target as HTMLImageElement).style.display = 'none'; }}
                  />
                </div>
              )}

              <div>
                <div className="flex justify-between items-center mb-1.5">
                  <label className="text-sm font-semibold text-on-surface-variant">Background Opacity</label>
                  <span className="text-[10px] font-bold text-on-surface-variant">{Math.round(backgroundOpacity * 100)}%</span>
                </div>
                <input
                  type="range" min={0} max={100} step={1}
                  value={Math.round(backgroundOpacity * 100)}
                  onChange={e => setBackgroundOpacity(Number(e.target.value) / 100)}
                  className="w-full accent-primary h-1.5 cursor-pointer"
                />
              </div>

              <div>
                <div className="flex justify-between items-center mb-1.5">
                  <label className="text-sm font-semibold text-on-surface-variant">Panel Opacity</label>
                  <span className="text-[10px] font-bold text-on-surface-variant">{Math.round(panelOpacity * 100)}%</span>
                </div>
                <input
                  type="range" min={0} max={100} step={1}
                  value={Math.round(panelOpacity * 100)}
                  onChange={e => setPanelOpacity(Number(e.target.value) / 100)}
                  className="w-full accent-primary h-1.5 cursor-pointer"
                />
              </div>

              <div>
                <label className="mb-2 block text-sm font-semibold text-on-surface-variant">Animations</label>
                <div className="flex rounded-md overflow-hidden border border-white/10">
                  {(['none', 'minimal', 'typed', 'full'] as AnimationLevel[]).map((level, i) => (
                    <button
                      key={level}
                      onClick={() => setAnimationLevel(level)}
                      className={cn(
                        'flex-1 min-h-11 text-xs font-semibold transition-colors',
                        i > 0 && 'border-l border-white/10',
                        animationLevel === level
                          ? 'bg-primary text-on-primary'
                          : 'bg-surface-container-high text-outline hover:text-on-surface hover:bg-surface-container-highest',
                      )}
                    >
                      {level === 'none' ? 'Off' : level.charAt(0).toUpperCase() + level.slice(1)}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label htmlFor="encounter-creator-hue-preset" className="mb-2 block text-sm font-semibold text-on-surface-variant">Hue Color Preset</label>
                <select
                  id="encounter-creator-hue-preset"
                  aria-label="Hue preset"
                  value={huePreset}
                  onChange={e => setHuePreset(e.target.value)}
                  className="w-full bg-white/5 border border-white/5 rounded-lg px-3 py-2.5 text-sm focus:ring-1 focus:ring-primary outline-none transition-all"
                >
                  <option value="">No Hue scene</option>
                  {hueScenes.map(scene => (
                    <option key={scene.id} value={scene.id}>{scene.label}</option>
                  ))}
                </select>
                {huePreset && (
                  <div className="flex gap-1.5 mt-2" aria-label="Selected Hue scene colors">
                    {hueScenes.find(scene => scene.id === huePreset)?.colors.map(color => (
                      <span key={color} className="w-5 h-5 rounded-full border border-white/20" style={{ backgroundColor: color }} />
                    ))}
                  </div>
                )}
              </div>
            </section>

            <section className="space-y-4">
              <div className="flex items-center gap-2 text-outline">
                <Music className="w-4 h-4" />
                <span className="text-base font-bold text-on-surface">Ambience</span>
              </div>

              <div>
                <label className="mb-2 block text-sm font-semibold text-on-surface-variant">YouTube URL</label>
                <input
                  type="text"
                  placeholder="https://youtube.com/watch?v=..."
                  value={youtubeUrl}
                  onChange={e => setYoutubeUrl(e.target.value)}
                  className="w-full bg-white/5 border border-white/5 rounded-lg px-3 py-2.5 text-sm focus:ring-1 focus:ring-primary outline-none transition-all"
                />
              </div>

              {youtubeId && (
                <div className="rounded-lg overflow-hidden border border-white/10 aspect-video">
                  <iframe
                    src={`https://www.youtube.com/embed/${youtubeId}?autoplay=0&mute=0`}
                    className="w-full h-full"
                    allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                    allowFullScreen
                  />
                </div>
              )}
            </section>

            {sounds.length > 0 && (
            <section className="space-y-3">
              <div className="flex items-center gap-2 text-outline">
                <Zap className="w-4 h-4" />
                <span className="text-[10px] font-black uppercase tracking-[0.2em]">Auto-play Sounds</span>
              </div>
              <p className="text-[10px] text-outline/60 leading-relaxed">These sounds will play automatically when this encounter is loaded.</p>
              <div className="flex flex-col gap-1 max-h-48 overflow-y-auto pr-1">
                {sounds.map(s => {
                  const selected = selectedSoundIds.includes(s.id);
                  return (
                    <button
                      key={s.id}
                      type="button"
                      onClick={() => setSelectedSoundIds(prev => selected ? prev.filter(id => id !== s.id) : [...prev, s.id])}
                      className={`flex items-center gap-2 px-3 py-2 rounded-lg text-left text-xs transition-all border ${selected ? 'bg-primary/15 border-primary/30 text-primary' : 'bg-white/5 border-white/5 text-outline hover:text-on-surface hover:bg-white/10'}`}
                    >
                      <span className={`w-3.5 h-3.5 rounded border flex-shrink-0 flex items-center justify-center ${selected ? 'bg-primary border-primary' : 'border-outline/40'}`}>
                        {selected && <span className="text-[7px] font-black text-on-primary leading-none">✓</span>}
                      </span>
                      <span className="truncate font-medium">{s.name}</span>
                      <span className="ml-auto text-[9px] opacity-50 capitalize flex-shrink-0">{s.category}</span>
                    </button>
                  );
                })}
              </div>
            </section>
            )}

              </div>
            </details>

            {!live && <details className="rounded-xl border border-outline-variant p-4">
              <summary className="cursor-pointer text-sm font-semibold">Difficulty &amp; roster variants</summary>
              <div className="mt-4 space-y-8">
            <section className="space-y-4">
              <div className="flex items-center gap-2 text-outline">
                <TrendingUp className="w-4 h-4" />
                <span className="text-[10px] font-black uppercase tracking-[0.2em]">Prep Budget</span>
              </div>
              <div className="space-y-3">
                <div>
                  <label className="text-[10px] font-black uppercase tracking-[0.2em] text-outline opacity-60 mb-1.5 block">Target Difficulty</label>
                  <div className="grid grid-cols-4 gap-1">
                    {(['easy', 'medium', 'hard', 'deadly'] as const).map(d => (
                      <button
                        key={d}
                        type="button"
                        onClick={() => setBudgetDifficulty(d)}
                        className={cn(
                          'py-1.5 text-[10px] font-bold uppercase tracking-wide rounded-lg transition-all border',
                          budgetDifficulty === d
                            ? d === 'easy' ? 'bg-green-500/20 border-green-500/40 text-green-300'
                              : d === 'medium' ? 'bg-yellow-500/20 border-yellow-500/40 text-yellow-300'
                              : d === 'hard' ? 'bg-orange-500/20 border-orange-500/40 text-orange-300'
                              : 'bg-red-500/20 border-red-500/40 text-red-300'
                            : 'bg-white/5 border-white/5 text-outline hover:text-on-surface'
                        )}
                      >
                        {d.charAt(0).toUpperCase() + d.slice(1)}
                      </button>
                    ))}
                  </div>
                </div>
                <div>
                  <label className="text-[10px] font-black uppercase tracking-[0.2em] text-outline opacity-60 mb-1.5 block">DM Adjustment (XP)</label>
                  <input
                    type="number"
                    value={budgetDmAdjustment || ''}
                    onChange={e => setBudgetDmAdjustment(Number(e.target.value) || 0)}
                    placeholder="0"
                    className="w-full bg-white/5 border border-white/5 rounded-lg px-3 py-2 text-sm focus:ring-1 focus:ring-primary outline-none transition-all"
                  />
                </div>
                {budgetResult && (
                  <div className="space-y-1">
                    <p className="text-[10px] text-outline/60">
                      Adjusted XP: <span className="text-on-surface font-bold">{budgetResult.adjustedXP.toLocaleString()}</span>
                      {' '}/ Target: <span className="text-on-surface font-bold">{budgetResult.threshold.toLocaleString()}</span>
                    </p>
                    {budgetResult.explanations.map((exp, i) => (
                      <p key={i} className="text-[10px] text-amber-400/80 leading-tight">{exp}</p>
                    ))}
                  </div>
                )}
              </div>
            </section>

            <section className="space-y-3">
              <div className="flex items-center gap-2 text-outline">
                <Layers className="w-4 h-4" />
                <span className="text-[10px] font-black uppercase tracking-[0.2em]">Variants</span>
              </div>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={variantName}
                  onChange={e => setVariantName(e.target.value)}
                  onKeyDown={e => e.key === 'Enter' && saveVariant()}
                  placeholder="Variant name…"
                  className="flex-1 bg-white/5 border border-white/5 rounded-lg px-3 py-2 text-xs focus:ring-1 focus:ring-primary outline-none transition-all"
                />
                <button
                  type="button"
                  onClick={saveVariant}
                  disabled={!variantName.trim()}
                  title="Save current roster as a variant"
                  className="px-3 py-2 bg-primary/10 hover:bg-primary/20 text-primary border border-primary/20 rounded-lg text-xs font-bold transition-all disabled:opacity-30 disabled:cursor-not-allowed"
                >
                  Save
                </button>
              </div>
              {variants.length > 0 && (
                <div className="space-y-1.5 max-h-40 overflow-y-auto pr-1">
                  {variants.map(v => (
                    <div key={v.id} className="flex items-center gap-2 px-2.5 py-2 bg-white/3 border border-white/5 rounded-lg">
                      <div className="flex-1 min-w-0">
                        <p className="text-xs font-semibold text-on-surface truncate">{v.name}</p>
                        <p className="text-[9px] text-outline/50">{v.combatants.length} combatants</p>
                      </div>
                      {applyConfirmVariantId === v.id ? (
                        <div className="flex gap-1 shrink-0">
                          <button
                            onClick={() => applyVariant(v.id)}
                            className="px-2 py-1 bg-primary text-on-primary rounded text-[10px] font-bold flex items-center gap-0.5"
                          >
                            <Check className="w-3 h-3" /> Apply
                          </button>
                          <button
                            onClick={() => setApplyConfirmVariantId(null)}
                            className="px-2 py-1 bg-white/10 text-outline rounded text-[10px] font-bold"
                          >
                            Cancel
                          </button>
                        </div>
                      ) : (
                        <div className="flex gap-1 shrink-0">
                          <button
                            onClick={() => setApplyConfirmVariantId(v.id)}
                            title="Load this variant into the roster"
                            className="px-2 py-1 bg-white/5 hover:bg-primary/10 text-outline hover:text-primary border border-white/5 hover:border-primary/20 rounded text-[10px] font-bold transition-all"
                          >
                            Load
                          </button>
                          <button
                            onClick={() => deleteVariant(v.id)}
                            title="Delete variant"
                            className="p-1 text-outline/40 hover:text-red-400 transition-colors rounded"
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </section>

              </div>
            </details>}
          </div>
        </aside>
      </div>
      <footer className="shrink-0 border-t border-outline-variant bg-surface-container-low px-4 py-3 sm:px-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className={cn('text-sm', saveError ? 'text-error' : 'text-on-surface-variant')} role={saveError ? 'alert' : 'status'}>
            {saveError || (!canSaveEncounter ? 'Enter a name and add at least one combatant.' : '')}
          </p>
          <div className="ml-auto flex flex-wrap items-center gap-2">
            <button type="button" disabled={!canSaveEncounter || submitting} onClick={() => void submit()}
              className={cn('min-h-11 rounded-lg px-4 text-sm font-semibold disabled:opacity-40',
                live ? 'bg-primary text-on-primary hover:bg-primary/85' : 'border border-outline-variant text-on-surface hover:bg-surface-container-high')}>
              {submitting ? 'Saving…' : live ? 'Apply changes' : 'Save encounter'}
            </button>
            {!live && (
              <button type="button" disabled={!canSaveEncounter || submitting} onClick={() => void submit(true)}
                className="min-h-11 rounded-lg bg-primary px-4 text-sm font-semibold text-on-primary hover:bg-primary/85 disabled:opacity-40">
                Launch encounter
              </button>
            )}
          </div>
        </div>
      </footer>

      <EditMonsterModal
        isOpen={monsterEditor !== null}
        monster={monsterEditor?.monster ?? null}
        onClose={() => setMonsterEditor(null)}
        onSave={saveMonster}
        spellLibrary={spellLibrary}
        scope={monsterEditor?.scope}
      />
      <ImagePickerModal
        isOpen={imagePickerOpen}
        onClose={() => setImagePickerOpen(false)}
        onSelect={url => setBackgroundImageUrl(url)}
      />
      <ScaleEncounterModal
        isOpen={scaleModalOpen}
        onClose={() => setScaleModalOpen(false)}
        combatants={currentCombatants}
        players={players}
        onApply={handleScaleApply}
      />
    </dialog>,
    document.body,
  );
};
