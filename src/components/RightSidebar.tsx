import React from 'react';
import { motion, AnimatePresence } from 'motion/react';

function sanitizeHtml(html: string): string {
  return html
    .replace(/<script\b[^<]*(?:(?!<\/script>)<[^<]*)*<\/script>/gi, '')
    .replace(/\bon\w+\s*=/gi, 'data-removed=')
    .replace(/javascript:/gi, '');
}
import { X, Sparkles, Zap, Edit2, Swords, Users, Shield, ChevronDown, ChevronRight, BookOpen, Tag } from 'lucide-react';
import { FoundryJournalPicker } from './FoundryJournalPicker';
import { cn, clean5eTags } from '../lib/utils';
import { getSpellIcon } from '../lib/spellIcons';
import { Combatant, MonsterAction, Spell, EncounterNotes } from '../types';
import { getSpellSaveDc, hpTone } from '../lib/combatantUtils';
import { CR_TABLE } from '../constants/crTable';
import { AvatarImg } from './AvatarImg';
import { CONDITIONS } from '../constants';
import { CONDITION_TONE_CLASS, conditionTone } from '../lib/conditionTone';

type ActionTab = 'attacks' | 'abilities' | 'spells';
const STATS_OPEN_KEY = 'details-stats-open';

type SpellType = 'attack' | 'save' | 'heal' | 'buff' | 'utility';
type SpellTarget = 'self' | 'touch' | 'aoe' | 'ally' | 'enemy' | 'any';

function classifySpell(s: Spell): { isConcentration: boolean; type: SpellType; target: SpellTarget } {
  const desc = s.description.toLowerCase();
  const dur  = (s.duration ?? '').toLowerCase();
  const rng  = (s.range   ?? '').toLowerCase();

  const isConcentration = /\bconcentration\b/.test(dur);

  const isAttack = /\bspell attack\b|\battack roll\b|\branged spell attack\b|\bmelee spell attack\b/.test(desc);
  const isSave   = /\bsaving throw\b|\bmust (make|succeed on)/.test(desc);
  const isHeal   = /\bregain.{0,30}hit point|hit point.{0,20}regain|\bheals?\b.{0,20}\bhit\b/.test(desc);
  const isBuff   = !isAttack && !isSave && !isHeal && (
    /\badvantage\b.{0,40}\b(attack|ability|saving)\b|\bresistance\b.{0,30}\bdamage\b|\bbonus\b.{0,30}\b(ac|armor|attack|save|check)\b|\btemporary hit point\b/.test(desc) ||
    ['abjuration', 'enchantment'].includes(s.school.toLowerCase())
  );

  const type: SpellType = isHeal ? 'heal' : isAttack ? 'attack' : isSave ? 'save' : isBuff ? 'buff' : 'utility';

  const isSelf   = rng === 'self' || rng.startsWith('self (');
  const isTouch  = rng === 'touch';
  const isAoe    = /\b\d+.?-?foot.*(radius|cone|cube|line|sphere|cylinder)\b|\beach (creature|target)\b|\ball creature/.test(desc) || /\b(cone|radius|cube|line|sphere)\b/.test(rng);
  const isAlly   = /\bwilling creature\b|\bfriendly (creature|target)\b/.test(desc);
  const isEnemy  = (isAttack || isSave) && !isAlly && !isSelf;

  const target: SpellTarget = isSelf ? 'self' : isTouch ? 'touch' : isAoe ? 'aoe' : isAlly ? 'ally' : isEnemy ? 'enemy' : 'any';

  return { isConcentration, type, target };
}

const SPELL_TYPE_STYLE: Record<SpellType, { label: string; cls: string; title: string }> = {
  attack:  { label: 'ATK',  cls: 'bg-rose-500/20 text-rose-400',    title: 'Requires attack roll' },
  save:    { label: 'SAV',  cls: 'bg-amber-500/20 text-amber-400',  title: 'Targets must make a saving throw' },
  heal:    { label: 'HEL',  cls: 'bg-emerald-500/20 text-emerald-400', title: 'Restores hit points' },
  buff:    { label: 'BUFF', cls: 'bg-sky-500/20 text-sky-400',      title: 'Buffs / support effect' },
  utility: { label: 'UTIL', cls: 'bg-white/5 text-on-surface-variant',      title: 'Utility / other' },
};

const SPELL_TARGET_STYLE: Record<SpellTarget, { label: string; cls: string; title: string } | null> = {
  self:   { label: 'SELF',  cls: 'bg-primary/15 text-primary/70',       title: 'Targets self only' },
  touch:  { label: 'TCH',   cls: 'bg-primary/10 text-primary/50',       title: 'Touch range' },
  aoe:    { label: 'AOE',   cls: 'bg-orange-500/20 text-orange-400',    title: 'Area of effect' },
  ally:   { label: 'ALLY',  cls: 'bg-emerald-500/15 text-emerald-400/70', title: 'Targets willing / friendly creatures' },
  enemy:  { label: 'FOE',   cls: 'bg-rose-500/15 text-rose-400/70',     title: 'Targets enemies' },
  any:    null,
};

function ActionRow({
  item,
  category,
  spellData,
  onUse,
}: {
  item: MonsterAction;
  category: MonsterAction['category'];
  spellData?: Spell;
  onUse: () => void;
}) {
  const [open, setOpen] = React.useState(false);

  const accentColor =
    category === 'spell'   ? 'text-violet-400' :
    category === 'ability' ? 'text-amber-400'  : 'text-rose-400';

  const spellIconUrl = category === 'spell' ? getSpellIcon(item.name, spellData?.school) : null;

  const icon = spellIconUrl
    ? <img src={spellIconUrl} alt="" className="w-4 h-4 shrink-0 rounded-sm object-cover" />
    : category === 'spell'   ? <Sparkles className="w-3 h-3 shrink-0" />
    : category === 'ability' ? <Shield   className="w-3 h-3 shrink-0" />
    :                          <Zap      className="w-3 h-3 shrink-0" />;

  const hasContent = !!(spellData || item.description);
  const meta = spellData ? classifySpell(spellData) : null;
  const typeStyle   = meta ? SPELL_TYPE_STYLE[meta.type] : null;
  const targetStyle = meta ? SPELL_TARGET_STYLE[meta.target] : null;
  const actionStats = (category === 'attack' || category === 'ability') ? parseActionStats(item.description) : null;

  return (
    <div className="rounded-lg border border-white/5 overflow-hidden bg-surface-container-high">
      <div className="flex items-center gap-1.5 px-2 py-1.5">
        <button
          onClick={() => hasContent ? setOpen(o => !o) : undefined}
          className="flex items-center gap-1.5 flex-1 min-w-0 text-left"
        >
          <span className={accentColor}>{icon}</span>
          <span className="text-xs font-bold text-on-surface truncate flex-1 min-w-0">{item.name}</span>

          {/* Attack/ability stat badges */}
          {actionStats && (actionStats.hit || actionStats.damage || actionStats.dc) && (
            <div className="flex items-center gap-0.5 shrink-0">
              {actionStats.hit && (
                <span className="text-[10px] font-black px-1.5 py-0.5 rounded bg-rose-500/15 text-rose-400 leading-none" title="Attack bonus">
                  {actionStats.hit}
                </span>
              )}
              {actionStats.damage && (
                <span className="text-[10px] font-black px-1.5 py-0.5 rounded bg-amber-500/15 text-amber-400 leading-none" title="Damage">
                  {actionStats.damage}
                </span>
              )}
              {actionStats.dc && (
                <span className="text-[10px] font-black px-1.5 py-0.5 rounded bg-violet-500/15 text-violet-400 leading-none" title="Save DC">
                  {actionStats.dc}
                </span>
              )}
            </div>
          )}

          {/* Spell metadata badges */}
          {meta && (
            <div className="flex items-center gap-0.5 shrink-0">
              {spellData && (
                  <span
                    className="text-[10px] font-black px-1.5 py-0.5 rounded bg-white/5 text-on-surface-variant leading-none"
                    title={spellData.level === 0 ? 'Cantrip' : `Level ${spellData.level} spell slot`}
                  >
                    {spellData.level === 0 ? '∞' : spellData.level}
                  </span>
                )}
                {meta.isConcentration && (
                  <span
                    className="text-[10px] font-black px-1.5 py-0.5 rounded bg-violet-500/20 text-violet-400 leading-none"
                    title="Requires concentration"
                  >
                    C
                  </span>
                )}
                {typeStyle && meta.type !== 'utility' && (
                  <span
                    className={cn('text-[10px] font-black px-1.5 py-0.5 rounded leading-none', typeStyle.cls)}
                    title={typeStyle.title}
                  >
                    {typeStyle.label}
                  </span>
                )}
                {targetStyle && (
                  <span
                    className={cn('text-[10px] font-black px-1.5 py-0.5 rounded leading-none', targetStyle.cls)}
                    title={targetStyle.title}
                  >
                    {targetStyle.label}
                  </span>
                )}
            </div>
          )}

          {hasContent ? (
            open
              ? <ChevronDown  className="w-3 h-3 text-on-surface-variant shrink-0" />
              : <ChevronRight className="w-3 h-3 text-on-surface-variant shrink-0" />
          ) : null}
        </button>
        <button
          onClick={onUse}
          className={cn('text-[10px] font-bold shrink-0 px-1.5 py-0.5 rounded transition-colors',
            category === 'spell'   ? 'text-violet-400 hover:bg-violet-400/10' :
            category === 'ability' ? 'text-amber-400 hover:bg-amber-400/10'  :
                                     'text-rose-400 hover:bg-rose-400/10'
          )}
        >
          ▶
        </button>
      </div>
      {open && (
        <div className="px-2 pb-2 space-y-1.5 border-t border-white/5 pt-1.5">
          {spellData && (
            <>
              <div className="flex items-center gap-1.5 flex-wrap mb-1">
                <span className="text-[10px] font-black text-on-surface-variant uppercase tracking-wide">
                  {spellData.level === 0 ? 'Cantrip' : `Level ${spellData.level}`} · {spellData.school}
                </span>
                {meta?.isConcentration && (
                  <span className="text-[10px] font-bold px-1.5 py-0.5 rounded-full bg-violet-500/20 text-violet-400">Concentration</span>
                )}
                {typeStyle && meta?.type !== 'utility' && (
                  <span className={cn('text-[10px] font-bold px-1.5 py-0.5 rounded-full', typeStyle.cls)}>{typeStyle.title}</span>
                )}
                {targetStyle && (
                  <span className={cn('text-[10px] font-bold px-1.5 py-0.5 rounded-full', targetStyle.cls)}>{targetStyle.title}</span>
                )}
              </div>
              <div className="grid grid-cols-2 gap-x-2 gap-y-1">
                {[
                  { label: 'Cast',       value: spellData.time },
                  { label: 'Range',      value: spellData.range },
                  { label: 'Duration',   value: spellData.duration },
                  { label: 'Components', value: spellData.components },
                ].map(({ label, value }) => value ? (
                  <div key={label}>
                    <p className="text-[10px] text-outline uppercase tracking-widest">{label}</p>
                    <p className="text-[11px] text-on-surface-variant leading-tight truncate">{value}</p>
                  </div>
                ) : null)}
              </div>
              <div
                className="prose-desc text-[11px] text-outline/80 leading-relaxed"
                dangerouslySetInnerHTML={{ __html: sanitizeHtml(clean5eTags(spellData.description)) }}
              />
              {spellData.higherLevels && (
                <div className="pt-1 border-t border-white/5">
                  <p className="text-[10px] font-bold text-outline uppercase tracking-widest mb-0.5">At Higher Levels</p>
                  <p className="text-[11px] text-outline/70 leading-relaxed">{clean5eTags(spellData.higherLevels)}</p>
                </div>
              )}
            </>
          )}
          {!spellData && item.description && (
            <p
              className="prose-desc text-[11px] text-outline/80 leading-relaxed"
              dangerouslySetInnerHTML={{ __html: sanitizeHtml(clean5eTags(item.description)) }}
            />
          )}
        </div>
      )}
    </div>
  );
}

function parseActionStats(description: string): { hit: string | null; damage: string | null; dc: string | null } {
  const hitMatch = description.match(/([+-]\d+)\s+to\s+hit/i);
  const damageMatch = description.match(/(\d+d\d+(?:\s*[+-]\s*\d+)?)\s+(\w+)\s+damage/i);
  const dcMatch = description.match(/DC\s+(\d+)\s+(\w+)\s+saving/i);
  return {
    hit: hitMatch ? hitMatch[1] : null,
    damage: damageMatch ? `${damageMatch[1]} ${damageMatch[2]}` : null,
    dc: dcMatch ? `DC ${dcMatch[1]} ${dcMatch[2].slice(0, 3).toUpperCase()}` : null,
  };
}

function parseSpellcastingInfo(combatant: Combatant): { dc: number | null; attackBonus: number | null } {
  const allText = [...(combatant.abilities ?? []), ...(combatant.actions ?? []), ...(combatant.spells ?? [])]
    .map(a => a.description).join(' ');
  const atkMatch = allText.match(/\+(\d+) to hit with spell attack/i);
  return {
    dc: getSpellSaveDc(combatant),
    attackBonus: atkMatch ? Number(atkMatch[1]) : null,
  };
}

interface RightSidebarProps {
  selectedCombatant: Combatant | null;
  selectedDisplayName?: string;
  setSelectedCombatantId: (id: string | null) => void;
  isEncounterActive: boolean;
  handleNextTurn: () => void;
  setEditingCombatantId: (id: string) => void;
  setIsEditModalOpen: (open: boolean) => void;
  setIsStatusModalOpen: (open: boolean) => void;
  setQuickActionCombatantId: (id: string) => void;
  setQuickActionMode?: (mode: 'damage' | 'heal' | 'tempHp') => void;
  setIsQuickActionModalOpen: (open: boolean) => void;
  currentEncounterId: string | null;
  activeTab: string;
  onUseAction: (action: MonsterAction, actor: Combatant) => void;
  spellLibrary?: Spell[];
  onUseFeature?: (combatantId: string, featureId: string) => void;
  onUpdate?: (updated: Combatant) => void;
  isAdmin?: boolean;
  encounterNotes: EncounterNotes;
  notesLoaded?: boolean;
  onUpdateNotes: (notes: EncounterNotes) => void;
  sidebarView: 'details' | 'notes';
  onSetSidebarView: (view: 'details' | 'notes') => void;
  isMobileOpen?: boolean;
  onMobileClose?: () => void;
  /** Switches to a tab and scrolls it into view; a new nonce repeats the request. */
  focusRequest?: { tab: ActionTab; nonce: number } | null;
}

export const RightSidebar: React.FC<RightSidebarProps> = ({
  selectedCombatant,
  selectedDisplayName,
  setSelectedCombatantId,
  isEncounterActive,
  handleNextTurn,
  setEditingCombatantId,
  setIsEditModalOpen,
  setIsStatusModalOpen,
  setQuickActionCombatantId,
  setIsQuickActionModalOpen,
  setQuickActionMode,
  currentEncounterId,
  activeTab,
  onUseAction,
  spellLibrary,
  onUseFeature,
  onUpdate,
  isAdmin,
  encounterNotes,
  notesLoaded = true,
  onUpdateNotes,
  sidebarView,
  onSetSidebarView,
  isMobileOpen,
  onMobileClose,
  focusRequest,
}) => {
  const [customAction, setCustomAction] = React.useState('');
  const [actionTab, setActionTab] = React.useState<ActionTab>('attacks');
  const [showJournalPicker, setShowJournalPicker] = React.useState(false);
  const [search, setSearch] = React.useState('');
  const [spellGrouped, setSpellGrouped] = React.useState(true);
  const [collapsedLevels, setCollapsedLevels] = React.useState<Set<number | 'unknown'>>(new Set());
  const [editingHp, setEditingHp] = React.useState(false);
  const [hpInput, setHpInput] = React.useState('');
  const actionTabsRef = React.useRef<HTMLDivElement>(null);
  // The tab list mounts a beat after the sheet opens (the details animate in), so retry briefly.
  const scrollTabsIntoView = React.useCallback(() => {
    let tries = 0;
    let timer: ReturnType<typeof setTimeout>;
    const attempt = () => {
      if (actionTabsRef.current) actionTabsRef.current.scrollIntoView({ block: 'start' });
      else if (tries++ < 20) timer = setTimeout(attempt, 50);
    };
    timer = setTimeout(attempt, 0);
    return () => clearTimeout(timer);
  }, []);
  // Reopening the sheet after using the Spells tab lands on the spell list, not the portrait.
  const lastTabRef = React.useRef(actionTab);
  lastTabRef.current = actionTab;
  React.useEffect(() => {
    if (!isMobileOpen || lastTabRef.current !== 'spells') return;
    return scrollTabsIntoView();
  }, [isMobileOpen, selectedCombatant?.id, scrollTabsIntoView]);
  React.useEffect(() => {
    if (!focusRequest) return;
    setActionTab(focusRequest.tab);
    setSearch('');
    return scrollTabsIntoView();
  }, [focusRequest, scrollTabsIntoView]);

  const displayedCombatant = selectedCombatant;
  // Stats, traits and quick edits fold away so the spell list starts high. Open by default
  // for players (their stats get checked most) and closed for monsters, until the DM chooses.
  const [statsPref, setStatsPref] = React.useState<boolean | null>(() => {
    try {
      const stored = localStorage.getItem(STATS_OPEN_KEY);
      return stored === null ? null : stored === '1';
    } catch { return null; }
  });
  const statsOpen = statsPref ?? displayedCombatant?.type === 'player';
  const toggleStats = () => {
    const next = !statsOpen;
    setStatsPref(next);
    try { localStorage.setItem(STATS_OPEN_KEY, next ? '1' : '0'); } catch { /* storage unavailable */ }
  };
  const isEncounterView = activeTab === 'encounters' && !!currentEncounterId;

  React.useEffect(() => {
    setEditingHp(false);
  }, [displayedCombatant?.id]);

  React.useEffect(() => {
    if (!isEncounterView || !isMobileOpen || !onMobileClose) return;
    const dismiss = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !event.defaultPrevented && !document.querySelector('[aria-modal="true"]')) {
        onMobileClose();
      }
    };
    document.addEventListener('keydown', dismiss);
    return () => document.removeEventListener('keydown', dismiss);
  }, [isEncounterView, isMobileOpen, onMobileClose]);

  if (!isEncounterView) return null;

  const attacks = displayedCombatant?.actions ?? [];
  const abilities = displayedCombatant?.abilities ?? [];
  const spells = displayedCombatant?.spells ?? [];

  const tabItems: Record<ActionTab, MonsterAction[]> = { attacks, abilities, spells };
  const tabCategory: Record<ActionTab, MonsterAction['category']> = {
    attacks: 'attack',
    abilities: 'ability',
    spells: 'spell',
  };

  const tabs: Array<{ key: ActionTab; label: string; count: number; color: string }> = [
    { key: 'attacks', label: 'Atk', count: attacks.length, color: 'text-rose-400' },
    { key: 'abilities', label: 'Abil', count: abilities.length, color: 'text-amber-400' },
    { key: 'spells', label: 'Spells', count: spells.length, color: 'text-violet-400' },
  ];

  const filtered = tabItems[actionTab].filter(i =>
    !search || i.name.toLowerCase().includes(search.toLowerCase())
  );

  // ── Spell enrichment + filter + grouping ──────────────────────────────────
  type EnrichedSpell = { item: MonsterAction; spellData: Spell | undefined; meta: ReturnType<typeof classifySpell> | null };

  const enrichedSpells: EnrichedSpell[] = spells.map(item => {
    const spellData = spellLibrary?.find(s => s.name.toLowerCase() === item.name.toLowerCase());
    return { item, spellData, meta: spellData ? classifySpell(spellData) : null };
  });


  const spellChipFiltered = enrichedSpells.filter(({ item }) =>
    !search || item.name.toLowerCase().includes(search.toLowerCase())
  );

  // Group by level
  const spellGroups = new Map<number | 'unknown', EnrichedSpell[]>();
  for (const entry of spellChipFiltered) {
    const lvl: number | 'unknown' = entry.spellData?.level ?? 'unknown';
    if (!spellGroups.has(lvl)) spellGroups.set(lvl, []);
    spellGroups.get(lvl)!.push(entry);
  }
  const sortedSpellGroups = [...spellGroups.entries()].sort(([a], [b]) => {
    if (a === 'unknown') return 1;
    if (b === 'unknown') return -1;
    return (a as number) - (b as number);
  });


  return (
    <>
      {isMobileOpen && (
        <div
          className="fixed inset-0 z-[55] bg-black/60 lg:hidden"
          onClick={onMobileClose}
        />
      )}
    <aside id="combatant-details" aria-label="Combatant details" className={cn(
      "bg-surface-container-lowest border-outline-variant/15 flex-col lg:flex lg:w-[clamp(22rem,calc(22rem+(100vw-1024px)*0.18),26rem)] lg:border-l lg:h-full lg:sticky lg:top-0",
      isMobileOpen
        ? "flex shrink-0 max-lg:fixed max-lg:inset-x-0 max-lg:bottom-0 max-lg:z-[60] max-lg:h-[80dvh] max-lg:w-full max-lg:rounded-t-2xl max-lg:border-t max-lg:shadow-2xl pb-safe"
        : "max-lg:hidden"
    )}>
      {isMobileOpen && (
        <div className="flex items-center justify-between border-b border-outline-variant px-3 lg:hidden">
          <span className="text-sm font-bold text-on-surface">Details</span>
          <button type="button" onClick={onMobileClose} aria-label="Close details" className="grid min-h-11 min-w-11 place-items-center rounded-lg text-on-surface-variant hover:bg-surface-container-high hover:text-on-surface">
            <X className="size-5" />
          </button>
        </div>
      )}
      <div className="flex flex-col flex-1 min-h-0 h-full overflow-hidden">
        {/* Details / Notes tab toggle */}
        <div className="flex border-b border-outline/10 shrink-0">
          <button
            onClick={() => onSetSidebarView('details')}
            className={`flex-1 min-h-11 py-1.5 text-xs font-bold transition-colors ${
              sidebarView === 'details'
                ? 'text-on-surface border-b-2 border-primary'
                : 'text-on-surface-variant hover:text-on-surface'
            }`}
          >
            Details
          </button>
          <button
            onClick={() => onSetSidebarView('notes')}
            className={`flex-1 min-h-11 py-1.5 text-xs font-bold transition-colors relative ${
              sidebarView === 'notes'
                ? 'text-on-surface border-b-2 border-primary'
                : 'text-on-surface-variant hover:text-on-surface'
            }`}
          >
            Notes
            {(encounterNotes.general.trim() || encounterNotes.rounds.some(r => r.text.trim() || r.readout?.trim())) && (
              <span className="absolute top-1.5 right-3 w-1.5 h-1.5 rounded-full bg-primary" />
            )}
          </button>
        </div>
        {sidebarView === 'notes' ? (
                <fieldset disabled={!notesLoaded} className="flex-1 min-w-0 overflow-y-auto p-3 space-y-4">
                  {!notesLoaded && <p role="status" className="text-xs text-outline">Loading encounter notes…</p>}
                  <div>
                    <div className="flex items-center justify-between mb-1">
                      <span className="text-[10px] font-black uppercase tracking-widest text-outline">General</span>
                      <button
                        onClick={() => setShowJournalPicker(true)}
                        title="Import from Foundry journal"
                        className="flex items-center gap-1 text-[10px] text-on-surface-variant hover:text-amber-400 transition-colors"
                      >
                        <BookOpen className="w-3 h-3" />
                        Foundry
                      </button>
                    </div>
                    <textarea
                      value={encounterNotes.general}
                      onChange={e => onUpdateNotes({ ...encounterNotes, general: e.target.value })}
                      placeholder="Notes for this encounter…"
                      rows={4}
                      className="w-full bg-surface-container-highest border border-outline/20 rounded-lg px-2 py-1.5 text-xs text-on-surface resize-none focus:outline-none focus:border-primary/50 placeholder:text-outline/40"
                    />
                  </div>

                  <div>
                    <span className="text-[10px] font-black uppercase tracking-widest text-outline block mb-2">Rounds</span>
                    <div className="space-y-2">
                      {encounterNotes.rounds
                        .slice()
                        .sort((a, b) => a.round - b.round)
                        .map((rn) => (
                          <div key={rn.round} className="flex gap-1.5 items-start">
                            <input
                              type="number"
                              min={1}
                              aria-label={`Round number for round ${rn.round}`}
                              value={rn.round}
                              onChange={e => {
                                const newRound = Number(e.target.value);
                                if (!Number.isInteger(newRound) || newRound < 1) return;
                                if (encounterNotes.rounds.some(r => r.round !== rn.round && r.round === newRound)) return;
                                const updated = encounterNotes.rounds.map(r =>
                                  r.round === rn.round ? { ...r, round: newRound } : r
                                );
                                onUpdateNotes({ ...encounterNotes, rounds: updated });
                              }}
                              className="w-8 bg-surface-container-highest border border-outline/20 rounded px-1 py-1 text-xs text-on-surface text-center focus:outline-none focus:border-primary/50"
                            />
                            <div className="flex-1 min-w-0 space-y-2">
                              <label className="block text-[10px] font-bold text-sky-300">
                                Readout
                                <textarea
                                  aria-label={`Readout for round ${rn.round}`}
                                  value={rn.readout ?? ''}
                                  onChange={e => onUpdateNotes({ ...encounterNotes, rounds: encounterNotes.rounds.map(r =>
                                    r.round === rn.round ? { ...r, readout: e.target.value } : r
                                  ) })}
                                  placeholder="Read aloud to the players…"
                                  rows={3}
                                  className="mt-1 w-full bg-sky-500/5 border border-sky-400/30 rounded-lg px-2 py-1 text-xs font-normal text-on-surface resize-y focus:outline-none focus:border-sky-400 placeholder:text-outline/40"
                                />
                              </label>
                              <label className="block text-[10px] font-bold text-amber-300">
                                NPC actions
                                <textarea
                                  aria-label={`NPC actions for round ${rn.round}`}
                                  value={rn.text}
                                  onChange={e => onUpdateNotes({ ...encounterNotes, rounds: encounterNotes.rounds.map(r =>
                                    r.round === rn.round ? { ...r, text: e.target.value } : r
                                  ) })}
                                  placeholder={`Round ${rn.round} NPC actions…`}
                                  rows={3}
                                  className="mt-1 w-full bg-amber-500/5 border border-amber-400/30 rounded-lg px-2 py-1 text-xs font-normal text-on-surface resize-y focus:outline-none focus:border-amber-400 placeholder:text-outline/40"
                                />
                              </label>
                            </div>
                            <button
                              onClick={() => {
                                const updated = encounterNotes.rounds.filter(r => r.round !== rn.round);
                                onUpdateNotes({ ...encounterNotes, rounds: updated });
                              }}
                              className="text-on-surface-variant hover:text-error transition-colors mt-1 shrink-0"
                              title="Remove round"
                            >
                              ×
                            </button>
                          </div>
                        ))}
                    </div>
                    <button
                      onClick={() => {
                        const maxRound = encounterNotes.rounds.length > 0
                          ? Math.max(...encounterNotes.rounds.map(r => r.round))
                          : 0;
                        onUpdateNotes({
                          ...encounterNotes,
                          rounds: [...encounterNotes.rounds, { round: maxRound + 1, text: '' }],
                        });
                      }}
                      className="mt-2 w-full py-1 text-xs text-on-surface-variant hover:text-on-surface border border-dashed border-outline/20 hover:border-outline/40 rounded-lg transition-colors"
                    >
                      + Add round
                    </button>
                  </div>
                </fieldset>
              ) : (
          <AnimatePresence mode="wait">
            {displayedCombatant ? (
              <motion.div
                key={displayedCombatant.id}
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -10 }}
                className="flex flex-col flex-1 min-h-0 overflow-y-auto custom-scrollbar"
              >
              {/* Header */}
              <div className="p-2.5 shrink-0">
                {/* Name row */}
                <div className="flex justify-between items-start mb-2">
                  <div className="min-w-0 pr-2">
                    <h2 className="text-base font-headline font-bold text-on-surface leading-tight truncate">
                      {selectedDisplayName ?? displayedCombatant.name}
                    </h2>
                    <p className="text-primary font-label text-[10px] uppercase truncate">{displayedCombatant.subtitle}</p>
                  </div>
                  <button type="button" onClick={() => setSelectedCombatantId(null)} aria-label="Clear selected combatant" className="hidden lg:block text-outline hover:text-on-surface transition-colors shrink-0">
                    <X className="w-4 h-4" />
                  </button>
                </div>

                {/* Portrait + key stats side by side */}
                <div className="flex gap-2 mb-2">
                  <div className="relative rounded-xl overflow-hidden shrink-0 w-14 h-14">
                    <AvatarImg src={displayedCombatant.avatar} name={displayedCombatant.name} className="w-14 h-14 text-xl" />
                    <div className="absolute inset-0 bg-gradient-to-t from-black/40 to-transparent" />
                  </div>
                  <div className="flex-1 min-w-0 space-y-1">
                    {/* HP */}
                    <div>
                      <div className="flex justify-between items-baseline mb-0.5">
                        <span className="text-[10px] font-bold text-outline uppercase tracking-wider">HP</span>
                        <span className="text-[11px] font-bold tabular-nums flex items-baseline gap-0.5">
                          {editingHp ? (
                            <input
                              autoFocus
                              type="number"
                              value={hpInput}
                              onChange={e => setHpInput(e.target.value)}
                              onBlur={() => {
                                const v = Math.max(0, Math.min(parseInt(hpInput) || 0, displayedCombatant.hp.max));
                                onUpdate?.({ ...displayedCombatant, hp: { ...displayedCombatant.hp, current: v } });
                                setEditingHp(false);
                              }}
                              onKeyDown={e => {
                                if (e.key === 'Enter') e.currentTarget.blur();
                                if (e.key === 'Escape') setEditingHp(false);
                              }}
                              className="w-10 text-sm font-black text-on-surface bg-transparent border-b border-primary focus:outline-none text-center"
                            />
                          ) : (
                            <button
                              onClick={() => { setHpInput(String(displayedCombatant.hp.current)); setEditingHp(true); }}
                              title="Click to edit HP"
                              className="font-black text-sm text-on-surface hover:text-primary transition-colors cursor-pointer"
                            >
                              {displayedCombatant.hp.current}
                            </button>
                          )}
                          <span className="text-on-surface-variant">/{displayedCombatant.hp.max}</span>
                          {(displayedCombatant.tempHp ?? 0) > 0 && (
                            <span className="text-sky-400 ml-0.5">+{displayedCombatant.tempHp}</span>
                          )}
                        </span>
                      </div>
                      <div className="h-1.5 bg-white/5 rounded-full overflow-hidden">
                        <div
                          className={cn('h-full rounded-full transition-all duration-500', {
                            healthy: 'bg-emerald-400', wounded: 'bg-amber-400', critical: 'bg-red-400', down: 'bg-red-400',
                          }[hpTone(displayedCombatant)])}
                          style={{ width: `${Math.max(0, Math.min(100, (displayedCombatant.hp.current / displayedCombatant.hp.max) * 100))}%` }}
                        />
                      </div>
                    </div>
                    {/* AC + Speed */}
                    <div className="flex gap-1.5">
                      <div className="flex items-center gap-1 bg-white/5 rounded-md px-2 py-1 flex-1">
                        <Shield className="w-2.5 h-2.5 text-on-surface-variant shrink-0" />
                        <span className="text-[11px] font-bold">{displayedCombatant.ac}</span>
                        <span className="text-[10px] text-on-surface-variant ml-0.5">AC</span>
                      </div>
                      {displayedCombatant.speed && (
                        <div className="flex items-center gap-1 bg-white/5 rounded-md px-2 py-1 flex-1 min-w-0">
                          <span className="text-[10px] text-on-surface-variant shrink-0">SPD</span>
                          <span className="text-[10px] font-bold truncate">{displayedCombatant.speed}</span>
                        </div>
                      )}
                    </div>
                  </div>
                </div>

                {displayedCombatant.type === 'player' && (() => {
                  const slots = Object.entries(displayedCombatant.spellSlots ?? {})
                    .sort(([a], [b]) => Number(a) - Number(b))
                    .filter(([, slot]) => !!slot && slot.total > 0);
                  if (slots.length === 0) return null;
                  return (
                    <div className="mb-1.5" role="group" aria-label="Spell slots">
                      <p className="mb-1 text-[10px] font-bold uppercase tracking-[0.1em] text-on-surface-variant">Spell slots</p>
                      {/* One compact chip per level that wraps: the level numeral, then a pip per slot.
                          Each pip is a full-height (44px) tap target; filled = available. */}
                      <div className="flex flex-wrap gap-1">
                        {slots.map(([level, slot]) => slot ? (
                          <div
                            key={level}
                            role="group"
                            aria-label={`Level ${level}: ${slot.total - slot.used} of ${slot.total} slots left`}
                            className={cn('flex h-11 items-center rounded-lg border pl-2 pr-0.5', slot.used >= slot.total ? 'border-outline-variant bg-transparent' : 'border-violet-400/30 bg-violet-400/10')}
                          >
                            <span className={cn('mr-0.5 font-headline text-sm font-black tabular-nums', slot.used >= slot.total ? 'text-on-surface-variant' : 'text-violet-200')}>{level}</span>
                            {Array.from({ length: slot.total }, (_, i) => {
                              const available = i < slot.total - slot.used;
                              const label = `${available ? 'Spend' : 'Restore'} level ${level} spell slot`;
                              return (
                                <button
                                  key={i}
                                  type="button"
                                  aria-label={label}
                                  title={label}
                                  onClick={() => onUpdate?.({ ...displayedCombatant, spellSlots: { ...displayedCombatant.spellSlots, [level]: { ...slot, used: Math.max(0, Math.min(slot.total, slot.used + (available ? 1 : -1))) } } })}
                                  className="grid h-11 w-4 place-items-center rounded focus-visible:outline-2 focus-visible:outline-violet-300"
                                >
                                  <span className={cn('size-2.5 rounded-full border border-violet-400', available && 'bg-violet-400')} />
                                </button>
                              );
                            })}
                          </div>
                        ) : null)}
                      </div>
                    </div>
                  );
                })()}

                {/* Conditions */}
                {displayedCombatant.conditions.length > 0 && (
                  <div className="flex flex-wrap gap-1 mb-1.5">
                    {displayedCombatant.conditions.map(cId => {
                      const condition = CONDITIONS.find(c => c.id === cId);
                      return condition ? (
                        <span key={cId} className={cn('rounded-md border px-1.5 py-0.5 text-[11px] font-bold uppercase tracking-wide', CONDITION_TONE_CLASS[conditionTone(cId)])}>
                          {condition.name}
                        </span>
                      ) : null;
                    })}
                  </div>
                )}


                <button
                  type="button"
                  aria-expanded={statsOpen}
                  aria-controls="combatant-stats"
                  onClick={toggleStats}
                  className="mb-1.5 flex min-h-11 w-full items-center gap-2 rounded-lg border border-outline-variant px-3 text-xs font-bold text-on-surface-variant transition-colors hover:bg-surface-container-high hover:text-on-surface"
                >
                  Stats, saves and quick edits
                  <ChevronDown className={cn('ml-auto size-4 transition-transform', statsOpen && 'rotate-180')} aria-hidden="true" />
                </button>
                {statsOpen && <div id="combatant-stats">
                {/* Vulnerabilities / Resistances / Immunities */}
                {displayedCombatant.type !== 'player' && (() => {
                  const vuln = displayedCombatant.vulnerabilities ?? [];
                  const res  = displayedCombatant.resistances ?? [];
                  const dimm = displayedCombatant.damageImmunities ?? [];
                  const cimm = displayedCombatant.conditionImmunities ?? [];
                  if (!vuln.length && !res.length && !dimm.length && !cimm.length) {
                     return (
                       <div className="mb-2 px-2.5 py-1.5 rounded-lg border border-white/5 bg-white/2 flex items-center gap-1.5">
                         <span className="text-[10px] text-on-surface-variant uppercase tracking-widest font-semibold">No damage traits</span>
                       </div>
                     );
                   }
                  return (
                    <div className="mb-2 rounded-xl overflow-hidden border border-white/8 divide-y divide-white/5">
                      {vuln.length > 0 && (
                        <div className="flex flex-wrap items-center gap-2 px-2.5 py-2 bg-rose-500/10">
                          <span className="text-[10px] font-black uppercase tracking-widest text-rose-400 shrink-0">V</span>
                          <div className="flex flex-wrap gap-1">
                            {vuln.map(v => <span key={v} className="px-2 py-0.5 rounded-md text-[11px] font-bold text-rose-200 bg-rose-500/25 capitalize">{v}</span>)}
                          </div>
                        </div>
                      )}
                      {res.length > 0 && (
                        <div className="flex flex-wrap items-center gap-2 px-2.5 py-2 bg-sky-500/10">
                          <span className="text-[10px] font-black uppercase tracking-widest text-sky-400 shrink-0">R</span>
                          <div className="flex flex-wrap gap-1">
                            {res.map(r => <span key={r} className="px-2 py-0.5 rounded-md text-[11px] font-bold text-sky-200 bg-sky-500/25 capitalize">{r}</span>)}
                          </div>
                        </div>
                      )}
                      {dimm.length > 0 && (
                        <div className="flex flex-wrap items-center gap-2 px-2.5 py-2 bg-purple-500/10">
                          <span className="text-[10px] font-black uppercase tracking-widest text-purple-400 shrink-0">I</span>
                          <div className="flex flex-wrap gap-1">
                            {dimm.map(i => <span key={i} className="px-2 py-0.5 rounded-md text-[11px] font-bold text-purple-200 bg-purple-500/25 capitalize">{i}</span>)}
                          </div>
                        </div>
                      )}
                      {cimm.length > 0 && (
                        <div className="flex flex-wrap items-center gap-2 px-2.5 py-2 bg-amber-500/10">
                          <span className="text-[10px] font-black uppercase tracking-widest text-amber-400 shrink-0">C</span>
                          <div className="flex flex-wrap gap-1">
                            {cimm.map(i => <span key={i} className="px-2 py-0.5 rounded-md text-[11px] font-bold text-amber-200 bg-amber-500/25 capitalize">{i}</span>)}
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })()}

                {/* Ability scores */}
                {displayedCombatant.stats && (
                  <div className="grid grid-cols-6 gap-px mb-2 bg-white/3 rounded-lg overflow-hidden border border-white/5">
                    {(['str','dex','con','int','wis','cha'] as const).map(stat => {
                      const val = displayedCombatant.stats[stat];
                      const mod = Number.isFinite(val) ? Math.floor((val - 10) / 2) : null;
                      return (
                        <div key={stat} className="text-center py-1 bg-surface-container-low">
                          <p className="text-[10px] font-bold text-on-surface-variant uppercase tracking-wide">{stat}</p>
                          <p className="text-[11px] font-bold text-on-surface leading-tight">{val ?? "—"}</p>
                          <p className="text-[10px] text-on-surface-variant">{mod === null ? '' : mod >= 0 ? `+${mod}` : mod}</p>
                        </div>
                      );
                    })}
                  </div>
                )}

                {/* Combat stats: CR (editable) + derived stats + spell casting info */}
                {(() => {
                  const crMatch = displayedCombatant.subtitle?.match(/\bCR\s+([\d\/]+)/i);
                  const crKey = crMatch ? crMatch[1] : null;
                  const crStats = crKey ? CR_TABLE[crKey] : null;
                  const { dc: spellDc, attackBonus } = parseSpellcastingInfo(displayedCombatant);
                  const derivedItems = [
                    crStats              && { label: 'Prof',      value: `+${crStats.profBonus}` },
                    crStats              && { label: 'Save DC',   value: String(crStats.saveDC) },
                    crStats              && { label: 'XP',        value: crStats.xp.toLocaleString() },
                    spellDc !== null     && { label: 'Spell DC',  value: String(spellDc) },
                    attackBonus !== null && { label: 'Spell Atk', value: `+${attackBonus}` },
                  ].filter(Boolean) as { label: string; value: string }[];

                  const CR_OPTIONS = ['0','1/8','1/4','1/2','1','2','3','4','5','6','7','8','9','10','11','12','13','14','15','16','17','18','19','20','21','22','23','24','25','26','27','28','29','30'];

                  const handleCrChange = (newCr: string) => {
                    if (!onUpdate) return;
                    const sub = displayedCombatant.subtitle;
                    const newSubtitle = /\bCR\s+[\d\/]+/i.test(sub)
                      ? sub.replace(/\bCR\s+[\d\/]+/i, `CR ${newCr}`)
                      : sub ? `${sub}, CR ${newCr}` : `CR ${newCr}`;

                    const newCrStats = CR_TABLE[newCr];
                    const oldCrStats = crKey ? CR_TABLE[crKey] : null;
                    if (newCrStats && oldCrStats) {
                      const hpRatio = ((newCrStats.hpMin + newCrStats.hpMax) / 2) / ((oldCrStats.hpMin + oldCrStats.hpMax) / 2);
                      const acOffset = newCrStats.acSuggested - oldCrStats.acSuggested;
                      const newMax = Math.max(1, Math.round(displayedCombatant.hp.max * hpRatio));
                      const newCurrent = Math.max(0, Math.round(displayedCombatant.hp.current * hpRatio));
                      const newAc = displayedCombatant.ac + acOffset;
                      onUpdate({ ...displayedCombatant, subtitle: newSubtitle, hp: { current: newCurrent, max: newMax }, ac: newAc });
                    } else {
                      onUpdate({ ...displayedCombatant, subtitle: newSubtitle });
                    }
                  };

                  if (derivedItems.length === 0 && !displayedCombatant.subtitle?.match(/\bCR\b/i) && displayedCombatant.type !== 'monster') return null;

                  return (
                    <div className="mb-2 space-y-1">
                      {/* CR row */}
                      <div className="flex items-center gap-1.5 bg-white/3 rounded-lg border border-white/5 px-2 py-1">
                        <span className="text-[10px] font-bold text-on-surface-variant uppercase tracking-wide shrink-0">CR</span>
                        <select
                          value={crKey ?? ''}
                          onChange={e => handleCrChange(e.target.value)}
                          onClick={e => e.stopPropagation()}
                          className="flex-1 bg-transparent text-[11px] font-bold text-violet-300 focus:outline-none cursor-pointer appearance-none"
                        >
                          <option value="" disabled>—</option>
                          {CR_OPTIONS.map(cr => (
                            <option key={cr} value={cr} className="bg-[#1a1c24] text-white">CR {cr}</option>
                          ))}
                        </select>
                        {crStats && (
                          <span className="text-[10px] text-on-surface-variant shrink-0">{crStats.xp.toLocaleString()} XP</span>
                        )}
                      </div>
                      {/* Derived stats */}
                      {derivedItems.length > 0 && (
                        <div className="grid gap-px bg-white/3 rounded-lg overflow-hidden border border-white/5"
                          style={{ gridTemplateColumns: `repeat(${Math.min(derivedItems.length, 5)}, 1fr)` }}>
                          {derivedItems.map(({ label, value }) => (
                            <div key={label} className="text-center py-1 bg-surface-container-low">
                              <p className="text-[10px] font-bold text-on-surface-variant uppercase tracking-wide leading-tight">{label}</p>
                              <p className="text-[11px] font-bold text-violet-300 leading-tight">{value}</p>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  );
                })()}

                {/* Class Features */}
                {Object.keys(displayedCombatant.featureUses ?? {}).length > 0 && (
                  <div className="mb-1.5 px-0 py-1 border-t border-outline-variant/10">
                    <span className="text-[10px] font-black uppercase tracking-widest text-outline block mb-1">Class Features</span>
                    <div className="space-y-1">
                      {Object.entries(displayedCombatant.featureUses ?? {}).map(([featureId, feat]) => {
                        if (!feat) return null;
                        const remaining = feat.total - feat.used;
                        return (
                          <div key={featureId} className="flex items-center gap-1.5">
                            <span className="text-[10px] text-on-surface-variant truncate flex-1 min-w-0" title={feat.name}>{feat.name}</span>
                            <div className="flex shrink-0 flex-wrap gap-0.5" aria-hidden="true">
                              {Array.from({ length: feat.total }).map((_, i) => (
                                <span key={i} className={cn('size-2.5 rounded-sm border', i < remaining ? 'border-amber-400/60 bg-amber-400/70' : 'border-outline/30')} />
                              ))}
                            </div>
                            <span className="shrink-0 text-[10px] tabular-nums text-on-surface-variant">{remaining}/{feat.total}</span>
                            <button
                              type="button"
                              disabled={remaining <= 0}
                              onClick={() => onUseFeature?.(displayedCombatant.id, featureId)}
                              aria-label={`Use ${feat.name}`}
                              className="min-h-11 shrink-0 rounded-lg px-2 text-xs font-semibold text-on-surface hover:bg-surface-container-high disabled:opacity-40"
                            >Use</button>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}

                {/* Compact action row: labelled, 44px, neutral except the damage action */}
                <div className="mb-1.5 grid grid-cols-3 gap-1.5">
                  <button
                    onClick={() => { setQuickActionMode?.('damage'); setQuickActionCombatantId(displayedCombatant.id); setIsQuickActionModalOpen(true); }}
                    className="flex min-h-11 items-center justify-center gap-1.5 rounded-lg border border-red-400/40 bg-red-400/10 text-xs font-bold text-red-200 transition-colors hover:bg-red-400/20"
                  >
                    <Swords className="size-4" aria-hidden="true" /> HP
                  </button>
                  <button
                    onClick={() => { setEditingCombatantId(displayedCombatant.id); setIsStatusModalOpen(true); }}
                    className="flex min-h-11 items-center justify-center gap-1.5 rounded-lg border border-outline-variant text-xs font-bold text-on-surface transition-colors hover:bg-surface-container-high"
                  >
                    <Tag className="size-4 text-on-surface-variant" aria-hidden="true" /> Conditions
                  </button>
                  <button
                    onClick={() => { setEditingCombatantId(displayedCombatant.id); setIsEditModalOpen(true); }}
                    className="flex min-h-11 items-center justify-center gap-1.5 rounded-lg border border-outline-variant text-xs font-bold text-on-surface transition-colors hover:bg-surface-container-high"
                  >
                    <Edit2 className="size-4 text-on-surface-variant" aria-hidden="true" /> Edit
                  </button>
                  {displayedCombatant.type !== 'player' && (
                    <button
                      onClick={() => onUpdate?.({ ...displayedCombatant, isFriendly: !displayedCombatant.isFriendly })}
                      aria-pressed={!!displayedCombatant.isFriendly}
                      className={cn(
                        'col-span-3 flex min-h-11 items-center justify-center gap-1.5 rounded-lg border text-xs font-bold transition-colors',
                        displayedCombatant.isFriendly
                          ? 'border-emerald-400/50 bg-emerald-400/15 text-emerald-200'
                          : 'border-outline-variant text-on-surface hover:bg-surface-container-high',
                      )}
                    >
                      <Shield className={cn('size-4', displayedCombatant.isFriendly ? 'text-emerald-300' : 'text-on-surface-variant')} aria-hidden="true" />
                      {displayedCombatant.isFriendly ? 'Friendly' : 'Mark friendly'}
                    </button>
                  )}
                </div>
                </div>}
              </div>

              {/* Tabs */}
              {(attacks.length > 0 || abilities.length > 0 || spells.length > 0) && (
                <div ref={actionTabsRef} className="flex flex-col flex-1 min-h-[min(26rem,65dvh)] border-t border-outline-variant/10">
                  {/* Tab bar */}
                  <div className="sticky top-0 z-10 flex shrink-0 border-b border-outline-variant/10 bg-surface-container-lowest">
                    {tabs.map(t => (
                      <button
                        key={t.key}
                        onClick={() => { setActionTab(t.key); setSearch(''); }}
                        className={cn(
                          'flex-1 py-2 text-xs font-bold transition-colors flex items-center justify-center gap-1',
                          actionTab === t.key
                            ? `${t.color} border-b-2 border-current -mb-px bg-surface-container-high`
                            : 'text-outline hover:text-on-surface'
                        )}
                      >
                        {t.label}
                        <span className="text-[10px] opacity-60">({t.count})</span>
                      </button>
                    ))}
                  </div>

                  {actionTab === 'spells' && (
                    <div className="px-2 pt-1.5 shrink-0">
                      <div className="flex items-center gap-1">
                        <input
                          type="text"
                          placeholder="Search spells..."
                          value={search}
                          onChange={e => setSearch(e.target.value)}
                          className="flex-1 bg-surface-container-high border-none rounded px-2 py-1.5 text-xs focus:ring-1 focus:ring-primary"
                        />
                        <button
                          onClick={() => setSpellGrouped(v => !v)}
                          className={cn(
                            'shrink-0 text-[10px] font-black px-2 py-1.5 rounded border transition-colors',
                            spellGrouped
                              ? 'border-primary/50 bg-primary/15 text-primary'
                              : 'border-outline/20 text-on-surface-variant hover:border-outline/40'
                          )}
                          title={spellGrouped ? 'Grouped by level — click to flatten' : 'Flat list — click to group by level'}
                        >
                          ≡ LVL
                        </button>
                      </div>
                    </div>
                  )}

                  {/* Search for non-spell tabs */}
                  {actionTab !== 'spells' && tabItems[actionTab].length > 5 && (
                    <div className="px-2 pt-1.5 shrink-0">
                      <input
                        type="text"
                        placeholder="Search..."
                        value={search}
                        onChange={e => setSearch(e.target.value)}
                        className="w-full bg-surface-container-high border-none rounded px-2 py-1.5 text-xs focus:ring-1 focus:ring-primary"
                      />
                    </div>
                  )}

                  {/* Items list */}
                  <div className="flex-1 overflow-y-auto custom-scrollbar px-2 py-1.5 space-y-1">
                    {actionTab === 'spells' ? (
                      <>
                        {spellChipFiltered.length === 0 ? (
                          <p className="text-[10px] text-on-surface-variant italic text-center py-4">
                            {search ? 'No matches' : 'None'}
                          </p>
                        ) : spellGrouped ? (
                          sortedSpellGroups.map(([lvl, entries]) => {
                            const isCollapsed = collapsedLevels.has(lvl);
                            const levelLabel = lvl === 0 ? 'Cantrip' : lvl === 'unknown' ? 'Other' : `Level ${lvl}`;
                            const slot = typeof lvl === 'number' && lvl > 0 ? displayedCombatant?.spellSlots?.[lvl] : null;
                            const slotsRemaining = slot ? slot.total - slot.used : null;
                            return (
                              <div key={String(lvl)}>
                                <button
                                  onClick={() => setCollapsedLevels(prev => {
                                    const next = new Set(prev);
                                    next.has(lvl) ? next.delete(lvl) : next.add(lvl);
                                    return next;
                                  })}
                                  className="w-full flex items-center gap-1.5 py-1 mb-0.5 group"
                                >
                                  <span className={cn(
                                    'text-[10px] font-black uppercase tracking-widest',
                                    lvl === 0 ? 'text-sky-400/70' : lvl === 'unknown' ? 'text-on-surface-variant' : 'text-violet-400/70'
                                  )}>
                                    {levelLabel}
                                  </span>
                                  {slotsRemaining !== null && (
                                    <div className="flex gap-px">
                                      {Array.from({ length: slot!.total }).map((_, i) => (
                                        <div
                                          key={i}
                                          className={cn('w-2 h-2 rounded-sm', i < slotsRemaining ? 'bg-violet-500/60' : 'bg-white/10')}
                                        />
                                      ))}
                                    </div>
                                  )}
                                  {lvl === 0 && <span className="text-[10px] text-sky-400/50">∞</span>}
                                  <span className="text-[10px] text-on-surface-variant ml-0.5">({entries.length})</span>
                                  <span className="ml-auto text-on-surface-variant text-[10px] group-hover:text-outline/60 transition-colors">
                                    {isCollapsed ? '▶' : '▼'}
                                  </span>
                                </button>
                                {!isCollapsed && (
                                  <div className="space-y-1 mb-2">
                                    {entries.map(({ item, spellData }, idx) => (
                                      <ActionRow
                                        key={idx}
                                        item={item}
                                        category="spell"
                                        spellData={spellData}
                                        onUse={() => onUseAction({ ...item, category: 'spell' }, displayedCombatant)}
                                      />
                                    ))}
                                  </div>
                                )}
                              </div>
                            );
                          })
                        ) : (
                          spellChipFiltered.map(({ item, spellData }, idx) => (
                            <ActionRow
                              key={idx}
                              item={item}
                              category="spell"
                              spellData={spellData}
                              onUse={() => onUseAction({ ...item, category: 'spell' }, displayedCombatant)}
                            />
                          ))
                        )}
                      </>
                    ) : (
                      <>
                        {filtered.length === 0 ? (
                          <p className="text-[10px] text-on-surface-variant italic text-center py-4">
                            {search ? 'No matches' : 'None'}
                          </p>
                        ) : (
                          filtered.map((item, idx) => (
                            <ActionRow
                              key={idx}
                              item={item}
                              category={tabCategory[actionTab]}
                              spellData={undefined}
                              onUse={() => onUseAction({ ...item, category: tabCategory[actionTab] }, displayedCombatant)}
                            />
                          ))
                        )}
                      </>
                    )}

                    {/* Custom action row */}
                    <div className="flex gap-1.5 pt-1.5 border-t border-outline-variant/10 mt-1">
                      <input
                        type="text"
                        className="flex-1 bg-surface-container-high border-none rounded px-2 py-1 text-[11px] focus:ring-1 focus:ring-primary"
                        placeholder="Custom..."
                        value={customAction}
                        onChange={e => setCustomAction(e.target.value)}
                        onKeyDown={e => {
                          if (e.key === 'Enter' && customAction.trim()) {
                            onUseAction({ name: customAction.trim(), description: '' }, displayedCombatant);
                            setCustomAction('');
                          }
                        }}
                      />
                      <button
                        onClick={() => {
                          if (customAction.trim()) {
                            onUseAction({ name: customAction.trim(), description: '' }, displayedCombatant);
                            setCustomAction('');
                          }
                        }}
                        className="px-2 py-1 bg-surface-container-highest text-on-surface rounded text-[10px] font-bold hover:bg-surface-bright transition-colors shrink-0"
                      >
                        ▶
                      </button>
                    </div>
                  </div>
                </div>
              )}

              {/* No actions fallback - just show custom input */}
              {attacks.length === 0 && abilities.length === 0 && spells.length === 0 && (
                <div className="px-3 pb-3 shrink-0">
                  <div className="flex gap-1.5">
                    <input
                      type="text"
                      className="flex-1 bg-surface-container-high border-none rounded px-2 py-1 text-[11px] focus:ring-1 focus:ring-primary"
                      placeholder="Custom action..."
                      value={customAction}
                      onChange={e => setCustomAction(e.target.value)}
                      onKeyDown={e => {
                        if (e.key === 'Enter' && customAction.trim()) {
                          onUseAction({ name: customAction.trim(), description: '' }, displayedCombatant);
                          setCustomAction('');
                        }
                      }}
                    />
                    <button
                      onClick={() => {
                        if (customAction.trim()) {
                          onUseAction({ name: customAction.trim(), description: '' }, displayedCombatant);
                          setCustomAction('');
                        }
                      }}
                      className="px-2 py-1 bg-surface-container-highest text-on-surface rounded text-[10px] font-bold hover:bg-surface-bright transition-colors"
                    >
                      ▶
                    </button>
                  </div>
                </div>
              )}
              </motion.div>
            ) : (
              <div className="h-full flex flex-col items-center justify-center text-center px-4 py-8">
                <div className="w-10 h-10 rounded-full bg-surface-container-high flex items-center justify-center mb-3">
                  <Users className="w-5 h-5 text-outline" />
                </div>
                <h3 className="font-headline font-bold text-on-surface text-sm mb-1">No Selection</h3>
                <p className="text-[10px] text-outline leading-relaxed">Tap a combatant to see its details. During combat this follows the active turn.</p>
              </div>
            )}
          </AnimatePresence>
        )}
      </div>

      {showJournalPicker && (
        <FoundryJournalPicker
          onImport={text => {
            const sep = encounterNotes.general.trim() ? '\n\n' : '';
            onUpdateNotes({ ...encounterNotes, general: encounterNotes.general + sep + text });
          }}
          onClose={() => setShowJournalPicker(false)}
        />
      )}
    </aside>
    </>
  );
};
