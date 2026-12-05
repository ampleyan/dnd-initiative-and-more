import { describe, expect, it } from 'vitest';
import { computeEncounterStats, enrichStatsFromLog, getEncounterOutcome } from '../lib/encounterStats';
import type { Combatant, LogEntry } from '../types';

function participant(id: string, type: Combatant['type'], current: number): Combatant {
  return {
    id, name: id, type, hp: { current, max: 10 }, initiative: 0, ac: 10, speed: '',
    subtitle: '', avatar: '', conditions: [], tags: [], stats: { str: 10, dex: 10, con: 10, int: 10, wis: 10, cha: 10 },
  };
}

describe('encounter summary stats', () => {
  it('counts hostile NPCs, ignores allied monsters and companions, and finds close calls among standing players', () => {
    const party = [participant('Rogue', 'player', 3), participant('Bard', 'player', 0)];
    const enemies = [participant('Captain', 'npc', 0)];
    const allies = [
      { ...participant('Ally', 'monster', 10), isFriendly: true },
      { ...participant('Companion', 'monster', 10), ownerId: 'Rogue' },
    ];
    const roster = [...party, ...enemies, ...allies];

    expect(getEncounterOutcome(roster)).toBe('Victory');
    expect(getEncounterOutcome([...party, ...allies])).toBe('Complete');
    expect(computeEncounterStats(roster, 2, {})).toMatchObject({
      playersAlive: 1, playersFallen: 1, enemiesDefeated: 1, enemiesEscaped: 0,
      highlights: expect.arrayContaining([expect.objectContaining({ label: 'Close Call', value: 'Rogue at 3/10 HP' })]),
    });
  });

  it('counts a multi-target spell once and includes damage from both targets', () => {
    const common = { round: 1, actorName: 'Wizard', actorId: 'wizard', actionName: 'Fireball', actionCategory: 'spell' } as const;
    const entries: LogEntry[] = [
      { ...common, id: 'hit-2', type: 'damage', targetId: 'ogre', value: 10, damageType: 'fire' },
      { ...common, id: 'hit-1', type: 'damage', targetId: 'orc', value: 20, damageType: 'fire' },
      { ...common, id: 'use', type: 'spell_cast' },
    ];

    expect(enrichStatsFromLog(computeEncounterStats([], 1, {}), entries)).toMatchObject({
      actionStats: { 'wizard::Fireball': { count: 1, totalDamage: 30, category: 'spell' } },
      damageByType: { fire: 30 },
    });
  });
});
