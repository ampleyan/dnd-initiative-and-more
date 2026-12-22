import { useState } from 'react';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { EncounterCreator } from '../components/EncounterCreator';
import type { MonsterTemplate } from '../types';

vi.mock('../api/client', () => ({
  api: { hue: { getConfig: vi.fn().mockResolvedValue({ scenes: [] }) } },
}));

afterEach(() => vi.unstubAllGlobals());

it('uses library edits for new additions and applies roster edits to only the selected copy', async () => {
  vi.stubGlobal('IntersectionObserver', class {
    observe() {}
    disconnect() {}
  });

  const wolf: MonsterTemplate = {
    id: 'wolf',
    name: 'Wolf',
    type: 'Beast',
    cr: '1/4',
    description: '',
    image: '',
    hp: 11,
    ac: 13,
    speed: '40 ft.',
    stats: { str: 12, dex: 15, con: 12, int: 3, wis: 12, cha: 6 },
    actions: [{ name: 'Bite', description: 'Melee attack' }],
  };
  const saveEncounter = vi.fn();
  const updateLibrary = vi.fn();

  function Builder() {
    const [monster, setMonster] = useState(wolf);
    return (
      <EncounterCreator
        isOpen
        onClose={vi.fn()}
        monsters={[monster]}
        onUpdateMonster={updated => { updateLibrary(updated); setMonster(updated); }}
        spellLibrary={[]}
        players={[]}
        onLaunch={vi.fn()}
        onSave={saveEncounter}
      />
    );
  }

  render(<Builder />);

  fireEvent.click(screen.getByRole('button', { name: 'Edit Wolf in library' }));
  const libraryEditor = within(await screen.findByRole('dialog', { name: 'Edit library monster: Wolf' }));
  fireEvent.change(libraryEditor.getByLabelText('HP'), { target: { value: '18' } });
  fireEvent.click(libraryEditor.getByRole('button', { name: 'Save to library' }));

  const addWolf = screen.getByRole('button', { name: 'Add Wolf to encounter' });
  fireEvent.click(addWolf);
  fireEvent.click(addWolf);

  fireEvent.click(screen.getAllByRole('button', { name: 'Edit Wolf in encounter' })[0]);
  const rosterEditor = within(await screen.findByRole('dialog', { name: 'Edit encounter monster: Wolf' }));
  expect(rosterEditor.getByLabelText('HP')).toHaveValue(18);
  fireEvent.change(rosterEditor.getByLabelText('Name'), { target: { value: 'Dire Wolf' } });
  fireEvent.change(rosterEditor.getByLabelText('HP'), { target: { value: '27' } });
  fireEvent.change(rosterEditor.getByDisplayValue('Bite'), { target: { value: 'Vicious Bite' } });
  fireEvent.click(rosterEditor.getByRole('button', { name: 'Apply to this monster' }));
  fireEvent.click(screen.getByRole('button', { name: 'Save encounter' }));

  expect(updateLibrary).toHaveBeenCalledTimes(1);
  expect(updateLibrary).toHaveBeenCalledWith(expect.objectContaining({ name: 'Wolf', hp: 18 }));
  expect(saveEncounter.mock.calls[0][0]).toMatchObject([
    { name: 'Dire Wolf', hp: { current: 27, max: 27 }, actions: [{ name: 'Vicious Bite' }] },
    { name: 'Wolf', hp: { current: 18, max: 18 }, actions: [{ name: 'Bite' }] },
  ]);
});
