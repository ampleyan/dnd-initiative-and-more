import type { Spell } from '../types';

export type SpellType = 'attack' | 'save' | 'heal' | 'buff' | 'utility';
export type SpellTarget = 'self' | 'touch' | 'aoe' | 'ally' | 'enemy' | 'any';

export function classifySpell(s: Spell): { isConcentration: boolean; type: SpellType; target: SpellTarget } {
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

export const SPELL_TYPE_STYLE: Record<SpellType, { label: string; cls: string; title: string }> = {
  attack:  { label: 'ATK',  cls: 'bg-rose-500/20 text-rose-400',    title: 'Requires attack roll' },
  save:    { label: 'SAV',  cls: 'bg-amber-500/20 text-amber-400',  title: 'Targets must make a saving throw' },
  heal:    { label: 'HEL',  cls: 'bg-emerald-500/20 text-emerald-400', title: 'Restores hit points' },
  buff:    { label: 'BUFF', cls: 'bg-sky-500/20 text-sky-400',      title: 'Buffs / support effect' },
  utility: { label: 'UTIL', cls: 'bg-white/5 text-on-surface-variant',      title: 'Utility / other' },
};

export const SPELL_TARGET_STYLE: Record<SpellTarget, { label: string; cls: string; title: string } | null> = {
  self:   { label: 'SELF',  cls: 'bg-primary/15 text-primary/70',       title: 'Targets self only' },
  touch:  { label: 'TCH',   cls: 'bg-primary/10 text-primary/50',       title: 'Touch range' },
  aoe:    { label: 'AOE',   cls: 'bg-orange-500/20 text-orange-400',    title: 'Area of effect' },
  ally:   { label: 'ALLY',  cls: 'bg-emerald-500/15 text-emerald-400/70', title: 'Targets willing / friendly creatures' },
  enemy:  { label: 'FOE',   cls: 'bg-rose-500/15 text-rose-400/70',     title: 'Targets enemies' },
  any:    null,
};
