import React from 'react';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { RightSidebar } from '../components/RightSidebar';
import type { Combatant } from '../types';

const spell = { name: 'Faerie Fire', category: 'spell' as const, description: '' };

const base: Combatant = {
  id: 'c1',
  name: 'Aura Rose',
  type: 'player',
  initiative: 21,
  hp: { current: 31, max: 65 },
  ac: 15,
  speed: '30 ft.',
  subtitle: 'Barbarian 2 / Warlock 5',
  avatar: '',
  conditions: ['grappled'],
  tags: [],
  stats: { str: 15, dex: 13, con: 14, int: 12, wis: 11, cha: 17 },
  spells: [spell],
};

function renderPanel(combatant: Combatant) {
  const noop = vi.fn();
  return render(
    <RightSidebar
      selectedCombatant={combatant}
      setSelectedCombatantId={noop}
      isEncounterActive
      handleNextTurn={noop}
      setEditingCombatantId={noop}
      setIsEditModalOpen={noop}
      setIsStatusModalOpen={noop}
      setQuickActionCombatantId={noop}
      setIsQuickActionModalOpen={noop}
      currentEncounterId="enc-1"
      activeTab="encounters"
      onUseAction={noop}
      encounterNotes={{ general: '', rounds: [] }}
      onUpdateNotes={noop}
      sidebarView="details"
      onSetSidebarView={noop}
    />,
  );
}

const foldToggle = () => screen.getByRole('button', { name: /Stats, saves and quick edits/ });

beforeEach(() => localStorage.clear());
afterEach(cleanup);

describe('RightSidebar stats fold', () => {
  it('opens by default for a player and closed for a monster, with the spell tabs visible either way', () => {
    renderPanel(base);
    expect(foldToggle()).toHaveAttribute('aria-expanded', 'true');
    expect(screen.getByText('str')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /^Spells/ })).toBeInTheDocument();
    cleanup();

    renderPanel({ ...base, type: 'monster' });
    expect(foldToggle()).toHaveAttribute('aria-expanded', 'false');
    expect(screen.queryByText('str')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: /^Spells/ })).toBeInTheDocument();
  });

  it('keeps the HP, Conditions and Edit actions inside the fold, and the conditions in the summary', () => {
    renderPanel({ ...base, type: 'monster' });
    expect(screen.queryByRole('button', { name: /^Conditions$/ })).not.toBeInTheDocument();
    expect(screen.getByText('Grappled')).toBeInTheDocument();
    fireEvent.click(foldToggle());
    expect(screen.getByRole('button', { name: /^Conditions$/ })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /^Edit$/ })).toBeInTheDocument();
  });

  it('remembers the choice across reopening the panel', () => {
    renderPanel(base);
    fireEvent.click(foldToggle());
    expect(foldToggle()).toHaveAttribute('aria-expanded', 'false');
    cleanup();

    renderPanel(base);
    expect(foldToggle()).toHaveAttribute('aria-expanded', 'false');
    fireEvent.click(foldToggle());
    cleanup();

    renderPanel({ ...base, type: 'monster' });
    expect(foldToggle()).toHaveAttribute('aria-expanded', 'true');
  });
});
