import React, { useState } from 'react';
import { ArrowUpRight, Library, Link2, Upload, X } from 'lucide-react';
import { Modal } from '../Modal';
import type { Spell } from '../../types';
import { uuid } from '../../lib/utils';
import { CATEGORIES } from './constants';

interface SoundImportDialogProps {
  onClose: () => void;
  onBrowseLibrary: () => void;
  onAdd: (data: FormData) => Promise<void>;
  spells: Spell[];
}

interface AudioFile {
  id: string;
  file: File;
  name: string;
  error?: string;
}

const field = 'mt-1 block min-h-11 w-full rounded-lg border border-outline-variant bg-surface-container-high px-3 text-sm text-on-surface';
const button = 'inline-flex min-h-11 items-center gap-2 rounded-lg border border-outline-variant px-3 text-sm font-semibold text-on-surface hover:bg-surface-container-high disabled:opacity-50';
const MAX_AUDIO_BYTES = 20 * 1024 * 1024;
const sourceLinks = [
  { title: 'Tabletop Audio', href: 'https://tabletopaudio.com/', detail: 'RPG ambience and music' },
  { title: 'Freesound', href: 'https://freesound.org/', detail: 'Footsteps, creatures, and field recordings' },
  { title: 'Pixabay', href: 'https://pixabay.com/sound-effects/', detail: 'Quick sound effects and ambience' },
  { title: 'Sonniss GDC bundle', href: 'https://gdc.sonniss.com/', detail: 'Downloadable game audio packs' },
];

function fileKey(file: File) {
  return `${file.name}|${file.size}|${file.lastModified}`;
}

export function SoundImportDialog({ onClose, onBrowseLibrary, onAdd, spells }: SoundImportDialogProps) {
  const [mode, setMode] = useState<'files' | 'link'>('files');
  const [files, setFiles] = useState<AudioFile[]>([]);
  const [name, setName] = useState('');
  const [url, setUrl] = useState('');
  const [category, setCategory] = useState('custom');
  const [volume, setVolume] = useState(0.8);
  const [spellId, setSpellId] = useState('');
  const [progress, setProgress] = useState('');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const [dragging, setDragging] = useState(false);
  const [importedKeys, setImportedKeys] = useState(new Set<string>());

  function addFiles(batch: FileList | File[]) {
    const eligible: AudioFile[] = [];
    const rejected: string[] = [];
    const seen = new Set([...importedKeys, ...files.map(item => fileKey(item.file))]);
    for (const file of Array.from(batch)) {
      if (!file.type.startsWith('audio/') || !file.size || file.size > MAX_AUDIO_BYTES) {
        rejected.push(file.name);
        continue;
      }
      const key = fileKey(file);
      if (seen.has(key)) continue;
      seen.add(key);
      const label = file.name.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' ').trim();
      eligible.push({ id: uuid(), file, name: label || file.name });
    }
    setFiles(previous => [...previous, ...eligible]);
    setProgress('');
    setError(rejected.length ? `Choose audio files up to 20 MB each. Skipped: ${rejected.join(', ')}.` : '');
  }

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (saving || (mode === 'files' && (!files.length || files.some(item => !item.name.trim())))) return;
    if (mode === 'link') {
      if (!name.trim()) return;
      let directLink: URL | undefined;
      try { directLink = new URL(url.trim()); } catch { /* invalid link */ }
      if (!directLink || !['https:', 'http:'].includes(directLink.protocol)) {
        setError('Enter an HTTP or HTTPS link to an audio file.');
        return;
      }
    }
    setSaving(true);
    setError('');
    setProgress('');
    const batch = mode === 'files' ? files : [{ id: uuid(), name, file: null }];
    const failed: AudioFile[] = [];
    const imported = new Set<string>();
    let saved = 0;
    for (const [index, item] of batch.entries()) {
      setProgress(`Importing ${index + 1} of ${batch.length}…`);
      const data = new FormData();
      data.set('id', item.id);
      data.set('name', item.name.trim());
      data.set('category', category);
      data.set('tags', '[]');
      data.set('volume', String(volume));
      if (spellId) data.set('spellId', spellId);
      if (item.file) data.set('file', item.file);
      else data.set('url', url.trim());
      try {
        await onAdd(data);
        saved++;
        if (item.file) imported.add(fileKey(item.file));
      } catch (issue) {
        const message = issue instanceof Error ? issue.message : 'Import failed. Try again.';
        if (item.file) failed.push({ ...item, file: item.file, error: message });
        else setError(message);
      }
    }
    if (mode === 'files') {
      setFiles(failed);
      setImportedKeys(previous => new Set([...previous, ...imported]));
    } else if (saved) {
      setName('');
      setUrl('');
    }
    setProgress(`${saved} imported · ${batch.length - saved} failed`);
    setSaving(false);
  }

  const close = () => { if (!saving) onClose(); };

  return (
    <Modal isOpen title="Import audio" onClose={close} size="2xl">
      <form className="space-y-5" onSubmit={submit}>
        <div className="flex flex-wrap gap-2" role="group" aria-label="Audio source">
          {([
            ['files', 'Audio files', Upload],
            ['link', 'Direct audio link', Link2],
          ] as const).map(([source, label, Icon]) => (
            <button type="button" className={`${button} ${mode === source ? 'border-primary text-primary' : ''}`}
              key={source} disabled={saving} aria-pressed={mode === source}
              onClick={() => { setMode(source); setProgress(''); setError(''); }}>
              <Icon className="size-4" aria-hidden="true" />{label}
            </button>
          ))}
          <button type="button" className={button} disabled={saving} onClick={onBrowseLibrary}><Library className="size-4" aria-hidden="true" />Browse libraries</button>
        </div>

        {mode === 'files' ? (
          <div className="space-y-3">
            <label
              onDragOver={event => { event.preventDefault(); if (!saving) setDragging(true); }}
              onDragLeave={() => setDragging(false)}
              onDrop={event => { event.preventDefault(); setDragging(false); if (!saving) addFiles(event.dataTransfer.files); }}
              className={`block rounded-lg border border-dashed p-4 text-center focus-within:outline-2 focus-within:outline-primary ${saving ? 'opacity-60' : 'cursor-pointer hover:bg-surface-container-high'} ${dragging ? 'border-primary bg-primary/10' : 'border-outline-variant'}`}>
              <input aria-label="Choose audio files" type="file" multiple accept="audio/*" disabled={saving} className="sr-only"
                onChange={event => { if (event.currentTarget.files) addFiles(event.currentTarget.files); event.currentTarget.value = ''; }} />
              <span className="block text-sm font-semibold">Choose or drop audio files</span>
              <span className="mt-1 block text-sm text-on-surface-variant">Upload several tracks at once. Up to 20 MB per file.</span>
            </label>
            {files.length > 0 && (
              <ul className="max-h-48 divide-y divide-outline-variant overflow-y-auto rounded-lg border border-outline-variant">
                {files.map(item => (
                  <li key={item.id} className="flex items-start gap-2 p-2">
                    <div className="min-w-0 flex-1">
                      <input aria-label={`Name for ${item.file.name}`} value={item.name} disabled={saving}
                        className={field} onChange={event => {
                          const name = event.target.value;
                          setFiles(previous => previous.map(current => current.id === item.id ? { ...current, name } : current));
                        }} />
                      {item.error && <p className="mt-1 break-words text-sm text-error">{item.error}</p>}
                    </div>
                    <button type="button" aria-label={`Remove ${item.file.name}`} disabled={saving}
                      onClick={() => setFiles(previous => previous.filter(current => current.id !== item.id))}
                      className="mt-1 grid min-h-11 min-w-11 place-items-center rounded-lg text-on-surface-variant hover:bg-surface-container-high disabled:opacity-50">
                      <X className="size-4" aria-hidden="true" />
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        ) : (
          <div className="space-y-3">
            <label className="block text-sm font-semibold">Sound name
              <input className={field} value={name} onChange={event => setName(event.target.value)} disabled={saving} required />
            </label>
            <label className="block text-sm font-semibold">Direct audio URL
              <input className={field} type="url" value={url} onChange={event => setUrl(event.target.value)}
                placeholder="https://example.com/audio/rain.mp3" disabled={saving} required />
            </label>
            <p className="text-sm text-on-surface-variant">Paste a link to the audio file itself. For YouTube, use Browse libraries.</p>
          </div>
        )}

        <details className="rounded-lg border border-outline-variant px-3">
          <summary className="flex min-h-11 cursor-pointer items-center text-sm font-semibold">Sound settings · {CATEGORIES.find(item => item.id === category)?.label}</summary>
        <fieldset disabled={saving} className="grid gap-3 pb-3 sm:grid-cols-2">
          <label className="text-sm font-semibold">Category
            <select className={field} value={category} onChange={event => setCategory(event.target.value)}>
              {CATEGORIES.filter(item => item.id !== 'all' && item.id !== 'favorites').map(item =>
                <option key={item.id} value={item.id}>{item.label}</option>)}
            </select>
          </label>
          <label className="text-sm font-semibold">Default volume · {Math.round(volume * 100)}%
            <input className="mt-1 block min-h-11 w-full accent-primary" type="range" min="0" max="1" step="0.05"
              value={volume} onChange={event => setVolume(Number(event.target.value))} />
          </label>
          {spells.length > 0 && (
            <label className="text-sm font-semibold sm:col-span-2">Link to a spell · optional
              <select className={field} value={spellId} onChange={event => setSpellId(event.target.value)}>
                <option value="">No spell</option>
                {[...spells].sort((a, b) => a.name.localeCompare(b.name)).map(spell =>
                  <option key={spell.id} value={spell.id}>{spell.name}</option>)}
              </select>
            </label>
          )}
        </fieldset>

        </details>

        <details className="rounded-lg border border-outline-variant px-3">
          <summary className="flex min-h-11 cursor-pointer items-center text-sm font-semibold">Where to find audio</summary>
          <ul className="divide-y divide-outline-variant pb-2">
            {sourceLinks.map(source => (
              <li key={source.title}>
                <a href={source.href} target="_blank" rel="noreferrer" className="flex min-h-11 items-center justify-between gap-2 py-2 text-sm hover:text-primary">
                  <span><span className="font-semibold">{source.title}</span><span className="block text-on-surface-variant">{source.detail}</span></span>
                  <ArrowUpRight className="size-4 shrink-0" aria-hidden="true" />
                </a>
              </li>
            ))}
          </ul>
        </details>

        {error && <p role="alert" className="break-words text-sm text-error">{error}</p>}
        <div className="sticky bottom-0 z-10 flex flex-wrap items-center justify-end gap-2 border-t border-outline-variant bg-surface-container py-2">
          {progress && <p role="status" className="mr-auto text-sm text-on-surface-variant">{progress}</p>}
          <button type="button" className={button} onClick={close} disabled={saving}>Close</button>
          <button type="submit"
            disabled={saving || (mode === 'files' ? !files.length || files.some(item => !item.name.trim()) : !name.trim() || !url.trim())}
            className="min-h-11 rounded-lg bg-primary px-4 text-sm font-bold text-on-primary hover:bg-primary/85 disabled:opacity-50">
            {mode === 'files' ? files.length ? `Import ${files.length} ${files.length === 1 ? 'file' : 'files'}` : 'Import files' : 'Import link'}
          </button>
        </div>
      </form>
    </Modal>
  );
}
