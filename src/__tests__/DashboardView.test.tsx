import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { DashboardView } from '../components/DashboardView';
import type { Campaign, Encounter, Player, Session } from '../types';

const encounter: Encounter = {
  id: 'encounter-1',
  name: 'Goblin Ambush',
  lastModified: '2026-09-12T18:00:00.000Z',
  combatants: [],
};

const campaign: Campaign = {
  id: 'campaign-1',
  name: 'The Amber Road',
  description: 'A journey through dangerous trade routes.',
  createdAt: '2026-09-01T18:00:00.000Z',
};

const player: Player = {
  id: 'player-1',
  name: 'Mira',
  level: 3,
  class: 'Ranger',
  hp_max: 24,
  hp_current: 24,
  ac: 15,
  speed: '30 ft.',
  subtitle: 'Wood elf',
  avatar: '',
  stats: { str: 10, dex: 16, con: 12, int: 10, wis: 14, cha: 8 },
};

const session: Session = {
  id: 'session-1',
  campaignId: campaign.id,
  name: 'The Old Mill',
  date: '2099-09-20T18:00:00.000Z',
  notes: '',
  createdAt: '2026-09-01T18:00:00.000Z',
};

const renderDashboard = (overrides: Partial<React.ComponentProps<typeof DashboardView>> = {}) => {
  const props: React.ComponentProps<typeof DashboardView> = {
    isEncounterActive: false,
    currentEncounterId: null,
    encounterName: '',
    currentRound: 0,
    combatants: [],
    savedEncounters: [],
    players: [],
    setActiveTab: vi.fn(),
    onNewEncounter: vi.fn(),
    handleLoadEncounter: vi.fn(),
    ...overrides,
  };

  return { ...props, view: render(<DashboardView {...props} />) };
};

describe('DashboardView', () => {
  it('shows the active encounter and routes its primary action to encounters', () => {
    const onResumeEncounter = vi.fn();
    renderDashboard({
      onResumeEncounter,
      isEncounterActive: true,
      currentEncounterId: encounter.id,
      encounterName: encounter.name,
      currentRound: 4,
      savedEncounters: [encounter],
    });

    expect(screen.getByRole('heading', { name: 'Goblin Ambush' })).toBeInTheDocument();
    expect(screen.getByText(/^Round 4/)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Resume combat' }));

    expect(onResumeEncounter).toHaveBeenCalledWith(encounter.id);
  });

  it('offers to open a saved encounter when combat is inactive', () => {
    const { handleLoadEncounter } = renderDashboard({ savedEncounters: [encounter] });

    fireEvent.click(screen.getByRole('button', { name: /^Open Goblin Ambush$/i }));

    expect(handleLoadEncounter).toHaveBeenCalledWith(encounter);
  });

  it('offers the upcoming session as the next contextual action when no encounter is active', () => {
    renderDashboard({ campaigns: [campaign], sessions: [session] });

    expect(screen.getByRole('heading', { name: session.name })).toBeInTheDocument();
  });

  it('shows guided setup actions when no campaign, players, or encounters exist', () => {
    const { setActiveTab, onNewEncounter } = renderDashboard();

    fireEvent.click(screen.getByRole('button', { name: 'Import players' }));
    fireEvent.click(screen.getByRole('button', { name: 'New encounter' }));

    expect(setActiveTab).toHaveBeenCalledWith('import');
    expect(onNewEncounter).toHaveBeenCalledWith(undefined);
  });

  it('prioritizes the selected session and excludes newer encounters from another campaign', () => {
    const scheduled = { ...encounter, campaignId: campaign.id, sessionId: session.id };
    const unrelated = { ...encounter, id: 'foreign', name: 'Foreign fight', campaignId: 'other', lastModified: '2099-01-01' };
    const draft = { ...encounter, id: 'draft', name: 'Unscheduled draft', campaignId: campaign.id, lastModified: '2098-01-01' };
    const { handleLoadEncounter } = renderDashboard({
      campaigns: [campaign], sessions: [session], players: [{ ...player, campaignId: campaign.id }],
      savedEncounters: [unrelated, draft, scheduled],
    });
    fireEvent.click(screen.getByRole('button', { name: 'Open Goblin Ambush' }));
    expect(handleLoadEncounter).toHaveBeenCalledWith(scheduled);
    expect(screen.queryByText('Foreign fight')).toBeNull();
    expect(screen.getByText('Other encounters (1)')).toBeInTheDocument();
    fireEvent.click(screen.getByText('Session details'));
    expect(screen.getByText(player.name)).toBeVisible();
  });

  it('keeps a fight scheduled for a different session out of the primary action', () => {
    const otherSessionFight = { ...encounter, campaignId: campaign.id, sessionId: 'later' };
    const onSelectCampaign = vi.fn();
    renderDashboard({
      campaigns: [campaign], sessions: [session], savedEncounters: [otherSessionFight], onSelectCampaign,
    });
    expect(screen.queryByRole('button', { name: 'Open Goblin Ambush' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Open campaign board' }));
    expect(onSelectCampaign).toHaveBeenCalledWith(campaign.id);
  });
});
