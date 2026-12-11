import React from 'react';
import { Heart, Shield, Swords, X } from 'lucide-react';
import type { Combatant, LogEntry, MonsterAction, TurnLedgerItem } from '../types';
import { CONDITIONS } from '../constants';
import { AvatarImg } from './AvatarImg';
import { DeathSaveBanner, deathSaveHandlers } from './CombatantRow';
import { deriveTurnReminders, hpTone } from '../lib/combatantUtils';
import { CONDITION_TONE_CLASS, conditionTone } from '../lib/conditionTone';
import { clean5eTags, cn } from '../lib/utils';

const LEDGER_SEVERITY_CLASSES: Record<TurnLedgerItem['severity'], string> = {
  attention: 'border-amber-400/30 bg-amber-400/10 text-amber-100',
  info: 'border-outline-variant bg-surface-container-high text-on-surface-variant',
};

const TONE_TEXT = { healthy: 'text-emerald-400', wounded: 'text-amber-400', critical: 'text-red-400', down: 'text-red-400' } as const;

interface TurnCommandCenterProps {
  currentRound: number;
  activeCombatant: Combatant;
  nextCombatant?: Combatant;
  displayNames?: Map<string, string>;
  /** Kept for keyboard and header use; the panel itself no longer repeats Next/Previous. */
  onPreviousTurn?: () => void;
  onNextTurn?: () => void;
  onUseAction?: (actor: Combatant, action: MonsterAction) => void;
  /** Opens the HP pad: damage starts with no target, heal targets the active combatant. */
  onOpenHpPad?: (mode: 'damage' | 'heal') => void;
  onUpdateCombatant?: (combatant: Combatant) => void;
  addLogEntry?: (entry: Omit<LogEntry, 'id' | 'round' | 'timestamp'>) => void;
  sortedCombatants?: Combatant[];
  currentTurnIndex?: number;
  lairActionsEnabled?: boolean;
  ledgerItems?: TurnLedgerItem[];
}

export function TurnCommandCenter({
  currentRound,
  activeCombatant,
  nextCombatant,
  displayNames,
  onUseAction,
  onOpenHpPad,
  onUpdateCombatant,
  addLogEntry,
  sortedCombatants,
  currentTurnIndex,
  lairActionsEnabled,
  ledgerItems,
}: TurnCommandCenterProps) {
  const nameOf = (c: Combatant) => displayNames?.get(c.id) ?? c.name;
  const actions = [...(activeCombatant.actions ?? []), ...(activeCombatant.abilities ?? []), ...(activeCombatant.spells ?? [])];
  const [showMore, setShowMore] = React.useState(false);

  const [acknowledgedIds, setAcknowledgedIds] = React.useState<Set<string>>(() => new Set());
  const prevCombatantIdRef = React.useRef(activeCombatant.id);
  if (prevCombatantIdRef.current !== activeCombatant.id) {
    prevCombatantIdRef.current = activeCombatant.id;
    acknowledgedIds.clear();
  }

  const reminders = ledgerItems
    ? []
    : deriveTurnReminders(activeCombatant, sortedCombatants, currentTurnIndex, lairActionsEnabled);
  const visibleLedgerItems = (ledgerItems ?? []).filter(item => !acknowledgedIds.has(item.id));
  const dismiss = (id: string) => setAcknowledgedIds(prev => new Set([...prev, id]));

  const tone = hpTone(activeCombatant);
  const dying = activeCombatant.type === 'player' && activeCombatant.hp.current <= 0 && activeCombatant.deathSaves && !activeCombatant.deathSaves.stable;
  const showBottomRow = actions.length > 0 || reminders.length > 0 || visibleLedgerItems.length > 0;

  return (
    <section aria-label="Turn command center" className="mb-3 rounded-2xl border border-outline-variant bg-surface-container-low/95 p-3">
      <div className="flex flex-wrap items-center gap-3">
        <div className="flex min-w-0 flex-1 items-center gap-3">
          <AvatarImg src={activeCombatant.avatar} name={activeCombatant.name} className="size-12 shrink-0 rounded-full ring-2 ring-primary ring-offset-2 ring-offset-surface-container-low text-sm" />
          <div className="min-w-0">
            <p className="text-[10px] font-bold uppercase tracking-[0.1em] text-on-surface-variant">
              Round {currentRound} · <span className="text-primary">Active turn</span>
            </p>
            <p className="truncate font-headline text-lg font-bold leading-tight text-on-surface">{nameOf(activeCombatant)}</p>
            <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs font-semibold text-on-surface-variant">
              <span className="inline-flex items-baseline gap-1">
                <span className={cn('font-headline text-base font-black tabular-nums', TONE_TEXT[tone])}>{activeCombatant.hp.current}</span>
                <span className="tabular-nums">/ {activeCombatant.hp.max} HP</span>
              </span>
              <span className="inline-flex items-center gap-1"><Shield className="size-3.5" aria-hidden="true" /><span className="tabular-nums">{activeCombatant.ac}</span> AC</span>
              {(activeCombatant.tempHp ?? 0) > 0 && <span className="font-bold tabular-nums text-sky-300">+{activeCombatant.tempHp} temp HP</span>}
              {activeCombatant.conditions.map(conditionId => {
                const conditionName = CONDITIONS.find(condition => condition.id === conditionId)?.name ?? conditionId;
                return (
                  <span key={conditionId} className={cn('rounded-md border px-1.5 py-0.5 text-[11px] font-bold uppercase tracking-wide', CONDITION_TONE_CLASS[conditionTone(conditionId)])}>
                    {conditionName}
                  </span>
                );
              })}
            </div>
          </div>
        </div>

        {nextCombatant && nextCombatant.id !== activeCombatant.id && (
          <div className="hidden min-w-0 max-w-40 border-l border-outline-variant pl-3 sm:block">
            <p className="text-[10px] font-bold uppercase tracking-[0.1em] text-on-surface-variant">On deck</p>
            <p className="truncate text-sm font-bold text-on-surface">{nameOf(nextCombatant)}</p>
          </div>
        )}

        {onOpenHpPad && (
          <div className="flex w-full gap-2 sm:w-auto">
            <button type="button" onClick={() => onOpenHpPad('damage')} className="inline-flex min-h-12 flex-1 items-center justify-center gap-2 rounded-xl bg-red-400 px-4 text-sm font-bold text-red-950 transition-colors hover:bg-red-300 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary sm:flex-none">
              <Swords className="size-4" aria-hidden="true" /> Damage
            </button>
            <button type="button" onClick={() => onOpenHpPad('heal')} className="inline-flex min-h-12 flex-1 items-center justify-center gap-2 rounded-xl border border-emerald-400/50 px-4 text-sm font-bold text-emerald-200 transition-colors hover:bg-emerald-400/15 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary sm:flex-none">
              <Heart className="size-4" aria-hidden="true" /> Heal
            </button>
          </div>
        )}
      </div>

      {dying && onUpdateCombatant && (
        <div>
          <p className="mt-3 text-sm font-bold text-red-200">
            {nameOf(activeCombatant)} is dying · {activeCombatant.deathSaves!.successes} saved, {activeCombatant.deathSaves!.failures} failed
          </p>
          <DeathSaveBanner {...deathSaveHandlers(activeCombatant, onUpdateCombatant, addLogEntry)} />
        </div>
      )}

      {showBottomRow && (
        <div className="mt-3 flex flex-wrap items-center gap-1.5 border-t border-outline-variant pt-2">
          {reminders.map(reminder => (
            <span key={reminder} className="rounded-lg border border-amber-400/30 bg-amber-400/10 px-2 py-1 text-xs font-semibold text-amber-100">{reminder}</span>
          ))}
          {visibleLedgerItems.map(item => (
            <span key={item.id} className={cn('inline-flex min-h-9 items-center gap-1 rounded-lg border pl-2 text-xs font-semibold', LEDGER_SEVERITY_CLASSES[item.severity])}>
              {item.label}
              <button
                type="button"
                aria-label={`Dismiss ${item.label}`}
                onClick={() => dismiss(item.id)}
                className="grid size-9 place-items-center rounded-lg opacity-70 hover:opacity-100"
              >
                <X className="size-3.5" />
              </button>
            </span>
          ))}
          {actions.slice(0, showMore ? actions.length : 4).map((action, index) => (
            <button key={`${action.name}-${index}`} type="button" onClick={() => onUseAction?.(activeCombatant, action)} className="min-h-9 rounded-lg border border-outline-variant bg-surface-container-high px-3 text-xs font-semibold text-on-surface transition-colors hover:border-primary/50 hover:bg-surface-container-highest">
              {clean5eTags(action.name)}
            </button>
          ))}
          {actions.length > 4 && !showMore && (
            <button type="button" onClick={() => setShowMore(true)} className="min-h-9 rounded-lg px-3 text-xs font-semibold text-on-surface-variant hover:text-on-surface">
              {actions.length - 4} more
            </button>
          )}
        </div>
      )}
    </section>
  );
}
