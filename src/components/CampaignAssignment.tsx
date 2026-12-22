import { useState } from 'react';
import type { Campaign } from '../types';
import { Modal } from './Modal';

export type AssignCampaign = (kind: 'encounters' | 'players', ids: string[], campaignId: string | null) => Promise<void>;

interface Props {
  title: string;
  records: { id: string; name: string; campaignId?: string | null; sessionId?: string | null }[];
  campaigns: Campaign[];
  fixedCampaignId?: string;
  selectedIds?: string[];
  onAssign: (ids: string[], campaignId: string | null) => Promise<void>;
  onClose: () => void;
}

export function CampaignAssignment({ title, records, campaigns, fixedCampaignId, selectedIds, onAssign, onClose }: Props) {
  const [campaignId, setCampaignId] = useState(fixedCampaignId ?? '');
  const [selected, setSelected] = useState<string[]>(selectedIds ?? []);
  const [search, setSearch] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const visible = records.filter(record => record.name.toLowerCase().includes(search.trim().toLowerCase()));

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (!selected.length || !campaignId || saving) return;
    setSaving(true);
    setError('');
    try {
      await onAssign(selected, campaignId === 'unassigned' ? null : campaignId);
      onClose();
    } catch (error) {
      setError(error instanceof Error ? error.message : 'Could not assign the selected records.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <Modal isOpen onClose={() => { if (!saving) onClose(); }} title={title}>
      <form className="space-y-4" onSubmit={submit}>
        {!fixedCampaignId && (
          <div className="space-y-1 text-sm">
            <span>Campaign</span>
            <select aria-label="Campaign" className="block min-h-11 w-full rounded-lg bg-surface-container-high px-3" required
              value={campaignId} onChange={event => setCampaignId(event.target.value)}>
              <option value="">Choose a campaign</option>
              {campaigns.map(campaign => <option key={campaign.id} value={campaign.id}>{campaign.name}</option>)}
              <option value="unassigned">Unassigned</option>
            </select>
          </div>
        )}
        {!selectedIds && (
          <>
            {fixedCampaignId && <p className="text-sm text-on-surface-variant">Assigning a record moves it into this campaign.</p>}
            <input type="search" aria-label="Search records" placeholder="Search by name" value={search}
              onChange={event => setSearch(event.target.value)} className="min-h-11 w-full rounded-lg bg-surface-container-high px-3" />
            <div className="max-h-64 space-y-1 overflow-y-auto">
              {visible.length === 0 && <p className="text-sm text-on-surface-variant">No records found.</p>}
              {visible.map(record => (
                <label key={record.id} className="flex min-h-11 items-center gap-3 rounded-lg px-2 py-2 hover:bg-surface-container-high">
                  <input type="checkbox" checked={selected.includes(record.id)} disabled={Boolean(fixedCampaignId && record.sessionId)} onChange={event => {
                    const checked = event.target.checked;
                    setSelected(ids => checked ? [...ids, record.id] : ids.filter(id => id !== record.id));
                  }} />
                  <span className="min-w-0 flex-1 break-words">
                    <span className="block">{record.name}</span>
                    <span className="block text-xs text-on-surface-variant">
                      {campaigns.find(campaign => campaign.id === record.campaignId)?.name ?? 'Unassigned'}
                      {fixedCampaignId && record.sessionId && ' · Unlink from its session to move it'}
                    </span>
                  </span>
                </label>
              ))}
            </div>
          </>
        )}
        {error && <p role="alert" className="text-sm text-error">{error}</p>}
        <button type="submit" disabled={!campaignId || !selected.length || saving}
          className="min-h-11 rounded-lg bg-primary px-4 font-semibold text-on-primary disabled:opacity-50">
          {saving ? 'Assigning…' : `Assign ${selected.length || ''}`.trim()}
        </button>
      </form>
    </Modal>
  );
}

export function CampaignFilter({ campaigns, value, onChange }: { campaigns: Campaign[]; value: string; onChange: (value: string) => void }) {
  return (
    <select aria-label="Filter by campaign" value={value} onChange={event => onChange(event.target.value)}
      className="min-h-10 rounded-lg border border-outline-variant/20 bg-surface-container-high px-3 text-sm text-on-surface">
      <option value="">All campaigns</option>
      <option value="unassigned">Unassigned</option>
      {campaigns.map(campaign => <option key={campaign.id} value={campaign.id}>{campaign.name}</option>)}
    </select>
  );
}

export function matchesCampaign(record: { campaignId?: string | null }, filter: string) {
  return !filter || (filter === 'unassigned' ? !record.campaignId : record.campaignId === filter);
}
