import { useState, type FormEvent } from 'react';
import { ChevronRight, Edit2, Link2, Plus, Search, Trash2 } from 'lucide-react';
import type { Encounter, Session } from '../types';
import { Modal } from './Modal';

interface CampaignSessionsProps {
  sessions: Session[];
  encounters: Encounter[];
  loading: boolean;
  loadFailed: boolean;
  onRetry: () => void;
  onOpenBoard?: () => void;
  onCreate: (name: string, date: string, notes: string) => Promise<void>;
  onUpdate: (id: string, updates: Partial<Pick<Session, 'name' | 'date' | 'notes'>>) => Promise<void>;
  onDelete: (id: string) => Promise<void>;
  onAssign: (encounterId: string, sessionId: string | null) => Promise<void>;
  onOpenEncounter: (encounter: Encounter) => void;
  onEditEncounter: (encounter: Encounter) => void;
}

const fieldClass = 'mt-1 block min-h-11 w-full rounded-lg border border-outline-variant/20 bg-surface-container-high px-3 text-sm text-on-surface';
const actionClass = 'inline-flex min-h-11 items-center gap-2 rounded-lg px-3 text-sm font-medium text-on-surface-variant hover:bg-surface-container-high hover:text-on-surface disabled:opacity-50';
const primaryClass = 'inline-flex min-h-11 items-center justify-center gap-2 rounded-lg bg-primary px-4 text-sm font-semibold text-on-primary hover:bg-primary/90 disabled:opacity-50';

export function CampaignSessions({
  sessions, encounters, loading, loadFailed, onRetry, onOpenBoard, onCreate, onUpdate, onDelete, onAssign, onOpenEncounter, onEditEncounter,
}: CampaignSessionsProps) {
  const [query, setQuery] = useState('');
  const [openId, setOpenId] = useState<string | null>(null);
  const [editor, setEditor] = useState<Session | 'new' | null>(null);
  const [saving, setSaving] = useState(false);
  const [editError, setEditError] = useState('');
  const [linkSessionId, setLinkSessionId] = useState<string | null>(null);
  const [pendingId, setPendingId] = useState<string | null>(null);
  const [rowError, setRowError] = useState<{ sessionId: string; message: string } | null>(null);
  const existingSession = editor === 'new' ? null : editor;
  const unassigned = encounters.filter(encounter => !encounter.sessionId);
  const search = query.trim().toLowerCase();
  const visible = sessions.filter(session => session.name.toLowerCase().includes(search));
  const stats = encounters.reduce((total, encounter) => ({
    rounds: total.rounds + (encounter.encounterStats?.totalRounds ?? 0),
    defeated: total.defeated + (encounter.encounterStats?.enemiesDefeated ?? 0),
  }), { rounds: 0, defeated: 0 });

  function openEditor(session: Session | 'new') {
    setEditError('');
    setEditor(session);
  }

  async function saveSession(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saving) return;
    const values = new FormData(event.currentTarget);
    const name = String(values.get('name') ?? '').trim();
    if (!name) {
      setEditError('Enter a session name.');
      return;
    }
    const date = String(values.get('date') ?? '');
    const notes = String(values.get('notes') ?? '').trim();
    setSaving(true);
    setEditError('');
    try {
      if (existingSession) {
        await onUpdate(existingSession.id, { name, date, notes });
      } else {
        await onCreate(name, date, notes);
        setQuery('');
      }
      setEditor(null);
    } catch {
      setEditError('Could not save this session. Your edits are still here. Try again.');
    } finally {
      setSaving(false);
    }
  }

  async function updateSession(sessionId: string, action: () => Promise<void>, errorMessage: string) {
    if (pendingId) return;
    setRowError(null);
    setPendingId(sessionId);
    try {
      await action();
    } catch {
      setRowError({ sessionId, message: errorMessage });
    } finally {
      setPendingId(null);
    }
  }

  async function linkEncounter(event: FormEvent<HTMLFormElement>, sessionId: string) {
    event.preventDefault();
    const id = String(new FormData(event.currentTarget).get('encounter') ?? '');
    if (!id) return;
    await updateSession(sessionId, async () => {
      await onAssign(id, sessionId);
      setLinkSessionId(null);
    }, 'Could not link the encounter. Try again.');
  }

  return (
    <section aria-labelledby="campaign-sessions-heading" className="max-w-4xl space-y-4 pb-10">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 id="campaign-sessions-heading" className="font-headline text-xl font-bold">Sessions</h2>
        <div className="flex flex-wrap gap-2">
          {onOpenBoard && <button type="button" className={actionClass} onClick={onOpenBoard}
            title="Open the Session Board using separate notes or a file">Session Board</button>}
          <button type="button" className={primaryClass} onClick={() => openEditor('new')}>
            <Plus className="size-4" aria-hidden="true" /> New session
          </button>
        </div>
      </div>
      {(sessions.length >= 6 || query) && (
        <label className="relative block max-w-sm">
          <Search className="pointer-events-none absolute left-3 top-3.5 size-4 text-on-surface-variant" aria-hidden="true" />
          <input type="search" aria-label="Find a session" placeholder="Find a session" value={query} onChange={event => setQuery(event.target.value)}
            className="block min-h-11 w-full rounded-lg border border-outline-variant/20 bg-surface-container-high pl-9 pr-3 text-sm" />
        </label>
      )}
      {loadFailed && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-outline-variant/20 px-4 py-2">
          <p role="alert" className="text-sm text-error">Could not load campaign sessions.</p>
          <button type="button" className={actionClass} onClick={onRetry}>Retry</button>
        </div>
      )}
      {!loadFailed && visible.length === 0 && (
        <p role="status" className="rounded-xl border border-outline-variant/20 bg-surface-container-low px-4 py-6 text-sm text-on-surface-variant">
          {loading ? 'Loading sessions…' : search ? 'No sessions match your search.' : 'No sessions yet. Create one to collect notes and encounters for your next game.'}
        </p>
      )}
      <ul className="divide-y divide-outline-variant/20 overflow-hidden rounded-xl border border-outline-variant/20 bg-surface-container-low empty:hidden">
        {visible.map(session => {
          const linked = encounters.filter(encounter => encounter.sessionId === session.id);
          const isOpen = openId === session.id;
          const isLinking = linkSessionId === session.id;
          const disabled = pendingId !== null;
          return (
            <li key={session.id}>
              <button type="button" aria-expanded={isOpen} aria-controls={`campaign-session-${session.id}`}
                onClick={() => { setOpenId(isOpen ? null : session.id); setLinkSessionId(null); }}
                className="flex min-h-16 w-full items-center gap-3 px-4 py-3 text-left hover:bg-surface-container-high">
                <ChevronRight className={`size-4 shrink-0 text-on-surface-variant ${isOpen ? 'rotate-90' : ''}`} aria-hidden="true" />
                <span className="min-w-0">
                  <span className="block break-words font-semibold text-on-surface">{session.name}</span>
                  <span className="mt-0.5 block text-sm text-on-surface-variant">
                    {session.notes?.trim() ? 'Notes · ' : ''}{linked.length} {linked.length === 1 ? 'encounter' : 'encounters'}
                    {session.date && <> · <time dateTime={session.date.slice(0, 10)}>{new Date(`${session.date.slice(0, 10)}T00:00:00`).toLocaleDateString()}</time></>}
                  </span>
                </span>
              </button>
              <div id={`campaign-session-${session.id}`} hidden={!isOpen} className="space-y-5 border-t border-outline-variant/20 p-4 sm:px-7">
                <div>
                  <div className="mb-1 flex flex-wrap items-center justify-between gap-x-3">
                    <h3 className="font-headline font-semibold">Session notes</h3>
                    <button type="button" className={actionClass} onClick={() => openEditor(session)}>
                      <Edit2 className="size-4" aria-hidden="true" /> Edit session
                    </button>
                  </div>
                  <p className="max-w-[72ch] whitespace-pre-wrap break-words text-sm leading-7 text-on-surface-variant">
                    {session.notes?.trim() || 'No notes for this session yet.'}
                  </p>
                </div>
                <div>
                  <div className="mb-1 flex flex-wrap items-center justify-between gap-x-3">
                    <h3 className="font-headline font-semibold">Linked encounters</h3>
                    {unassigned.length > 0 && (
                      <button type="button" aria-expanded={isLinking} className={actionClass} disabled={disabled}
                        onClick={() => setLinkSessionId(isLinking ? null : session.id)}>
                        <Link2 className="size-4" aria-hidden="true" /> Link encounter
                      </button>
                    )}
                  </div>
                  {isLinking && unassigned.length > 0 && (
                    <form onSubmit={event => void linkEncounter(event, session.id)} className="mb-3 flex flex-wrap items-end gap-2">
                      <label className="min-w-0 flex-1 text-sm text-on-surface-variant">Unlinked encounter
                        <select name="encounter" className={fieldClass} required defaultValue="">
                          <option value="" disabled>Choose an encounter</option>
                          {unassigned.map(encounter => <option key={encounter.id} value={encounter.id}>{encounter.name}</option>)}
                        </select>
                      </label>
                      <button type="submit" className={primaryClass} disabled={disabled}>Link</button>
                    </form>
                  )}
                  {linked.length === 0 ? <p className="text-sm text-on-surface-variant">No encounters linked.</p> : (
                    <ul className="divide-y divide-outline-variant/20">
                      {linked.map(encounter => (
                        <li key={encounter.id} className="flex flex-wrap items-center gap-x-2 py-1.5">
                          <button type="button" onClick={() => onOpenEncounter(encounter)}
                            className="min-h-11 min-w-0 flex-1 basis-40 break-words text-left text-sm font-semibold text-on-surface hover:underline">
                            {encounter.name}
                          </button>
                          <div className="flex flex-wrap">
                            <button type="button" aria-label={`Edit encounter ${encounter.name}`} className={actionClass}
                              onClick={() => onEditEncounter(encounter)}>Edit</button>
                            <button type="button" aria-label={`Unlink ${encounter.name}`} className={actionClass} disabled={disabled}
                              onClick={() => void updateSession(session.id, () => onAssign(encounter.id, null), 'Could not unlink the encounter. Try again.')}>
                              Unlink
                            </button>
                          </div>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
                {rowError?.sessionId === session.id && <p role="alert" className="text-sm text-error">{rowError.message}</p>}
                <details className="group border-t border-outline-variant/20 pt-1">
                  <summary className="flex min-h-11 cursor-pointer items-center gap-2 text-sm text-on-surface-variant hover:text-on-surface">
                    <ChevronRight className="size-4 group-open:rotate-90" aria-hidden="true" /> Session actions
                  </summary>
                  <button type="button" className={`${actionClass} text-error`} disabled={disabled}
                    onClick={() => {
                      if (window.confirm(`Delete “${session.name}”? Its encounters will stay in the campaign.`)) {
                        void updateSession(session.id, () => onDelete(session.id), 'Could not delete the session. Try again.');
                      }
                    }}>
                    <Trash2 className="size-4" aria-hidden="true" /> Delete session
                  </button>
                </details>
              </div>
            </li>
          );
        })}
      </ul>
      {(stats.rounds > 0 || stats.defeated > 0) && (
        <details className="rounded-xl border border-outline-variant/20 px-4 py-2 text-sm text-on-surface-variant">
          <summary className="min-h-11 cursor-pointer content-center font-medium text-on-surface">Combat history</summary>
          <p className="pb-2">{stats.rounds} rounds fought · {stats.defeated} foes defeated</p>
        </details>
      )}
      {editor && (
        <Modal isOpen title={existingSession ? 'Edit session' : 'New session'} onClose={() => { if (!saving) setEditor(null); }}>
          <form onSubmit={saveSession} className="space-y-4">
            <label className="block text-sm">Session name
              <input name="name" required defaultValue={existingSession?.name} className={fieldClass} />
            </label>
            <label className="block text-sm">Date (optional)
              <input name="date" type="date" defaultValue={existingSession?.date?.slice(0, 10)} className={fieldClass} />
            </label>
            <label className="block text-sm">Session notes
              <textarea name="notes" rows={6} defaultValue={existingSession?.notes} className={`${fieldClass} p-3`} />
            </label>
            {editError && <p role="alert" className="text-sm text-error">{editError}</p>}
            <div className="flex flex-wrap items-center justify-end gap-2">
              <button type="button" className={actionClass} disabled={saving} onClick={() => setEditor(null)}>Cancel</button>
              <button type="submit" className={primaryClass} disabled={saving}>{saving ? 'Saving…' : existingSession ? 'Save changes' : 'Create session'}</button>
            </div>
          </form>
        </Modal>
      )}
    </section>
  );
}
