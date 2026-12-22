import React, { useEffect, useState } from 'react';
import { Plus, Trash2, ChevronLeft, Swords, ExternalLink, Settings } from 'lucide-react';
import { Link, useSearchParams } from 'react-router-dom';
import { Campaign, Session, Encounter, Player, Sound } from '../types';
import { AvatarImg } from './AvatarImg';
import { EncounterVault } from './EncounterVault';
import { CampaignAssignment, type AssignCampaign } from './CampaignAssignment';
import { Modal } from './Modal';
import { SaveEncounterModal } from './SaveEncounterModal';
import { CampaignSessions } from './CampaignSessions';

const sections = [
  { id: 'sessions', label: 'Sessions' },
  { id: 'encounters', label: 'Encounters' },
  { id: 'characters', label: 'Characters' },
  { id: 'lore', label: 'Lore' },
] as const;

const secondaryAction = 'inline-flex min-h-11 items-center gap-2 rounded-lg border border-outline-variant/20 px-3 text-sm font-medium text-on-surface-variant hover:bg-surface-container-high hover:text-on-surface disabled:opacity-50';
const primaryAction = 'inline-flex min-h-11 items-center gap-2 rounded-lg bg-primary px-4 text-sm font-semibold text-on-primary hover:bg-primary/90 disabled:opacity-50';
const fieldClass = 'mt-1 block min-h-11 w-full rounded-lg border border-outline-variant/20 bg-surface-container-high px-3 text-sm text-on-surface';

function mapLink(value?: string) {
  if (!value?.trim()) return null;
  try {
    const url = new URL(value, window.location.origin);
    return url.protocol === 'https:' || url.protocol === 'http:' ? url.href : null;
  } catch {
    return null;
  }
}

interface SessionViewProps {
  campaign: Campaign;
  campaigns?: Campaign[];
  onCampaignAssignment?: AssignCampaign;
  onNewCampaignEncounter?: (campaignId: string) => void;
  onCreateCharacter?: (data: Partial<Player>) => Promise<Player>;
  sessions: Session[];
  players: Player[];
  allEncounters: Encounter[];
  isEncounterActive: boolean;
  currentEncounterId: string | null;
  onOpenSessionBoard?: () => void;
  onBack: () => void;
  onCreateSession: (name: string, date: string, notes: string) => Promise<void>;
  onDeleteSession: (id: string) => Promise<void>;
  onDeleteCampaign?: (id: string) => Promise<void>;
  onDeleteEncounters?: (ids: string[]) => Promise<boolean>;
  onDeleteCharacter?: (id: string) => Promise<void>;
  onUpdateSession: (id: string, updates: Partial<Pick<Session, 'name' | 'date' | 'notes'>>) => Promise<void>;
  onUpdateCampaign: (id: string, updates: Partial<Pick<Campaign, 'name' | 'description' | 'mapImage'>>) => Promise<void>;
  onAssignEncounter: (encounterId: string, sessionId: string | null) => Promise<void>;
  onLoadSessions?: (campaignId: string) => Promise<boolean | void>;
  onOpenEncounter: (enc: Encounter) => void;
  onUpdateEncounter: (id: string, updates: Partial<Encounter>) => Promise<void>;
  sounds: Sound[];
}

export const SessionView: React.FC<SessionViewProps> = ({
  campaign,
  campaigns = [],
  onCampaignAssignment,
  onNewCampaignEncounter,
  onCreateCharacter,
  sessions,
  players: allPlayers,
  allEncounters,
  isEncounterActive,
  currentEncounterId,
  onOpenSessionBoard,
  onBack,
  onCreateSession,
  onDeleteSession,
  onDeleteCampaign,
  onDeleteEncounters,
  onDeleteCharacter,
  onUpdateSession,
  onUpdateCampaign,
  onAssignEncounter,
  onLoadSessions,
  onOpenEncounter,
  onUpdateEncounter,
  sounds,
}) => {
  const [searchParams] = useSearchParams();
  const [sessionStatus, setSessionStatus] = useState<'loading' | 'ready' | 'error'>(onLoadSessions ? 'loading' : 'ready');
  const [reloadSessions, setReloadSessions] = useState(0);
  const [mapError, setMapError] = useState<string | null>(null);
  const [assignmentKind, setAssignmentKind] = useState<'encounters' | 'players' | null>(null);
  const [creatingCharacter, setCreatingCharacter] = useState(false);
  const [characterSaving, setCharacterSaving] = useState(false);
  const [characterError, setCharacterError] = useState('');
  const [deleteError, setDeleteError] = useState('');
  const [deleting, setDeleting] = useState(false);

  const deleteRecord = async (label: string, consequence: string, action: () => Promise<void>) => {
    if (deleting || !window.confirm(`Delete “${label}”? ${consequence}`)) return;
    setDeleteError('');
    setDeleting(true);
    try {
      await action();
    } catch (error) {
      setDeleteError(error instanceof Error ? error.message : 'Deletion failed. Try again.');
    } finally {
      setDeleting(false);
    }
  };

  const players = allPlayers.filter(player => player.campaignId === campaign.id);

  const createCharacter = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!onCreateCharacter || characterSaving) return;
    const values = new FormData(event.currentTarget);
    const name = String(values.get('name') ?? '').trim();
    if (!name) return;
    setCharacterSaving(true);
    setCharacterError('');
    try {
      await onCreateCharacter({
        name, campaignId: campaign.id, hp_max: Number(values.get('hp')), ac: Number(values.get('ac')),
        subtitle: String(values.get('subtitle') ?? '').trim(),
        stats: { str: 10, dex: 10, con: 10, int: 10, wis: 10, cha: 10 },
      });
      setCreatingCharacter(false);
    } catch (error) {
      setCharacterError(error instanceof Error ? error.message : 'Could not create the character.');
    } finally {
      setCharacterSaving(false);
    }
  };
  const [editingEncounter, setEditingEncounter] = useState<Encounter | null>(null);

  const [editingCampaign, setEditingCampaign] = useState(false);
  const [editCampaignName, setEditCampaignName] = useState(campaign.name);
  const [editCampaignDescription, setEditCampaignDescription] = useState(campaign.description || '');
  const [editCampaignMap, setEditCampaignMap] = useState(campaign.mapImage || '');

  const [savingCampaign, setSavingCampaign] = useState(false);
  const [campaignError, setCampaignError] = useState('');

  useEffect(() => {
    if (!onLoadSessions) return;
    let current = true;
    setSessionStatus('loading');
    void onLoadSessions(campaign.id).then(result => {
      if (current) setSessionStatus(result === false ? 'error' : 'ready');
    }).catch(() => {
      if (current) setSessionStatus('error');
    });
    return () => { current = false; };
  }, [campaign.id, onLoadSessions, reloadSessions]);

  function openCampaignSettings() {
    setEditCampaignName(campaign.name);
    setEditCampaignDescription(campaign.description ?? '');
    setEditCampaignMap(campaign.mapImage ?? '');
    setCampaignError('');
    setDeleteError('');
    setEditingCampaign(true);
  }

  async function saveCampaign(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (savingCampaign || deleting) return;
    const name = editCampaignName.trim();
    if (!name) {
      setCampaignError('Enter a campaign name.');
      return;
    }
    const mapImage = editCampaignMap.trim();
    if (mapImage && !mapLink(mapImage)) {
      setCampaignError('Enter a valid map image URL.');
      return;
    }

    setSavingCampaign(true);
    setCampaignError('');
    try {
      await onUpdateCampaign(campaign.id, { name, description: editCampaignDescription.trim(), mapImage });
      setMapError(null);
      setEditingCampaign(false);
    } catch {
      setCampaignError('Could not save your changes. Try again.');
    } finally {
      setSavingCampaign(false);
    }
  }

  const campaignSessions = sessions.filter(session => session.campaignId === campaign.id);
  const sessionIds = new Set(campaignSessions.map(session => session.id));
  const campaignEncounters = allEncounters.filter(encounter => encounter.campaignId === campaign.id ||
    (!encounter.campaignId && encounter.sessionId && sessionIds.has(encounter.sessionId)));
  const activeEncounter = campaignEncounters.find(encounter => isEncounterActive && encounter.id === currentEncounterId) ??
    campaignEncounters.find(encounter => encounter.isEncounterActive);
  const requestedSection = searchParams.get('view');
  const activeSubtab = sections.find(section => section.id === requestedSection)?.id ??
    (campaignEncounters.length > 0 ? 'encounters' : 'sessions');
  const mapUrl = mapLink(campaign.mapImage);

  return (
    <div className="mx-auto min-h-full max-w-6xl pb-12">
      <header className="mb-3">
        <button type="button" onClick={onBack}
          className="-ml-2 inline-flex min-h-11 items-center gap-1 rounded-lg px-2 text-sm text-on-surface-variant hover:text-on-surface">
          <ChevronLeft className="size-4" aria-hidden="true" /> Campaigns
        </button>
        <div className="flex items-start justify-between gap-3">
          <h1 className="min-w-0 break-words py-1 font-headline text-2xl font-bold tracking-tight text-on-surface sm:text-3xl">{campaign.name}</h1>
          <button type="button" onClick={openCampaignSettings} aria-label="Campaign settings" title="Campaign settings"
            className={`${secondaryAction} shrink-0`}>
            <Settings className="size-4" aria-hidden="true" /> <span className="hidden sm:inline">Settings</span>
          </button>
        </div>
      </header>

      {activeEncounter && (
        <div className="mb-3 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-emerald-500/25 bg-surface-container-low px-4 py-3">
          <div className="min-w-0">
            <p className="flex items-center gap-2 text-sm font-semibold text-emerald-400"><Swords className="size-4" aria-hidden="true" /> Combat in progress</p>
            <p className="mt-1 break-words font-medium text-on-surface">{activeEncounter.name}</p>
          </div>
          <button type="button" className={primaryAction} onClick={() => onOpenEncounter(activeEncounter)}>Resume encounter</button>
        </div>
      )}

      <nav aria-label="Campaign sections" className="mb-5 overflow-x-auto border-b border-outline-variant/25">
        <div className="flex w-max min-w-full gap-1 sm:gap-3">
          {sections.map(({ id, label }) => {
            const params = new URLSearchParams(searchParams);
            params.set('view', id);
            return (
              <Link key={id} to={`?${params}`} preventScrollReset aria-current={activeSubtab === id ? 'page' : undefined}
                className={`inline-flex min-h-11 items-center px-2.5 text-sm font-semibold sm:px-4 border-b-2 focus-visible:outline-offset-[-3px] ${activeSubtab === id
                  ? 'border-primary text-primary'
                  : 'border-transparent text-on-surface-variant hover:bg-surface-container-low hover:text-on-surface'}`}>
                {label}
              </Link>
            );
          })}
        </div>
      </nav>

      {activeSubtab === 'sessions' && (
        <CampaignSessions sessions={campaignSessions} encounters={campaignEncounters} loading={sessionStatus === 'loading'}
          loadFailed={sessionStatus === 'error'} onRetry={() => setReloadSessions(count => count + 1)}
          onOpenBoard={onOpenSessionBoard} onCreate={onCreateSession} onUpdate={onUpdateSession}
          onDelete={onDeleteSession} onAssign={onAssignEncounter} onOpenEncounter={onOpenEncounter}
          onEditEncounter={setEditingEncounter} />
      )}

      {activeSubtab === 'encounters' && (
        <section aria-label="Campaign encounters">
          {campaignEncounters.length > 0 ? (
            <EncounterVault encounters={campaignEncounters} players={players} onLoadEncounter={onOpenEncounter} campaignView
              onAssignExisting={onCampaignAssignment ? () => setAssignmentKind('encounters') : undefined}
              onNewEncounter={() => onNewCampaignEncounter?.(campaign.id)} onUpdateEncounter={onUpdateEncounter}
              onDeleteEncounters={onDeleteEncounters} sounds={sounds} />
          ) : (
            <div className="max-w-3xl space-y-3 rounded-xl border border-outline-variant/20 bg-surface-container-low p-4 sm:p-6">
              <h2 className="font-headline text-xl font-bold">No encounters yet</h2>
              <p className="text-sm text-on-surface-variant">Create an encounter for this campaign or bring one in from your library.</p>
              <div className="flex flex-wrap gap-2 pt-1">
                {onNewCampaignEncounter && <button type="button" className={primaryAction} onClick={() => onNewCampaignEncounter(campaign.id)}>
                  <Plus className="size-4" aria-hidden="true" /> New encounter
                </button>}
                {onCampaignAssignment && <button type="button" className={secondaryAction} onClick={() => setAssignmentKind('encounters')}>Assign existing encounters</button>}
              </div>
            </div>
          )}
        </section>
      )}

      {activeSubtab === 'characters' && (
        <section aria-label="Campaign characters" className="space-y-4 pb-8">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="font-headline text-xl font-bold">Characters</h2>
            <div className="flex flex-wrap gap-2">
              {onCampaignAssignment && <button type="button" onClick={() => setAssignmentKind('players')}
                className={secondaryAction}>Assign existing characters</button>}
              {onCreateCharacter && <button type="button" onClick={() => { setCharacterError(''); setCreatingCharacter(true); }} className={primaryAction}>
                <Plus className="size-4" aria-hidden="true" /> New character
              </button>}
            </div>
          </div>
          {players.length === 0 && <p className="text-sm text-on-surface-variant">No characters assigned to this campaign.</p>}
          <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {players.map(player => (
              <li key={player.id} className="flex items-center gap-3 rounded-xl border border-outline-variant/20 bg-surface-container-low p-3">
                <AvatarImg src={player.avatar} name={player.name} className="size-10 shrink-0 rounded-lg" />
                <div className="min-w-0 flex-1">
                  <p className="font-semibold text-on-surface break-words">{player.name}</p>
                  {player.subtitle && <p className="text-sm text-on-surface-variant">{player.subtitle}</p>}
                  <p className="mt-1 text-sm text-on-surface-variant">
                    {player.hp_max} HP · AC {player.ac}{player.level ? ` · Level ${player.level}` : ''}
                    {player.speed ? ` · Speed ${player.speed}` : ''}
                    {player.passivePerception !== undefined && player.passivePerception !== null
                      ? ` · Passive Perception ${player.passivePerception}` : ''}
                  </p>
                </div>
                {onDeleteCharacter && <button type="button" disabled={deleting}
                  title="Delete character" aria-label={`Delete ${player.name}`}
                  onClick={() => void onDeleteCharacter(player.id)}
                  className="grid min-h-11 min-w-11 shrink-0 place-items-center rounded-lg text-error hover:bg-error/10">
                  <Trash2 className="size-4" aria-hidden="true" />
                </button>}
              </li>
            ))}
          </ul>
        </section>
      )}

      {assignmentKind && onCampaignAssignment && (
        <CampaignAssignment
          title={assignmentKind === 'encounters' ? 'Assign existing encounters' : 'Assign existing characters'}
          records={assignmentKind === 'encounters'
            ? allEncounters.filter(record => !campaignEncounters.includes(record))
            : allPlayers.filter(record => record.campaignId !== campaign.id)}
          campaigns={campaigns} fixedCampaignId={campaign.id}
          onAssign={(ids, campaignId) => onCampaignAssignment(assignmentKind, ids, campaignId)}
          onClose={() => setAssignmentKind(null)} />
      )}

      {creatingCharacter && (
        <Modal isOpen title="New character" onClose={() => { if (!characterSaving) setCreatingCharacter(false); }}>
          <form onSubmit={createCharacter} className="space-y-4">
            <label className="block text-sm">Name
              <input name="name" required maxLength={120} className="mt-1 block min-h-11 w-full rounded-lg bg-surface-container-high px-3" />
            </label>
            <label className="block text-sm">Class or description
              <input name="subtitle" className="mt-1 block min-h-11 w-full rounded-lg bg-surface-container-high px-3" />
            </label>
            <div className="grid grid-cols-2 gap-3">
              <label className="text-sm">Max HP
                <input name="hp" type="number" required min={1} defaultValue={10} className="mt-1 block min-h-11 w-full rounded-lg bg-surface-container-high px-3" />
              </label>
              <label className="text-sm">Armor class
                <input name="ac" type="number" required min={0} defaultValue={10} className="mt-1 block min-h-11 w-full rounded-lg bg-surface-container-high px-3" />
              </label>
            </div>
            {characterError && <p role="alert" className="text-sm text-error">{characterError}</p>}
            <button type="submit" disabled={characterSaving} className="min-h-11 rounded-lg bg-primary px-4 font-semibold text-on-primary disabled:opacity-50">
              {characterSaving ? 'Creating…' : 'Create character'}
            </button>
          </form>
        </Modal>
      )}

      {activeSubtab === 'lore' && (
        <section aria-label="Campaign lore" className="grid gap-8 lg:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)] lg:items-start">
          <div className="min-w-0">
            <div className="flex min-h-11 flex-wrap items-center justify-between gap-x-3">
              <h2 className="font-headline text-xl font-bold">Adventure summary</h2>
              <a href="#campaign-map" className="inline-flex min-h-11 items-center text-sm text-on-surface-variant underline underline-offset-4 lg:hidden">Jump to map</a>
            </div>
            {campaign.description?.trim() ? (
              <div className="mt-3 max-w-[72ch] space-y-4 break-words text-sm leading-7 text-on-surface sm:text-base">
                {campaign.description.split(/\n+/).filter(paragraph => paragraph.trim()).map((paragraph, index) => <p key={index}>{paragraph}</p>)}
              </div>
            ) : (
              <div className="mt-3 space-y-3 text-sm text-on-surface-variant">
                <p>No adventure summary yet.</p>
                <button type="button" className={secondaryAction} onClick={openCampaignSettings}>Add summary</button>
              </div>
            )}
          </div>
          <div id="campaign-map" className="min-w-0 scroll-mt-4">
            <div className="flex min-h-11 flex-wrap items-center justify-between gap-x-3">
              <h2 className="font-headline text-xl font-bold">Campaign map</h2>
              {mapUrl && (
                <a className="inline-flex min-h-11 items-center gap-2 text-sm text-on-surface-variant hover:text-on-surface"
                  href={mapUrl} target="_blank" rel="noopener noreferrer">
                  <ExternalLink className="size-4" aria-hidden="true" /> Open full map
                  <span className="sr-only"> (opens in a new tab)</span>
                </a>
              )}
            </div>
            {mapUrl && mapError !== mapUrl ? (
              <img src={mapUrl} alt={`Map of ${campaign.name}`} onError={() => setMapError(mapUrl)}
                className="mt-3 block max-h-96 w-full rounded-xl border border-outline-variant/25 bg-surface-container-low object-contain" />
            ) : (
              <div className="mt-3 space-y-3 rounded-xl border border-outline-variant/20 bg-surface-container-low p-4 text-sm text-on-surface-variant">
                <p>{campaign.mapImage ? 'The map image couldn’t load.' : 'No map added yet.'}</p>
                <button type="button" className={secondaryAction} onClick={openCampaignSettings}>{campaign.mapImage ? 'Edit map' : 'Add map'}</button>
              </div>
            )}
          </div>
        </section>
      )}

      {editingCampaign && (
        <Modal isOpen title="Campaign settings" onClose={() => { if (!savingCampaign && !deleting) setEditingCampaign(false); }}>
          <form onSubmit={saveCampaign} className="space-y-4">
            <label className="block text-sm">Campaign name
              <input required value={editCampaignName} onChange={event => setEditCampaignName(event.target.value)} className={fieldClass} />
            </label>
            <label className="block text-sm">Adventure summary / lore
              <textarea rows={5} value={editCampaignDescription} onChange={event => setEditCampaignDescription(event.target.value)} className={`${fieldClass} p-3`} />
            </label>
            <label className="block text-sm">Map image URL
              <input value={editCampaignMap} onChange={event => setEditCampaignMap(event.target.value)} inputMode="url" className={fieldClass} placeholder="https://…" />
            </label>
            {campaignError && <p role="alert" className="text-sm text-error">{campaignError}</p>}
            <div className="flex flex-wrap items-center justify-end gap-2">
              <button type="button" className={secondaryAction} disabled={savingCampaign || deleting}
                onClick={() => setEditingCampaign(false)}>Cancel</button>
              <button type="submit" className={primaryAction} disabled={savingCampaign || deleting}>{savingCampaign ? 'Saving…' : 'Save changes'}</button>
            </div>
            {onDeleteCampaign && (
              <details className="border-t border-outline-variant/25 pt-2">
                <summary className="min-h-11 cursor-pointer content-center text-sm text-on-surface-variant">Campaign deletion</summary>
                <p className="mb-2 text-sm text-on-surface-variant">Deleting this campaign also deletes its sessions, encounters, and characters.</p>
                {deleteError && <p role="alert" className="my-2 text-sm text-error">{deleteError}</p>}
                <button type="button" className="min-h-11 rounded-lg px-3 text-sm font-semibold text-error hover:bg-error/10 disabled:opacity-50"
                  disabled={savingCampaign || deleting} onClick={() => void deleteRecord(campaign.name, 'Its sessions, encounters, and characters will be deleted. This cannot be undone.', async () => {
                    await onDeleteCampaign(campaign.id);
                    onBack();
                  })}>
                  Delete campaign
                </button>
              </details>
            )}
          </form>
        </Modal>
      )}

      {editingEncounter && (
        <SaveEncounterModal
          isOpen={!!editingEncounter}
          onClose={() => setEditingEncounter(null)}
          onSave={(name, folder, backgroundImage, youtubeUrl, soundIds) => {
            onUpdateEncounter(editingEncounter.id, { name, folder, backgroundImage, youtubeUrl, soundIds });
            setEditingEncounter(null);
          }}
          initialName={editingEncounter.name}
          initialFolder={editingEncounter.folder}
          initialBackgroundImage={editingEncounter.backgroundImage}
          initialYoutubeUrl={editingEncounter.youtubeUrl}
          initialSoundIds={editingEncounter.soundIds}
          sounds={sounds}
          title="Edit Encounter"
        />
      )}
    </div>
  );
};
