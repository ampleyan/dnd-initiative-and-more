import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { expect, it, vi } from 'vitest';
import { SoundImportDialog } from '../components/soundboard/SoundImportDialog';

it('imports several named files, retaining only failed files for retry', async () => {
  const user = userEvent.setup();
  const onAdd = vi.fn<(data: FormData) => Promise<void>>()
    .mockResolvedValueOnce(undefined)
    .mockRejectedValueOnce(new Error('Upload interrupted'))
    .mockResolvedValueOnce(undefined);
  render(<SoundImportDialog onClose={vi.fn()} onBrowseLibrary={vi.fn()} onAdd={onAdd} spells={[]} />);
  await user.upload(screen.getByLabelText('Choose audio files'), [
    new File(['first'], 'old-road.mp3', { type: 'audio/mpeg' }),
    new File(['second'], 'rain.wav', { type: 'audio/wav' }),
  ]);
  expect(screen.getByRole('textbox', { name: 'Name for old-road.mp3' })).toHaveValue('old road');
  await user.click(screen.getByRole('button', { name: 'Import 2 files' }));
  expect(await screen.findByText('1 imported · 1 failed')).toBeInTheDocument();
  expect(screen.queryByRole('textbox', { name: 'Name for old-road.mp3' })).toBeNull();
  expect(screen.getByText('Upload interrupted')).toBeInTheDocument();
  await user.click(screen.getByRole('button', { name: 'Import 1 file' }));
  expect(await screen.findByText('1 imported · 0 failed')).toBeInTheDocument();
  expect(onAdd.mock.calls.map(([data]) => data.get('name'))).toEqual(['old road', 'rain', 'rain']);
  expect(onAdd.mock.calls[2][0].get('id')).toBe(onAdd.mock.calls[1][0].get('id'));
});
