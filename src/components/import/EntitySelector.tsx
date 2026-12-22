import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowLeft, ArrowRight, Check, RefreshCw } from 'lucide-react';
import { cn } from '../../lib/utils';
import { ImportReviewAction, MappedEntity, reviewImportEntities } from './helpers';
import { CampaignImportInput, ClassFeature, Encounter, MonsterTemplate, Player, Spell } from '../../types';
import { buildImportPreview, type ImportDiffStatus, type ImportSource } from '../../lib/importDiff';

interface EntitySelectorProps {
  entities: MappedEntity[];
  monsters: MonsterTemplate[];
  spells?: Spell[];
  classFeatures: ClassFeature[];
  existingEncounters: Encounter[];
  players: Player[];
  onImport?: (monsters: MonsterTemplate[], spells: Spell[], encounters: Encounter[], features: ClassFeature[], players: Player[]) => Promise<void> | void;
  onClear: () => void;
  onImportEntity?: (entity: MappedEntity) => Promise<void>;
  preferCampaign?: boolean;
  onImportCampaign?: (input: CampaignImportInput) => Promise<void>;
  suggestedCampaignName?: string;
}

const actionStyles: Record<ImportReviewAction, string> = {
  create: 'bg-emerald-500/10 text-emerald-400 border-emerald-500/20',
  update: 'bg-blue-500/10 text-blue-400 border-blue-500/20',
  skip: 'bg-white/5 text-outline border-white/10',
  invalid: 'bg-red-500/10 text-red-400 border-red-500/20',
  'needs-choice': 'bg-amber-500/10 text-amber-400 border-amber-500/20',
};

const entityStyles: Record<string, string> = {
  Monster: 'bg-red-500/10 text-red-400',
  Spell: 'bg-violet-500/10 text-violet-400',
  Feature: 'bg-amber-500/10 text-amber-400',
  Encounter: 'bg-blue-500/10 text-blue-400',
};

const diffStatusStyles: Record<ImportDiffStatus, string> = {
  new: 'bg-emerald-500/10 text-emerald-400 border-emerald-500/20',
  update: 'bg-blue-500/10 text-blue-400 border-blue-500/20',
  unchanged: 'bg-white/5 text-outline border-white/10',
};

function inferSource(format: string): ImportSource {
  if (/foundry/i.test(format)) return 'foundry';
  if (/d&d beyond|ddb/i.test(format)) return 'ddb';
  return 'manual';
}

function existingToMapped(monsters: MonsterTemplate[], spells: Spell[], encounters: Encounter[], features: ClassFeature[], players: Player[]): MappedEntity[] {
  return [
    ...monsters.map(m => ({ id: m.id, name: m.name, type: 'Monster', format: m.source ?? 'custom', status: 'detected' as const, data: m })),
    ...spells.map(s => ({ id: s.id, name: s.name, type: 'Spell', format: s.source ?? 'custom', status: 'detected' as const, data: s })),
    ...encounters.map(e => ({ id: e.id, name: e.name, type: 'Encounter', format: 'local', status: 'detected' as const, data: e })),
    ...features.map(f => ({ id: f.id, name: f.name, type: 'Feature', format: f.source ?? 'custom', status: 'detected' as const, data: f })),
    ...players.map(p => ({ id: p.id, name: p.name, type: 'Player', format: 'local', status: 'detected' as const, data: p })),
  ];
}

export const EntitySelector = React.memo<EntitySelectorProps>(({
  entities,
  monsters,
  spells,
  classFeatures,
  existingEncounters,
  players,
  onImport,
  onImportEntity,
  preferCampaign = false,
  onImportCampaign,
  suggestedCampaignName,
  onClear,
}) => {
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [isReviewing, setIsReviewing] = useState(false);
  const [isImporting, setIsImporting] = useState(false);
  const [importToCampaign, setImportToCampaign] = useState(preferCampaign);
  const [savedIds, setSavedIds] = useState<Set<string>>(new Set());
  const [result, setResult] = useState('');
  const [campaignName, setCampaignName] = useState('');
  const [importError, setImportError] = useState('');

  useEffect(() => {
    if (preferCampaign) setImportToCampaign(true);
  }, [preferCampaign]);

  useEffect(() => {
    if (suggestedCampaignName) {
      setImportToCampaign(true);
      setCampaignName(suggestedCampaignName);
    }
  }, [suggestedCampaignName]);
  const [choices, setChoices] = useState<Record<string, 'create' | 'update' | 'skip'>>({});
  const seenIdsRef = useRef<Set<string>>(new Set());

  useEffect(() => {
    const newIds = entities.filter(entity => !seenIdsRef.current.has(entity.id)).map(entity => entity.id);
    entities.forEach(entity => seenIdsRef.current.add(entity.id));
    if (newIds.length > 0) {
      setSelectedIds(previous => new Set([...previous, ...newIds]));
      setIsReviewing(false);
      setChoices({});
    }
  }, [entities]);

  const selectedEntities = useMemo(
    () => entities.filter(entity => selectedIds.has(entity.id)),
    [entities, selectedIds],
  );

  const diffPreview = useMemo(() => {
    if (entities.length === 0) return null;
    const source = inferSource(entities[0]?.format ?? '');
    const existingMapped = existingToMapped(monsters, spells ?? [], existingEncounters, classFeatures, players);
    return buildImportPreview(entities, existingMapped, { source, importedAt: new Date().toISOString() });
  }, [entities, monsters, spells, existingEncounters, classFeatures, players]);

  const diffByEntityId = useMemo(() => {
    const map = new Map<string, ImportDiffStatus>();
    if (diffPreview) diffPreview.items.forEach(item => map.set(item.entity.id, item.status));
    return map;
  }, [diffPreview]);

  const review = useMemo(
    () => reviewImportEntities(selectedEntities, { monsters, spells, encounters: existingEncounters, features: classFeatures, players }),
    [selectedEntities, monsters, spells, existingEncounters, classFeatures, players],
  );
  const unresolvedChoices = review.items.filter(item => item.action === 'needs-choice' && !choices[item.entity.id] &&
    !savedIds.has(item.entity.id) && (!importToCampaign || item.entity.type === 'Encounter' || item.entity.type === 'Player')).length;

  const getEffectiveAction = (action: ImportReviewAction, id: string): ImportReviewAction => {
    return action === 'needs-choice' ? choices[id] ?? action : action;
  };

  const reviewCounts = review.items.reduce((counts, item) => {
    counts[getEffectiveAction(item.action, item.entity.id)] += 1;
    return counts;
  }, { create: 0, update: 0, skip: 0, invalid: 0, 'needs-choice': 0 });

  const actionable = review.items.filter(item => {
    if (savedIds.has(item.entity.id) || (importToCampaign && item.entity.type !== 'Encounter' && item.entity.type !== 'Player')) return false;
    const action = getEffectiveAction(item.action, item.entity.id);
    return action === 'create' || action === 'update';
  });
  const hasCampaignRecords = selectedEntities.some(entity => entity.type === 'Encounter' || entity.type === 'Player');
  const hasLibraryRecords = selectedEntities.some(entity => entity.type !== 'Encounter' && entity.type !== 'Player');
  const campaignImportBlocked = Boolean(importToCampaign && onImportCampaign &&
    (!campaignName.trim() || !actionable.length));

  const toggleEntity = (id: string) => {
    setSelectedIds(previous => {
      const next = new Set(previous);
      next.has(id) ? next.delete(id) : next.add(id);
      return next;
    });
  };

  const handleConfirmImport = async () => {
    if (isImporting || unresolvedChoices > 0 || campaignImportBlocked) return;
    const approved = actionable.map(item => {
      const action = getEffectiveAction(item.action, item.entity.id);
      if (action !== 'update' || !item.matchingId) return item.entity;
      return { ...item.entity, data: { ...item.entity.data, id: item.matchingId } };
    });


    setIsImporting(true);
    setImportError('');
    setResult('');
    try {
      if (importToCampaign && onImportCampaign) {
        await onImportCampaign({
          name: campaignName.trim(),
          encounters: approved.filter(entity => entity.type === 'Encounter').map(entity => entity.data as Encounter),
          players: approved.filter(entity => entity.type === 'Player').map(entity => {
            const { importCobaltSession, ...player } = entity.data as Player & { importCobaltSession?: string };
            return player;
          }),
        });
        onClear();
      } else if (onImportEntity) {
        const failures: string[] = [];
        const completed: string[] = [];
        for (const entity of approved) {
          try {
            await onImportEntity(entity);
            completed.push(entity.id);
          } catch (error) {
            failures.push(`${entity.name}: ${error instanceof Error ? error.message : 'Import failed.'}`);
          }
        }
        setSavedIds(previous => new Set([...previous, ...completed]));
        setResult(`${completed.length} saved · ${failures.length} failed · ${reviewCounts.skip + reviewCounts.invalid} skipped`);
        if (failures.length) {
          setImportError(failures.join('\n'));
          return;
        }
      } else await onImport?.(
        approved.filter(entity => entity.type === 'Monster').map(entity => entity.data as MonsterTemplate),
        approved.filter(entity => entity.type === 'Spell').map(entity => entity.data as Spell),
        approved.filter(entity => entity.type === 'Encounter').map(entity => entity.data as Encounter),
        approved.filter(entity => entity.type === 'Feature').map(entity => entity.data as ClassFeature),
        approved.filter(entity => entity.type === 'Player').map(entity => entity.data as Player),
      );
      setSelectedIds(new Set());
      setChoices({});
      setIsReviewing(false);
    } catch (error) {
      setImportError(error instanceof Error ? error.message : 'Import failed.');
    } finally {
      setIsImporting(false);
    }
  };

  const clearSelection = () => {
    onClear();
    setSelectedIds(new Set());
    setChoices({});
    setIsReviewing(false);
  };

  return (
    <div className="bg-surface-container-low rounded-2xl border border-white/5 overflow-hidden">
      <div className="flex items-center justify-between px-4 py-3 border-b border-white/5">
        <div>
          <h3 className="text-sm font-bold">{isReviewing ? 'Review & import' : 'Select data'}</h3>
          <p className="text-[10px] text-outline">{selectedEntities.length} selected of {entities.length}</p>
        </div>
        {!isReviewing && onImportCampaign && entities.some(entity => entity.type !== 'Encounter' && entity.type !== 'Player') &&
          entities.some(entity => entity.type === 'Encounter' || entity.type === 'Player') && (
          <button type="button" className="text-xs font-semibold text-primary"
            onClick={() => setSelectedIds(new Set(entities.filter(entity => entity.type === 'Encounter' || entity.type === 'Player').map(entity => entity.id)))}>
            Select encounters and characters
          </button>
        )}
        {!isReviewing && entities.length > 0 && (
          <button
            onClick={() => setSelectedIds(selectedIds.size === entities.length ? new Set() : new Set(entities.map(entity => entity.id)))}
            className="text-[10px] text-outline hover:text-on-surface transition-colors font-bold"
          >
            {selectedIds.size === entities.length ? 'Deselect all' : 'Select all'}
          </button>
        )}
      </div>

      {!isReviewing ? (
        <div className="max-h-72 overflow-y-auto">
          {entities.map(entity => {
            const isSelected = selectedIds.has(entity.id);
            const diffStatus = diffByEntityId.get(entity.id);
            return (
              <button
                key={entity.id}
                type="button"
                onClick={() => toggleEntity(entity.id)}
                className={cn(
                  'w-full flex items-center gap-3 px-4 py-2.5 text-left border-b border-white/5 transition-colors hover:bg-white/5',
                  !isSelected && 'opacity-45',
                )}
              >
                <span className={cn('w-4 h-4 rounded border flex items-center justify-center shrink-0', isSelected ? 'border-primary bg-primary' : 'border-white/30')}>
                  {isSelected && <Check className="w-3 h-3 text-white" />}
                </span>
                <span className="text-sm font-medium flex-1 truncate">{entity.name}</span>
                {diffStatus && (
                  <span className={cn('text-[9px] font-bold px-1.5 py-0.5 rounded border uppercase tracking-wider', diffStatusStyles[diffStatus])}>
                    {diffStatus}
                  </span>
                )}
                <span className={cn('text-[9px] font-bold px-1.5 py-0.5 rounded uppercase tracking-wider', entityStyles[entity.type] ?? 'bg-white/5 text-outline')}>
                  {entity.type}
                </span>
              </button>
            );
          })}
        </div>
      ) : (
        <div className="max-h-80 overflow-y-auto">
          <div className="grid grid-cols-5 gap-px bg-white/5 border-b border-white/5">
            {([
              ['Create', reviewCounts.create, 'text-emerald-400'],
              ['Update', reviewCounts.update, 'text-blue-400'],
              ['Choice', reviewCounts['needs-choice'], 'text-amber-400'],
              ['Skip', reviewCounts.skip, 'text-outline'],
              ['Invalid', reviewCounts.invalid, 'text-red-400'],
            ] as const).map(([label, count, color]) => (
              <div key={label} className="bg-surface-container-low px-2 py-2 text-center">
                <div className={cn('text-sm font-bold', color)}>{count}</div>
                <div className="text-[9px] uppercase tracking-wider text-outline">{label}</div>
              </div>
            ))}
          </div>
          {review.items.map(item => {
            const action = getEffectiveAction(item.action, item.entity.id);
            return (
              <div key={item.entity.id} className="px-4 py-3 border-b border-white/5">
                <div className="flex items-center gap-2">
                  <span className="text-sm font-medium flex-1 truncate">{item.entity.name}</span>
                  <span className={cn('text-[9px] font-bold px-1.5 py-0.5 rounded border uppercase tracking-wider', actionStyles[action])}>{savedIds.has(item.entity.id) ? 'Saved' : action}</span>
                </div>
                <p className="mt-1 text-[10px] text-outline">{item.reason}</p>
                {item.action === 'needs-choice' && (
                  <div className="mt-2 flex gap-2">
                    {(['create', 'update', 'skip'] as const).map(choice => (
                      <button
                        key={choice}
                        type="button"
                        onClick={() => setChoices(previous => ({ ...previous, [item.entity.id]: choice }))}
                        className={cn(
                          'px-2 py-1 rounded text-[10px] font-bold capitalize border transition-colors',
                          choices[item.entity.id] === choice ? actionStyles[choice] : 'border-white/10 text-outline hover:text-white',
                        )}
                      >
                        {choice}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {onImportCampaign && (hasCampaignRecords || importToCampaign) && (
        <div className="space-y-2 border-t border-outline-variant/20 px-4 py-3">
          <label className="flex min-h-10 items-center gap-2 text-sm font-semibold">
            <input type="checkbox" checked={importToCampaign} onChange={event => {
              setImportToCampaign(event.target.checked);
              if (event.target.checked) {
                setSelectedIds(new Set(selectedEntities.filter(entity => entity.type === 'Encounter' || entity.type === 'Player').map(entity => entity.id)));
              }
            }} />
            Create a campaign from this import
          </label>
          {importToCampaign && <>
            <label className="block text-sm">Campaign name
              <input value={campaignName} onChange={event => setCampaignName(event.target.value)}
                className="mt-1 block min-h-11 w-full rounded-lg bg-surface-container-high px-3" />
            </label>
            {hasLibraryRecords && <p className="text-sm text-on-surface-variant">This campaign includes the selected characters and encounters. Library entries can be imported separately.</p>}
          </>}
        </div>
      )}
      {result && <p role="status" className="px-4 py-2 text-sm text-on-surface">{result}</p>}
      {importError && <p role="alert" className="whitespace-pre-line px-4 py-2 text-sm text-error">{importError}</p>}

      <div className="flex items-center justify-between px-4 py-3 bg-black/20">
        <button onClick={isReviewing ? () => setIsReviewing(false) : clearSelection} className="text-xs font-bold text-outline hover:text-white transition-colors flex items-center gap-1">
          {isReviewing && <ArrowLeft className="w-3.5 h-3.5" />}
          {isReviewing ? 'Back to selection' : 'Clear all'}
        </button>
        {isReviewing ? (
          <button
            onClick={handleConfirmImport}
            disabled={isImporting || unresolvedChoices > 0 || campaignImportBlocked || actionable.length === 0}
            className={cn('px-5 py-2 rounded-lg font-bold text-sm transition-all flex items-center gap-2', unresolvedChoices === 0 ? 'bg-primary text-on-primary hover:opacity-90' : 'bg-white/5 text-outline cursor-not-allowed')}
          >
            {isImporting ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <Check className="w-3.5 h-3.5" />}
            {isImporting ? 'Importing…' : unresolvedChoices > 0 ? `Choose ${unresolvedChoices} action${unresolvedChoices === 1 ? '' : 's'}` : importToCampaign ? 'Import campaign' : 'Confirm import'}
          </button>
        ) : (
          <button
            onClick={() => setIsReviewing(true)}
            disabled={selectedEntities.length === 0}
            className={cn('px-5 py-2 rounded-lg font-bold text-sm transition-all flex items-center gap-2', selectedEntities.length > 0 ? 'bg-primary text-on-primary hover:opacity-90' : 'bg-white/5 text-outline cursor-not-allowed')}
          >
            Review & import <ArrowRight className="w-3.5 h-3.5" />
          </button>
        )}
      </div>
    </div>
  );
});

EntitySelector.displayName = 'EntitySelector';
