import React, { useState, useRef, useCallback } from 'react';
import { Link, Upload, FileText, AlertTriangle, CheckSquare, Square, Loader2, ScrollText, ChevronDown, ChevronRight, BookOpen, Search, Swords, User, HelpCircle } from 'lucide-react';
import { api } from '../api/client';
import { Modal } from './Modal';
import { parseMarkdown, parseFoundryJournal } from '../lib/adventureParser';
import { buildEncounterFromParsed, importedCreatureKey } from '../lib/buildImportedEncounter';
import { matchCreatures } from '../lib/monsterMatcher';
import { cn } from '../lib/utils';
import type { CampaignImportInput, MonsterTemplate, ParsedEncounter, ParsedCreature, Encounter } from '../types';

interface FiveToolsChapter {
  index: number;
  name: string;
  chapterNum: number | null;
  type: string;
}

interface FiveToolsMeta {
  meta: { id: string; name: string; author: string; level: { start: number; end: number }; published: string; storyline: string };
  summary: string;
  mapImage: string;
  maps: { name: string; url: string }[];
  chapters: FiveToolsChapter[];
}

interface AdventureImportModalProps {
  isOpen: boolean;
  onClose: () => void;
  monsters: MonsterTemplate[];
  onImport: (encounters: Encounter[]) => void | Promise<void>;
  onImportAsCampaign?: (input: CampaignImportInput) => Promise<void>;
  existingEncounters?: Encounter[];
  /** When true, renders content inline without the <Modal> wrapper */
  inline?: boolean;
  preferCampaign?: boolean;
}

type SourceType = 'url' | 'upload' | 'foundry' | 'paste' | '5etools';
type Step = 'source' | 'review';

type CreatureRole = 'combatant' | 'npc' | 'uncertain';

interface ReviewEncounter extends ParsedEncounter {
  selected: boolean;
  creatureOverrides: Record<string, string>;
  roleOverrides: Record<string, CreatureRole>;
  countOverrides: Record<string, number>;
}

const ROLE_CYCLE: CreatureRole[] = ['combatant', 'npc', 'uncertain'];

function RoleBadge({ role, onClick }: { role: CreatureRole; onClick: (e: React.MouseEvent) => void }) {
  if (role === 'combatant') return (
    <button
      onClick={onClick}
      title="Enemy — click to change"
      className="shrink-0 flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-bold bg-red-500/15 text-red-400 hover:bg-red-500/25 transition-colors"
    >
      <Swords className="w-3 h-3" /> Enemy
    </button>
  );
  if (role === 'npc') return (
    <button
      onClick={onClick}
      title="NPC — click to change"
      className="shrink-0 flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-bold bg-blue-500/15 text-blue-400 hover:bg-blue-500/25 transition-colors"
    >
      <User className="w-3 h-3" /> NPC
    </button>
  );
  return (
    <button
      onClick={onClick}
      title="Uncertain — click to change"
      className="shrink-0 flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-bold bg-white/10 text-outline hover:bg-white/15 transition-colors"
    >
      <HelpCircle className="w-3 h-3" /> ?
    </button>
  );
}

export const AdventureImportModal: React.FC<AdventureImportModalProps> = ({
  isOpen,
  onClose,
  monsters,
  onImport,
  onImportAsCampaign,
  existingEncounters = [],
  inline = false,
  preferCampaign = false,
}) => {
  const [step, setStep] = useState<Step>('source');
  const [source, setSource] = useState<SourceType>('5etools');
  const [url, setUrl] = useState('');
  const [pasteText, setPasteText] = useState('');
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [campaignName, setCampaignName] = useState('');
  const [campaignLore, setCampaignLore] = useState('');
  const [campaignMap, setCampaignMap] = useState('');
  const [chapterNotes, setChapterNotes] = useState<Record<string, string>>({});
  const [asCampaign, setAsCampaign] = useState(preferCampaign);
  const [error, setError] = useState<string | null>(null);
  const [reviewLibrary, setReviewLibrary] = useState<MonsterTemplate[]>([]);
  const [reviewEncounters, setReviewEncounters] = useState<ReviewEncounter[]>([]);
  const [fileName, setFileName] = useState<string | null>(null);
  const [expandedDescs, setExpandedDescs] = useState<Set<number>>(new Set());
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [fiveToolsId, setFiveToolsId] = useState('wbtw');
  const [fiveToolsMeta, setFiveToolsMeta] = useState<FiveToolsMeta | null>(null);
  const [fiveToolsMetaLoading, setFiveToolsMetaLoading] = useState(false);
  const [fiveToolsMetaError, setFiveToolsMetaError] = useState<string | null>(null);
  const [fiveToolsSelectedChapters, setFiveToolsSelectedChapters] = useState<Set<number>>(new Set());

  const reset = useCallback(() => {
    setStep('source');
    setSource('5etools');
    setUrl('');
    setPasteText('');
    setLoading(false);
    setError(null);
    setReviewEncounters([]);
    setCampaignName('');
    setCampaignLore('');
    setCampaignMap('');
    setChapterNotes({});
    setAsCampaign(preferCampaign);
    setFileName(null);
    setExpandedDescs(new Set());
    if (fileInputRef.current) fileInputRef.current.value = '';
    setFiveToolsId('wbtw');
    setFiveToolsMeta(null);
    setFiveToolsMetaLoading(false);
    setFiveToolsMetaError(null);
    setFiveToolsSelectedChapters(new Set());
  }, [preferCampaign]);

  const handleClose = useCallback(() => {
    reset();
    onClose();
  }, [onClose, reset]);

  const processEncounters = useCallback((parsed: ParsedEncounter[], library = monsters) => {
    setReviewLibrary(library);
    const matched = parsed.map(enc => {
      const creatures = matchCreatures(enc.creatures, library);
      return {
        ...enc,
        creatures,
        selected: !enc.requiresReview && (!creatures.some(creature => creature.strictMatch) || creatures.some(creature => creature.role === 'combatant' && creature.matchedId)),
        creatureOverrides: {} as Record<string, string>,
        roleOverrides: {} as Record<string, CreatureRole>,
        countOverrides: {},
      };
    });
    setReviewEncounters(matched);
    setStep('review');
  }, [monsters]);

  const loadFiveToolsMeta = useCallback(async () => {
    if (!fiveToolsId.trim()) return;
    setFiveToolsMetaError(null);
    setFiveToolsMetaLoading(true);
    setFiveToolsMeta(null);
    setFiveToolsSelectedChapters(new Set());
    try {
      const data = await api.adventures.fetchMeta(fiveToolsId.trim()) as FiveToolsMeta;
      setFiveToolsMeta(data);
      setCampaignName(data.meta.name);
      setCampaignLore(data.summary);
      setCampaignMap(data.mapImage ?? '');
    } catch (err) {
      setFiveToolsMetaError(err instanceof Error ? err.message : 'Failed to load adventure');
    } finally {
      setFiveToolsMetaLoading(false);
    }
  }, [fiveToolsId]);

  const reviewWithStatBlocks = useCallback((encounters: ParsedEncounter[], statBlocks: MonsterTemplate[] = []) => {
    const localKeys = new Set(monsters.map(monster => `${monster.source?.toLowerCase()}:${monster.name.trim().toLowerCase()}`));
    const exactFallbacks = new Map(statBlocks
      .filter(monster => !localKeys.has(`${monster.source?.toLowerCase()}:${monster.name.trim().toLowerCase()}`))
      .map(monster => [monster.id, monster]));
    processEncounters(encounters, [...monsters, ...exactFallbacks.values()]);
  }, [monsters, processEncounters]);

  const handleDetect = useCallback(async () => {
    setError(null);
    setChapterNotes({});
    setLoading(true);
    try {
      if (source === 'url') {
        const data = await api.adventures.parseUrl(url) as { encounters: ParsedEncounter[]; statBlocks?: MonsterTemplate[] };
        if (!Array.isArray(data?.encounters)) throw new Error('Unexpected server response');
        reviewWithStatBlocks(data.encounters, data.statBlocks);
      } else if (source === 'upload' || source === 'foundry') {
        const file = fileInputRef.current?.files?.[0];
        if (!file) throw new Error('No file selected');
        const text = await file.text();
        processEncounters(source === 'upload' ? parseMarkdown(text) : parseFoundryJournal(text));
      } else if (source === '5etools') {
        if (!fiveToolsMeta) throw new Error('Load an adventure first');
        if (fiveToolsSelectedChapters.size === 0) throw new Error('Select at least one chapter');
        const allEncounters: ParsedEncounter[] = [];
        const statBlocks: MonsterTemplate[] = [];
        const notes: Record<string, string> = Object.create(null);
        for (const chIdx of Array.from(fiveToolsSelectedChapters).sort((a, b) => a - b)) {
          const data = await api.adventures.fetchChapter(fiveToolsMeta.meta.id.toLowerCase(), chIdx) as {
            name: string; overview?: string; encounters: ParsedEncounter[]; statBlocks?: MonsterTemplate[];
          };
          allEncounters.push(...(data.encounters || []));
          statBlocks.push(...(data.statBlocks || []));
          if (data.overview?.trim()) notes[data.name] = data.overview;
        }
        setChapterNotes(notes);
        reviewWithStatBlocks(allEncounters, statBlocks);
      } else {
        if (!pasteText.trim()) throw new Error('No text to parse');
        processEncounters(parseMarkdown(pasteText));
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'An error occurred');
    } finally {
      setLoading(false);
    }
  }, [source, url, pasteText, processEncounters, reviewWithStatBlocks, fiveToolsMeta, fiveToolsSelectedChapters]);

  const toggleEncounter = useCallback((idx: number) => {
    setReviewEncounters(prev =>
      prev.map((enc, i) => i === idx ? { ...enc, selected: !enc.selected } : enc)
    );
  }, []);

  const setCreatureOverride = useCallback((encIdx: number, rawName: string, monsterId: string) => {
    setReviewEncounters(prev =>
      prev.map((enc, i) =>
        i === encIdx
          ? { ...enc, creatureOverrides: { ...enc.creatureOverrides, [rawName]: monsterId } }
          : enc
      )
    );
  }, []);

  const setRoleOverride = useCallback((encIdx: number, rawName: string, role: CreatureRole) => {
    setReviewEncounters(prev => prev.map((enc, i) =>
      i === encIdx
        ? { ...enc, roleOverrides: { ...enc.roleOverrides, [rawName]: role } }
        : enc
    ));
  }, []);

  const handleImport = useCallback(async () => {
    setSaving(true);
    setError(null);
    try {
      const selected = reviewEncounters.filter(e => e.selected);
      const built = selected.map(e => buildEncounterFromParsed(e, reviewLibrary, e.creatureOverrides, e.roleOverrides, e.countOverrides));
      const empty = selected.find((encounter, index) => encounter.creatures.some(creature => creature.strictMatch) && built[index].combatants.length === 0);
      if (empty) throw new Error(`${empty.name} has no approved combatants. Match and approve a creature or deselect this encounter.`);

      if (asCampaign && onImportAsCampaign) {
        const chapterGroups = new Map(Object.entries(chapterNotes).map(([name, notes]) => [name, { name, notes, encounters: [] as Encounter[] }]));
        for (let i = 0; i < selected.length; i++) {
          const name = selected[i].chapter ?? 'Imported';
          const chapter = chapterGroups.get(name) ?? { name, notes: '', encounters: [] };
          chapter.encounters.push(built[i]);
          chapterGroups.set(name, chapter);
        }
        await onImportAsCampaign({
          name: campaignName.trim(),
          description: campaignLore.trim(),
          mapImage: campaignMap.trim(),
          chapters: [...chapterGroups.values()],
        });
      } else {
        await onImport(built);
      }
      handleClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Import failed');
    } finally {
      setSaving(false);
    }
  }, [reviewEncounters, reviewLibrary, onImport, onImportAsCampaign, handleClose, campaignName, campaignLore, campaignMap, chapterNotes, asCampaign]);

  const selectedCount = reviewEncounters.filter(e => e.selected).length;
  const chapterNoteCount = Object.keys(chapterNotes).length;
  const importingCampaign = Boolean(onImportAsCampaign && asCampaign);
  const canImport = importingCampaign
    ? Boolean(campaignName.trim()) && (selectedCount > 0 || chapterNoteCount > 0)
    : selectedCount > 0;

  const existingEncounterNames = React.useMemo(
    () => new Set(existingEncounters.map(e => e.name.trim().toLowerCase())),
    [existingEncounters]
  );

  const duplicateCount = reviewEncounters.filter(e => existingEncounterNames.has(e.name.trim().toLowerCase())).length;

  const hasUnmatched = (enc: ReviewEncounter) =>
    enc.creatures.some(c => !c.matchedId && !enc.creatureOverrides[importedCreatureKey(c)]);

  const isDetectDisabled =
    loading ||
    (source === 'url' && !url.trim()) ||
    (source === 'paste' && !pasteText.trim()) ||
    ((source === 'upload' || source === 'foundry') && !fileName) ||
    (source === '5etools' && fiveToolsSelectedChapters.size === 0);

  const content = (
    <>
      {step === 'source' && (
        <div className="space-y-6">
          {/* Source type tabs — hidden in inline/5etools-only mode */}
          {!inline && (
            <div className="flex gap-2 flex-wrap">
            {(['5etools', 'url', 'upload', 'foundry', 'paste'] as SourceType[]).map(s => {
              const icons = { '5etools': BookOpen, url: Link, upload: Upload, foundry: ScrollText, paste: FileText };
              const labels = { '5etools': '5etools', url: 'URL', upload: 'Markdown', foundry: 'Foundry JSON', paste: 'Paste' };
              const Icon = icons[s];
              return (
                <button
                  key={s}
                  onClick={() => setSource(s)}
                  className={cn(
                    'flex-1 flex flex-col items-center gap-2 py-3 px-2 rounded-xl border text-xs font-medium transition-colors',
                    source === s
                      ? 'bg-primary/10 border-primary text-primary'
                      : 'border-outline-variant/20 text-outline hover:bg-surface-container-high hover:text-on-surface'
                  )}
                >
                  <Icon className="w-5 h-5" />
                  {labels[s]}
                </button>
              );
            })}
            </div>
          )}

          {source === '5etools' && (
            <div className="space-y-3">
              <div className="flex gap-2">
                <input
                  type="text"
                  value={fiveToolsId}
                  onChange={e => { setFiveToolsId(e.target.value); setFiveToolsMeta(null); setFiveToolsMetaError(null); }}
                  onKeyDown={e => e.key === 'Enter' && loadFiveToolsMeta()}
                  placeholder="Adventure ID (e.g. wbtw)"
                  className="flex-1 px-4 py-2.5 rounded-xl bg-surface-container-high border border-outline-variant/20 text-on-surface placeholder:text-outline text-sm focus:outline-none focus:ring-2 focus:ring-primary"
                />
                <button
                  onClick={loadFiveToolsMeta}
                  disabled={fiveToolsMetaLoading || !fiveToolsId.trim()}
                  className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-surface-container-highest border border-outline-variant/20 text-on-surface text-sm font-medium hover:bg-primary/10 hover:text-primary hover:border-primary transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  {fiveToolsMetaLoading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Search className="w-4 h-4" />}
                  Load
                </button>
              </div>

              {fiveToolsMetaError && (
                <div className="px-4 py-3 rounded-xl bg-error/10 border border-error/20 text-error text-sm">
                  {fiveToolsMetaError}
                </div>
              )}

              {fiveToolsMeta && (
                <div className="space-y-3">
                  <div className="px-4 py-3 rounded-xl bg-surface-container-highest border border-outline-variant/20 space-y-1">
                    <p className="font-semibold text-on-surface text-sm">{fiveToolsMeta.meta.name}</p>
                    <p className="text-xs text-outline">
                      {fiveToolsMeta.meta.author} · Levels {fiveToolsMeta.meta.level?.start}–{fiveToolsMeta.meta.level?.end} · {fiveToolsMeta.meta.published?.slice(0, 4)}
                    </p>
                    {fiveToolsMeta.summary && (
                      <p className="text-xs text-outline/80 leading-relaxed mt-2 line-clamp-4">
                        {fiveToolsMeta.summary}
                      </p>
                    )}
                  </div>

                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between">
                      <p className="text-xs font-bold uppercase tracking-widest text-outline">Chapters</p>
                      <button
                        onClick={() => {
                          const chapterIndices = fiveToolsMeta.chapters
                            .filter(c => c.type === 'chapter')
                            .map(c => c.index);
                          setFiveToolsSelectedChapters(
                            fiveToolsSelectedChapters.size === chapterIndices.length
                              ? new Set()
                              : new Set(chapterIndices)
                          );
                        }}
                        className="text-xs text-primary hover:underline"
                      >
                        {fiveToolsSelectedChapters.size === fiveToolsMeta.chapters.filter(c => c.type === 'chapter').length ? 'Deselect all' : 'Select all'}
                      </button>
                    </div>
                    <div className="max-h-48 overflow-y-auto space-y-1">
                      {fiveToolsMeta.chapters.map(ch => {
                        const isSelected = fiveToolsSelectedChapters.has(ch.index);
                        const label = ch.chapterNum != null ? `Ch. ${ch.chapterNum}: ${ch.name}` : ch.name;
                        return (
                          <button
                            key={ch.index}
                            onClick={() => {
                              setFiveToolsSelectedChapters(prev => {
                                const next = new Set(prev);
                                next.has(ch.index) ? next.delete(ch.index) : next.add(ch.index);
                                return next;
                              });
                            }}
                            className={cn(
                              'w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-left text-sm transition-colors',
                              isSelected
                                ? 'bg-primary/10 text-primary'
                                : 'hover:bg-surface-container-highest text-on-surface'
                            )}
                          >
                            {isSelected
                              ? <CheckSquare className="w-4 h-4 flex-shrink-0" />
                              : <Square className="w-4 h-4 flex-shrink-0 text-outline" />
                            }
                            <span className={cn(ch.type !== 'chapter' && 'text-outline')}>{label}</span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>
              )}
            </div>
          )}

          {source === 'url' && (
            <div className="space-y-2">
              <label className="text-sm font-medium text-on-surface">Adventure URL</label>
              <input
                type="url"
                value={url}
                onChange={e => setUrl(e.target.value)}
                placeholder="https://5e.tools/adventure.html#wbtw,4c"
                className="w-full px-4 py-2.5 rounded-xl bg-surface-container-high border border-outline-variant/20 text-on-surface placeholder:text-outline text-sm focus:outline-none focus:ring-2 focus:ring-primary"
              />
            </div>
          )}

          {(source === 'upload' || source === 'foundry') && (
            <div className="space-y-2">
              <label className="text-sm font-medium text-on-surface">
                {source === 'upload' ? 'Markdown File (.md, .txt)' : 'Foundry Journal JSON (.json)'}
              </label>
              <div
                onClick={() => fileInputRef.current?.click()}
                className="w-full flex flex-col items-center justify-center gap-2 py-8 rounded-xl border-2 border-dashed border-outline-variant/30 text-outline hover:border-primary/50 hover:text-primary cursor-pointer transition-colors"
              >
                <Upload className="w-6 h-6" />
                <span className="text-sm">Click to select {source === 'upload' ? 'Markdown' : 'JSON'} file</span>
                <span className="text-xs text-outline font-mono">
                  {fileName ?? 'No file selected'}
                </span>
              </div>
              <input
                ref={fileInputRef}
                type="file"
                accept={source === 'upload' ? '.md,.txt' : '.json'}
                className="hidden"
                onChange={e => { 
                  setError(null); 
                  setFileName(e.target.files?.[0]?.name ?? null); 
                }}
              />
            </div>
          )}

          {source === 'paste' && (
            <div className="space-y-2">
              <label className="text-sm font-medium text-on-surface">Markdown Text</label>
              <textarea
                value={pasteText}
                onChange={e => setPasteText(e.target.value)}
                placeholder="Paste your adventure markdown here..."
                rows={8}
                className="w-full px-4 py-3 rounded-xl bg-surface-container-high border border-outline-variant/20 text-on-surface placeholder:text-outline text-sm focus:outline-none focus:ring-2 focus:ring-primary resize-none"
              />
            </div>
          )}

          {error && (
            <div className="px-4 py-3 rounded-xl bg-error/10 border border-error/20 text-error text-sm">
              {error}
            </div>
          )}

          <button
            onClick={handleDetect}
            disabled={isDetectDisabled}
            className="w-full py-3 rounded-xl bg-primary text-on-primary font-semibold text-sm disabled:opacity-50 disabled:cursor-not-allowed hover:opacity-90 transition-opacity flex items-center justify-center gap-2"
          >
            {loading ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                Detecting Encounters...
              </>
            ) : (
              'Detect Encounters'
            )}
          </button>
        </div>
      )}

      {step === 'review' && (
        <div className="space-y-4">
          {onImportAsCampaign && (
            <div className="space-y-3 rounded-lg border border-outline-variant p-3">
              <label className="block text-sm">Import destination
                <select value={asCampaign ? 'campaign' : 'encounters'} onChange={event => setAsCampaign(event.target.value === 'campaign')}
                  className="mt-1 min-h-11 w-full rounded-lg bg-surface-container-high px-3">
                  <option value="encounters">Encounter library</option>
                  <option value="campaign">New campaign</option>
                </select>
              </label>
              {asCampaign && <>
                <label className="block text-sm">Campaign name
                  <input value={campaignName} onChange={event => setCampaignName(event.target.value)}
                    className="mt-1 min-h-11 w-full rounded-lg bg-surface-container-high px-3" />
                </label>
                <label className="block text-sm">Adventure summary / lore
                  <textarea rows={4} value={campaignLore} onChange={event => setCampaignLore(event.target.value)}
                    className="mt-1 w-full rounded-lg bg-surface-container-high p-3" />
                </label>
                {Boolean(fiveToolsMeta?.maps?.length) && <label className="block text-sm">Map from 5etools
                  <select value={fiveToolsMeta?.maps.some(map => map.url === campaignMap) ? campaignMap : ''}
                    onChange={event => setCampaignMap(event.target.value)}
                    className="mt-1 min-h-11 w-full rounded-lg bg-surface-container-high px-3">
                    <option value="">Choose a map</option>
                    {fiveToolsMeta?.maps.map(map => <option key={map.url} value={map.url}>{map.name}</option>)}
                  </select>
                </label>}
                <label className="block text-sm">Map image URL <span className="text-on-surface-variant">(optional)</span>
                  <input value={campaignMap} onChange={event => setCampaignMap(event.target.value)}
                    className="mt-1 min-h-11 w-full rounded-lg bg-surface-container-high px-3" />
                </label>
                {chapterNoteCount > 0 && <p className="text-sm text-on-surface-variant">
                  Chapter overviews will be saved as session notes for {chapterNoteCount} {chapterNoteCount === 1 ? 'chapter' : 'chapters'}.
                </p>}
              </>}
            </div>
          )}
          <div className="flex items-center justify-between">
            <p className="text-sm text-outline">
              Found {reviewEncounters.length} encounter{reviewEncounters.length !== 1 ? 's' : ''}
            </p>
            <div className="flex items-center gap-4">
              <button
                onClick={() => {
                  const selectAll = selectedCount < reviewEncounters.length;
                  setReviewEncounters(prev => prev.map(e => ({ ...e, selected: selectAll })));
                }}
                className="text-sm text-primary hover:underline"
              >
                {selectedCount === reviewEncounters.length ? 'Deselect all' : 'Select all'}
              </button>
              <button
                onClick={() => setStep('source')}
                className="text-sm text-primary hover:underline"
              >
                Back
              </button>
            </div>
          </div>
            {reviewEncounters.some(encounter => encounter.creatures.some(creature => creature.strictMatch)) && (
              <p className="text-sm text-on-surface-variant">
                Only approved combatants with a matched stat block are added. Conditional scenes start unchecked. Check uncertain creatures and quantities before importing.
              </p>
            )}

          {duplicateCount > 0 && (
            <div className="flex items-start gap-2.5 px-3.5 py-3 rounded-xl bg-amber-500/10 border border-amber-500/25 text-amber-300">
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
              <div className="flex-1 min-w-0">
                <p className="text-xs leading-relaxed">
                  <span className="font-bold">{duplicateCount} encounter{duplicateCount > 1 ? 's' : ''}</span> already exist{duplicateCount === 1 ? 's' : ''} with the same name.
                </p>
              </div>
              <button
                onClick={() =>
                  setReviewEncounters(prev =>
                    prev.map(e =>
                      existingEncounterNames.has(e.name.trim().toLowerCase())
                        ? { ...e, selected: false }
                        : e
                    )
                  )
                }
                className="shrink-0 px-3 py-1.5 rounded-lg bg-amber-500/20 hover:bg-amber-500/30 text-amber-300 text-[10px] font-bold uppercase tracking-wider transition-colors whitespace-nowrap"
              >
                Deselect Duplicates
              </button>
            </div>
          )}

          <div className="space-y-3">
            {reviewEncounters.map((enc, encIdx) => {
              const unmatched = hasUnmatched(enc);
              const isDuplicate = existingEncounterNames.has(enc.name.trim().toLowerCase());
              return (
                <div
                  key={enc.name || encIdx}
                  className="rounded-xl border border-outline-variant/20 bg-surface-container-high overflow-hidden"
                >
                  <div
                    className="flex items-center gap-3 px-4 py-3 cursor-pointer hover:bg-surface-container-highest transition-colors"
                    role="checkbox"
                    tabIndex={0}
                    aria-checked={enc.selected}
                    aria-label={enc.name}
                    onClick={() => toggleEncounter(encIdx)}
                    onKeyDown={event => {
                      if (event.key === ' ' || event.key === 'Enter') {
                        event.preventDefault();
                        toggleEncounter(encIdx);
                      }
                    }}
                  >
                    {enc.selected ? (
                      <CheckSquare className="w-5 h-5 text-primary flex-shrink-0" />
                    ) : (
                      <Square className="w-5 h-5 text-outline flex-shrink-0" />
                    )}
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2">
                        <p className="font-semibold text-on-surface text-sm truncate">{enc.name}</p>
                        {isDuplicate && (
                          <span className="shrink-0 text-[9px] font-bold px-1.5 py-0.5 rounded bg-amber-500/15 text-amber-400 border border-amber-500/20 uppercase tracking-wider">
                            exists
                          </span>
                        )}
                      </div>
                      {enc.chapter && (
                        <p className="text-xs text-outline truncate">{enc.chapter}</p>
                      )}
                      {enc.requiresReview && <p className="text-sm text-on-surface-variant">Conditional encounter</p>}
                    </div>
                    {unmatched && (
                      <span className="flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-500/10 border border-amber-500/20 text-amber-400 text-xs flex-shrink-0">
                        <AlertTriangle className="w-3 h-3" />
                        Unmatched
                      </span>
                    )}
                  </div>

                  <div className="px-4 pb-3 space-y-1.5 border-t border-outline-variant/10 pt-2">
                    {enc.creatures.map((creature, cIdx) => {
                      const key = importedCreatureKey(creature);
                      const role = enc.roleOverrides[key] ?? creature.role;
                      const count = enc.countOverrides[key] ?? creature.count;
                      const resolvedId = enc.creatureOverrides[key] ?? creature.matchedId;
                      const isMatched = !!resolvedId;
                      return (
                        <div key={key || cIdx} className="flex flex-wrap items-center gap-2 text-sm">
                          {creature.role !== undefined && (() => {
                            const effectiveRole: CreatureRole = role ?? creature.role ?? 'uncertain';
                            const nextRole = ROLE_CYCLE[(ROLE_CYCLE.indexOf(effectiveRole) + 1) % ROLE_CYCLE.length];
                            return (
                              <RoleBadge
                                role={effectiveRole}
                                onClick={e => { e.stopPropagation(); setRoleOverride(encIdx, key, nextRole); }}
                              />
                            );
                          })()}
                          {isMatched ? (
                            <span className={cn("text-on-surface", creature.role !== undefined && (role ?? creature.role) === 'npc' && "line-through text-outline/50")}>
                              {count}× {reviewLibrary.find(m => m.id === resolvedId)?.name ?? creature.rawName}
                            </span>
                          ) : (
                            <span className="text-on-surface-variant">{count}× {creature.rawName}{creature.source ? ` (${creature.source})` : ''} · No exact match</span>
                          )}
                          {creature.strictMatch && (
                            <>
                              {role !== 'combatant' && <span className="text-sm text-on-surface-variant">Excluded</span>}
                              <input aria-label={`Quantity for ${creature.rawName}`} type="number" min={1} max={100}
                                value={count} onChange={event => {
                                  const value = event.currentTarget.valueAsNumber;
                                  if (Number.isInteger(value) && value >= 1 && value <= 100) {
                                    setReviewEncounters(previous => previous.map((entry, index) =>
                                      index === encIdx ? { ...entry, countOverrides: { ...entry.countOverrides, [key]: value } } : entry));
                                  }
                                }}
                                className="min-h-10 w-16 rounded-lg border border-outline-variant bg-surface-container px-2 text-on-surface" />
                            </>
                          )}
                          {(!creature.matchedId || creature.strictMatch) && (
                            <select
                              value={resolvedId ?? ''}
                              aria-label={`Stat block for ${creature.rawName}`}
                              onChange={e => setCreatureOverride(encIdx, key, e.target.value)}
                              className="ml-auto text-xs px-2 py-1 rounded-lg bg-surface-container border border-outline-variant/20 text-on-surface focus:outline-none focus:ring-1 focus:ring-primary"
                            >
                              <option value="">Pick from library...</option>
                              {reviewLibrary.map(m => (
                                <option key={m.id} value={m.id}>{m.name}{m.source ? ` (${m.source})` : ''}</option>
                              ))}
                            </select>
                          )}
                        </div>
                      );
                    })}
                    {enc.description && (
                      <div className="mt-2 border-t border-outline-variant/10 pt-2">
                        <button
                          onClick={e => { e.stopPropagation(); setExpandedDescs(prev => { const next = new Set(prev); next.has(encIdx) ? next.delete(encIdx) : next.add(encIdx); return next; }); }}
                          className="flex items-center gap-1.5 text-xs text-outline hover:text-on-surface transition-colors"
                        >
                          <ScrollText className="w-3.5 h-3.5" />
                          DM Notes
                          {expandedDescs.has(encIdx) ? <ChevronDown className="w-3 h-3" /> : <ChevronRight className="w-3 h-3" />}
                        </button>
                        {expandedDescs.has(encIdx) && (
                          <p className="mt-1.5 text-xs text-outline/80 leading-relaxed italic">
                            {enc.description}
                          </p>
                        )}
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>

          <button
            onClick={handleImport}
            disabled={!canImport || saving}
            className="w-full py-3 rounded-xl bg-primary text-on-primary font-semibold text-sm disabled:opacity-50 disabled:cursor-not-allowed hover:opacity-90 transition-opacity flex items-center justify-center gap-2"
          >
            {saving ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                Importing...
              </>
            ) : (
              importingCampaign
                ? (selectedCount > 0 ? `Import Campaign (${selectedCount} encounter${selectedCount !== 1 ? 's' : ''})` : 'Import Campaign')
                : `Import ${selectedCount} Encounter${selectedCount !== 1 ? 's' : ''}`
            )}
          </button>
        </div>
      )}
    </>
  );

  if (inline) return content;
  return <Modal isOpen={isOpen} onClose={handleClose} title="Import Adventure">{content}</Modal>;
};
