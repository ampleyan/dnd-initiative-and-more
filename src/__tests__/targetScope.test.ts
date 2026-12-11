import { describe, expect, it } from 'vitest';
import { detectTargetScope } from '../lib/targetScope';

const scope = (over: Partial<Parameters<typeof detectTargetScope>[0]>) =>
  detectTargetScope({ category: 'spell', range: '', desc: '', hasDamage: false, hasHeal: false, ...over });

describe('detectTargetScope', () => {
  it('treats a plain "Self" range as self only', () => {
    expect(scope({ range: 'Self', desc: 'An invisible barrier of magical force appears and protects you.' })).toBe('self');
  });

  it('sends healing to friends and attacks or hostile spells to enemies', () => {
    expect(scope({ range: 'Touch', desc: 'A creature you touch regains a number of hit points equal to 1d8.', hasHeal: true })).toBe('allies');
    expect(scope({ range: '120 feet', desc: 'Make a ranged spell attack against the target. On a hit, the target takes 1d10 fire damage.', hasDamage: true })).toBe('enemies');
    expect(scope({ category: 'attack', desc: 'Melee weapon attack.' })).toBe('enemies');
  });

  it('keeps everyone for area damage, including a Self-range emanation', () => {
    expect(scope({ range: '150 feet', desc: 'Each creature in a 20-foot-radius sphere must make a Dexterity saving throw and takes damage.', hasDamage: true })).toBe('any');
    expect(scope({ range: 'Self (15-foot radius)', desc: 'Creatures of your choice take radiant damage.', hasDamage: true })).toBe('any');
  });

  it('reads support spells without a saving throw as friends, and saves with no damage as enemies', () => {
    expect(scope({ range: '30 feet', desc: 'You bless up to three creatures of your choice within range.' })).toBe('allies');
    expect(scope({ range: '60 feet', desc: 'Choose a humanoid. The target must succeed on a Wisdom saving throw or be paralyzed.' })).toBe('enemies');
  });

  it('treats a self-buff ability with no range as self only and leaves unclear text open', () => {
    expect(scope({ category: 'ability', desc: 'You gain advantage on Strength checks and resistance to bludgeoning damage.' })).toBe('self');
    expect(scope({ category: 'ability', desc: 'Something happens.' })).toBe('any');
  });
});
