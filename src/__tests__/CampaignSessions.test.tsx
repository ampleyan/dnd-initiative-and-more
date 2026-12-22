import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
import { CampaignSessions } from '../components/CampaignSessions';

it('keeps the session draft after a failed save and submits it again on retry', async () => {
  const onCreate = vi.fn()
    .mockRejectedValueOnce(new Error('Unavailable'))
    .mockResolvedValueOnce(undefined);

  render(
    <CampaignSessions sessions={[]} encounters={[]} loading={false} loadFailed={false}
      onCreate={onCreate} onRetry={vi.fn()} onUpdate={vi.fn()} onDelete={vi.fn()}
      onAssign={vi.fn()} onOpenEncounter={vi.fn()} onEditEncounter={vi.fn()} />,
  );

  fireEvent.click(screen.getByRole('button', { name: 'New session' }));
  const dialog = within(screen.getByRole('dialog', { name: 'New session' }));
  fireEvent.change(dialog.getByLabelText('Session name'), { target: { value: 'The Old Mill' } });
  fireEvent.change(dialog.getByLabelText('Session notes'), { target: { value: 'Ask about the windmill.' } });
  fireEvent.click(dialog.getByRole('button', { name: 'Create session' }));

  expect(await dialog.findByRole('alert')).toHaveTextContent('Could not save this session.');
  expect(dialog.getByLabelText('Session name')).toHaveValue('The Old Mill');
  expect(dialog.getByLabelText('Session notes')).toHaveValue('Ask about the windmill.');

  fireEvent.click(dialog.getByRole('button', { name: 'Create session' }));

  expect(onCreate).toHaveBeenNthCalledWith(2, 'The Old Mill', '', 'Ask about the windmill.');
  await waitFor(() => expect(screen.queryByRole('dialog', { name: 'New session' })).not.toBeInTheDocument());
});
