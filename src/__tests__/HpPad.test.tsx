import { fireEvent, render, screen } from '@testing-library/react';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import { HpPad } from '../components/HpPad';
import type { Combatant } from '../types';

const make = (id: string, name: string, overrides: Partial<Combatant> = {}): Combatant => ({
  id, name, type: 'monster', initiative: 10, hp: { current: 20, max: 20 }, ac: 13, speed: '30 ft.',
  subtitle: '', avatar: '', conditions: [], tags: [], stats: { str: 10, dex: 10, con: 10, int: 10, wis: 10, cha: 10 },
  ...overrides,
});

const goblin = make('g', 'Goblin', { hp: { current: 7, max: 7 } });
const mage = make('m', 'Mage', { concentratingOn: 'Fly', resistances: ['fire'] });

function renderPad(props: Partial<React.ComponentProps<typeof HpPad>> = {}) {
  const onUpdate = vi.fn();
  const onConcentrationCheck = vi.fn();
  const onClose = vi.fn();
  render(
    <HpPad
      isOpen
      onClose={onClose}
      combatants={[goblin, mage]}
      initialTargetIds={[]}
      onUpdate={onUpdate}
      onConcentrationCheck={onConcentrationCheck}
      {...props}
    />,
  );
  return { onUpdate, onConcentrationCheck, onClose };
}

const press = (...keys: string[]) => keys.forEach(k => fireEvent.click(screen.getByRole('button', { name: k })));

beforeAll(() => {
  // jsdom has no modal dialog support; opening is enough for these tests.
  HTMLDialogElement.prototype.showModal ??= function (this: HTMLDialogElement) { this.setAttribute('open', ''); };
  HTMLDialogElement.prototype.close ??= function (this: HTMLDialogElement) { this.removeAttribute('open'); };
});

describe('HpPad', () => {
  it('asks for a target before applying', () => {
    renderPad();
    press('5');
    expect(screen.getByRole('button', { name: 'Pick a target' })).toBeDisabled();
  });

  it('damages the picked target, previews defeat, and skips concentration for non-concentrators', () => {
    const { onUpdate, onConcentrationCheck, onClose } = renderPad();
    fireEvent.click(screen.getByRole('button', { name: /Goblin/ }));
    press('9');
    expect(screen.getByText(/defeated/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Deal 9 to Goblin' }));
    expect(onUpdate).toHaveBeenCalledWith(expect.objectContaining({ id: 'g', hp: { current: 0, max: 7 } }), expect.objectContaining({ isDamage: true }));
    expect(onConcentrationCheck).not.toHaveBeenCalled();
    expect(onClose).toHaveBeenCalled();
  });

  it('applies resistance and raises a concentration check for a concentrating target', () => {
    const { onUpdate, onConcentrationCheck } = renderPad({ initialTargetIds: ['m'] });
    fireEvent.click(screen.getByRole('radio', { name: 'fire' }));
    press('1', '0');
    expect(screen.getByText(/resists fire/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Deal 10 fire to Mage' }));
    expect(onUpdate).toHaveBeenCalledWith(expect.objectContaining({ id: 'm', hp: { current: 15, max: 20 } }), expect.objectContaining({ damageType: 'fire' }));
    expect(onConcentrationCheck).toHaveBeenCalledWith('m', 10);
  });

  it('heals several targets at once', () => {
    const hurt = [make('a', 'Ana', { hp: { current: 5, max: 20 } }), make('b', 'Bo', { hp: { current: 1, max: 20 } })];
    const { onUpdate } = renderPad({ combatants: hurt, initialTargetIds: ['a', 'b'], initialMode: 'heal' });
    press('4');
    fireEvent.click(screen.getByRole('button', { name: 'Heal 2 targets for 4 HP' }));
    expect(onUpdate).toHaveBeenCalledTimes(2);
    expect(onUpdate).toHaveBeenCalledWith(expect.objectContaining({ id: 'b', hp: { current: 5, max: 20 } }), undefined);
  });

  it('keeps the healing recipient visible and lets the DM change it before applying', () => {
    const hurt = make('a', 'Ana', { type: 'player', hp: { current: 5, max: 20 } });
    const { onUpdate } = renderPad({ combatants: [goblin, hurt], initialTargetIds: ['g'], initialMode: 'heal' });
    expect(screen.getByText('Goblin')).toBeInTheDocument();
    press('4');
    expect(screen.getByRole('button', { name: 'Heal Goblin for 4 HP' })).toBeDisabled();
    expect(screen.getByText('Already at full HP')).toBeInTheDocument();
    press('Change target');
    fireEvent.click(screen.getByRole('button', { name: /Ana/ }));
    press('Heal Ana for 4 HP');
    expect(onUpdate).toHaveBeenCalledOnce();
    expect(onUpdate).toHaveBeenCalledWith(expect.objectContaining({ id: 'a', hp: { current: 9, max: 20 } }), undefined);
  });
});
