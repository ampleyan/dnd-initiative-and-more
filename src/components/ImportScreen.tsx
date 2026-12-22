import { useSearchParams } from 'react-router-dom';
import React, { useState, useCallback } from 'react';
import {
  Link as LinkIcon,
  RefreshCw,
  ArrowRight,
  ChevronDown,
  ChevronLeft,
} from 'lucide-react';
import { cn } from '../lib/utils';
import { MonsterTemplate, Spell, Player, Encounter, ClassFeature, ParsedEncounter } from '../types';
import { AdventureImportModal } from './AdventureImportModal';
import type { CampaignImportInput } from '../types';
import { buildEncounterFromParsed } from '../lib/buildImportedEncounter';
import { matchCreatures } from '../lib/monsterMatcher';
import { DndBeyondImport, FileDropZone, EntitySelector, FoundryImport, processJson, MappedEntity } from './import';
import { api } from '../api/client';

interface ImportScreenProps {
  onImportMonsters: (monsters: MonsterTemplate[], stayOnPage?: boolean) => void | Promise<void>;
  onImportSpells: (spells: Spell[], stayOnPage?: boolean) => void | Promise<void>;
  onImportEncounters: (encounters: Encounter[], stayOnPage?: boolean) => void | Promise<void>;
  onCancel?: () => void;
  players: Player[];
  onImportPlayer: (dndBeyondId: string, cobaltSession?: string) => Promise<any>;
  onCreatePlayer?: (data: Partial<Player>) => Promise<Player>;
  onUpdatePlayer: (id: string, updates: Partial<Player>) => Promise<any>;
  onRemovePlayer: (id: string) => Promise<void>;
  monsters: MonsterTemplate[];
  spells?: Spell[];
  classFeatures: ClassFeature[];
  onImportEncountersFromAdventure: (encounters: Encounter[]) => void | Promise<void>;
  onImportCampaign?: (input: CampaignImportInput) => Promise<void>;
  onImportClassFeatures?: (features: ClassFeature[]) => void | Promise<void>;
  existingEncounters?: Encounter[];
  onImportScene?: (scene: { name: string; backgroundImg: string }) => void | Promise<void>;
  currentEncounterId?: string | null;
}

const QUICK_LINKS = [
  { label: 'MM Monsters',   url: 'https://raw.githubusercontent.com/5etools-mirror-3/5etools-src/main/data/bestiary/bestiary-mm.json',  tag: 'M' },
  { label: 'XMM Monsters',  url: 'https://raw.githubusercontent.com/5etools-mirror-3/5etools-src/main/data/bestiary/bestiary-xmm.json', tag: 'M' },
  { label: 'VGM Monsters',  url: 'https://raw.githubusercontent.com/5etools-mirror-3/5etools-src/main/data/bestiary/bestiary-vgm.json', tag: 'M' },
  { label: 'MTF Monsters',  url: 'https://raw.githubusercontent.com/5etools-mirror-3/5etools-src/main/data/bestiary/bestiary-mtf.json', tag: 'M' },
  { label: 'WBTW Monsters', url: 'https://raw.githubusercontent.com/5etools-mirror-3/5etools-src/refs/heads/main/data/bestiary/bestiary-wbtw.json', tag: 'M' },
  { label: 'PHB Spells',    url: 'https://raw.githubusercontent.com/5etools-mirror-3/5etools-src/main/data/spells/spells-phb.json',      tag: 'S' },
  { label: 'XGTE Spells',   url: 'https://raw.githubusercontent.com/5etools-mirror-3/5etools-src/main/data/spells/spells-xge.json',      tag: 'S' },
  { label: 'SRD Monsters',  url: 'https://api.open5e.com/v1/monsters/?format=json&limit=500', tag: 'M' },
  { label: 'SRD Spells',    url: 'https://api.open5e.com/v1/spells/?format=json&limit=500',   tag: 'S' },
];

export const ImportScreen: React.FC<ImportScreenProps> = ({
  onImportMonsters,
  onImportSpells,
  onImportEncounters,
  onCancel,
  players,
  onImportPlayer,
  onCreatePlayer,
  onUpdatePlayer,
  onRemovePlayer,
  monsters,
  spells,
  classFeatures,
  onImportEncountersFromAdventure,
  onImportCampaign,
  onImportClassFeatures,
  existingEncounters = [],
  onImportScene,
  currentEncounterId,
}) => {
  const [params] = useSearchParams();
  const [intent, setIntent] = useState(params.get('type') || '');
  const [selectedSource, setSelectedSource] = useState(params.get('source') || '');
  const sourceChoices = [
    { id: 'dndbeyond', label: 'D&D Beyond', intents: ['campaign', 'characters'] },
    { id: 'adventure', label: 'Adventure or journal', intents: ['campaign', 'encounters'] },
    { id: 'json', label: 'Local JSON file', intents: ['campaign', 'characters', 'library', 'encounters'] },
    { id: 'foundry', label: 'Foundry VTT', intents: ['campaign', 'characters', 'library', 'encounters'] },
    { id: 'url', label: 'Library URL', intents: ['library'] },
  ];
  const [suggestedCampaignName, setSuggestedCampaignName] = useState('');
  const [mappedEntities, setMappedEntities] = useState<MappedEntity[]>([]);
  const [urlSectionExpanded, setUrlSectionExpanded] = useState(true);
  const [urlError, setUrlError] = useState('');
  const [urlInput, setUrlInput] = useState('');
  const [selectedUrls, setSelectedUrls] = useState<Set<string>>(new Set());
  const [fetchingUrls, setFetchingUrls] = useState<Set<string>>(new Set());
  const [isFetchingUrl, setIsFetchingUrl] = useState(false);

  const addEntities = useCallback((newEntities: MappedEntity[], campaignName = '') => {
    if (campaignName) setSuggestedCampaignName(campaignName);
    const normalized = newEntities.map(entity => {
      if (entity.type !== 'Encounter' || !Array.isArray(entity.data?.creatures)) return entity;
      const parsed = entity.data as ParsedEncounter;
      const creatures = matchCreatures(parsed.creatures, monsters);
      const missing = creatures.filter(creature => !creature.matchedId).map(creature => `${creature.count} × ${creature.rawName}`);
      const encounter = buildEncounterFromParsed({ ...parsed, creatures }, monsters);
      const description = [encounter.description, missing.length ? `Creatures without a matched stat block: ${missing.join('; ')}.` : '']
        .filter(Boolean).join('\n\n');
      return { ...entity, data: { ...encounter, description } };
    });
    setMappedEntities(prev => [...prev, ...normalized]);
  }, [monsters]);

  const handleFoundryJournals = useCallback((encounters: ParsedEncounter[], worldName?: string) => {
    addEntities(encounters.map(encounter => ({
      id: encounter.id || Math.random().toString(36).slice(2),
      name: encounter.name,
      type: 'Encounter',
      format: 'Foundry Journal',
      status: 'detected',
      data: encounter,
    })), worldName);
  }, [addEntities]);

  const fetchSingleUrl = async (url: string) => {
    setFetchingUrls(prev => new Set([...prev, url]));
    try {
      const json = await api.proxy.fetch(url);
      const entities = await processJson(json as Parameters<typeof processJson>[0]);
      addEntities(entities);
    } catch (err) {
      setUrlError(err instanceof Error ? err.message : 'Could not load the source URL.');
    } finally {
      setFetchingUrls(prev => { const n = new Set(prev); n.delete(url); return n; });
    }
  };

  const handleFetchSelected = async () => {
    const urlsToFetch = [...selectedUrls];
    if (urlsToFetch.length === 0 && urlInput.trim()) {
      urlsToFetch.push(urlInput.trim());
      setUrlInput('');
    }
    if (urlsToFetch.length === 0) return;
    
    setUrlError('');
    setIsFetchingUrl(true);
    await Promise.all(urlsToFetch.map(fetchSingleUrl));
    setSelectedUrls(new Set());
    setIsFetchingUrl(false);
  };

  const handleImportEntity = useCallback(async (entity: MappedEntity) => {
    switch (entity.type) {
      case 'Monster': return onImportMonsters([entity.data as MonsterTemplate], true);
      case 'Spell': return onImportSpells([entity.data as Spell], true);
      case 'Encounter': return onImportEncounters([entity.data as Encounter], true);
      case 'Feature':
        if (!onImportClassFeatures) throw new Error('Class feature import is unavailable.');
        return onImportClassFeatures([entity.data as ClassFeature]);
      case 'Player': {
        const { importCobaltSession, ...player } = entity.data as Player & { importCobaltSession?: string };
        if (entity.format === 'D&D Beyond' && player.dndBeyondId) {
          return onImportPlayer(player.dndBeyondId, importCobaltSession).then(() => undefined);
        }
        if (!onCreatePlayer) throw new Error('Character import is unavailable.');
        return onCreatePlayer(player).then(() => undefined);
      }
      default: throw new Error('Unsupported import item.');
    }
  }, [onImportMonsters, onImportSpells, onImportEncounters, onImportClassFeatures, onCreatePlayer, onImportPlayer]);

  return (
    <div className="flex-1 flex flex-col text-white">
      <div className="flex-1 space-y-6 max-w-2xl mx-auto w-full">
        {/* Header */}
        <div className="flex items-center gap-3">
          {onCancel && (
            <button
              onClick={onCancel}
              className="flex items-center gap-1.5 px-3 py-2 bg-surface-container-high hover:bg-surface-bright text-outline hover:text-primary text-xs font-bold rounded-lg transition-all shrink-0"
            >
              <ChevronLeft className="w-4 h-4" /> Back
            </button>
          )}
          <h1 className="text-2xl font-headline font-bold tracking-tight">Import</h1>

        </div>

        <div className="space-y-3">
          <label className="block text-sm font-semibold">What are you importing?
            <select className="mt-1 block min-h-11 w-full rounded-lg border border-outline-variant bg-surface-container px-3 text-on-surface sm:max-w-sm"
              value={intent} onChange={event => {
                setIntent(event.target.value);
                setSelectedSource('');
              }}>
              <option value="">All import types</option>
              <option value="campaign">Campaign</option>
              <option value="characters">Characters</option>
              <option value="library">Monsters, spells and class features</option>
              <option value="encounters">Encounters</option>
            </select>
          </label>
          <div className="flex flex-wrap gap-2" aria-label="Import source" role="group">
            {sourceChoices.filter(source => !intent || source.intents.includes(intent)).map(source => (
              <button type="button" key={source.id} aria-pressed={selectedSource === source.id} onClick={() => setSelectedSource(source.id)}
                className={cn('min-h-11 rounded-lg border px-3 text-sm font-semibold',
                  selectedSource === source.id ? 'border-primary text-primary' : 'border-outline-variant text-on-surface hover:bg-surface-container-high')}>
                {source.label}
              </button>
            ))}
          </div>
          {!selectedSource && <p className="text-sm text-on-surface-variant">Choose a source to get started.</p>}
        </div>

        {selectedSource === 'adventure' && (
          <AdventureImportModal
            preferCampaign={intent === 'campaign'}
            inline
            isOpen={true}
            onClose={() => setSelectedSource('')}
            monsters={monsters}
            onImport={onImportEncountersFromAdventure}
            onImportAsCampaign={onImportCampaign}
            existingEncounters={existingEncounters}
          />
        )}

        {selectedSource === 'dndbeyond' && (
          <DndBeyondImport
            intent={intent === 'campaign' || intent === 'characters' ? intent : undefined}
            players={players}
            onStageEntities={addEntities}
            onUpdatePlayer={onUpdatePlayer}
            onRemovePlayer={onRemovePlayer}
          />
        )}

        {selectedSource === 'json' && (
          <FileDropZone onEntitiesParsed={addEntities} />
        )}

        {selectedSource === 'foundry' && (
          <FoundryImport
            onStageEntities={addEntities}
            onImportScene={onImportScene}
            currentEncounterId={currentEncounterId}
            onImportEncounters={handleFoundryJournals}
          />
        )}

        {/* ── Advanced: URL import (collapsed) ─────────────────────── */}
        {selectedSource === 'url' && <>
        <div className="rounded-2xl overflow-hidden bg-surface-container-low">
          <button
            onClick={() => setUrlSectionExpanded(v => !v)}
            className="w-full flex items-center justify-between px-4 py-3 hover:bg-white/5 transition-colors"
          >
            <div className="flex items-center gap-2">
              <LinkIcon className="w-3.5 h-3.5 text-outline" />
              <span className="text-xs font-bold text-outline uppercase tracking-widest">URL Import</span>
              <span className="text-[10px] text-outline/50">5etools bestiary, spells &amp; more</span>
            </div>
            <ChevronDown className={cn("w-4 h-4 text-outline transition-transform", urlSectionExpanded && "rotate-180")} />
          </button>

          {urlSectionExpanded && (
              <div className="px-4 pb-4 space-y-3 border-t border-white/5">
                <div className="grid grid-cols-2 gap-1.5 pt-3">
                  {QUICK_LINKS.map(link => {
                    const isSelected = selectedUrls.has(link.url);
                    const isFetching = fetchingUrls.has(link.url);
                    return (
                      <button
                        key={link.url}
                        onClick={() => setSelectedUrls(prev => { const n = new Set(prev); isSelected ? n.delete(link.url) : n.add(link.url); return n; })}
                        disabled={isFetching}
                        className={cn(
                          "flex items-center gap-2 px-2.5 py-2 rounded-lg text-left border transition-all",
                          isSelected ? "bg-primary/10 border-primary/40 text-on-surface" : "bg-black/20 border-white/5 text-outline hover:border-white/15 hover:text-on-surface",
                          isFetching && "opacity-60"
                        )}
                      >
                        {isFetching
                          ? <RefreshCw className="w-3 h-3 animate-spin shrink-0 text-primary" />
                          : <div className={cn("w-3 h-3 rounded border shrink-0 flex items-center justify-center transition-colors", isSelected ? "bg-primary border-primary" : "border-white/30")}>
                              {isSelected && <div className="w-1.5 h-1.5 rounded-sm bg-white" />}
                            </div>
                        }
                        <span className={`text-[9px] font-bold px-1 py-0.5 rounded shrink-0 ${link.tag === 'S' ? 'bg-violet-500/20 text-violet-300' : 'bg-red-500/20 text-red-300'}`}>{link.tag}</span>
                        <span className="text-[11px] truncate">{link.label}</span>
                      </button>
                    );
                  })}
                </div>
                <div className="flex gap-2 pt-1 border-t border-white/5">
                  <input
                    type="text"
                    value={urlInput}
                    onChange={e => setUrlInput(e.target.value)}
                    onKeyDown={e => { if (e.key === 'Enter' && urlInput) { setSelectedUrls(prev => new Set([...prev, urlInput])); setUrlInput(''); } }}
                    placeholder="Paste a custom URL and press Enter…"
                    className="flex-1 bg-black/20 border border-white/10 rounded-lg px-3 py-1.5 text-xs focus:outline-none focus:border-primary transition-colors"
                  />
                </div>
                <div className="flex items-center justify-between">
                  {selectedUrls.size > 0 && <span className="text-[11px] text-outline">{selectedUrls.size} source{selectedUrls.size > 1 ? 's' : ''} selected</span>}
                  <div className="flex gap-2 ml-auto">
                    {selectedUrls.size > 0 && <button onClick={() => setSelectedUrls(new Set())} className="text-xs text-outline hover:text-on-surface transition-colors">Clear</button>}
                    <button
                      onClick={handleFetchSelected}
                      disabled={(selectedUrls.size === 0 && !urlInput.trim()) || isFetchingUrl}
                      className="flex items-center gap-1.5 px-3 py-1.5 bg-primary text-on-primary rounded-lg font-bold text-xs disabled:opacity-50 transition-all"
                    >
                      {isFetchingUrl ? <RefreshCw className="w-3 h-3 animate-spin" /> : <ArrowRight className="w-3 h-3" />}
                      {isFetchingUrl ? `Fetching… (${fetchingUrls.size} left)` : selectedUrls.size > 0 ? `Fetch ${selectedUrls.size}` : 'Fetch URL'}
                    </button>
                  </div>
                </div>
              </div>
          )}
        </div>

        {urlError && <p role="alert" className="text-sm text-error">{urlError}</p>}
        </>}

        {mappedEntities.length > 0 && (
          <EntitySelector
            entities={mappedEntities}
            monsters={monsters}
            spells={spells}
            classFeatures={classFeatures}
            existingEncounters={existingEncounters}
            players={players}
            onImportEntity={handleImportEntity}
            preferCampaign={intent === 'campaign'}
            suggestedCampaignName={suggestedCampaignName}
            onImportCampaign={onImportCampaign}
            onClear={() => { setMappedEntities([]); setSuggestedCampaignName(''); }}
          />
        )}
      </div>
    </div>
  );
};
