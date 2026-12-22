import React from 'react';
import { AlertTriangle, Check, Dices, Eye, EyeOff, Heart, MoreHorizontal, RefreshCw, RotateCcw, Search, Shield, ShieldPlus, Skull, Sparkles, Swords, Tag, Target, Wand2, X, GripVertical, Zap } from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import type { DragControls } from 'motion/react';
import { Combatant, MonsterTemplate, type CombatantUpdateOptions } from '../types';
import { cn } from '../lib/utils';
import { getSpellSaveDc, hpTone, isDefeated, type HpTone } from '../lib/combatantUtils';
import { CONDITIONS } from '../constants';
import { CONDITION_TONE_CLASS, conditionTone, shortConditionDuration } from '../lib/conditionTone';
import { AvatarImg } from './AvatarImg';
import { formatConditionDuration } from '../lib/conditionDuration';
import { TurnTimer } from './TurnTimer';
import { ConfirmButton } from './ConfirmButton';

const ATTACK_DISADVANTAGE_CONDITIONS = new Set([
  'blinded', 'frightened', 'poisoned', 'prone', 'restrained', 'disadvantaged',
]);

/** Most fight-changing first, so a capped chip line still shows what matters. */
const CONDITION_PRIORITY = [
  'unconscious', 'paralyzed', 'petrified', 'stunned', 'incapacitated', 'restrained', 'grappled',
  'prone', 'blinded', 'frightened', 'charmed', 'poisoned', 'exhaustion', 'speed-zero', 'deafened',
];
const conditionRank = (id: string) => {
  const i = CONDITION_PRIORITY.indexOf(id);
  return i === -1 ? CONDITION_PRIORITY.length : i;
};
const VISIBLE_CHIPS = 3;

const TONE_TEXT: Record<HpTone, string> = {
  healthy: 'text-emerald-400', wounded: 'text-amber-400', critical: 'text-red-400', down: 'text-red-400',
};
const TONE_BAR: Record<HpTone, string> = {
  healthy: 'bg-emerald-400', wounded: 'bg-amber-400', critical: 'bg-red-400', down: 'bg-red-400',
};

const ROW_ICON_BUTTON = 'grid min-h-11 min-w-11 place-items-center rounded-xl transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary';

interface DeathSaveProps {
  deathSaves: { successes: number; failures: number; stable: boolean };
  name: string;
  onUpdate: (ds: { successes: number; failures: number; stable: boolean }) => void;
}

const DeathSavePips: React.FC<DeathSaveProps> = ({ deathSaves, name, onUpdate }) => {
  if (deathSaves.stable) {
    return (
      <div className="mt-1 flex items-center gap-1.5">
        <Heart className="size-3.5 text-emerald-400" aria-hidden="true" />
        <span className="text-[11px] font-bold uppercase tracking-wider text-emerald-400">Stable</span>
      </div>
    );
  }
  const pipGroup = (kind: 'failures' | 'successes') => {
    const count = deathSaves[kind];
    const fail = kind === 'failures';
    return (
      <div className="flex items-center gap-1" role="group" aria-label={`${fail ? 'Failed' : 'Successful'} death saves for ${name}`}>
        <span className={cn('mr-0.5 text-[10px] font-bold uppercase tracking-wider', fail ? 'text-red-300' : 'text-emerald-300')}>{fail ? 'Fails' : 'Saves'}</span>
        {[0, 1, 2].map(i => {
          const next = i < count ? i : i + 1;
          const lethal = fail && next >= 3;
          const dot = (
            <span className={cn('size-4 rounded-full border-2 transition-colors',
              i < count ? (fail ? 'border-red-400 bg-red-400' : 'border-emerald-400 bg-emerald-400') : (fail ? 'border-red-400/50' : 'border-emerald-400/50'))} />
          );
          return (
            <ConfirmButton
              key={i}
              skipConfirm={!lethal}
              onConfirm={() => onUpdate({ ...deathSaves, [kind]: next })}
              confirmLabel={<span className="px-2 text-xs font-bold text-red-950">Confirm death</span>}
              armedClassName="w-auto rounded-lg bg-red-400"
              aria-label={`${fail ? 'Failure' : 'Success'} ${i + 1}${i < count ? ', marked' : ''}`}
              aria-pressed={i < count}
              className="-mx-1 grid size-11 place-items-center rounded-lg focus-visible:outline-2 focus-visible:outline-primary"
            >
              {dot}
            </ConfirmButton>
          );
        })}
      </div>
    );
  };
  return (
    <div className="mt-1 flex flex-wrap items-center gap-3">
      {pipGroup('successes')}
      {pipGroup('failures')}
      {deathSaves.failures === 2 && <span className="text-xs font-bold text-red-300">Next failure: death</span>}
    </div>
  );
};

interface DeathSaveBannerProps {
  /** Failures so far; at 2 the next Fail (and any Nat 1 from 1) is lethal and asks first. */
  failures?: number;
  onPass: () => void;
  onFail: () => void;
  onNat20: () => void;
  onNat1: () => void;
}

export const DeathSaveBanner: React.FC<DeathSaveBannerProps> = ({ failures = 0, onPass, onFail, onNat20, onNat1 }) => {
  const handleRoll = () => {
    const roll = 1 + Math.floor(Math.random() * 20);
    if (roll === 1) onNat1();
    else if (roll === 20) onNat20();
    else if (roll >= 10) onPass();
    else onFail();
  };
  const secondary = 'min-h-11 rounded-xl border px-3 text-xs font-bold transition-colors';
  return (
    <div className="mt-2 flex flex-wrap items-center gap-2 rounded-xl border border-red-400/30 bg-red-400/10 p-2" onClick={e => e.stopPropagation()}>
      <span className="mr-1 text-xs font-bold uppercase tracking-wider text-red-200">
        Death save{failures >= 2 && <span className="normal-case tracking-normal"> · next failure is death</span>}
      </span>
      <button type="button" onClick={onPass} className="min-h-11 flex-1 rounded-xl bg-emerald-400 px-4 text-sm font-bold text-emerald-950 hover:bg-emerald-300">Pass</button>
      <ConfirmButton skipConfirm={failures < 2} onConfirm={onFail} confirmLabel="Confirm death" armedClassName="ring-2 ring-red-200" className="min-h-11 flex-1 rounded-xl bg-red-400 px-4 text-sm font-bold text-red-950 hover:bg-red-300">Fail</ConfirmButton>
      <button type="button" onClick={onNat20} className={cn(secondary, 'border-emerald-400/40 text-emerald-200 hover:bg-emerald-400/15')}>Nat 20</button>
      <ConfirmButton skipConfirm={failures < 1} onConfirm={onNat1} confirmLabel="Nat 1: confirm death" armedClassName="bg-red-400 text-red-950" className={cn(secondary, 'border-red-400/40 text-red-200 hover:bg-red-400/15')}>Nat 1</ConfirmButton>
      <button type="button" onClick={handleRoll} title="Roll d20 (10 or higher passes)" className={cn(secondary, 'inline-flex items-center gap-1.5 border-outline-variant text-on-surface-variant hover:text-on-surface')}>
        <Dices className="size-4" aria-hidden="true" /> Roll
      </button>
    </div>
  );
};

interface CombatantRowProps {
  combatant: Combatant;
  isActive: boolean;
  queueIndex: number;
  onEdit: () => void;
  onStatus: () => void;
  /** Opens the HP pad for this combatant in the given mode. */
  onQuickAction: (mode?: 'damage' | 'heal' | 'tempHp') => void;
  onUpdate: (updated: Combatant, options?: CombatantUpdateOptions) => void;
  onMoveUp?: () => void;
  onMoveDown?: () => void;
  onSelect?: () => void;
  onOpenDetails?: () => void;
  /** Opens the details panel on one of this combatant's action lists. */
  onOpenActions?: (tab: 'attacks' | 'abilities' | 'spells') => void;
  displayName?: string;
  showOrderInName?: boolean;
  addLogEntry?: (entry: Omit<import('../types').LogEntry, 'id' | 'round'>) => void;
  pendingConCheckDc?: number;
  onConCheckDismiss?: () => void;
  onConCheckFail?: () => void;
  companions?: Combatant[];
  monsters?: MonsterTemplate[];
  onAddCompanion?: (template: { name: string; hp: number; ac: number; avatar?: string; subtitle?: string; stats?: Combatant['stats'] }) => void;
  /** Opens the HP pad for a companion of this combatant. */
  onCompanionHp?: (companionId: string) => void;
  onRemoveCompanion?: (id: string) => void;
  onRemove?: () => void;
  onEditLibrary?: () => void;
  onRevertPolymorph?: (combatant: Combatant) => void;
  groupActive?: boolean;
  visibleInlineActions?: Set<string>;
  turnStartedAt?: number;
  isSelected?: boolean;
  isPanelSelected?: boolean;
  onToggleSelect?: () => void;
  multiSelectMode?: boolean;
  dragControls?: DragControls;
}

export const CombatantRow: React.FC<CombatantRowProps> = ({
  combatant,
  isActive,
  queueIndex,
  onEdit,
  onStatus,
  onQuickAction,
  onUpdate,
  onMoveUp,
  onMoveDown,
  onSelect,
  onOpenDetails,
  onOpenActions,
  displayName,
  showOrderInName,
  addLogEntry,
  pendingConCheckDc,
  onConCheckDismiss,
  onConCheckFail,
  companions,
  monsters,
  onAddCompanion,
  onCompanionHp,
  onRemoveCompanion,
  onRemove,
  onEditLibrary,
  onRevertPolymorph,
  groupActive,
  visibleInlineActions,
  turnStartedAt,
  isSelected,
  isPanelSelected,
  onToggleSelect,
  multiSelectMode,
  dragControls,
}) => {
  const show = (action: string) => !visibleInlineActions || visibleInlineActions.has(action);
  const [addingCompanion, setAddingCompanion] = React.useState(false);
  const [companionSearch, setCompanionSearch] = React.useState('');
  const [openConditionId, setOpenConditionId] = React.useState<string | null>(null);
  const [showAllConditions, setShowAllConditions] = React.useState(false);
  const togglePlayerVisibility = () => {
    onUpdate({ ...combatant, hidden: !combatant.hidden, waveId: combatant.waveId ?? 'default' });
    if (combatant.hidden) addLogEntry?.({ type: 'creature_revealed', actorName: combatant.name, actorId: combatant.id });
  };

  const name = displayName ?? combatant.name;
  const Name = onOpenDetails && !multiSelectMode ? 'button' : 'span';
  const tone = hpTone(combatant);
  const defeated = isDefeated(combatant);
  const hpPct = combatant.hp.max > 0 ? Math.max(0, Math.min(1, combatant.hp.current / combatant.hp.max)) : 0;
  const tempHp = combatant.tempHp ?? 0;
  const openCondition = openConditionId ? CONDITIONS.find(cond => cond.id === openConditionId) : undefined;
  const spellDc = getSpellSaveDc(combatant);

  return (
    <>
    <motion.div
      layout
      initial={{ opacity: 0, x: -20 }}
      animate={{ opacity: 1, x: 0 }}
      onClick={onSelect}
      data-combatant-id={combatant.id}
      aria-current={isActive ? 'true' : undefined}
      className={cn(
        "group relative flex flex-col gap-2 p-2 rounded-2xl border transition-colors duration-200 w-full min-w-0 scroll-mt-40 scroll-mb-24",
        isActive
          ? "bg-primary/10 border-primary/70 ring-1 ring-primary/40"
          : isPanelSelected
          ? "bg-surface-container-high border-outline/40"
          : groupActive
          ? "bg-surface-container-low border-primary/25"
          : "bg-surface-container-low hover:bg-surface-container-high border-white/5",
        onSelect && "cursor-pointer",
        (defeated || combatant.tags.includes('dead')) && !isActive && "opacity-55"
      )}
    >
      <div className="flex w-full min-w-0 flex-wrap items-center gap-2 sm:gap-3 @min-[46rem]/roster:flex-nowrap">
      {multiSelectMode && (
        <button
          type="button"
          onClick={e => { e.stopPropagation(); onToggleSelect?.(); }}
          className="grid min-h-11 min-w-11 shrink-0 place-items-center"
          aria-label={isSelected ? `Deselect ${name}` : `Select ${name}`}
          aria-pressed={!!isSelected}
        >
          <span className={cn('grid size-5 place-items-center rounded border-2 transition-colors',
            isSelected ? 'bg-primary border-primary text-on-primary' : 'border-outline/50')}>
            {isSelected && <Check className="size-3.5" strokeWidth={3} aria-hidden="true" />}
          </span>
        </button>
      )}

      {dragControls && !multiSelectMode && (
        <button
          onPointerDown={e => { e.stopPropagation(); dragControls.start(e); }}
          onClick={e => e.stopPropagation()}
          title="Drag to reorder"
          aria-label="Drag to reorder"
          className="hidden sm:flex shrink-0 items-center justify-center w-8 min-h-11 -mr-1 rounded-lg text-on-surface-variant hover:text-on-surface hover:bg-surface-container-highest cursor-grab active:cursor-grabbing touch-none"
        >
          <GripVertical className="w-4 h-4" />
        </button>
      )}

      <div className="flex w-10 shrink-0 flex-col items-center justify-center sm:w-12" title={`Turn order ${queueIndex}`}>
        <span className={cn('font-headline text-2xl font-black leading-none tabular-nums', isActive ? 'text-primary' : 'text-on-surface')}>
          {combatant.initiative}
        </span>
        <span className="mt-1 text-[10px] font-bold uppercase leading-none tracking-[0.1em] text-on-surface-variant">Init</span>
      </div>

      <div className="flex min-w-0 flex-1 flex-wrap items-center justify-between gap-2 @min-[56rem]/roster:flex-nowrap">
        <div className="flex w-full min-w-0 items-start gap-2 sm:gap-3 @min-[46rem]/roster:w-auto @min-[46rem]/roster:flex-1">
          <div className="relative mt-0.5 shrink-0">
            <AvatarImg
              src={combatant.avatar}
              name={combatant.name}
              className={cn('size-9 shrink-0 rounded-full sm:size-10', isActive && 'ring-2 ring-primary ring-offset-2 ring-offset-surface-container')}
            />
            {combatant.isFriendly && (
              <div className="absolute -top-1 -left-1 rounded-full bg-emerald-500 p-0.5" title="Friendly">
                <Shield className="size-2.5 text-white" aria-label="Friendly" />
              </div>
            )}
          </div>
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
              <h3 className="flex min-w-0 items-center font-headline text-base font-bold leading-tight text-on-surface">
                {showOrderInName && (
                  <span className="mr-1 font-headline font-black tabular-nums text-on-surface-variant">#{queueIndex}</span>
                )}
                <Name
                  {...(Name === 'button' && {
                    type: 'button',
                    'aria-label': `View details for ${name}`,
                    onClick: (event: React.MouseEvent) => { event.stopPropagation(); onOpenDetails?.(); },
                  })}
                  className={cn(
                    "truncate text-left",
                    Name === 'button' && "min-h-11 hover:underline underline-offset-4",
                    defeated && "line-through decoration-red-400/70",
                  )}
                >{name}</Name>
                {turnStartedAt && <TurnTimer startedAt={turnStartedAt} />}
              </h3>
              {defeated && (
                <span className="inline-flex items-center gap-1 rounded-md border border-red-400/40 bg-red-400/10 px-1.5 py-0.5 text-[11px] font-bold uppercase tracking-wide text-red-200">
                  <Skull className="size-3" aria-hidden="true" /> Defeated
                </span>
              )}
              {combatant.hidden && (
                <span className="inline-flex items-center gap-1 rounded-md border border-outline-variant bg-surface-container-highest px-1.5 py-0.5 text-[11px] font-bold uppercase tracking-wide text-on-surface-variant" title="Hidden from the player view">
                  <EyeOff className="size-3" aria-hidden="true" /> Hidden
                </span>
              )}
              {combatant.legendaryActions && (
                <div className="flex items-center gap-0.5" role="group" aria-label={`Legendary actions: ${combatant.legendaryActions.remaining} of ${combatant.legendaryActions.max} left`}>
                  <span className="mr-0.5 text-[10px] font-bold uppercase tracking-wider text-on-surface-variant">Legendary</span>
                  {Array.from({ length: combatant.legendaryActions.max }, (_, i) => {
                    const filled = i < combatant.legendaryActions!.remaining;
                    return (
                      <button
                        key={i}
                        type="button"
                        onClick={e => {
                          e.stopPropagation();
                          const la = combatant.legendaryActions!;
                          onUpdate({ ...combatant, legendaryActions: { ...la, remaining: filled ? la.remaining - 1 : Math.min(la.max, la.remaining + 1) } });
                        }}
                        aria-label={filled ? 'Spend legendary action' : 'Restore legendary action'}
                        className="-mx-1.5 -my-2 grid size-11 place-items-center rounded-lg focus-visible:outline-2 focus-visible:outline-primary"
                      >
                        <span className={cn('size-3.5 rounded-full border-2 transition-colors', filled ? 'border-amber-400 bg-amber-400' : 'border-amber-400/40')} />
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
            <p className="truncate text-xs italic text-on-surface-variant">
              {combatant.subtitle}
              {spellDc !== null && <span className="not-italic font-semibold text-violet-300"> · Spell DC {spellDc}</span>}
            </p>

            {(combatant.polymorphForm || combatant.conditions.length > 0 || combatant.concentratingOn) && (
              <div className="mt-1.5 flex flex-wrap items-center gap-1">
                {combatant.polymorphForm && (
                  <span className="inline-flex min-h-8 items-center gap-1 rounded-lg border border-violet-400/40 bg-violet-400/10 px-2 text-[11px] font-bold uppercase tracking-wide text-violet-200">
                    <Wand2 className="size-3" aria-hidden="true" /> Polymorphed
                  </span>
                )}
                {combatant.concentratingOn && (
                  <span className="inline-flex min-h-8 max-w-56 items-center gap-1 rounded-lg border border-violet-400/40 bg-violet-400/10 px-2 text-[11px] font-bold text-violet-200" title={`Concentrating on ${combatant.concentratingOn}`}>
                    <Target className="size-3 shrink-0" aria-hidden="true" />
                    <span className="truncate">{combatant.concentratingOn}</span>
                  </span>
                )}
                {(() => {
                  const ids = combatant.conditions
                    .filter(cId => CONDITIONS.some(cond => cond.id === cId) && !(cId === 'concentrating' && combatant.concentratingOn))
                    .sort((a, b) => conditionRank(a) - conditionRank(b));
                  const shown = showAllConditions || ids.length <= VISIBLE_CHIPS + 1 ? ids : ids.slice(0, VISIBLE_CHIPS);
                  const extra = ids.length - shown.length;
                  return <>{shown.map(cId => {
                  const condition = CONDITIONS.find(cond => cond.id === cId)!;
                  const rounds = combatant.conditionTimers?.[cId];
                  const open = openConditionId === cId;
                  return (
                    <button
                      key={cId}
                      type="button"
                      aria-expanded={open}
                      onClick={e => { e.stopPropagation(); setOpenConditionId(open ? null : cId); }}
                      className={cn(
                        'relative inline-flex min-h-8 items-center gap-1 rounded-lg border px-2 text-[11px] font-bold uppercase tracking-wide transition-colors before:absolute before:inset-x-0 before:-inset-y-1.5 focus-visible:outline-2 focus-visible:outline-primary',
                        CONDITION_TONE_CLASS[conditionTone(cId)],
                        open && 'ring-1 ring-current',
                      )}
                    >
                      {condition.name}
                      {rounds !== undefined && <span className="font-headline font-semibold normal-case tabular-nums opacity-80">· {shortConditionDuration(rounds)}</span>}
                    </button>
                  );
                  })}
                  {extra > 0 && (
                    <button
                      type="button"
                      onClick={e => { e.stopPropagation(); setShowAllConditions(true); }}
                      aria-label={`Show ${extra} more conditions`}
                      className="relative inline-flex min-h-8 min-w-11 items-center justify-center rounded-lg border border-outline-variant px-2 text-[11px] font-bold text-on-surface-variant before:absolute before:inset-x-0 before:-inset-y-1.5 hover:text-on-surface"
                    >+{extra}</button>
                  )}
                  {showAllConditions && ids.length > VISIBLE_CHIPS + 1 && (
                    <button
                      type="button"
                      onClick={e => { e.stopPropagation(); setShowAllConditions(false); }}
                      className="inline-flex min-h-8 items-center rounded-lg px-2 text-[11px] font-bold text-on-surface-variant hover:text-on-surface"
                    >Fewer</button>
                  )}
                  </>;
                })()}
              </div>
            )}
            {openCondition && (
              <div className="mt-1.5 rounded-lg border border-outline-variant bg-surface-container-lowest/80 px-3 py-2 text-xs leading-relaxed text-on-surface-variant" onClick={e => e.stopPropagation()}>
                <span className="font-bold text-on-surface">{openCondition.name}.</span> {openCondition.description}
                {combatant.conditionTimers?.[openCondition.id] !== undefined && (
                  <span className="block pt-1 text-on-surface">{formatConditionDuration(combatant.conditionTimers[openCondition.id])} left</span>
                )}
              </div>
            )}

            {combatant.foundrySync && (() => {
              const { lastSyncedAt, pending } = combatant.foundrySync!;
              const ageMs = lastSyncedAt ? Date.now() - new Date(lastSyncedAt).getTime() : Infinity;
              const stale = ageMs > 5 * 60 * 1000;
              const label = !lastSyncedAt ? 'Foundry' : ageMs < 60_000 ? 'just now' : ageMs < 3_600_000 ? `${Math.floor(ageMs / 60_000)}m ago` : `${Math.floor(ageMs / 3_600_000)}h ago`;
              const textClass = stale ? 'text-amber-300' : 'text-emerald-300';
              return (
                <div className="flex items-center gap-1 mt-0.5" title={stale ? 'Foundry sync stale' : pending ? 'Foundry sync pending' : `Foundry synced ${label}`}>
                  <RefreshCw className={cn('w-3 h-3', stale ? 'text-amber-300' : pending ? 'text-amber-300 motion-safe:animate-spin' : 'text-emerald-300')} aria-hidden="true" />
                  <span className={cn('text-[10px] font-bold tabular-nums', textClass)}>{label}</span>
                </div>
              );
            })()}
            {isActive && combatant.hp.current > 0 && !combatant.conditions.some(id => ['unconscious', 'paralyzed', 'petrified', 'stunned', 'incapacitated'].includes(id)) && (() => {
              const disadvNames = combatant.conditions
                .filter(id => ATTACK_DISADVANTAGE_CONDITIONS.has(id))
                .map(id => CONDITIONS.find(c => c.id === id)?.name ?? id);
              if (disadvNames.length === 0) return null;
              return (
                <div className="mt-1.5 flex items-center gap-1.5 rounded-lg border border-amber-400/30 bg-amber-400/10 px-2 py-1">
                  <AlertTriangle className="size-3.5 shrink-0 text-amber-300" aria-hidden="true" />
                  <span className="text-[11px] font-bold uppercase tracking-wide text-amber-200 shrink-0">Disadvantage on attacks</span>
                  <span className="truncate text-[11px] text-amber-200/80">· {disadvNames.join(', ')}</span>
                </div>
              );
            })()}
          </div>
        </div>

        <div className="contents @min-[56rem]/roster:flex @min-[56rem]/roster:shrink-0 @min-[56rem]/roster:items-center @min-[56rem]/roster:gap-2">
          <button
            type="button"
            onClick={e => { e.stopPropagation(); onQuickAction('damage'); }}
            aria-label={`Change HP for ${name}: ${combatant.hp.current} of ${combatant.hp.max}${tempHp ? `, plus ${tempHp} temporary` : ''}`}
            className="group/hp flex min-h-11 w-full min-w-11 flex-col justify-center rounded-xl px-2 py-1 text-left transition-colors hover:bg-surface-container-highest focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary @min-[46rem]/roster:w-40 @min-[56rem]/roster:w-48"
          >
            <span className="flex items-baseline justify-between gap-2">
              <span className="flex items-center gap-1 text-on-surface-variant" title="Armor class">
                <Shield className="size-3.5" aria-hidden="true" />
                <span className="font-headline text-sm font-bold tabular-nums text-on-surface">{combatant.ac}</span>
              </span>
              <span className="whitespace-nowrap">
                <span className={cn('font-headline text-xl font-black tabular-nums leading-none', TONE_TEXT[tone])}>{combatant.hp.current}</span>
                <span className="font-headline text-xs font-bold tabular-nums text-on-surface-variant"> / {combatant.hp.max}</span>
                {tempHp > 0 && <span className="ml-1 font-headline text-xs font-bold tabular-nums text-sky-300">+{tempHp}</span>}
              </span>
            </span>
            <span className="mt-1.5 flex h-1.5 w-full overflow-hidden rounded-full bg-surface-container-lowest">
              <span className={cn('h-full rounded-full transition-[width] duration-500', TONE_BAR[tone])} style={{ width: `${hpPct * 100}%` }} />
              {tempHp > 0 && <span className="h-full bg-sky-400" style={{ width: `${Math.min(1 - hpPct, tempHp / (combatant.hp.max || 1)) * 100}%` }} />}
            </span>
          </button>

          <div className={cn("flex w-full flex-wrap items-center gap-0.5 transition-opacity @min-[56rem]/roster:w-auto @min-[56rem]/roster:flex-nowrap @min-[72rem]/roster:min-w-[28.5rem] @min-[72rem]/roster:justify-end", !isActive && "@min-[56rem]/roster:pointer-fine:opacity-0 group-hover:opacity-100 group-focus-within:opacity-100")}>
            {combatant.polymorphForm && onRevertPolymorph && (
              <button
                type="button"
                onClick={e => { e.stopPropagation(); onRevertPolymorph(combatant); }}
                aria-label="Revert polymorph"
                title="Revert polymorph"
                className={cn(ROW_ICON_BUTTON, 'text-violet-300 hover:bg-surface-container-highest')}
              >
                <RotateCcw className="size-4" />
              </button>
            )}
            {groupActive && (
              <ConfirmButton
                skipConfirm={!combatant.hidden}
                onConfirm={togglePlayerVisibility}
                confirmLabel={<span className="px-1 text-xs font-bold">Reveal?</span>}
                armedClassName="bg-primary/15 text-primary"
                aria-label={combatant.hidden ? `Reveal ${name} to players` : `Hide ${name} from players`}
                title={combatant.hidden ? 'Hidden from players. Tap twice to reveal' : 'Shown to players. Tap to hide'}
                className={cn(ROW_ICON_BUTTON, 'gap-1 px-2 text-xs font-bold hover:bg-surface-container-highest', combatant.hidden ? 'text-on-surface' : 'text-on-surface-variant hover:text-on-surface')}
              >
                <span className="inline-flex items-center gap-1">
                  {combatant.hidden ? <EyeOff className="size-4" aria-hidden="true" /> : <Eye className="size-4" aria-hidden="true" />}
                  {combatant.hidden ? 'Hidden' : 'Shown'}
                </span>
              </ConfirmButton>
            )}
            <button
              type="button"
              onClick={event => { event.stopPropagation(); onQuickAction('tempHp'); }}
              aria-label={`Temporary HP for ${name}`}
              title={`Temporary HP: ${tempHp}`}
              className={cn(ROW_ICON_BUTTON, 'text-sky-300 hover:bg-sky-400/15', tempHp === 0 && 'opacity-70 hover:opacity-100')}
            >
              <ShieldPlus className="size-4" aria-hidden="true" />
            </button>
            {onOpenActions && !!combatant.spells?.length && (
              <button type="button" onClick={e => { e.stopPropagation(); onOpenActions('spells'); }} aria-label={`Spells for ${name}`} title="Spells" className={cn(ROW_ICON_BUTTON, 'text-violet-300 hover:bg-violet-400/15')}>
                <Sparkles className="size-4" aria-hidden="true" />
              </button>
            )}
            {onOpenActions && !!combatant.actions?.length && (
              <button type="button" onClick={e => { e.stopPropagation(); onOpenActions('attacks'); }} aria-label={`Attacks for ${name}`} title="Attacks" className={cn(ROW_ICON_BUTTON, 'text-rose-300 hover:bg-rose-400/15')}>
                <Zap className="size-4" aria-hidden="true" />
              </button>
            )}
            {onOpenActions && !combatant.actions?.length && !!combatant.abilities?.length && (
              <button type="button" onClick={e => { e.stopPropagation(); onOpenActions('abilities'); }} aria-label={`Abilities for ${name}`} title="Abilities" className={cn(ROW_ICON_BUTTON, 'text-amber-300 hover:bg-amber-400/15')}>
                <Zap className="size-4" aria-hidden="true" />
              </button>
            )}
            {show('conditions') && (
              <button type="button" onClick={e => { e.stopPropagation(); onStatus(); }} aria-label={`Conditions for ${name}`} title="Conditions" className={cn(ROW_ICON_BUTTON, 'text-on-surface-variant hover:bg-surface-container-highest hover:text-on-surface')}>
                <Tag className="size-4" />
              </button>
            )}
            {show('damage') && (
              <button type="button" onClick={e => { e.stopPropagation(); onQuickAction('damage'); }} aria-label={`Damage ${name}`} title="Damage" className={cn(ROW_ICON_BUTTON, 'text-red-300 hover:bg-red-400/15')}>
                <Swords className="size-4" />
              </button>
            )}
            {show('heal') && (
              <button type="button" onClick={e => { e.stopPropagation(); onQuickAction('heal'); }} aria-label={`Heal ${name}`} title="Heal" className={cn(ROW_ICON_BUTTON, 'text-emerald-300 hover:bg-emerald-400/15')}>
                <Heart className="size-4" />
              </button>
            )}
            <details className="relative" onClick={e => e.stopPropagation()}>
              <summary aria-label={`More actions for ${name}`} className={cn(ROW_ICON_BUTTON, 'list-none cursor-pointer text-on-surface-variant hover:bg-surface-container-highest hover:text-on-surface [&::-webkit-details-marker]:hidden')}>
                <MoreHorizontal className="size-4" />
              </summary>
              <div className="absolute right-0 z-30 mt-1 flex min-w-48 flex-col rounded-xl border border-outline-variant bg-surface-container-highest p-1 shadow-2xl">
                {onAddCompanion && <button type="button" onClick={() => { setAddingCompanion(v => !v); setCompanionSearch(''); }} className="min-h-11 rounded-lg px-3 text-left text-sm hover:bg-surface-container">Add companion</button>}
                {onMoveUp && <button type="button" onClick={() => onMoveUp()} className="min-h-11 rounded-lg px-3 text-left text-sm hover:bg-surface-container">Move up in order</button>}
                {onMoveDown && <button type="button" onClick={() => onMoveDown()} className="min-h-11 rounded-lg px-3 text-left text-sm hover:bg-surface-container">Move down in order</button>}
                <button type="button" onClick={() => onEdit()} className="min-h-11 rounded-lg px-3 text-left text-sm hover:bg-surface-container">Edit combatant</button>
                {onEditLibrary && <button type="button" onClick={() => onEditLibrary()} className="min-h-11 rounded-lg px-3 text-left text-sm hover:bg-surface-container">Edit library entry</button>}
                <ConfirmButton skipConfirm={!combatant.hidden} onConfirm={togglePlayerVisibility} confirmLabel={`Reveal ${name} on the TV?`} armedClassName="bg-primary/15 text-primary" className="min-h-11 rounded-lg px-3 text-left text-sm hover:bg-surface-container">{combatant.hidden ? 'Reveal to players' : 'Hide from players'}</ConfirmButton>
                {(combatant.conditions.length > 0 || combatant.concentratingOn) && <button type="button" onClick={() => onUpdate({ ...combatant, conditions: [], conditionTimers: undefined, concentratingOn: undefined })} className="min-h-11 rounded-lg px-3 text-left text-sm text-red-300 hover:bg-surface-container">Clear conditions</button>}
                {onRemove && <ConfirmButton onConfirm={() => onRemove()} confirmLabel={`Remove ${name}?`} armedClassName="bg-red-400/15" className="min-h-11 rounded-lg px-3 text-left text-sm text-red-300 hover:bg-surface-container">Remove from encounter</ConfirmButton>}
              </div>
            </details>
          </div>
        </div>
      </div>
      </div>
      {(combatant.type === 'player' && combatant.hp.current <= 0 && combatant.deathSaves) || pendingConCheckDc !== undefined ? (
        <div className="w-full sm:pl-14">
            {combatant.type === 'player' && combatant.hp.current <= 0 && combatant.deathSaves && (
              <div>
                <DeathSavePips
                  deathSaves={combatant.deathSaves}
                  name={name}
                  onUpdate={ds => {
                    const updated = { ...combatant, deathSaves: ds };
                    if (ds.failures >= 3) {
                      onUpdate({ ...updated, tags: [...combatant.tags.filter(t => t !== 'dead'), 'dead'] });
                    } else if (ds.successes >= 3) {
                      onUpdate({ ...updated, deathSaves: { ...ds, stable: true } });
                    } else {
                      onUpdate(updated, { isDamage: true });
                    }
                  }}
                />
              </div>
            )}
            <AnimatePresence>
              {pendingConCheckDc !== undefined && (
                <motion.div
                  initial={{ opacity: 0, y: -4 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -4 }}
                  transition={{ duration: 0.15 }}
                  className="mt-2 overflow-hidden rounded-xl border border-violet-400/50 bg-violet-400/10"
                  onClick={e => e.stopPropagation()}
                >
                  <p className="px-3 pt-2 text-xs font-bold uppercase tracking-wider text-violet-200">
                    Concentration save · DC {pendingConCheckDc}
                  </p>
                  <div className="flex gap-2 p-2">
                    <button type="button" onClick={() => onConCheckDismiss?.()} className="inline-flex min-h-11 flex-1 items-center justify-center gap-1.5 rounded-lg bg-emerald-400 text-sm font-bold text-emerald-950 hover:bg-emerald-300">
                      <Check className="size-4" aria-hidden="true" /> Holds
                    </button>
                    <button type="button" onClick={() => onConCheckFail?.()} className="inline-flex min-h-11 flex-1 items-center justify-center gap-1.5 rounded-lg bg-red-400 text-sm font-bold text-red-950 hover:bg-red-300">
                      <X className="size-4" aria-hidden="true" /> Breaks
                    </button>
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
        </div>
      ) : null}
    </motion.div>

    {/* Companion sub-rows */}
    {((companions && companions.length > 0) || addingCompanion) && (
      <div className="ml-10 space-y-1 mt-1">
        {companions?.map(companion => (
          <CompanionRow
            key={companion.id}
            companion={companion}
            onOpenHp={onCompanionHp ? () => onCompanionHp(companion.id) : undefined}
            onRemove={onRemoveCompanion}
          />
        ))}

        {addingCompanion && (
          <div className="rounded-xl bg-surface-container border border-white/10 p-3 space-y-2" onClick={e => e.stopPropagation()}>
            <div className="flex items-center gap-2">
              <Search className="w-3.5 h-3.5 text-outline shrink-0" />
              <input
                autoFocus
                type="text"
                placeholder="Search monster library…"
                value={companionSearch}
                onChange={e => setCompanionSearch(e.target.value)}
                className="flex-1 bg-transparent text-sm outline-none text-on-surface placeholder:text-on-surface-variant/70"
              />
              <button type="button" onClick={() => setAddingCompanion(false)} aria-label="Cancel adding companion" className="grid min-h-11 min-w-11 place-items-center text-outline hover:text-on-surface transition-colors">
                <X className="w-4 h-4" />
              </button>
            </div>
            {companionSearch.length >= 1 && (() => {
              const results = (monsters ?? []).filter(m => m.name.toLowerCase().includes(companionSearch.toLowerCase())).slice(0, 12);
              return (
              <div className="max-h-48 overflow-y-auto space-y-0.5 custom-scrollbar">
                {results.length === 0 ? (
                  <p className="text-xs text-on-surface-variant italic text-center py-3">No matches</p>
                ) : results.map(m => (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => {
                        onAddCompanion?.({ name: m.name, hp: m.hp, ac: m.ac, avatar: m.image, subtitle: `${m.type} • CR ${m.cr}`, stats: m.stats });
                        setAddingCompanion(false);
                        setCompanionSearch('');
                      }}
                      className="w-full flex min-h-11 items-center gap-3 px-2 py-1.5 rounded-lg hover:bg-surface-container-highest transition-colors text-left"
                    >
                      <AvatarImg src={m.image} name={m.name} className="w-7 h-7 rounded text-[10px] shrink-0" />
                      <div className="min-w-0">
                        <div className="text-xs font-bold text-on-surface truncate">{m.name}</div>
                        <div className="text-[11px] text-on-surface-variant">{m.type} · CR {m.cr} · {m.hp} HP</div>
                      </div>
                    </button>
                ))}
              </div>
              );
            })()}
          </div>
        )}
      </div>
    )}
  </>
  );
};

type AddLog = CombatantRowProps['addLogEntry'];

/** Pass / fail / nat 20 / nat 1 handlers shared by the row and the Turn Command Center. */
export function deathSaveHandlers(combatant: Combatant, onUpdate: (c: Combatant) => void, addLogEntry?: AddLog) {
  const markDead = (failures: number) => onUpdate({ ...combatant, deathSaves: { ...combatant.deathSaves!, failures }, tags: [...combatant.tags.filter(t => t !== 'dead'), 'dead'] });
  return {
    onPass: () => {
      const s = (combatant.deathSaves!.successes ?? 0) + 1;
      addLogEntry?.({ type: 'death_save_pass', actorName: combatant.name, actorId: combatant.id });
      if (s >= 3) {
        addLogEntry?.({ type: 'creature_stabilized', actorName: combatant.name, actorId: combatant.id });
        onUpdate({ ...combatant, deathSaves: { ...combatant.deathSaves!, successes: 3, stable: true } });
      } else {
        onUpdate({ ...combatant, deathSaves: { ...combatant.deathSaves!, successes: s } });
      }
    },
    onFail: () => {
      const f = (combatant.deathSaves!.failures ?? 0) + 1;
      addLogEntry?.({ type: 'death_save_fail', actorName: combatant.name, actorId: combatant.id });
      if (f >= 3) markDead(3);
      else onUpdate({ ...combatant, deathSaves: { ...combatant.deathSaves!, failures: f } });
    },
    onNat20: () => {
      addLogEntry?.({ type: 'death_save_nat20', actorName: combatant.name, actorId: combatant.id });
      onUpdate({ ...combatant, hp: { ...combatant.hp, current: 1 }, deathSaves: undefined, tags: combatant.tags.filter(t => t !== 'dead') });
    },
    onNat1: () => {
      const f = Math.min(3, (combatant.deathSaves!.failures ?? 0) + 2);
      addLogEntry?.({ type: 'death_save_nat1', actorName: combatant.name, actorId: combatant.id });
      if (f >= 3) markDead(3);
      else onUpdate({ ...combatant, deathSaves: { ...combatant.deathSaves!, failures: f } });
    },
  };
}

interface CompanionRowProps {
  companion: Combatant;
  onOpenHp?: () => void;
  onRemove?: (id: string) => void;
}

const CompanionRow: React.FC<CompanionRowProps> = ({ companion, onOpenHp, onRemove }) => {
  const tone = hpTone(companion);
  const hpPct = companion.hp.max > 0 ? Math.max(0, Math.min(1, companion.hp.current / companion.hp.max)) : 0;
  const defeated = isDefeated(companion);

  return (
    <div data-combatant-id={companion.id} className={cn(
      'flex items-center gap-3 px-3 py-1.5 rounded-xl border transition-colors duration-200 scroll-mt-40 scroll-mb-24',
      companion.isCurrentTurn ? 'border-primary/70 bg-primary/10 ring-1 ring-primary/40' : 'border-white/5 bg-surface-container-low/60',
      (defeated || companion.tags.includes('dead')) && 'opacity-55',
    )}>
      <AvatarImg src={companion.avatar} name={companion.name} className="size-8 rounded-full text-[10px] shrink-0" />
      <div className={cn('min-w-0 flex-1 truncate text-sm font-bold text-on-surface', defeated && 'line-through decoration-red-400/70')}>{companion.name}</div>
      <div className="flex items-center gap-1 text-xs text-on-surface-variant shrink-0">
        <Shield className="size-3.5" aria-hidden="true" /> <span className="tabular-nums">{companion.ac}</span>
      </div>
      <button
        type="button"
        onClick={e => { e.stopPropagation(); onOpenHp?.(); }}
        disabled={!onOpenHp}
        aria-label={`Change HP for ${companion.name}: ${companion.hp.current} of ${companion.hp.max}`}
        className="flex min-h-11 w-28 flex-col justify-center rounded-xl px-2 text-right hover:bg-surface-container-highest focus-visible:outline-2 focus-visible:outline-primary"
      >
        <span className="whitespace-nowrap">
          <span className={cn('font-headline text-base font-black tabular-nums', TONE_TEXT[tone])}>{companion.hp.current}</span>
          <span className="font-headline text-xs font-bold tabular-nums text-on-surface-variant"> / {companion.hp.max}</span>
        </span>
        <span className="mt-1 h-1 w-full overflow-hidden rounded-full bg-surface-container-lowest">
          <span className={cn('block h-full rounded-full', TONE_BAR[tone])} style={{ width: `${hpPct * 100}%` }} />
        </span>
      </button>
      {onRemove && (
        <button
          type="button"
          onClick={e => { e.stopPropagation(); onRemove(companion.id); }}
          aria-label={`Remove ${companion.name}`}
          className="grid min-h-11 min-w-11 place-items-center rounded-xl text-on-surface-variant hover:bg-red-400/10 hover:text-red-300 transition-colors"
        >
          <X className="size-4" />
        </button>
      )}
    </div>
  );
};
