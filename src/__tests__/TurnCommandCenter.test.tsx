import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { TurnCommandCenter } from '../components/TurnCommandCenter';
import type { Combatant, TurnLedgerItem } from '../types';

const combatant = (id: string, name: string, hp: number, maxHp: number): Combatant => ({
  id,
  name,
  type: 'monster',
  initiative: 14,
  hp: { current: hp, max: maxHp },
  ac: 15,
  speed: '30 ft.',
  subtitle: 'Medium humanoid',
  avatar: '',
  conditions: [],
  tags: [],
  stats: { str: 10, dex: 10, con: 10, int: 10, wis: 10, cha: 10 },
});

describe('TurnCommandCenter', () => {
  it('shows the derived turn state and opens the HP pad', () => {
    const onOpenHpPad = vi.fn();
    const active = { ...combatant('active', 'Aura Rose', 12, 20), tempHp: 5, conditions: ['blinded'] };
    const next = combatant('next', 'Artemis', 18, 18);

    render(
      <TurnCommandCenter
        currentRound={3}
        activeCombatant={active}
        nextCombatant={next}
        onOpenHpPad={onOpenHpPad}
      />,
    );

    expect(screen.getByText(/Round 3/)).toBeInTheDocument();
    expect(screen.getByText('Aura Rose')).toBeInTheDocument();
    expect(screen.getByText('/ 20 HP')).toBeInTheDocument();
    expect(screen.getByText('+5 temp HP')).toBeInTheDocument();
    expect(screen.getByText('Blinded')).toBeInTheDocument();
    expect(screen.getByText('Artemis')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Damage' }));
    fireEvent.click(screen.getByRole('button', { name: 'Heal' }));

    expect(onOpenHpPad).toHaveBeenNthCalledWith(1, 'damage');
    expect(onOpenHpPad).toHaveBeenNthCalledWith(2, 'heal');
  });

  it('opens the spell list in one tap, only for combatants that have spells', () => {
    const onOpenSpells = vi.fn();
    const caster = { ...combatant('c', 'Happy', 20, 20), spells: [{ name: 'Vicious Mockery', category: 'spell' as const, description: '' }] };
    const { rerender } = render(<TurnCommandCenter currentRound={1} activeCombatant={caster} onOpenHpPad={vi.fn()} onOpenSpells={onOpenSpells} />);
    fireEvent.click(screen.getByRole('button', { name: 'Spells' }));
    expect(onOpenSpells).toHaveBeenCalledTimes(1);

    rerender(<TurnCommandCenter currentRound={1} activeCombatant={combatant('m', 'Goblin', 7, 7)} onOpenHpPad={vi.fn()} onOpenSpells={onOpenSpells} />);
    expect(screen.queryByRole('button', { name: 'Spells' })).not.toBeInTheDocument();
  });

  it('uses display names and cleans 5etools markup in action labels', () => {
    const active = { ...combatant('active', 'Envy', 12, 20), actions: [{ name: 'Petrifying Breath {@recharge 5}', description: '' }] };
    const next = combatant('next', 'Envy', 18, 18);
    render(
      <TurnCommandCenter
        currentRound={1}
        activeCombatant={active}
        nextCombatant={next}
        displayNames={new Map([['active', 'Envy #1'], ['next', 'Envy #2']])}
      />,
    );
    expect(screen.getByText('Envy #1')).toBeInTheDocument();
    expect(screen.getByText('Envy #2')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Petrifying Breath (Recharge 5–6)' })).toBeInTheDocument();
  });

  it('shows death-save controls when the active player is dying', () => {
    const onUpdateCombatant = vi.fn();
    const dying: Combatant = { ...combatant('pc', 'Happy', 0, 33), type: 'player', deathSaves: { successes: 1, failures: 2, stable: false } };
    render(<TurnCommandCenter currentRound={2} activeCombatant={dying} onUpdateCombatant={onUpdateCombatant} />);
    expect(screen.getByText(/Happy is dying/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Pass' }));
    expect(onUpdateCombatant).toHaveBeenCalledWith(expect.objectContaining({ deathSaves: { successes: 2, failures: 2, stable: false } }));
  });

  it('launches an active combatant action through the supplied action flow', () => {
    const onUseAction = vi.fn();
    const active = { ...combatant('active', 'Aura Rose', 12, 20), actions: [{ name: 'Bite', description: 'Attack' }] };
    render(<TurnCommandCenter currentRound={1} activeCombatant={active} onUseAction={onUseAction} />);
    fireEvent.click(screen.getByRole('button', { name: 'Bite' }));
    expect(onUseAction).toHaveBeenCalledWith(active, active.actions[0]);
  });
});

describe('TurnCommandCenter — ledger items', () => {
  const item = (id: string, label: string, severity: TurnLedgerItem['severity'] = 'attention'): TurnLedgerItem => ({
    id, phase: 'current', severity, label, combatantId: 'active',
  });

  it('shows ledger items passed as props', () => {
    const active = combatant('active', 'Dragon', 200, 200);
    render(
      <TurnCommandCenter
        currentRound={1}
        activeCombatant={active}
        onPreviousTurn={vi.fn()}
        onNextTurn={vi.fn()}
        ledgerItems={[item('conc', 'Maintain concentration: Fly'), item('react', 'Reaction used', 'info')]}
      />,
    );
    expect(screen.getByText('Maintain concentration: Fly')).toBeInTheDocument();
    expect(screen.getByText('Reaction used')).toBeInTheDocument();
  });

  it('dismissing a ledger item removes it from the display', () => {
    const active = combatant('active', 'Dragon', 200, 200);
    render(
      <TurnCommandCenter
        currentRound={1}
        activeCombatant={active}
        onPreviousTurn={vi.fn()}
        onNextTurn={vi.fn()}
        ledgerItems={[item('conc', 'Maintain concentration: Fly')]}
      />,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Dismiss Maintain concentration: Fly' }));
    expect(screen.queryByText('Maintain concentration: Fly')).not.toBeInTheDocument();
  });

  it('resets acknowledged items when the active combatant changes', () => {
    const dragona = combatant('dragon', 'Dragon', 200, 200);
    const hero = combatant('hero', 'Hero', 20, 20);
    const { rerender } = render(
      <TurnCommandCenter
        currentRound={1}
        activeCombatant={dragona}
        onPreviousTurn={vi.fn()}
        onNextTurn={vi.fn()}
        ledgerItems={[item('conc', 'Maintain concentration: Fly')]}
      />,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Dismiss Maintain concentration: Fly' }));
    expect(screen.queryByText('Maintain concentration: Fly')).not.toBeInTheDocument();

    rerender(
      <TurnCommandCenter
        currentRound={1}
        activeCombatant={hero}
        onPreviousTurn={vi.fn()}
        onNextTurn={vi.fn()}
        ledgerItems={[item('conc', 'Maintain concentration: Fly')]}
      />,
    );
    expect(screen.queryByText('Maintain concentration: Fly')).toBeInTheDocument();
  });
});
