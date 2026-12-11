import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ChevronLeft, Heart, Search, Shield, Sparkles, Swords, TrendingUp, Wand2, X, Zap } from 'lucide-react';
import { cn } from '../lib/utils';
import { getSpellIcon } from '../lib/spellIcons';
import { classifySpell, SPELL_TARGET_STYLE, SPELL_TYPE_STYLE, type SpellType } from '../lib/spellClassify';
import type { Combatant, LogEntry, MonsterAction, Spell } from '../types';

export type ActionsTab = 'attacks' | 'spells' | 'abilities';

const TABS: Array<{ key: ActionsTab; label: string; category: NonNullable<MonsterAction['category']>; active: string }> = [
  { key: 'attacks', label: 'Attacks', category: 'attack', active: 'bg-rose-400 text-rose-950' },
  { key: 'spells', label: 'Spells', category: 'spell', active: 'bg-violet-400 text-violet-950' },
  { key: 'abilities', label: 'Abilities', category: 'ability', active: 'bg-amber-400 text-amber-950' },
];

const ITEMS: Record<ActionsTab, (c: Combatant) => MonsterAction[]> = {
  attacks: c => c.actions ?? [],
  spells: c => c.spells ?? [],
  abilities: c => c.abilities ?? [],
};

interface ActionsPickerModalProps {
  isOpen: boolean;
  onClose: () => void;
  combatant: Combatant | null;
  initialTab: ActionsTab;
  spellLibrary: Spell[];
  combatLog: LogEntry[];
  /** The action whose targets are being chosen on the right, if any. */
  selected: MonsterAction | null;
  onSelect: (action: MonsterAction, actor: Combatant) => void;
  onClearSelection: () => void;
  /** Renders the details, targets and Apply for the selected action. */
  renderPanel: (action: MonsterAction) => React.ReactNode;
}

// Spells are coloured by what they do, so a glance tells a damage spell from a heal or a buff.
const SPELL_KIND: Record<SpellType, { Icon: typeof Zap; text: string; tile: string; row: string }> = {
  attack:  { Icon: Swords,     text: 'text-rose-300',    tile: 'bg-rose-500/15',    row: 'border-rose-400/30 hover:border-rose-400/70' },
  save:    { Icon: Zap,        text: 'text-amber-300',   tile: 'bg-amber-500/15',   row: 'border-amber-400/30 hover:border-amber-400/70' },
  heal:    { Icon: Heart,      text: 'text-emerald-300', tile: 'bg-emerald-500/15', row: 'border-emerald-400/30 hover:border-emerald-400/70' },
  buff:    { Icon: TrendingUp, text: 'text-sky-300',     tile: 'bg-sky-500/15',     row: 'border-sky-400/30 hover:border-sky-400/70' },
  utility: { Icon: Wand2,      text: 'text-violet-300',  tile: 'bg-violet-500/15',  row: 'border-violet-400/30 hover:border-violet-400/70' },
};

function RowIcon({ tab, name, school, kind }: { tab: ActionsTab; name: string; school?: string; kind?: SpellType }) {
  const [failed, setFailed] = useState(false);
  const url = tab === 'spells' && !failed ? getSpellIcon(name, school) : null;
  if (url) return <img src={url} alt="" onError={() => setFailed(true)} className="size-6 shrink-0 rounded object-cover" />;
  const spell = tab === 'spells' ? SPELL_KIND[kind ?? 'utility'] : null;
  const Icon = spell?.Icon ?? (tab === 'abilities' ? Shield : Zap);
  const tone = spell?.text ?? (tab === 'abilities' ? 'text-amber-300' : 'text-rose-300');
  return <Icon className={cn('size-5 shrink-0', tone)} aria-hidden />;
}

export const ActionsPickerModal: React.FC<ActionsPickerModalProps> = ({
  isOpen, onClose, combatant, initialTab, spellLibrary, combatLog, selected, onSelect, onClearSelection, renderPanel,
}) => {
  const [requestedTab, setRequestedTab] = useState<ActionsTab>(initialTab);
  const [search, setSearch] = useState('');
  const dialogRef = useRef<HTMLDivElement>(null);
  const closeRef = useRef(onClose);
  closeRef.current = onClose;

  useEffect(() => {
    if (isOpen) { setRequestedTab(initialTab); setSearch(''); }
  }, [isOpen, initialTab, combatant?.id]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKey = (event: KeyboardEvent) => {
      if (event.key !== 'Escape' || event.defaultPrevented) return;
      const dialogs = document.querySelectorAll('[aria-modal="true"]');
      if (dialogs[dialogs.length - 1] !== dialogRef.current) return;
      event.preventDefault();
      closeRef.current();
    };
    document.addEventListener('keydown', handleKey);
    return () => document.removeEventListener('keydown', handleKey);
  }, [isOpen]);

  const available = useMemo(
    () => (combatant ? TABS.filter(t => ITEMS[t.key](combatant).length > 0) : []),
    [combatant],
  );
  const tab = available.find(t => t.key === requestedTab) ?? available[0];

  const spellByName = useMemo(
    () => new Map(spellLibrary.map(s => [s.name.toLowerCase(), s])),
    [spellLibrary],
  );

  const items = useMemo(() => {
    if (!combatant || !tab) return [];
    const q = search.trim().toLowerCase();
    return ITEMS[tab.key](combatant).filter(i => !q || i.name.toLowerCase().includes(q));
  }, [combatant, tab, search]);

  const used = useMemo(() => {
    if (!combatant || !tab) return [];
    const all = ITEMS[tab.key](combatant);
    const seen = new Set<string>();
    const out: MonsterAction[] = [];
    for (let i = combatLog.length - 1; i >= 0 && out.length < 4; i--) {
      const entry = combatLog[i];
      if (entry.actorId !== combatant.id || entry.actionCategory !== tab.category || !entry.actionName) continue;
      const key = entry.actionName.toLowerCase();
      if (seen.has(key)) continue;
      const match = all.find(a => a.name.toLowerCase() === key);
      if (match) { seen.add(key); out.push(match); }
    }
    return out;
  }, [combatant, tab, combatLog]);

  if (!isOpen || !combatant || !tab) return null;

  const use = (item: MonsterAction) => onSelect({ ...item, category: tab.category }, combatant);
  const isSelected = (item: MonsterAction) => selected?.name === item.name && selected.category === tab.category;

  const renderRow = (item: MonsterAction) => {
    const spell = tab.key === 'spells' ? spellByName.get(item.name.toLowerCase()) : undefined;
    const meta = spell ? classifySpell(spell) : null;
    const typeStyle = meta && meta.type !== 'utility' ? SPELL_TYPE_STYLE[meta.type] : null;
    const targetStyle = meta ? SPELL_TARGET_STYLE[meta.target] : null;
    const slot = spell && spell.level > 0 ? combatant.spellSlots?.[spell.level] : undefined;
    const kind = meta ? SPELL_KIND[meta.type] : null;
    const outOfSlots = !!slot && slot.used >= slot.total;
    const detail = spell
      ? [spell.range, spell.time].filter(Boolean).join(' · ')
      : item.description.replace(/\s+/g, ' ').slice(0, 70);
    return (
      <button
        key={item.name}
        type="button"
        onClick={() => use(item)}
        aria-pressed={isSelected(item)}
        className={cn(
          'flex min-h-14 w-full items-center gap-3 rounded-2xl border bg-surface-container-low px-3 text-left transition-colors hover:bg-surface-container-high active:scale-[0.99]',
          kind ? kind.row : 'border-outline-variant/20 hover:border-primary/50',
          isSelected(item) && 'ring-2 ring-primary/70 bg-surface-container-high',
          outOfSlots && 'opacity-50',
        )}
      >
        <span className={cn('grid size-9 shrink-0 place-items-center rounded-xl', kind ? kind.tile : 'bg-surface-container-highest')}>
          <RowIcon tab={tab.key} name={item.name} school={spell?.school} kind={meta?.type} />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block truncate text-sm font-bold text-on-surface">{item.name}</span>
          {detail && <span className="block truncate text-xs text-on-surface-variant">{detail}</span>}
        </span>
        <span className="flex shrink-0 gap-1">
          {meta?.isConcentration && <span title="Concentration" className="rounded bg-violet-500/20 px-1.5 py-0.5 text-[10px] font-black text-violet-300">C</span>}
          {typeStyle && <span title={typeStyle.title} className={cn('rounded px-1.5 py-0.5 text-[10px] font-black', typeStyle.cls)}>{typeStyle.label}</span>}
          {targetStyle && meta?.target === 'aoe' && <span title={targetStyle.title} className={cn('rounded px-1.5 py-0.5 text-[10px] font-black', targetStyle.cls)}>{targetStyle.label}</span>}
        </span>
      </button>
    );
  };

  // Spells are grouped by level, with the slots that are left on each header.
  const levelGroups = (() => {
    if (tab.key !== 'spells') return [];
    const groups = new Map<number | 'other', MonsterAction[]>();
    for (const item of items) {
      const level = spellByName.get(item.name.toLowerCase())?.level ?? 'other';
      groups.set(level, [...(groups.get(level) ?? []), item]);
    }
    return [...groups.entries()].sort(([a], [b]) => (a === 'other' ? 1 : b === 'other' ? -1 : a - b));
  })();

  return (
    <div className="fixed inset-0 z-[100] flex items-end justify-center p-2 sm:items-center sm:p-4">
      <div className="absolute inset-0 bg-background/80 backdrop-blur-sm" onClick={onClose} aria-hidden />
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-label={`${combatant.name}: attacks, spells and abilities`}
        className="relative flex h-[min(92dvh,52rem)] w-full max-w-2xl flex-col lg:max-w-6xl overflow-hidden rounded-3xl border border-outline-variant/20 bg-surface-container shadow-2xl"
      >
        <header className="flex shrink-0 items-center gap-2 border-b border-outline-variant/15 bg-surface-container-low p-3">
          <div className="min-w-0 px-1">
            <p className="truncate font-headline text-sm font-bold text-on-surface">{combatant.name}</p>
            {combatant.subtitle && <p className="truncate text-[11px] text-on-surface-variant">{combatant.subtitle}</p>}
          </div>
          <div role="tablist" aria-label="Kind of action" className="ml-auto flex flex-1 gap-1.5 rounded-2xl bg-surface-container-lowest p-1.5 sm:max-w-sm">
            {available.map(t => (
              <button
                key={t.key}
                type="button"
                role="tab"
                aria-selected={t.key === tab.key}
                onClick={() => { setRequestedTab(t.key); setSearch(''); onClearSelection(); }}
                className={cn(
                  'flex min-h-11 flex-1 flex-col items-center justify-center rounded-xl text-sm font-bold leading-none transition-colors',
                  t.key === tab.key ? t.active : 'text-on-surface-variant hover:text-on-surface',
                )}
              >
                {t.label}
                <small className="mt-0.5 text-[10px] font-bold opacity-70">{ITEMS[t.key](combatant).length}</small>
              </button>
            ))}
          </div>
          <button type="button" aria-label="Close" onClick={onClose} className="grid size-11 shrink-0 place-items-center rounded-xl text-on-surface-variant hover:bg-surface-container-high hover:text-on-surface">
            <X className="size-5" />
          </button>
        </header>

        <div className="flex min-h-0 flex-1">
          <div className={cn('min-h-0 flex-1 flex-col lg:flex lg:w-[38%] lg:flex-none lg:border-r lg:border-outline-variant/15', selected ? 'hidden' : 'flex')}>
        <div className="shrink-0 px-3 pt-3">
          <label className="flex min-h-11 items-center gap-2 rounded-xl bg-surface-container-high px-3 text-on-surface-variant focus-within:ring-1 focus-within:ring-primary">
            <Search className="size-4 shrink-0" aria-hidden />
            <input
              type="text"
              value={search}
              onChange={e => setSearch(e.target.value)}
              placeholder={`Search ${tab.label.toLowerCase()}…`}
              className="min-w-0 flex-1 bg-transparent text-sm text-on-surface outline-none placeholder:text-outline"
            />
          </label>
        </div>

        <div className="custom-scrollbar flex-1 space-y-2 overflow-y-auto p-3">
          {used.length > 0 && !search && (
            <div role="group" aria-label="Used this fight" className="pb-1">
              <p className="mb-1.5 text-[10px] font-black uppercase tracking-widest text-outline">Used this fight</p>
              <div className="flex flex-wrap gap-1.5">
                {used.map(item => (
                  <button
                    key={item.name}
                    type="button"
                    onClick={() => use(item)}
                    className="min-h-10 rounded-xl border border-primary/30 bg-primary/10 px-3 text-sm font-bold text-primary hover:bg-primary/20"
                  >
                    {item.name}
                  </button>
                ))}
              </div>
            </div>
          )}

          {items.length === 0 && <p className="py-8 text-center text-sm italic text-on-surface-variant">No matches</p>}

          {tab.key === 'spells'
            ? levelGroups.map(([level, group]) => {
                const slot = typeof level === 'number' && level > 0 ? combatant.spellSlots?.[level] : undefined;
                return (
                  <section key={String(level)} className="space-y-1.5">
                    <h3 className="flex items-center gap-2 pt-1 text-[11px] font-black uppercase tracking-widest text-violet-300/80">
                      {level === 0 ? 'Cantrips' : level === 'other' ? 'Other' : `Level ${level}`}
                      {level === 0 && <span className="text-sky-300/60" aria-label="at will">∞</span>}
                      {slot && (
                        <>
                          <span className="flex gap-1" aria-hidden>
                            {Array.from({ length: slot.total }, (_, i) => (
                              <i key={i} className={cn('size-2.5 rounded-full', i < slot.total - slot.used ? 'bg-violet-400' : 'border border-outline')} />
                            ))}
                          </span>
                          <span className="ml-auto text-[10px] normal-case tracking-normal text-on-surface-variant">
                            {slot.total - slot.used} of {slot.total} slots left
                          </span>
                        </>
                      )}
                    </h3>
                    {group.map(renderRow)}
                  </section>
                );
              })
            : items.map(renderRow)}
        </div>
          </div>
          <div className={cn('min-h-0 min-w-0 flex-1 flex-col lg:flex', selected ? 'flex' : 'hidden')}>
            {selected ? (
              <>
                <button type="button" onClick={onClearSelection} aria-label="Back to the list" className="flex min-h-11 shrink-0 items-center gap-1 border-b border-outline-variant/15 px-3 text-sm font-bold text-on-surface-variant lg:hidden">
                  <ChevronLeft className="size-4" aria-hidden /> {tab.label}
                </button>
                {renderPanel(selected)}
              </>
            ) : (
              <div className="m-4 grid flex-1 place-items-center rounded-2xl border-2 border-dashed border-outline-variant/30 p-6 text-center text-on-surface-variant">
                <div>
                  <p className="font-headline text-xl font-bold text-on-surface">Pick {tab.key === 'spells' ? 'a spell' : tab.key === 'attacks' ? 'an attack' : 'an ability'}</p>
                  <p className="mt-1 text-sm">Its details, targets and Apply show here.</p>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
