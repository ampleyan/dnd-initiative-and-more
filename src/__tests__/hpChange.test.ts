import { describe, it, expect } from 'vitest';
import type { Combatant } from '../types';
import { applyHpChange, isDefeated, hpTone } from '../lib/combatantUtils';

function make(overrides: Partial<Combatant>): Combatant {
  return {
    id: 'c', name: 'Goblin', type: 'monster', initiative: 10,
    hp: { current: 20, max: 20 }, ac: 12, speed: '30 ft.', subtitle: '', avatar: '',
    conditions: [], tags: [], stats: { str: 10, dex: 10, con: 10, int: 10, wis: 10, cha: 10 },
    ...overrides,
  };
}

describe('applyHpChange — damage', () => {
  it('asks for a concentration check only when the target is concentrating', () => {
    expect(applyHpChange(make({}), 'damage', 8).concentrationDc).toBeUndefined();
    expect(applyHpChange(make({ concentratingOn: 'Hold Person' }), 'damage', 8).concentrationDc).toBe(10);
    expect(applyHpChange(make({ concentratingOn: 'Fly', hp: { current: 40, max: 40 } }), 'damage', 30).concentrationDc).toBe(15);
  });

  it('ends concentration without a save when the damage drops the target to 0', () => {
    const result = applyHpChange(make({ concentratingOn: 'Hold Person', conditions: ['concentrating'] }), 'damage', 25);
    expect(result.concentrationDc).toBeUndefined();
    expect(result.concentrationEnded).toBe(true);
    expect(result.updated.concentratingOn).toBeUndefined();
    expect(result.updated.conditions).not.toContain('concentrating');
  });

  it('skips the concentration check when temp HP absorbs all damage', () => {
    const result = applyHpChange(make({ concentratingOn: 'Fly', tempHp: 10 }), 'damage', 6);
    expect(result.concentrationDc).toBeUndefined();
    expect(result.updated.tempHp).toBe(4);
  });

  it('adds a failed death save when a downed player takes damage', () => {
    const downed = make({ type: 'player', hp: { current: 0, max: 30 }, deathSaves: { successes: 1, failures: 0, stable: false } });
    const result = applyHpChange(downed, 'damage', 5);
    expect(result.deathSaveFailed).toBe(true);
    expect(result.updated.deathSaves?.failures).toBe(1);
  });

  it('applies resistance by damage type', () => {
    const result = applyHpChange(make({ resistances: ['fire'] }), 'damage', 9, 'fire');
    expect(result.updated.hp.current).toBe(16);
    expect(result.actualDamage).toBe(4);
  });
});

describe('applyHpChange — heal, temp, set', () => {
  it('heals up to max', () => {
    expect(applyHpChange(make({ hp: { current: 5, max: 20 } }), 'heal', 50).updated.hp.current).toBe(20);
  });

  it('keeps the higher temp HP value instead of stacking', () => {
    expect(applyHpChange(make({ tempHp: 8 }), 'temp', 5).updated.tempHp).toBe(8);
    expect(applyHpChange(make({ tempHp: 3 }), 'temp', 5).updated.tempHp).toBe(5);
  });

  it('sets current HP without touching temp HP or asking for concentration', () => {
    const result = applyHpChange(make({ tempHp: 6, concentratingOn: 'Fly' }), 'set', 12);
    expect(result.updated.hp.current).toBe(12);
    expect(result.updated.tempHp).toBe(6);
    expect(result.concentrationDc).toBeUndefined();
    expect(result.isDamage).toBe(true);
  });

  it('starts death saves when a player is set to 0', () => {
    const result = applyHpChange(make({ type: 'player' }), 'set', 0);
    expect(result.updated.deathSaves).toEqual({ successes: 0, failures: 0, stable: false });
  });

  it('reports no change for a zero amount', () => {
    expect(applyHpChange(make({}), 'damage', 0).changed).toBe(false);
  });
});

describe('isDefeated and hpTone', () => {
  it('treats a non-player at 0 HP as defeated, but not a downed player', () => {
    expect(isDefeated(make({ hp: { current: 0, max: 7 } }))).toBe(true);
    expect(isDefeated(make({ type: 'player', hp: { current: 0, max: 7 } }))).toBe(false);
  });

  it('maps HP to one shared tone scale', () => {
    expect(hpTone(make({ hp: { current: 20, max: 20 } }))).toBe('healthy');
    expect(hpTone(make({ hp: { current: 10, max: 20 } }))).toBe('wounded');
    expect(hpTone(make({ hp: { current: 4, max: 20 } }))).toBe('critical');
    expect(hpTone(make({ hp: { current: 0, max: 20 } }))).toBe('down');
  });
});
