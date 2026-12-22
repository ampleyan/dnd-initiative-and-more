import type { ParsedCreature, ParsedEncounter } from '../types';

const countWords = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve'];
const quantityPattern = new RegExp(`(?:^|\\b)(\\d+|${countWords.join('|')}|an?)\\s*(?:<[^>]+>\\s*)*$`, 'i');
const hostilePresence = /\b(?:lurking|lying in wait|hidden throughout|posted as guards)\b/i;
const conflict = /\b(?:attack(?:s|ed|ing)?|fights?|fighting|ambush(?:es)?|defend(?:s)?|hostile|guards?|guarding|combat)\b/i;
const possibleCreature = /\b(?:might|may|sometimes|random(?:ly)?|instead|summon(?:s|ed)?|can (?:appear|attack|summon))\b/i;
const singularConstruction = /\b(?:(?:a|this) suit of|the [\w-]+(?:'s|’s))\s*$/i;
const referenceOnly = /\b(?:stat block|disguised as|resembles?|illusion|portrait|skeleton of|corpse|if defeated)\b/i;
const combatHeading = /\b(?:combat|ambush|battle|boss fight|combat encounter)\b/i;
const creatureTag = /\{@creature\s+([^|}]+)(?:\|([^|}]*))?(?:\|[^}]*)?\}/gi;

interface Entry {
  type?: string;
  name?: string;
  entry?: unknown;
  entries?: unknown[];
  items?: unknown[];
  encounter?: unknown[];
}

const keyFor = (creature: ParsedCreature) => `${creature.rawName.toLowerCase()}|${creature.source?.toLowerCase() ?? ''}`;
const validCount = (value: unknown) => typeof value === 'number' && Number.isInteger(value) && value > 0 && value <= 100;

function rosterEntry(value: unknown): ParsedCreature | undefined {
  const item = typeof value === 'string' ? { name: value } : value;
  if (!item || typeof item !== 'object' || !('name' in item) || typeof item.name !== 'string') return;
  const tag = Array.from(item.name.matchAll(creatureTag))[0];
  const [name, source] = tag ? [tag[1], tag[2]] : item.name.split('|');
  const rawName = name.trim();
  if (!rawName) return;
  const explicitSource = 'source' in item && typeof item.source === 'string' ? item.source.trim() : source?.trim();
  const quantity = 'count' in item ? item.count : 1;
  const count = typeof quantity === 'string' && /^\d+$/.test(quantity.trim()) ? Number(quantity) : quantity;
  return { rawName, source: explicitSource || (tag ? 'MM' : undefined), count: validCount(count) ? Number(count) : 1, role: validCount(count) ? 'combatant' : 'uncertain', strictMatch: true };
}

function collectProse(value: unknown): string[] {
  if (typeof value === 'string') return [value];
  if (!value || typeof value !== 'object') return [];
  const node = value as Entry;
  if (node.name || ['table', 'tableGroup', 'encounter', 'quote', 'image'].includes(node.type ?? '')) return [];
  return [...(node.entries ?? []), ...(node.items ?? []), node.entry].flatMap(collectProse);
}

function collectProseCreatures(prose: string[], title: string): ParsedCreature[] {
  const result = new Map<string, ParsedCreature>();
  for (const paragraph of prose) {
    for (const sentence of paragraph.split(/(?<=[.!?])\s+/)) {
      if (referenceOnly.test(sentence)) continue;
      const tags = Array.from(sentence.matchAll(creatureTag));
      for (let i = 0; i < tags.length; i++) {
        const tag = tags[i];
        const clauseStart = i === 0 ? 0 : tags[i - 1].index! + tags[i - 1][0].length;
        const prefix = sentence.slice(clauseStart, tag.index).trimEnd();
        const fixed = prefix.replace(/\{@condition\s+[^}]+\}/gi, '').trimEnd().replace(/\b([a-z]+-[a-z]+)\s*$/i, '').match(quantityPattern)?.[1]?.toLowerCase();
        const roll = /\{@(?:dice|scaledice|damage)\b[^}]*\}\s*$/i.test(prefix) || /\b\d*d\d+(?:\s*\+\s*\d+)?$/i.test(prefix);
        const count = fixed ? (fixed === 'a' || fixed === 'an' ? 1 : /^\d+$/.test(fixed) ? Number(fixed) : countWords.indexOf(fixed)) : 1;
        const rawName = tag[1].trim();
        if (!rawName || count === 0 || /\b(?:dead|slain)\s*$/i.test(prefix)) continue;
        const suffix = sentence.slice(tag.index! + tag[0].length, tags[i + 1]?.index ?? sentence.length)
          .replace(/\{@[^}]+\}/g, '').replace(/\([^)]*\)/g, '');
        const actionBefore = /\b(?:attacked|ambushed|guarded|defended) by\s*(?:\w+\s*)?$/i.test(prefix);
        const actionAfter = conflict.test(suffix) && !/\b(?:watches?|observes?|warns?|tells?|hears?|flees?|flee|runs? from)\b/i.test(suffix.split(conflict)[0]);
        const alternative = (i > 0 && /\bor\b/i.test(prefix)) || (i < tags.length - 1 && /\bor\b/i.test(suffix));
        const singular = singularConstruction.test(prefix);
        const active = (actionAfter || actionBefore || (hostilePresence.test(sentence) && !!fixed) || (combatHeading.test(title) && tags.length === 1 && conflict.test(sentence)))
          && !possibleCreature.test(suffix) && !alternative && !roll && (!!fixed || singular) && validCount(count);
        // Keep ambiguous tags out of the roster unless the DM confirms the role.
        const creature: ParsedCreature = { rawName, source: tag[2]?.trim() || 'MM', count: validCount(count) ? count : 1, role: active ? 'combatant' : 'uncertain', strictMatch: true };
        const key = keyFor(creature);
        const previous = result.get(key);
        if (!previous || (active && (previous.role !== 'combatant' || creature.count > previous.count))) result.set(key, creature);
      }
    }
  }
  return [...result.values()];
}

// These scenes encode their roster across several sentences or in an event's
// prose rather than as adjacent counted tags. Keep conditional fights opt-in.
const CURSE_OF_STRAHD_SCENES: Record<string, { roster: [string, string, number][]; note: string }> = {
  'E5g. Undercroft': { roster: [['Doru', 'CoS', 1]], note: 'Use if the party fights Doru. Donavich and the base vampire spawn reference are separate from this roster.' },
  "Morgantha's Coven": { roster: [['Morgantha', 'CoS', 1], ['Night Hag', 'MM', 2]], note: 'Use if the full coven is present. Remove any absent hag. Summoned creatures are separate.' },
  'T2. Demon Statues': { roster: [['Vrock', 'MM', 2]], note: 'The vrocks begin petrified. Use this roster if they become active.' },
  "Bloodhorn's Charge": { roster: [['Sangzor', 'CoS', 1]], note: 'Use if the encounter with Bloodhorn becomes a fight.' },
};

export function extractFiveToolsEncounters(chapter: Entry, fallbackName = 'Adventure', adventureId?: string): ParsedEncounter[] {
  const chapterName = chapter.name || fallbackName;
  const result: ParsedEncounter[] = [];
  if (adventureId === 'cos' && /^Appendix D: Monsters and NPCs$/i.test(chapterName)) return result;

  function add(name: string, creatures: ParsedCreature[]) {
    if (creatures.length) result.push({ name, chapter: chapterName, creatures });
  }

  function walk(node: Entry, inheritedName: string) {
    const name = node.name || inheritedName;
    const scene = adventureId === 'cos' && node.name ? CURSE_OF_STRAHD_SCENES[node.name] : undefined;
    if (scene) {
      result.push({
        name: node.name!,
        chapter: chapterName,
        description: scene.note,
        requiresReview: true,
        creatures: scene.roster.map(([rawName, source, count]) => ({ rawName, source, count, role: 'combatant', strictMatch: true })),
      });
      return;
    }
    if (adventureId === 'cos' && /^development$/i.test(node.name ?? '') && /Yester Hill/.test(chapterName)) {
      const creatures = collectProseCreatures([...(node.entries ?? [])].flatMap(collectProse), name);
      if (creatures.some(creature => creature.rawName.toLowerCase() === 'tree blight' && creature.source?.toLowerCase() === 'cos')) {
        result.push({
          name: 'Wintersplinter',
          chapter: chapterName,
          description: 'Use if the ritual produces the tree blight. The druids and berserkers have their own roster.',
          requiresReview: true,
          creatures: [{ rawName: 'Tree Blight', source: 'CoS', count: 1, role: 'combatant', strictMatch: true }],
        });
        return;
      }
    }
    if (node.type === 'encounter' && Array.isArray(node.encounter)) {
      const roster = new Map<string, ParsedCreature>();
      for (const creature of node.encounter.map(rosterEntry)) {
        if (!creature) continue;
        const key = keyFor(creature);
        const previous = roster.get(key);
        if (!previous) roster.set(key, creature);
        else if (previous.role === 'combatant' && creature.role === 'combatant' && validCount(previous.count + creature.count)) previous.count += creature.count;
        else previous.role = 'uncertain';
      }
      add(name, [...roster.values()]);
      return;
    }
    if (['table', 'tableGroup', 'quote', 'image'].includes(node.type ?? '')) return;
    const children = [...(node.entries ?? []), ...(node.items ?? []), node.entry];
    if (node.name) {
      const prose = children.flatMap(collectProse);
      const creatures = collectProseCreatures(prose, name);
      if (creatures.some(creature => creature.role === 'combatant') || (combatHeading.test(name) && creatures.length)) add(name, creatures);
    }
    for (const child of children) {
      if (child && typeof child === 'object') walk(child as Entry, name);
    }
  }

  walk({ ...chapter, name: chapterName }, chapterName);
  return result;
}
