/**
 * Conditions are coloured by what they mean for the fight, not by identity:
 * harm (red), help (green), magic or tracking (violet), bookkeeping (neutral).
 * Identity is carried by the condition's name, never by colour alone.
 */
export type ConditionTone = 'harm' | 'help' | 'magic' | 'neutral';

const HELP = new Set(['blessed', 'hasted', 'raging', 'inspired', 'invisible']);
const MAGIC = new Set(['concentrating', 'hunters-mark']);
const NEUTRAL = new Set(['reaction-spent']);

export function conditionTone(id: string): ConditionTone {
  if (HELP.has(id)) return 'help';
  if (MAGIC.has(id)) return 'magic';
  if (NEUTRAL.has(id)) return 'neutral';
  return 'harm';
}

export const CONDITION_TONE_CLASS: Record<ConditionTone, string> = {
  harm: 'border-red-400/40 bg-red-400/10 text-red-200',
  help: 'border-emerald-400/40 bg-emerald-400/10 text-emerald-200',
  magic: 'border-violet-400/40 bg-violet-400/10 text-violet-200',
  neutral: 'border-outline-variant bg-surface-container-high text-on-surface-variant',
};

/** Short duration label for chips: "2r", "1m", "1h 30m". */
export function shortConditionDuration(rounds: number): string {
  if (rounds < 10) return `${rounds}r`;
  const minutes = Math.round((rounds * 6) / 60);
  if (minutes < 60) return `${minutes}m`;
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return m ? `${h}h ${m}m` : `${h}h`;
}
