import type { Combatant, Encounter, MonsterTemplate, ParsedEncounter } from '../types';

export function importedCreatureKey(creature: ParsedEncounter['creatures'][number]): string {
  return creature.strictMatch ? `${creature.rawName}|${creature.source ?? ''}` : creature.rawName;
}

export function buildEncounterFromParsed(
  parsed: ParsedEncounter,
  monsters: MonsterTemplate[],
  overrides: Record<string, string> = {},
  roleOverrides: Record<string, 'combatant' | 'npc' | 'uncertain'> = {},
  countOverrides: Record<string, number> = {},
): Encounter {
  const combatants: Combatant[] = [];

  for (const creature of parsed.creatures) {
    // Skip creatures marked as NPC
    const key = importedCreatureKey(creature);
    const effectiveRole = roleOverrides[key] ?? creature.role ?? 'uncertain';
    if (effectiveRole === 'npc' || (creature.strictMatch && effectiveRole !== 'combatant')) continue;

    const matchedId = overrides[key] ?? creature.matchedId;
    if (!matchedId) continue;

    const monster = monsters.find(m => m.id === matchedId);
    if (!monster) continue;

    const now = Date.now();
    const count = countOverrides[key] ?? creature.count;
    for (let i = 0; i < count; i++) {
      combatants.push({
        id: `${matchedId}-${now}-${Math.random().toString(36).slice(2)}`,
        name: monster.name,
        type: 'monster',
        initiative: 0,
        hp: { current: monster.hp, max: monster.hp },
        ac: monster.ac,
        speed: monster.speed,
        subtitle: `CR ${monster.cr}`,
        avatar: monster.image,
        conditions: [],
        tags: monster.tags ?? [],
        stats: { ...monster.stats },
        vulnerabilities: monster.vulnerabilities ? [...monster.vulnerabilities] : [],
        resistances: monster.resistances ? [...monster.resistances] : [],
        damageImmunities: monster.damageImmunities ? [...monster.damageImmunities] : [],
        conditionImmunities: monster.conditionImmunities ? [...monster.conditionImmunities] : [],
        actions: monster.actions,
        abilities: monster.abilities,
        spells: monster.spells,
      });
    }
  }

  return {
    id: `encounter-${Date.now()}-${Math.random().toString(36).slice(2)}`,
    name: parsed.name,
    combatants,
    lastModified: new Date().toISOString(),
    description: parsed.description,
    folder: parsed.chapter ?? '',
  };
}
