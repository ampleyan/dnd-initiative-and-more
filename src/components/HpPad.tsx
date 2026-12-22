import React from 'react';
import { Delete, EyeOff, Shield, Skull, X } from 'lucide-react';
import type { Combatant, CombatantUpdateOptions, LogEntry } from '../types';
import { applyHpChange, hpTone, isDefeated, type HpChangeMode, type HpChangeResult } from '../lib/combatantUtils';
import { cn } from '../lib/utils';
import { AvatarImg } from './AvatarImg';
import { useOptionalToast } from '../hooks/useToast';

export type HpPadMode = HpChangeMode;

const MODES: { id: HpPadMode; label: string; key: string }[] = [
  { id: 'damage', label: 'Damage', key: 'D' },
  { id: 'heal', label: 'Heal', key: 'H' },
  { id: 'temp', label: 'Temp HP', key: 'T' },
  { id: 'set', label: 'Set HP', key: 'S' },
];

const MODE_STYLE: Record<HpPadMode, { tab: string; amount: string; apply: string }> = {
  damage: { tab: 'bg-red-400 text-red-950', amount: 'text-red-300', apply: 'bg-red-400 text-red-950 hover:bg-red-300' },
  heal: { tab: 'bg-emerald-400 text-emerald-950', amount: 'text-emerald-300', apply: 'bg-emerald-400 text-emerald-950 hover:bg-emerald-300' },
  temp: { tab: 'bg-sky-400 text-sky-950', amount: 'text-sky-300', apply: 'bg-sky-400 text-sky-950 hover:bg-sky-300' },
  set: { tab: 'bg-on-surface text-background', amount: 'text-on-surface', apply: 'bg-on-surface text-background hover:opacity-90' },
};

export const DAMAGE_TYPES = [
  'acid', 'bludgeoning', 'cold', 'fire', 'force', 'lightning', 'necrotic',
  'piercing', 'poison', 'psychic', 'radiant', 'slashing', 'thunder',
] as const;

/** Shown first; the rest sit behind "More types" so the pad never needs a sideways scroll. */
const COMMON_DAMAGE_TYPES = ['slashing', 'piercing', 'bludgeoning', 'fire'] as const;

/** Creatures hit recently, most recent first; lives for the session so repeat targets float up. */
let recentTargetIds: string[] = [];

type TargetGroup = 'Enemies' | 'Party' | 'Allies';
const groupOf = (c: Combatant): TargetGroup =>
  c.type === 'player' ? 'Party' : c.isFriendly || c.ownerId ? 'Allies' : 'Enemies';

const TONE_TEXT = { healthy: 'text-emerald-400', wounded: 'text-amber-400', critical: 'text-red-400', down: 'text-red-400' } as const;

interface HpPadProps {
  isOpen: boolean;
  onClose: () => void;
  /** Every combatant in initiative order; the pad lists them as targets. */
  combatants: Combatant[];
  displayNames?: Map<string, string>;
  initialTargetIds: string[];
  initialMode?: HpPadMode;
  activeCombatantId?: string;
  onUpdate: (updated: Combatant, options?: CombatantUpdateOptions) => void;
  onConcentrationCheck?: (combatantId: string, dc: number) => void;
  addLogEntry?: (entry: Omit<LogEntry, 'id' | 'round' | 'timestamp'>) => void;
}

function describeResult(target: Combatant, result: HpChangeResult, mode: HpPadMode, damageType?: string): string[] {
  const notes: string[] = [];
  if (mode === 'damage' && damageType) {
    const has = (list?: string[]) => (list ?? []).some(v => v.toLowerCase().includes(damageType));
    if (has(target.damageImmunities)) notes.push(`immune to ${damageType}`);
    else if (has(target.vulnerabilities) && !has(target.resistances)) notes.push(`vulnerable to ${damageType} (×2)`);
    else if (has(target.resistances) && !has(target.vulnerabilities)) notes.push(`resists ${damageType} (½)`);
  }
  const tempBefore = target.tempHp ?? 0;
  const tempAfter = result.updated.tempHp ?? 0;
  if (mode === 'damage' && tempBefore > tempAfter) notes.push(`${tempBefore - tempAfter} absorbed by temp HP`);
  if (result.concentrationDc !== undefined) notes.push(`concentration check DC ${result.concentrationDc}`);
  if (result.concentrationEnded) notes.push(`concentration on ${target.concentratingOn} ends`);
  if (result.deathSaveFailed) notes.push('fails a death save');
  if (!isDefeated(target) && isDefeated(result.updated)) notes.push('defeated');
  if (target.type === 'player' && target.hp.current > 0 && result.updated.hp.current === 0) notes.push('drops to 0, start death saves');
  return notes;
}

export function HpPad({
  isOpen,
  onClose,
  combatants,
  displayNames,
  initialTargetIds,
  initialMode = 'damage',
  activeCombatantId,
  onUpdate,
  onConcentrationCheck,
  addLogEntry,
}: HpPadProps) {
  const dialogRef = React.useRef<HTMLDialogElement>(null);
  const targetListRef = React.useRef<HTMLDivElement>(null);
  const firstDigitRef = React.useRef<HTMLButtonElement>(null);
  const [mode, setMode] = React.useState<HpPadMode>(initialMode);
  const [amount, setAmount] = React.useState('');
  const [damageType, setDamageType] = React.useState<string | undefined>();
  const [targetIds, setTargetIds] = React.useState<string[]>(initialTargetIds);
  const [multi, setMulti] = React.useState(initialTargetIds.length > 1);
  const [allTypes, setAllTypes] = React.useState(false);
  const [choosingHealTargets, setChoosingHealTargets] = React.useState(false);
  const toast = useOptionalToast();

  const initialKey = `${initialMode}|${initialTargetIds.join(',')}`;
  React.useEffect(() => {
    if (!isOpen) return;
    setMode(initialMode);
    setAmount('');
    setDamageType(undefined);
    setTargetIds(initialTargetIds);
    setMulti(initialTargetIds.length > 1);
    setAllTypes(false);
    setChoosingHealTargets(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, initialKey]);

  React.useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (isOpen && !dialog.open) dialog.showModal?.();
    if (!isOpen && dialog.open) dialog.close?.();
  }, [isOpen]);

  React.useEffect(() => {
    if (!choosingHealTargets) return;
    const list = targetListRef.current;
    (list?.querySelector<HTMLButtonElement>('[aria-pressed="true"]') ?? list?.querySelector('button'))?.focus();
  }, [choosingHealTargets]);

  const nameOf = (c: Combatant) => displayNames?.get(c.id) ?? c.name;
  const value = Number(amount || '0');
  const targets = targetIds.map(id => combatants.find(c => c.id === id)).filter((c): c is Combatant => !!c);
  const previews = targets.map(target => ({ target, result: applyHpChange(target, mode, value, mode === 'damage' ? damageType : undefined) }));
  const canApply = targets.length > 0 && (mode === 'set' ? amount !== '' : value > 0) && previews.some(p => p.result.changed);
  const showTargetList = mode !== 'heal' || targets.length === 0 || choosingHealTargets || multi;

  const pressDigit = (digit: string) => setAmount(prev => (prev === '0' ? digit : (prev + digit).slice(0, 4)));
  const backspace = () => setAmount(prev => prev.slice(0, -1));

  const toggleTarget = (id: string) => {
    if (!multi && mode === 'heal') {
      setChoosingHealTargets(false);
      firstDigitRef.current?.focus();
    }
    setTargetIds(prev => {
      if (!multi) return prev.length === 1 && prev[0] === id ? [] : [id];
      return prev.includes(id) ? prev.filter(t => t !== id) : [...prev, id];
    });
  };

  const apply = () => {
    if (!canApply) return;
    const applied = previews.filter(p => p.result.changed);
    for (const { target, result } of applied) {
      if (result.deathSaveFailed) addLogEntry?.({ type: 'death_save_fail', actorName: target.name, actorId: target.id });
      onUpdate(result.updated, result.isDamage ? { isDamage: true, damageType: mode === 'damage' ? damageType : undefined } : undefined);
      if (result.concentrationDc !== undefined) onConcentrationCheck?.(target.id, result.concentrationDc);
    }
    recentTargetIds = [...applied.map(p => p.target.id), ...recentTargetIds.filter(id => !applied.some(p => p.target.id === id))].slice(0, 6);
    if (toast && applied.length > 0) {
      const summary = applied.length === 1
        ? (() => {
            const { target, result } = applied[0];
            const notes = describeResult(target, result, mode, damageType).filter(n => n === 'defeated' || n.startsWith('concentration') || n.startsWith('drops'));
            return `${nameOf(target)}: ${target.hp.current} → ${result.updated.hp.current} HP${mode === 'temp' ? ` (temp ${result.updated.tempHp ?? 0})` : ''}${notes.length ? ` · ${notes.join(' · ')}` : ''}`;
          })()
        : ({
            damage: `Dealt ${value}${damageType ? ` ${damageType}` : ''} to ${applied.length} targets`,
            heal: `Healed ${applied.length} targets by ${value}`,
            temp: `Gave ${applied.length} targets ${value} temp HP`,
            set: `Set ${applied.length} targets to ${value} HP`,
          })[mode];
      toast.showToast(summary, 'success', {
        label: 'Undo',
        onClick: () => { for (const { target } of applied) onUpdate(target); },
      });
    }
    onClose();
  };

  const targetGroups: TargetGroup[] = mode === 'heal' ? ['Party', 'Allies', 'Enemies'] : ['Enemies', 'Party', 'Allies'];
  const grouped = targetGroups
    .map(group => ({
      group,
      members: combatants
        .filter(c => groupOf(c) === group)
        .map((c, order) => ({ c, order, recent: recentTargetIds.indexOf(c.id), out: isDefeated(c) || c.tags.includes('dead') }))
        .sort((a, b) => Number(a.out) - Number(b.out)
          || (a.recent === -1 ? 99 : a.recent) - (b.recent === -1 ? 99 : b.recent)
          || a.order - b.order)
        .map(entry => entry.c),
    }))
    .filter(g => g.members.length > 0);
  const visibleTypes: (string | undefined)[] = [undefined, ...(allTypes ? DAMAGE_TYPES : COMMON_DAMAGE_TYPES)];
  if (damageType && !visibleTypes.includes(damageType)) visibleTypes.push(damageType);

  const onKeyDown = (event: React.KeyboardEvent) => {
    const tag = (event.target as HTMLElement).tagName;
    if (tag === 'INPUT' || event.metaKey || event.ctrlKey || event.altKey) return;
    if (/^[0-9]$/.test(event.key)) { event.preventDefault(); pressDigit(event.key); return; }
    if (event.key === 'Backspace') { event.preventDefault(); backspace(); return; }
    if (event.key === 'Enter' && tag !== 'BUTTON') { event.preventDefault(); apply(); return; }
    const modeByKey = MODES.find(m => m.key.toLowerCase() === event.key.toLowerCase());
    if (modeByKey) { event.preventDefault(); setMode(modeByKey.id); }
  };

  const applyLabel = (() => {
    if (targets.length === 0) return 'Pick a target';
    const who = targets.length === 1 ? nameOf(targets[0]) : `${targets.length} targets`;
    const n = amount === '' ? '…' : value;
    switch (mode) {
      case 'damage': return `Deal ${n}${damageType ? ` ${damageType}` : ''} to ${who}`;
      case 'heal': return amount === '' ? 'Enter healing amount' : `Heal ${who} for ${n} HP`;
      case 'temp': return `Give ${who} ${n} temp HP`;
      case 'set': return `Set ${who} to ${n} HP`;
    }
  })();

  return (
    <dialog
      ref={dialogRef}
      onClose={onClose}
      onCancel={event => { event.preventDefault(); onClose(); }}
      onKeyDown={onKeyDown}
      onClick={event => { if (event.target === dialogRef.current) onClose(); }}
      aria-label="Change hit points"
      className="bottom-0 top-auto mx-auto my-0 h-fit max-h-[calc(100dvh-0.5rem)] w-full max-w-4xl overflow-hidden rounded-t-2xl border border-outline-variant bg-surface-container p-0 text-on-surface shadow-2xl backdrop:bg-black/60 backdrop:backdrop-blur-sm md:mb-4 md:max-h-[92dvh] md:rounded-2xl"
    >
      {isOpen && (
        <div className="flex max-h-[calc(100dvh-0.5rem-2px)] flex-col pb-[env(safe-area-inset-bottom)] md:max-h-[calc(92dvh-2px)]">
          <header className="flex shrink-0 items-center gap-1 border-b border-outline-variant/60 px-2 py-2 sm:gap-2 sm:px-3">
            <div role="radiogroup" aria-label="Change type" className="grid min-w-0 flex-1 grid-cols-4 gap-1 rounded-xl bg-surface-container-lowest p-1">
              {MODES.map(m => (
                <button
                  key={m.id}
                  type="button"
                  role="radio"
                  aria-checked={mode === m.id}
                  onClick={() => setMode(m.id)}
                  className={cn(
                    'min-h-11 rounded-lg px-1 text-xs font-bold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary sm:text-sm',
                    mode === m.id ? MODE_STYLE[m.id].tab : 'text-on-surface-variant hover:bg-surface-container-high hover:text-on-surface',
                  )}
                >
                  {m.label}
                </button>
              ))}
            </div>
            <button type="button" onClick={onClose} aria-label="Close" className="grid min-h-11 min-w-11 place-items-center rounded-xl text-on-surface-variant hover:bg-surface-container-high hover:text-on-surface">
              <X className="size-5" />
            </button>
          </header>

          <div className="min-h-0 flex-1 overflow-y-auto md:grid md:grid-cols-[minmax(0,1fr)_21rem] md:overflow-hidden">
            <section aria-label="Targets" className="flex min-h-0 flex-col border-outline-variant/60 md:border-r">
              {showTargetList && (
                <div className="flex shrink-0 flex-wrap items-center justify-between gap-x-3 px-3 py-2">
                  <h2 className="text-xs font-bold text-on-surface-variant">
                    {targets.length === 0 ? 'Pick a target' : multi ? `${targets.length} selected` : 'Target'}
                  </h2>
                  <label className="flex min-h-11 cursor-pointer items-center gap-2 text-xs font-semibold text-on-surface-variant">
                    <input
                      type="checkbox"
                      checked={multi}
                      onChange={event => { setMulti(event.target.checked); if (!event.target.checked) setTargetIds(prev => prev.slice(0, 1)); }}
                      className="size-4 accent-[var(--color-primary)]"
                    />
                    Several targets
                  </label>
                </div>
              )}
              {!showTargetList && (
                <div className="m-3 flex items-center gap-3 rounded-xl bg-surface-container-low px-3 py-2">
                  <AvatarImg src={targets[0].avatar} name={targets[0].name} className="size-9 shrink-0 rounded-full text-xs" />
                  <div className="min-w-0 flex-1">
                    <p className="break-words font-headline text-sm font-bold">{nameOf(targets[0])}</p>
                    <p className="text-xs tabular-nums text-on-surface-variant">{targets[0].hp.current} / {targets[0].hp.max} HP</p>
                  </div>
                  <button type="button" onClick={() => setChoosingHealTargets(true)} className="min-h-11 shrink-0 rounded-lg px-2 text-xs font-bold text-on-surface-variant hover:bg-surface-container-high hover:text-on-surface">
                    Change target
                  </button>
                </div>
              )}
              {showTargetList && (
                <div ref={targetListRef} className="custom-scrollbar flex gap-3 overflow-x-auto px-3 pb-3 md:min-h-0 md:flex-1 md:flex-col md:overflow-x-visible md:overflow-y-auto">
                  {grouped.map(({ group, members }) => (
                  <div key={group} role="group" aria-label={group} className="flex shrink-0 gap-2 md:flex-col">
                  <h3 className="hidden text-xs font-bold text-on-surface-variant md:block">{group}</h3>
                  <ul className="flex gap-2 md:flex-col">
                  {members.map(c => {
                    const selected = targetIds.includes(c.id);
                    const tone = hpTone(c);
                    const defeated = isDefeated(c);
                    return (
                      <li key={c.id} className="shrink-0 md:shrink">
                        <button
                          type="button"
                          aria-pressed={selected}
                          onClick={() => toggleTarget(c.id)}
                          className={cn(
                            'flex min-h-14 w-56 items-center gap-3 rounded-xl border px-3 py-2 text-left transition-colors md:w-full',
                            'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary',
                            selected ? 'border-primary bg-primary/10' : 'border-transparent bg-surface-container-low hover:bg-surface-container-high',
                            defeated && !selected && 'opacity-50',
                          )}
                        >
                          <AvatarImg src={c.avatar} name={c.name} className="size-9 shrink-0 rounded-full text-xs" />
                          <span className="min-w-0 flex-1">
                            <span className="flex items-center gap-1.5">
                              <span className="truncate font-headline text-sm font-bold">{nameOf(c)}</span>
                              {c.id === activeCombatantId && <span className="shrink-0 rounded bg-primary/15 px-1.5 text-[10px] font-bold uppercase tracking-wide text-primary">Turn</span>}
                              {c.hidden && <EyeOff className="size-3.5 shrink-0 text-on-surface-variant" aria-label="Hidden from players" />}
                            </span>
                            <span className="mt-0.5 flex items-center gap-2 text-xs text-on-surface-variant">
                              <span className={cn('font-headline font-bold tabular-nums', TONE_TEXT[tone])}>
                                {c.hp.current}/{c.hp.max}
                              </span>
                              {(c.tempHp ?? 0) > 0 && <span className="font-bold tabular-nums text-sky-300">+{c.tempHp}</span>}
                              <span className="inline-flex items-center gap-0.5"><Shield className="size-3" aria-hidden="true" />{c.ac}</span>
                              {defeated && <span className="inline-flex items-center gap-0.5 font-bold text-red-400"><Skull className="size-3" aria-hidden="true" />Defeated</span>}
                              {c.type === 'player' && c.hp.current <= 0 && c.deathSaves && !c.deathSaves.stable && <span className="font-bold text-red-300">Dying</span>}
                            </span>
                          </span>
                        </button>
                      </li>
                    );
                  })}
                  </ul>
                  </div>
                  ))}
                </div>
              )}
            </section>

            <section aria-label="Amount" className="flex min-w-0 flex-col gap-3 border-t border-outline-variant/60 p-3 md:min-h-0 md:overflow-y-auto md:border-t-0">
              <output aria-live="polite" className="flex items-baseline justify-between rounded-xl bg-surface-container-lowest px-4 py-2">
                <span className="text-xs font-bold text-on-surface-variant">{mode === 'set' ? 'New HP' : mode === 'heal' ? 'Healing amount' : 'Amount'}</span>
                <span className={cn('font-headline text-4xl font-black tabular-nums leading-tight', amount === '' ? 'text-on-surface-variant' : MODE_STYLE[mode].amount)}>
                  {amount === '' ? '0' : amount}
                </span>
              </output>

              {mode === 'damage' && (
                <div className="flex flex-wrap gap-1.5" role="radiogroup" aria-label="Damage type">
                  {visibleTypes.map(type => (
                    <button
                      key={type ?? 'untyped'}
                      type="button"
                      role="radio"
                      aria-checked={damageType === type}
                      onClick={() => setDamageType(type)}
                      className={cn(
                        'min-h-11 shrink-0 rounded-lg border px-3 text-xs font-semibold capitalize transition-colors',
                        damageType === type ? 'border-red-400/60 bg-red-400/15 text-red-200' : 'border-outline-variant text-on-surface-variant hover:text-on-surface',
                      )}
                    >
                      {type ?? 'Untyped'}
                    </button>
                  ))}
                  <button
                    type="button"
                    onClick={() => setAllTypes(v => !v)}
                    aria-expanded={allTypes}
                    className="min-h-11 shrink-0 rounded-lg px-3 text-xs font-semibold text-on-surface-variant underline-offset-4 hover:text-on-surface hover:underline"
                  >
                    {allTypes ? 'Fewer types' : 'More types'}
                  </button>
                </div>
              )}

              <div className="grid grid-cols-3 gap-2" aria-label="Keypad">
                {['1', '2', '3', '4', '5', '6', '7', '8', '9'].map(d => (
                  <button key={d} ref={d === '1' ? firstDigitRef : undefined} type="button" onClick={() => pressDigit(d)} className="min-h-11 rounded-xl bg-surface-container-high font-headline text-xl font-bold tabular-nums transition-colors hover:bg-surface-container-highest active:bg-surface-container-lowest">
                    {d}
                  </button>
                ))}
                <button type="button" onClick={() => setAmount('')} className="min-h-11 rounded-xl text-sm font-bold text-on-surface-variant transition-colors hover:bg-surface-container-high">Clear</button>
                <button type="button" onClick={() => pressDigit('0')} className="min-h-11 rounded-xl bg-surface-container-high font-headline text-xl font-bold transition-colors hover:bg-surface-container-highest active:bg-surface-container-lowest">0</button>
                <button type="button" onClick={backspace} aria-label="Delete last digit" className="grid min-h-11 place-items-center rounded-xl text-on-surface-variant transition-colors hover:bg-surface-container-high">
                  <Delete className="size-6" />
                </button>
              </div>
            </section>
          </div>

          <footer className="grid shrink-0 gap-2 border-t border-outline-variant/60 p-3 md:grid-cols-[minmax(0,1fr)_19.5rem] md:items-center">
            {previews.length > 0 && amount !== '' && (
              <ul aria-label="Result" className="custom-scrollbar max-h-28 space-y-1 overflow-y-auto text-sm">
                {previews.map(({ target, result }) => {
                  const notes = describeResult(target, result, mode, damageType);
                  return (
                    <li key={target.id} className="flex flex-wrap items-baseline gap-x-2">
                      <span className="font-semibold">{nameOf(target)}</span>
                      <span className="font-headline font-bold tabular-nums">
                        {target.hp.current} → <span className={TONE_TEXT[hpTone(result.updated)]}>{result.updated.hp.current}</span>
                        {mode === 'temp' && <span className="text-sky-300"> · temp {result.updated.tempHp ?? 0}</span>}
                      </span>
                      {mode === 'heal' && value > 0 && !result.changed && <span className="text-xs text-on-surface-variant">Already at full HP</span>}
                      {notes.length > 0 && <span className="text-xs text-on-surface-variant">{notes.join(' · ')}</span>}
                    </li>
                  );
                })}
              </ul>
            )}

            <button
              type="button"
              onClick={apply}
              disabled={!canApply}
              className={cn(
                'min-h-12 rounded-xl px-4 font-headline text-base font-bold transition-colors disabled:cursor-not-allowed disabled:bg-surface-container-high disabled:text-on-surface-variant md:col-start-2',
                MODE_STYLE[mode].apply,
              )}
            >
              {applyLabel}
            </button>
          </footer>
        </div>
      )}
    </dialog>
  );
}
