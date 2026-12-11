import React from 'react';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ConfirmButton } from '../components/ConfirmButton';
import { DeathSaveBanner } from '../components/CombatantRow';

afterEach(() => { cleanup(); vi.useRealTimers(); });

describe('ConfirmButton', () => {
  it('acts only on the second tap and shows the confirm label in between', () => {
    const onConfirm = vi.fn();
    render(<ConfirmButton onConfirm={onConfirm} confirmLabel="Reveal 3 to players?">Reveal</ConfirmButton>);
    const button = screen.getByRole('button', { name: 'Reveal' });
    fireEvent.click(button);
    expect(onConfirm).not.toHaveBeenCalled();
    expect(button).toHaveTextContent('Reveal 3 to players?');
    fireEvent.click(button);
    expect(onConfirm).toHaveBeenCalledTimes(1);
    expect(button).toHaveTextContent('Reveal');
  });

  it('disarms on its own after the timeout', () => {
    vi.useFakeTimers();
    const onConfirm = vi.fn();
    render(<ConfirmButton onConfirm={onConfirm} confirmLabel="Sure?" timeoutMs={1000}>Go</ConfirmButton>);
    const button = screen.getByRole('button');
    fireEvent.click(button);
    act(() => { vi.advanceTimersByTime(1100); });
    expect(button).toHaveTextContent('Go');
    fireEvent.click(button);
    expect(onConfirm).not.toHaveBeenCalled();
  });

  it('acts at once when skipConfirm is set', () => {
    const onConfirm = vi.fn();
    render(<ConfirmButton onConfirm={onConfirm} confirmLabel="Sure?" skipConfirm>Hide</ConfirmButton>);
    fireEvent.click(screen.getByRole('button'));
    expect(onConfirm).toHaveBeenCalledTimes(1);
  });
});

describe('DeathSaveBanner', () => {
  const handlers = () => ({ onPass: vi.fn(), onFail: vi.fn(), onNat20: vi.fn(), onNat1: vi.fn() });

  it('records a non-lethal failure in one tap', () => {
    const h = handlers();
    render(<DeathSaveBanner failures={1} {...h} />);
    fireEvent.click(screen.getByRole('button', { name: 'Fail' }));
    expect(h.onFail).toHaveBeenCalledTimes(1);
  });

  it('asks before the failure that kills the character', () => {
    const h = handlers();
    render(<DeathSaveBanner failures={2} {...h} />);
    expect(screen.getByText(/next failure is death/i)).toBeInTheDocument();
    const fail = screen.getByRole('button', { name: 'Fail' });
    fireEvent.click(fail);
    expect(h.onFail).not.toHaveBeenCalled();
    expect(fail).toHaveTextContent('Confirm death');
    fireEvent.click(fail);
    expect(h.onFail).toHaveBeenCalledTimes(1);
  });

  it('asks before a natural 1 that would be the third failure', () => {
    const h = handlers();
    render(<DeathSaveBanner failures={1} {...h} />);
    const nat1 = screen.getByRole('button', { name: 'Nat 1' });
    fireEvent.click(nat1);
    expect(h.onNat1).not.toHaveBeenCalled();
    fireEvent.click(nat1);
    expect(h.onNat1).toHaveBeenCalledTimes(1);
  });
});
