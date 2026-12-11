import React, { useState } from 'react';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ActionExecutionModal } from '../components/ActionExecutionModal';
import { ActionsPickerModal } from '../components/ActionsPickerModal';
import type { Combatant, MonsterAction, Spell } from '../types';

const spells: Spell[] = [
  { id: 'fireball', name: 'Fireball', level: 3, school: 'Evocation', time: '1 action', range: '150 feet', components: 'V, S, M', duration: 'Instantaneous', description: 'Each creature in a 20-foot-radius sphere must make a Dexterity saving throw or take 8d6 fire damage.' },
  { id: 'fire-bolt', name: 'Fire Bolt', level: 0, school: 'Evocation', time: '1 action', range: '120 feet', components: 'V, S', duration: 'Instantaneous', description: 'Make a ranged spell attack against one target. On a hit, the target takes 1d10 fire damage.' },
];

const caster: Combatant = {
  id: 'caster', name: 'Wizard', type: 'player', initiative: 20,
  hp: { current: 20, max: 20 }, ac: 12, speed: '30 ft.', subtitle: '',
  avatar: '', conditions: [], tags: [],
  stats: { str: 10, dex: 12, con: 12, int: 18, wis: 10, cha: 10 },
  spells: spells.map(({ name, description }) => ({ name, description })),
};

const combatants: Combatant[] = [
  caster,
  { ...caster, id: 'goblin', name: 'Goblin', type: 'monster', spells: [] },
  { ...caster, id: 'orc', name: 'Orc', type: 'monster', spells: [] },
];

function openEncounter() {
  const onApply = vi.fn();
  function Encounter() {
    const [selected, setSelected] = useState<MonsterAction | null>(null);
    const clear = () => setSelected(null);
    return (
      <ActionsPickerModal
        isOpen
        combatant={caster}
        initialTab="spells"
        spellLibrary={spells}
        combatLog={[]}
        selected={selected}
        onSelect={setSelected}
        onClearSelection={clear}
        onClose={clear}
        renderPanel={action => (
          <ActionExecutionModal
            embedded
            isOpen
            actor={caster}
            action={action}
            combatants={combatants}
            spellData={spells.find(spell => spell.name === action.name)}
            onClose={clear}
            onApply={onApply}
          />
        )}
      />
    );
  }
  render(<Encounter />);
  return onApply;
}

const click = (name: RegExp) => fireEvent.click(screen.getByRole('button', { name }));
const apply = () => screen.getByRole('button', { name: /^(Choose targets|Cast Fire Bolt on)/ });

afterEach(cleanup);

describe('spell picker target carryover', () => {
  it('requires a new target when switching from two Fireball targets to Fire Bolt', () => {
    const onApply = openEncounter();
    click(/^Fireball/);
    click(/^Goblin/);
    click(/^Orc/);
    expect(screen.getByText('Targets (2)')).toBeInTheDocument();

    click(/^Fire Bolt/);
    expect(apply()).toBeDisabled();
    click(/^Orc/);
    fireEvent.click(apply());
    expect(onApply).toHaveBeenCalledOnce();
    expect(onApply).toHaveBeenCalledWith(expect.objectContaining({
      actionName: 'Fire Bolt', targetIds: ['orc'],
    }));
  });

  it('keeps a single eligible target when switching spells', () => {
    const onApply = openEncounter();
    click(/^Fireball/);
    click(/^Goblin/);
    click(/^Fire Bolt/);
    fireEvent.click(apply());
    expect(onApply).toHaveBeenCalledWith(expect.objectContaining({
      actionName: 'Fire Bolt', targetIds: ['goblin'],
    }));
  });
});
