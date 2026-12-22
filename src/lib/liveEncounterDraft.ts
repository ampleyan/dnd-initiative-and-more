import type { Combatant, Encounter } from '../types';
import { sortWithCompanions } from './combatantUtils';

export type LiveEncounterSettings = Pick<Encounter, 'name' | 'backgroundImage' | 'youtubeUrl' | 'folder' | 'backgroundOpacity' | 'panelOpacity' | 'soundIds' | 'animationLevel' | 'huePreset'>;

export interface LiveEncounterDraft {
  original: Combatant[];
  roster: Combatant[];
  settings: Partial<LiveEncounterSettings>;
}

const statBlockFields = [
  'name', 'initiative', 'ac', 'speed', 'subtitle', 'avatar', 'stats', 'tags',
  'actions', 'abilities', 'spells', 'vulnerabilities', 'resistances',
  'damageImmunities', 'conditionImmunities', 'isFriendly',
] as const satisfies readonly (keyof Combatant)[];

export function applyLiveRosterDraft(
  latest: Combatant[],
  draft: Pick<LiveEncounterDraft, 'original' | 'roster'>,
  currentTurnIndex: number,
) {
  const active = sortWithCompanions(latest)[currentTurnIndex];
  const initial = new Map(draft.original.map(combatant => [combatant.id, combatant]));
  const edits = new Map(draft.roster.map(combatant => [combatant.id, combatant]));
  const roster = latest.flatMap(combatant => {
    const before = initial.get(combatant.id);
    if (!before) return [combatant];
    const edited = edits.get(combatant.id);
    if (!edited) return [];

    const changes = Object.fromEntries(statBlockFields
      .filter(field => JSON.stringify(before[field]) !== JSON.stringify(edited[field]))
      .map(field => [field, edited[field]]));
    const max = edited.hp.max;
    const hp = max === before.hp.max ? combatant.hp : {
      max,
      current: combatant.hp.current === combatant.hp.max ? max : Math.min(combatant.hp.current, max),
    };
    return [{ ...combatant, ...changes, hp }];
  });
  const latestIds = new Set(latest.map(combatant => combatant.id));
  roster.push(...draft.roster
    .filter(combatant => !initial.has(combatant.id) && !latestIds.has(combatant.id))
    .map(combatant => ({ ...combatant, isCurrentTurn: false })));

  // Removing an owner also removes their companions from the roster and turn order.
  const survivingIds = new Set(roster.map(combatant => combatant.id));
  const surviving = roster.filter(combatant => !combatant.ownerId || survivingIds.has(combatant.ownerId));
  const sorted = sortWithCompanions(surviving);
  const nextIndex = sorted.findIndex(combatant => combatant.id === active?.id);
  if (!sorted.length || (active && nextIndex < 0)) {
    throw new Error('Keep the current combatant in the roster. Advance the turn before removing them.');
  }
  const turnIndex = Math.max(0, nextIndex);
  return {
    roster: surviving.map(combatant => ({ ...combatant, isCurrentTurn: combatant.id === sorted[turnIndex].id })),
    currentTurnIndex: turnIndex,
  };
}
