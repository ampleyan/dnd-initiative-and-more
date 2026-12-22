import { describe, expect, it } from 'vitest';
import { extractFiveToolsEncounters } from '../lib/fiveToolsEncounters';
import { matchCreatures } from '../lib/monsterMatcher';
import { buildEncounterFromParsed, importedCreatureKey } from '../lib/buildImportedEncounter';
import type { MonsterTemplate } from '../types';

const monster = (id: string, name: string, source: string): MonsterTemplate => ({
  id, name, source, cr: '1', type: 'Undead', description: '', image: '', hp: 18, ac: 12, speed: '30 ft.',
  stats: { str: 10, dex: 10, con: 10, int: 10, wis: 10, cha: 10 },
});

describe('5etools encounter detection', () => {
  it('keeps combat rosters in their room and preserves fixed quantities and source', () => {
    const encounters = extractFiveToolsEncounters({ name: 'Cellar', entries: [{
      type: 'entries', name: 'Rooms', entries: [
        { type: 'entries', name: 'Collapsed stairs', entries: [
          'When one or more characters reach the stairs, four {@creature Ghoul|MM|ghouls} rise and attack.',
          'A statue shows the face of {@creature Wight|MM}.',
        ] },
        { type: 'entries', name: 'Wine store', entries: ['Two {@creature Ghast|MM|ghasts} lunge and attack.'] },
      ],
    }] });

    expect(encounters.map(({ name, creatures }) => [name, creatures.map(({ rawName, source, count, role }) => [rawName, source, count, role])])).toEqual([
      ['Collapsed stairs', [['Ghoul', 'MM', 4, 'combatant'], ['Wight', 'MM', 1, 'uncertain']]],
      ['Wine store', [['Ghast', 'MM', 2, 'combatant']]],
    ]);
  });

  it('keeps alternatives, dice rolls and random table entries out of automatic rosters', () => {
    const [encounter] = extractFiveToolsEncounters({ name: 'Crossroads', entries: [
      { type: 'table', name: 'Random encounters', entries: ['Three {@creature Ghoul|MM|ghouls} attack.'] },
      { type: 'entries', name: 'Combat encounter', entries: [
        'A {@creature Ghoul|MM} or a {@creature Wight|MM} attacks.',
        '{@dice 1d4} {@creature Ghast|MM|ghasts} attack.',
      ] },
    ] });
    expect(encounter.creatures.map(creature => creature.role)).toEqual(['uncertain', 'uncertain', 'uncertain']);
  });

  it('defaults unqualified creature tags to MM and refuses to substitute XMM', () => {
    const [encounter] = extractFiveToolsEncounters({ name: 'Road', entries: ['Two {@creature Ghoul||ghouls} attack.'] });
    expect(encounter.creatures[0].source).toBe('MM');
    expect(matchCreatures(encounter.creatures, [monster('updated', 'Ghoul', 'XMM')])[0].matchedId).toBeUndefined();
  });

  it('keeps conditional Barovia rosters separate from summons and bestiary lore', () => {
    const [coven] = extractFiveToolsEncounters({ name: 'Old Bonegrinder', entries: [
      { name: "Morgantha's Coven", entries: ['Morgantha can summon a {@creature dretch}.'] },
    ] }, undefined, 'cos');
    expect(coven.requiresReview).toBe(true);
    expect(coven.creatures.map(creature => [creature.rawName, creature.count])).toEqual([['Morgantha', 1], ['Night Hag', 2]]);

    const lore = { name: 'Appendix D: Monsters and NPCs', entries: ['Two {@creature Vine Blight} attack.'] };
    expect(extractFiveToolsEncounters(lore, undefined, 'cos')).toEqual([]);
  });

  it('detects separately counted lurking creatures without treating dead scenery as a corpse', () => {
    const [encounter] = extractFiveToolsEncounters({ name: 'Yester Hill', entries: [
      { name: 'Gulthias Tree', entries: [
        'Lurking among the dead trees are three {@creature Vine Blight}, six {@creature Needle Blight}, and twelve {@creature Twig Blight}.',
      ] },
    ] });
    expect(encounter.creatures.map(creature => [creature.rawName, creature.count, creature.role])).toEqual([
      ['Vine Blight', 3, 'combatant'], ['Needle Blight', 6, 'combatant'], ['Twig Blight', 12, 'combatant'],
    ]);
  });

  it('uses exact source and name and excludes unresolved and unapproved creatures', () => {
    const [draft] = extractFiveToolsEncounters({ name: 'Road', entries: [
      { type: 'encounter', name: 'Crossing', encounter: [
        { name: 'Ghoul', source: 'MM', count: 2 },
        { name: '{@creature Ghoul|MM}', count: 2 },
        { name: 'Ghast', source: 'CoS' },
        { name: 'Wight', source: 'MM', count: '1d4' },
      ] },
    ] });
    const library = [monster('updated', 'Ghoul', 'XMM'), monster('classic', 'Ghoul', 'MM'),
      monster('unrelated-ghast', 'Ghast', 'MM'), monster('wight', 'Wight', 'MM')];
    const creatures = matchCreatures(draft.creatures, library);
    expect(creatures.map(creature => creature.matchedId)).toEqual(['classic', undefined, 'wight']);
    expect(buildEncounterFromParsed({ ...draft, creatures }, library).combatants.map(combatant => combatant.name))
      .toEqual(['Ghoul', 'Ghoul', 'Ghoul', 'Ghoul']);
    const wight = importedCreatureKey(creatures[2]);
    expect(buildEncounterFromParsed({ ...draft, creatures }, library, {}, { [wight]: 'combatant' }, { [wight]: 2 }).combatants)
      .toHaveLength(6);
  });
});
