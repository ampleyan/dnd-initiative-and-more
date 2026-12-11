import React from 'react';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ActionsPickerModal } from '../components/ActionsPickerModal';
import type { Combatant, LogEntry, Spell } from '../types';

const combatant: Combatant = {
  id: 'c1',
  name: 'Aura Rose',
  type: 'player',
  initiative: 21,
  hp: { current: 31, max: 65 },
  ac: 15,
  speed: '30 ft.',
  subtitle: 'Barbarian 2 / Warlock 5',
  avatar: '',
  conditions: [],
  tags: [],
  stats: { str: 15, dex: 13, con: 14, int: 12, wis: 11, cha: 17 },
  actions: [{ name: 'Greataxe', description: 'Melee weapon attack.' }],
  abilities: [{ name: 'Rage', description: 'Bonus action.' }],
  spells: [
    { name: 'Eldritch Blast', description: '' },
    { name: 'Faerie Fire', description: '' },
    { name: 'Hex', description: '' },
  ],
  spellSlots: { 1: { total: 3, used: 1 } },
};

const library: Spell[] = [
  { id: 's1', name: 'Eldritch Blast', level: 0, school: 'Evocation', time: '1 action', range: '120 feet', components: 'V, S', duration: 'Instantaneous', description: 'Make a ranged spell attack.' },
  { id: 's2', name: 'Faerie Fire', level: 1, school: 'Evocation', time: '1 action', range: '60 feet', components: 'V', duration: 'Concentration, up to 1 minute', description: 'Each creature in a 20-foot cube must make a saving throw.' },
  { id: 's3', name: 'Hex', level: 1, school: 'Enchantment', time: '1 bonus action', range: '90 feet', components: 'V, S', duration: 'Concentration, up to 1 hour', description: 'You place a curse.' },
];

const log: LogEntry[] = [
  { id: 'l1', round: 1, type: 'spell_cast', actorName: 'Aura Rose', actorId: 'c1', actionName: 'Hex', actionCategory: 'spell' },
  { id: 'l2', round: 1, type: 'spell_cast', actorName: 'Someone Else', actorId: 'c2', actionName: 'Faerie Fire', actionCategory: 'spell' },
];

function open(over: Partial<React.ComponentProps<typeof ActionsPickerModal>> = {}) {
  const onSelect = vi.fn();
  const onClearSelection = vi.fn();
  const onClose = vi.fn();
  render(
    <ActionsPickerModal
      isOpen
      onClose={onClose}
      combatant={combatant}
      initialTab="spells"
      spellLibrary={library}
      combatLog={log}
      selected={null}
      onSelect={onSelect}
      onClearSelection={onClearSelection}
      renderPanel={action => <div data-testid="panel">Panel for {action.name}</div>}
      {...over}
    />,
  );
  return { onSelect, onClearSelection, onClose };
}

afterEach(cleanup);

describe('ActionsPickerModal', () => {
  it('lists tabs as Attacks, Spells, Abilities with counts and opens on the requested one', () => {
    open();
    const tabs = screen.getAllByRole('tab').map(t => t.textContent);
    expect(tabs).toEqual(['Attacks1', 'Spells3', 'Abilities1']);
    expect(screen.getByRole('tab', { name: /Spells/ })).toHaveAttribute('aria-selected', 'true');
    expect(screen.getByText('Faerie Fire')).toBeInTheDocument();
    expect(screen.queryByText('Greataxe')).not.toBeInTheDocument();
  });

  it('hides tabs that have nothing in them and falls back when the requested tab is empty', () => {
    open({ combatant: { ...combatant, abilities: [], spells: [] }, initialTab: 'spells' });
    expect(screen.getAllByRole('tab').map(t => t.textContent)).toEqual(['Attacks1']);
    expect(screen.getByText('Greataxe')).toBeInTheDocument();
  });

  it('switches tab, filters by search, and groups spells by level with slots left', () => {
    open();
    expect(screen.getByText('Cantrips')).toBeInTheDocument();
    expect(screen.getByText('2 of 3 slots left')).toBeInTheDocument();
    fireEvent.change(screen.getByPlaceholderText(/Search/), { target: { value: 'hex' } });
    expect(screen.queryByText('Faerie Fire')).not.toBeInTheDocument();
    expect(screen.getAllByText('Hex').length).toBeGreaterThan(0);
    fireEvent.click(screen.getByRole('tab', { name: /Abilities/ }));
    expect(screen.getByPlaceholderText(/Search/)).toHaveValue('');
    expect(screen.getByText('Rage')).toBeInTheDocument();
  });

  it('shows what this combatant already used, not what others used', () => {
    open();
    const used = screen.getByRole('group', { name: 'Used this fight' });
    expect(within(used).getByRole('button', { name: /Hex/ })).toBeInTheDocument();
    expect(within(used).queryByRole('button', { name: /Faerie Fire/ })).not.toBeInTheDocument();
  });

  it('selects the tapped row tagged with its category and clears the selection when the tab changes', () => {
    const { onSelect, onClearSelection } = open();
    fireEvent.click(screen.getByRole('button', { name: /Faerie Fire/ }));
    expect(onSelect).toHaveBeenCalledWith({ name: 'Faerie Fire', description: '', category: 'spell' }, combatant);
    fireEvent.click(screen.getByRole('tab', { name: /Attacks/ }));
    expect(onClearSelection).toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: /Greataxe/ }));
    expect(onSelect).toHaveBeenLastCalledWith({ name: 'Greataxe', description: 'Melee weapon attack.', category: 'attack' }, combatant);
  });

  it('shows a prompt until something is picked, then the cast panel beside the list', () => {
    open();
    expect(screen.getByText('Pick a spell')).toBeInTheDocument();
    expect(screen.queryByTestId('panel')).not.toBeInTheDocument();
    cleanup();
    open({ selected: { name: 'Faerie Fire', description: '', category: 'spell' } });
    expect(screen.getByTestId('panel')).toHaveTextContent('Panel for Faerie Fire');
    expect(screen.getByRole('button', { name: /Faerie Fire/ })).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByRole('button', { name: 'Back to the list' })).toBeInTheDocument();
  });

  it('closes on Escape and renders nothing when closed', () => {
    const { onClose } = open();
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(onClose).toHaveBeenCalled();
    cleanup();
    open({ isOpen: false });
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });
});
