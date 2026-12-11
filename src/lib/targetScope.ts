import type { MonsterAction } from '../types';

/** Who an action is meant for, relative to the one using it. */
export type TargetScope = 'self' | 'allies' | 'enemies' | 'any';

const AREA_RANGE = /\b(cone|cube|line|cylinder|sphere|emanation|radius)\b/i;
const AREA_DESC = /\d+-foot[- ](radius|cone|cube|line|sphere|cylinder)/i;
const FRIENDLY = /\b(willing creature|friendly|allies|ally|creatures? of your choice|creature you touch)\b/i;
const SELF_BUFF = /\byou (gain|regain|become|can|have)\b|\byour (ac|armor class|speed|hit points?)\b|\bprotects you\b/i;
const OTHERS = /\b(target|creature|enemy|enemies|humanoid|beast)\b/i;

export function detectTargetScope(input: {
  category?: MonsterAction['category'];
  range?: string;
  desc: string;
  hasDamage: boolean;
  hasHeal: boolean;
}): TargetScope {
  const { category, desc, hasDamage, hasHeal } = input;
  const range = (input.range ?? '').trim().toLowerCase();

  if (range === 'self') return 'self';
  const isArea = AREA_RANGE.test(range) || AREA_DESC.test(desc);

  if (category === 'attack') return 'enemies';
  if (hasHeal && !hasDamage) return /\byou (regain|gain)\b/i.test(desc) && !OTHERS.test(desc) ? 'self' : 'allies';
  if (hasDamage) return isArea ? 'any' : 'enemies';
  if (/\bsaving throw\b/i.test(desc) && !/\bwilling\b/i.test(desc)) return isArea ? 'any' : 'enemies';
  if (FRIENDLY.test(desc)) return 'allies';
  if (!range && SELF_BUFF.test(desc) && !OTHERS.test(desc.replace(/\byour (ac|armor class)\b/gi, ''))) return 'self';
  return 'any';
}
