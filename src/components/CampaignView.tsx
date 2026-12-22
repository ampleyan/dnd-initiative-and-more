import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { Plus, ChevronRight, Ellipsis, Search } from 'lucide-react';
import type { Campaign, Player } from '../types';
import { ImagePickerModal } from './ImagePickerModal';
import { Modal } from './Modal';

interface CampaignViewProps {
  campaigns: Campaign[];
  players: Player[];
  loading?: boolean;
  preferredCampaignId?: string | null;
  isEncounterActive: boolean;
  currentEncounterName?: string;
  currentEncounterId?: string | null;
  onSelectCampaign: (id: string) => void;
  onCreateCampaign: (name: string, description: string, mapImage?: string) => Promise<void>;
  onUpdateCampaign: (id: string, updates: Partial<Campaign>) => Promise<void>;
  onDeleteCampaign: (id: string) => Promise<void>;
}

export function CampaignView({
  campaigns, players, loading, preferredCampaignId, isEncounterActive, currentEncounterName,
  currentEncounterId, onSelectCampaign, onCreateCampaign, onUpdateCampaign, onDeleteCampaign,
}: CampaignViewProps) {
  const [form, setForm] = useState<{ id?: string; name: string; description: string; mapImage: string } | null>(null);
  const [imagePickerOpen, setImagePickerOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const preferred = campaigns.find(campaign => campaign.id === preferredCampaignId);
  const ordered = preferred ? [preferred, ...campaigns.filter(campaign => campaign.id !== preferred.id)] : campaigns;

  function openForm(campaign?: Campaign) {
    setError('');
    setForm({ id: campaign?.id, name: campaign?.name ?? '', description: campaign?.description ?? '', mapImage: campaign?.mapImage ?? '' });
  }

  async function save(event: React.FormEvent) {
    event.preventDefault();
    if (!form?.name.trim() || saving) return;
    const { id, name, description, mapImage } = form;
    setSaving(true);
    setError('');
    try {
      if (id) await onUpdateCampaign(id, { name: name.trim(), description: description.trim(), mapImage: mapImage.trim() });
      else await onCreateCampaign(name.trim(), description.trim(), mapImage.trim());
      setForm(null);
    } catch (error) {
      setError(error instanceof Error ? error.message : 'Could not save the campaign.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <section className="mx-auto max-w-2xl space-y-5">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-headline font-bold text-on-surface">Campaigns</h1>
        <div className="flex flex-wrap gap-2">
        <Link to="/import?type=campaign" className="inline-flex min-h-11 items-center rounded-lg border border-outline-variant px-3 text-sm font-semibold">Import campaign</Link>
        <button type="button" onClick={() => openForm()}
          className="inline-flex min-h-11 items-center gap-2 rounded-lg bg-primary px-4 text-sm font-semibold text-on-primary">
          <Plus className="size-4" aria-hidden="true" /> New campaign
        </button>
        </div>
      </header>

      {isEncounterActive && currentEncounterId && (
        <Link to={`/encounters/${currentEncounterId}`} className="inline-flex min-h-11 items-center text-sm font-semibold text-primary">
          Resume {currentEncounterName || 'active encounter'}
        </Link>
      )}

      {loading ? <p role="status" className="text-sm text-on-surface-variant">Loading campaigns…</p>
        : ordered.length === 0 ? <p className="text-sm text-on-surface-variant">Create a campaign to group its encounters and characters.</p>
        : <ul className="divide-y divide-outline-variant/20 rounded-xl border border-outline-variant/20 bg-surface-container-low">
          {ordered.map(campaign => {
            const count = players.filter(player => player.campaignId === campaign.id).length;
            return (
              <li key={campaign.id} className="flex items-center px-2">
                <button type="button" onClick={() => onSelectCampaign(campaign.id)}
                  className="flex min-h-14 min-w-0 flex-1 items-center gap-3 rounded-lg px-2 py-2 text-left hover:bg-surface-container-high">
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-semibold text-on-surface">{campaign.name}</span>
                    <span className="block text-xs text-on-surface-variant">
                      {campaign.id === preferred?.id ? 'Last opened · ' : ''}{count} {count === 1 ? 'character' : 'characters'}
                    </span>
                  </span>
                  <ChevronRight className="size-4 shrink-0 text-outline" aria-hidden="true" />
                </button>
                <details className="relative shrink-0">
                  <summary aria-label={`Actions for ${campaign.name}`} className="grid min-h-11 min-w-11 cursor-pointer list-none place-items-center rounded-lg text-outline hover:bg-surface-container-high">
                    <Ellipsis className="size-5" aria-hidden="true" />
                  </summary>
                  <div className="absolute right-0 top-full z-30 min-w-36 rounded-lg border border-outline-variant/20 bg-surface-container-high p-1 shadow-xl"
                    onClick={event => event.currentTarget.closest('details')?.removeAttribute('open')}>
                    <button type="button" onClick={() => openForm(campaign)} className="block w-full rounded px-3 py-2 text-left text-sm hover:bg-white/5">Edit Campaign</button>
                    <button type="button" onClick={async () => {
                      if (!window.confirm(`Delete “${campaign.name}” and all its sessions, encounters, and characters? This cannot be undone.`)) return;
                      try { await onDeleteCampaign(campaign.id); }
                      catch { setError('Could not delete the campaign.'); }
                    }} className="block w-full rounded px-3 py-2 text-left text-sm text-error hover:bg-error/10">Delete Campaign</button>
                  </div>
                </details>
              </li>
            );
          })}
        </ul>}
      {!form && error && <p role="alert" className="text-sm text-error">{error}</p>}

      {form && (
        <Modal isOpen title={form.id ? 'Edit campaign' : 'New campaign'} onClose={() => { if (!saving) setForm(null); }}>
          <form onSubmit={save} className="space-y-4">
            <label className="block text-sm">Campaign name
              <input required value={form.name} onChange={event => setForm({ ...form, name: event.target.value })}
                className="mt-1 block min-h-11 w-full rounded-lg bg-surface-container-high px-3" />
            </label>
            <details className="rounded-lg border border-outline-variant/20 p-3">
              <summary className="cursor-pointer text-sm text-on-surface-variant">Optional details</summary>
              <label className="mt-3 block text-sm">Description
                <textarea rows={3} value={form.description} onChange={event => setForm({ ...form, description: event.target.value })}
                  className="mt-1 block w-full rounded-lg bg-surface-container-high p-3" />
              </label>
              <label className="mt-3 block text-sm">Map image URL
                <input value={form.mapImage} onChange={event => setForm({ ...form, mapImage: event.target.value })}
                  className="mt-1 block min-h-11 w-full rounded-lg bg-surface-container-high px-3" />
              </label>
              <button type="button" onClick={() => setImagePickerOpen(true)} className="mt-2 inline-flex min-h-11 items-center gap-2 text-sm text-primary">
                <Search className="size-4" aria-hidden="true" /> Find an image
              </button>
            </details>
            {error && <p role="alert" className="text-sm text-error">{error}</p>}
            <button type="submit" disabled={!form.name.trim() || saving}
              className="min-h-11 rounded-lg bg-primary px-4 font-semibold text-on-primary disabled:opacity-50">
              {saving ? 'Saving…' : form.id ? 'Save changes' : 'Create campaign'}
            </button>
          </form>
        </Modal>
      )}
      <ImagePickerModal isOpen={imagePickerOpen} onClose={() => setImagePickerOpen(false)}
        onSelect={mapImage => setForm(current => current ? { ...current, mapImage } : current)} />
    </section>
  );
}
