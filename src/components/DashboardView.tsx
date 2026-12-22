import React, { useEffect, useState } from 'react';
import { ChevronDown, ChevronRight, Play, Plus, ScrollText, Swords } from 'lucide-react';
import type { Campaign, Combatant, Encounter, Player, Session } from '../types';

interface DashboardViewProps {
  isEncounterActive: boolean;
  currentEncounterId: string | null;
  encounterName: string;
  currentRound: number;
  combatants: Combatant[];
  savedEncounters: Encounter[];
  players: Player[];
  campaigns?: Campaign[];
  activeCampaignId?: string | null;
  sessions?: Session[];
  activeSoundCount?: number;
  hasAmbientMusic?: boolean;
  isMusicPaused?: boolean;
  setActiveTab: (tab: 'campaigns' | 'encounters' | 'import' | 'players') => void;
  onNewEncounter: (campaignId?: string) => void;
  onChangeCampaign?: (id: string) => void;
  onSelectCampaign?: (id: string) => void;
  onLoadSessions?: (id: string) => Promise<boolean | void>;
  onResumeEncounter?: (id: string) => void;
  handleLoadEncounter: (encounter: Encounter) => void;
  onOpenSessionBoard?: () => void;
  onUpdateSession?: (id: string, updates: Partial<Pick<Session, 'name' | 'date' | 'notes'>>) => Promise<void>;
}

const secondaryButton = 'inline-flex min-h-11 items-center gap-2 rounded-lg border border-outline-variant px-3 text-sm font-semibold text-on-surface hover:bg-surface-container-high';
const primaryButton = 'inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-lg bg-primary px-4 py-2 text-sm font-bold text-on-primary hover:bg-primary/85 sm:w-auto';
const dateLabel = (date: string) => new Date(date).toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' });

export function DashboardView({
  isEncounterActive, currentEncounterId, encounterName, currentRound, combatants,
  savedEncounters, players, campaigns = [], activeCampaignId, sessions = [],
  activeSoundCount = 0, hasAmbientMusic = false, isMusicPaused = false, setActiveTab,
  onNewEncounter, onChangeCampaign, onSelectCampaign, onLoadSessions, onResumeEncounter,
  handleLoadEncounter, onOpenSessionBoard, onUpdateSession,
}: DashboardViewProps) {
  const [loadedCampaignId, setLoadedCampaignId] = useState<string>();
  const [sessionDraft, setSessionDraft] = useState<{ id: string; name: string } | null>(null);
  const [savingSession, setSavingSession] = useState(false);
  const [sessionError, setSessionError] = useState('');
  const activeEncounter = savedEncounters.find(encounter => encounter.id === currentEncounterId);
  const campaign = campaigns.find(item => item.id === activeCampaignId)
    ?? campaigns.find(item => item.id === activeEncounter?.campaignId)
    ?? campaigns[0];
  const campaignId = campaign?.id;

  useEffect(() => {
    if (!campaignId || !onLoadSessions) return;
    let current = true;
    setLoadedCampaignId(undefined);
    void onLoadSessions(campaignId).finally(() => {
      if (current) setLoadedCampaignId(campaignId);
    });
    return () => { current = false; };
  }, [campaignId, onLoadSessions]);
  const loadingSessions = !!campaignId && !!onLoadSessions && loadedCampaignId !== campaignId;

  const campaignSessions = sessions.filter(session => session.campaignId === campaignId && Number.isFinite(Date.parse(session.date)));
  const today = new Date().setHours(0, 0, 0, 0);
  const orderedSessions = [...campaignSessions].sort((a, b) => Date.parse(a.date) - Date.parse(b.date));
  const nextSession = orderedSessions.find(session => Date.parse(session.date) >= today);
  const lastSession = orderedSessions.filter(session => Date.parse(session.date) < today).at(-1);
  const sessionIds = new Set(sessions.filter(session => session.campaignId === campaignId).map(session => session.id));
  const campaignEncounters = savedEncounters.filter(encounter => campaignId
    ? encounter.campaignId === campaignId || (!encounter.campaignId && !!encounter.sessionId && sessionIds.has(encounter.sessionId))
    : !encounter.campaignId);
  const sortedEncounters = [...campaignEncounters].sort((a, b) => Date.parse(b.lastModified) - Date.parse(a.lastModified));
  const readyEncounters = sortedEncounters.filter(encounter =>
    encounter.id !== (isEncounterActive ? currentEncounterId : null) &&
    !encounter.isEncounterActive && !encounter.completedAt && !encounter.showSummary);
  const scheduled = nextSession ? readyEncounters.filter(encounter => encounter.sessionId === nextSession.id) : [];
  const prepared = readyEncounters.filter(encounter => !encounter.sessionId);
  const agenda = loadingSessions ? [] : scheduled.length ? scheduled : prepared;
  const nextEncounter = agenda[0];
  const shownEncounters = agenda.slice(0, 3);
  const moreEncounters = (loadingSessions ? [] : sortedEncounters).filter(encounter =>
    !shownEncounters.includes(encounter) && encounter.id !== (isEncounterActive ? currentEncounterId : null));
  const party = campaignId ? players.filter(player => player.campaignId === campaignId) : players;
  const prepNote = nextSession?.notes || nextEncounter?.notes?.general || lastSession?.notes;
  const atmosphere = hasAmbientMusic && !isMusicPaused ? 'Ambient music playing'
    : activeSoundCount > 0 ? `${activeSoundCount} sound${activeSoundCount === 1 ? '' : 's'} playing` : 'Music idle';

  const saveSessionName = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!sessionDraft?.name.trim() || !onUpdateSession || savingSession) return;
    setSavingSession(true);
    setSessionError('');
    try {
      await onUpdateSession(sessionDraft.id, { name: sessionDraft.name.trim() });
      setSessionDraft(null);
    } catch {
      setSessionError('Could not rename the session. Try again.');
    } finally {
      setSavingSession(false);
    }
  };

  const encounterList = (encounters: Encounter[]) => (
    <ul className="divide-y divide-outline-variant/70">
      {encounters.map(encounter => {
        const status = encounter.isEncounterActive ? 'Active' : encounter.completedAt || encounter.showSummary
          ? 'Completed' : encounter.sessionId ? 'Scheduled' : 'Draft';
        return (
          <li key={encounter.id}>
            <button type="button" onClick={() => handleLoadEncounter(encounter)}
              className="flex min-h-14 w-full items-center gap-3 rounded-lg px-2 py-3 text-left hover:bg-surface-container-high sm:px-3">
              <Swords className="size-4 shrink-0 text-on-surface-variant" aria-hidden="true" />
              <span className="min-w-0 flex-1 text-sm font-semibold text-on-surface [overflow-wrap:anywhere]">{encounter.name}</span>
              <span className="shrink-0 text-sm text-on-surface-variant">{status}</span>
              <ChevronRight className="size-4 shrink-0 text-on-surface-variant" aria-hidden="true" />
            </button>
          </li>
        );
      })}
    </ul>
  );

  return (
    <div className="mx-auto max-w-5xl space-y-5 text-on-surface md:space-y-7">
      <header className="flex flex-wrap items-center justify-between gap-3 border-b border-outline-variant pb-3">
        <h1 className="font-headline text-xl font-bold">Dashboard</h1>
        <div className="flex min-w-0 flex-wrap items-center gap-2">
        {campaign && onChangeCampaign ? (
          <label className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1 text-sm text-on-surface-variant">
            Campaign
            <select value={campaign.id} onChange={event => {
              setSessionDraft(null);
              setSessionError('');
              onChangeCampaign(event.target.value);
            }} className="min-h-11 min-w-0 max-w-full rounded-lg border border-outline-variant bg-surface-container px-3 text-sm text-on-surface">
              {campaigns.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}
            </select>
          </label>
        ) : campaign ? <p className="text-sm text-on-surface-variant">{campaign.name}</p>
          : <button type="button" onClick={() => setActiveTab('campaigns')} className={secondaryButton}>Campaigns</button>}
        {campaign && onSelectCampaign && (
          <button type="button" onClick={() => onSelectCampaign(campaign.id)} className={secondaryButton}>Open campaign</button>
        )}
        </div>
      </header>

      <section aria-label={isEncounterActive ? 'Current combat' : 'Session preparation'}
        className="space-y-3 rounded-xl border border-outline-variant bg-surface-container-low p-4 sm:p-5">
        <div className="flex flex-col items-start gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="min-w-0 space-y-1">
            <h2 className="font-headline text-2xl font-bold leading-tight [overflow-wrap:anywhere]">
              {isEncounterActive ? encounterName : nextSession?.name ?? (campaign ? 'Prepare the next session' : 'Prepare an encounter')}
            </h2>
            {isEncounterActive ? (
              <p className="text-sm text-on-surface-variant">Round {currentRound} · {combatants.filter(combatant => combatant.hp.current > 0).length} standing</p>
            ) : loadingSessions ? <p role="status" className="text-sm text-on-surface-variant">Loading session…</p>
              : nextSession && <p className="text-sm text-on-surface-variant">{dateLabel(nextSession.date)}</p>}
          </div>
          {isEncounterActive ? (
            <button type="button" className={primaryButton} onClick={() => {
              if (currentEncounterId && onResumeEncounter) onResumeEncounter(currentEncounterId);
              else setActiveTab('encounters');
            }}><Play className="size-4 shrink-0" aria-hidden="true" />Resume combat</button>
          ) : loadingSessions ? null : nextEncounter ? (
            <button type="button" className={primaryButton} onClick={() => handleLoadEncounter(nextEncounter)}>
              <Swords className="size-4 shrink-0" aria-hidden="true" />
              <span className="min-w-0 text-left [overflow-wrap:anywhere]">Open {nextEncounter.name}</span>
            </button>
          ) : nextSession && campaign && onSelectCampaign ? (
            <button type="button" className={primaryButton} onClick={() => onSelectCampaign(campaign.id)}>Open campaign board</button>
          ) : (
            <button type="button" data-onboarding="new-encounter" className={primaryButton} onClick={() => onNewEncounter(campaignId)}>
              <Plus className="size-4" aria-hidden="true" />New encounter
            </button>
          )}
        </div>
      </section>

      <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1.8fr)_minmax(0,1fr)] lg:gap-8">
        <section aria-labelledby="dashboard-agenda" className="min-w-0 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 id="dashboard-agenda" className="font-headline text-xl font-bold">
              {isEncounterActive ? 'Coming up' : scheduled.length || nextSession ? 'Session encounters' : 'Prepared encounters'}
            </h2>
            {!isEncounterActive && !loadingSessions && (nextEncounter || (nextSession && campaign && onSelectCampaign)) && (
              <button type="button" data-onboarding="new-encounter" className={secondaryButton} onClick={() => onNewEncounter(campaignId)}>
                <Plus className="size-4" aria-hidden="true" />New encounter
              </button>
            )}
          </div>
          {!loadingSessions && nextSession && scheduled.length === 0 && (
            <p className="text-sm text-on-surface-variant">
              No encounters are assigned to {nextSession.name}.{prepared.length > 0 && ' Available drafts are shown below.'}
            </p>
          )}
          {shownEncounters.length > 0 ? encounterList(shownEncounters) : !loadingSessions && !nextSession && (
            <p className="rounded-lg border border-dashed border-outline-variant px-4 py-5 text-sm text-on-surface-variant">No encounters prepared yet.</p>
          )}
          {moreEncounters.length > 0 && (
            <details className="group rounded-lg border border-outline-variant">
              <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-2 px-3 text-sm font-semibold [&::-webkit-details-marker]:hidden">
                Other encounters ({moreEncounters.length})
                <ChevronDown className="size-4 shrink-0 group-open:rotate-180" aria-hidden="true" />
              </summary>
              <div className="border-t border-outline-variant px-2">{encounterList(moreEncounters)}</div>
            </details>
          )}
        </section>

        <div className="min-w-0 space-y-4">
          {prepNote && (
            <details className="group rounded-lg border border-outline-variant bg-surface-container-low">
              <summary className="cursor-pointer list-none p-4 [&::-webkit-details-marker]:hidden">
                <span className="flex items-center gap-2 text-sm font-semibold">
                  <ScrollText className="size-4" aria-hidden="true" />Prep note
                  <ChevronDown className="ml-auto size-4 group-open:rotate-180" aria-hidden="true" />
                </span>
                <span className="mt-2 line-clamp-2 text-sm leading-relaxed text-on-surface-variant group-open:hidden [overflow-wrap:anywhere]">{prepNote}</span>
              </summary>
              <p className="whitespace-pre-wrap px-4 pb-4 text-sm leading-relaxed text-on-surface-variant [overflow-wrap:anywhere]">{prepNote}</p>
            </details>
          )}
          {!isEncounterActive && party.length === 0 && (
            <button type="button" onClick={() => setActiveTab('import')} className={secondaryButton}>Import players</button>
          )}
          <details className="group rounded-lg border border-outline-variant bg-surface-container-low">
            <summary className="flex min-h-12 cursor-pointer list-none items-center justify-between gap-2 px-4 text-sm font-semibold [&::-webkit-details-marker]:hidden">
              Session details<ChevronDown className="size-4 group-open:rotate-180" aria-hidden="true" />
            </summary>
            <div className="space-y-4 border-t border-outline-variant p-4 text-sm">
              <dl className="space-y-3 text-on-surface-variant">
                <div><dt className="font-semibold text-on-surface">Party · {party.length}</dt>
                  {party.length > 0 && <dd>{party.map(player => player.name).join(', ')}</dd>}</div>
                <div><dt className="font-semibold text-on-surface">Atmosphere</dt><dd>{atmosphere}</dd></div>
                {lastSession && <div><dt className="font-semibold text-on-surface">Last session</dt><dd>{lastSession.name} · {dateLabel(lastSession.date)}</dd></div>}
              </dl>
              <div className="flex flex-wrap gap-2">
                {onOpenSessionBoard && <button type="button" className={secondaryButton} onClick={onOpenSessionBoard}>Session board</button>}
                {campaign && onSelectCampaign && <button type="button" className={secondaryButton} onClick={() => onSelectCampaign(campaign.id)}>Campaign board</button>}
                {nextSession && onUpdateSession && sessionDraft?.id !== nextSession.id && (
                  <button type="button" className={secondaryButton} onClick={() => {
                    setSessionDraft({ id: nextSession.id, name: nextSession.name });
                    setSessionError('');
                  }}>Rename session</button>
                )}
              </div>
              {nextSession && sessionDraft && sessionDraft.id === nextSession.id && (
                <form onSubmit={saveSessionName} className="space-y-2">
                  <label className="block font-semibold">Session name
                    <input value={sessionDraft.name} onChange={event => setSessionDraft({ ...sessionDraft, name: event.target.value })}
                      className="mt-1 min-h-11 w-full rounded-lg border border-outline-variant bg-surface-container px-3" />
                  </label>
                  {sessionError && <p role="alert" className="text-error">{sessionError}</p>}
                  <div className="flex flex-wrap gap-2">
                    <button className={secondaryButton} disabled={savingSession || !sessionDraft.name.trim()}>Save name</button>
                    <button type="button" className={secondaryButton} disabled={savingSession} onClick={() => setSessionDraft(null)}>Cancel</button>
                  </div>
                </form>
              )}
            </div>
          </details>
        </div>
      </div>
    </div>
  );
}
