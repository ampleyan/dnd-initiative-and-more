import React, { useState } from 'react';
import { UploadCloud } from 'lucide-react';
import { cn } from '../../lib/utils';
import { MappedEntity, processJson } from './helpers';
import { parseFoundryJournal } from '../../lib/adventureParser';
import { uuid } from '../../lib/utils';

interface FileDropZoneProps {
  onEntitiesParsed: (entities: MappedEntity[], campaignName?: string) => void;
}

export const FileDropZone = React.memo<FileDropZoneProps>(({ onEntitiesParsed }) => {
  const [isDragging, setIsDragging] = useState(false);
  const [isJournalFile, setIsJournalFile] = useState(false);
  const [error, setError] = useState('');

  async function importFile(file?: File) {
    if (!file) return;
    setError('');
    try {
      const content = await file.text();
      const json = JSON.parse(content);
      const entities = isJournalFile
        ? parseFoundryJournal(content).map((encounter): MappedEntity => ({
          id: encounter.id || uuid(),
          name: encounter.name,
          type: 'Encounter',
          format: 'Foundry Journal',
          status: 'detected',
          data: encounter,
        }))
        : await processJson(json);
      if (!entities.length) {
        setError(isJournalFile ? 'No encounter tables were found in this journal.' : 'No supported records were found in this file.');
        return;
      }
      onEntitiesParsed(entities);
    } catch {
      setError('Could not read the file. Choose a valid JSON export.');
    }
  }

  return (
    <div className="space-y-4">
      <label className="flex min-h-11 items-center gap-2 rounded-xl bg-surface-container-low px-3 text-sm">
        <input type="checkbox" checked={isJournalFile} onChange={event => setIsJournalFile(event.target.checked)} />
        Foundry journal mode
      </label>
      <label
        onDragOver={event => { event.preventDefault(); setIsDragging(true); }}
        onDragLeave={() => setIsDragging(false)}
        onDrop={event => { event.preventDefault(); setIsDragging(false); void importFile(event.dataTransfer.files[0]); }}
        className={cn(
          'relative flex min-h-28 cursor-pointer items-center justify-center gap-4 rounded-2xl border-2 border-dashed focus-within:ring-2 focus-within:ring-primary',
          isDragging ? 'border-primary bg-primary/5' : 'border-white/10 bg-surface-container-low hover:border-white/20',
        )}
      >
        <input type="file" accept=".json,application/json" aria-label="Choose a JSON file" className="sr-only"
          onChange={event => {
            const file = event.target.files?.[0];
            event.target.value = '';
            void importFile(file);
          }} />
        <UploadCloud className="size-5 text-primary" aria-hidden="true" />
        <span>
          <span className="block text-sm font-bold">Choose or drop a JSON file</span>
          <span className="text-xs text-on-surface-variant">
            {isJournalFile ? 'Foundry VTT journal export' : 'Character JSON, Improved Initiative, or supported 5etools files'}
          </span>
        </span>
      </label>
      {error && <p role="alert" className="text-sm text-error">{error}</p>}
    </div>
  );
});
FileDropZone.displayName = 'FileDropZone';
