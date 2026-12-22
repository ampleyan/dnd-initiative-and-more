import { Router } from 'express';
import type { Server } from 'socket.io';
import { normalizePlayerViewSettings, normalizeWeather } from '../src/lib/playerViewSettings.ts';

import type { CampaignImportInput, Encounter } from '../src/types.ts';
import { saveImportedPlayer } from './monsters.ts';
import { applyLiveRosterDraft } from '../src/lib/liveEncounterDraft.ts';
import { updateEncounterTiming } from '../db/encounterTiming.ts';

export function createEncountersRouter(db: any, dbAvailable: boolean, io: Server) {
  const router = Router();
  const parseStats = (stats: any) => typeof stats === 'string' ? (stats ? JSON.parse(stats) : null) : stats;
  const formatEncounter = (encounter: any, view: 'list' | 'detail' | 'session') => {
    const { combatTiming, ...fields } = encounter;
    const formatted = {
      ...fields,
      lastModified: encounter.createdAt,
      isEncounterActive: !!encounter.isEncounterActive,
      showSummary: !!encounter.showSummary,
      encounterStats: encounter.encounterStats ? JSON.parse(encounter.encounterStats) : null,
    };

    if (view === 'session') return formatted;

    const collection = {
      ...formatted,
      soundIds: encounter.soundIds ? JSON.parse(encounter.soundIds) : [],
      notes: encounter.notes ? JSON.parse(encounter.notes) : { general: '', rounds: [] },
      waves: encounter.waves ? JSON.parse(encounter.waves) : [],
      playerViewSettings: normalizePlayerViewSettings(encounter.playerViewSettings),
      weather: normalizeWeather(encounter.weather),
      budget: encounter.budget ? JSON.parse(encounter.budget) : null,
      variants: encounter.variants ? JSON.parse(encounter.variants) : [],
    };

    return view === 'list' ? collection : {
      ...collection,
      lairActionsEnabled: !!encounter.lairActionsEnabled,
      trackingData: encounter.trackingData ? JSON.parse(encounter.trackingData) : null,
      sceneStart: encounter.sceneStart ? JSON.parse(encounter.sceneStart) : null,
    };
  };
  const combatantValues = (combatant: any) => {
    const hp = combatant.hp && typeof combatant.hp === 'object' ? combatant.hp : {};
    return [
      combatant.name, combatant.initiative, hp.current ?? 0, hp.max ?? 0, combatant.tempHp ?? 0,
      combatant.ac, combatant.speed, combatant.subtitle, combatant.avatar, combatant.type,
      combatant.isCurrentTurn ? 1 : 0, combatant.isFriendly ? 1 : 0,
      JSON.stringify(combatant.conditions || []), JSON.stringify(combatant.tags || []), JSON.stringify(combatant.customTagDescriptions || {}),
      JSON.stringify(combatant.conditionTimers || {}), combatant.concentratingOn ?? null, combatant.concentrationTargets ? JSON.stringify(combatant.concentrationTargets) : null,
      combatant.deathSaves ? JSON.stringify(combatant.deathSaves) : null,
      JSON.stringify(combatant.stats || {}), JSON.stringify(combatant.actions || []), JSON.stringify(combatant.abilities || []), JSON.stringify(combatant.spells || []),
      combatant.ownerId ?? null, combatant.playerId ?? null,
      JSON.stringify(combatant.vulnerabilities || []), JSON.stringify(combatant.resistances || []), JSON.stringify(combatant.damageImmunities || []), JSON.stringify(combatant.conditionImmunities || []),
      combatant.spellSlots ? JSON.stringify(combatant.spellSlots) : null, combatant.featureUses ? JSON.stringify(combatant.featureUses) : null,
      JSON.stringify(combatant.spellIds || []), JSON.stringify(combatant.featureIds || []),
      combatant.legendaryActions ? JSON.stringify(combatant.legendaryActions) : null,
      combatant.polymorphForm ? JSON.stringify(combatant.polymorphForm) : null,
    ];
  };
  const formatCombatants = (combatants: any[]) => {
    const safeJson = (val: string, fallback: any) => { try { return JSON.parse(val || JSON.stringify(fallback)); } catch { return fallback; } };
    const monstersByName = new Map<string, any>();
    (db.prepare('SELECT name, vulnerabilities, resistances, damageImmunities, conditionImmunities FROM monsters').all() as any[])
      .forEach(monster => monstersByName.set(monster.name.toLowerCase(), monster));

    const syncByActorId = new Map<string, any>();
    const syncByTokenId = new Map<string, any>();
    try {
      (db.prepare('SELECT actorId, tokenId, lastSyncedAt, pending FROM foundry_actor_sync').all() as any[])
        .forEach((s: any) => { syncByActorId.set(s.actorId, s); if (s.tokenId) syncByTokenId.set(s.tokenId, s); });
    } catch { /* table may not exist on older deployments */ }

    const playerActorId = new Map<string, string>();
    try {
      (db.prepare("SELECT id, foundryActorId, dndBeyondId FROM players WHERE foundryActorId IS NOT NULL OR dndBeyondId LIKE 'foundry:%'").all() as any[])
        .forEach((p: any) => {
          const aid = p.foundryActorId ?? (typeof p.dndBeyondId === 'string' && p.dndBeyondId.startsWith('foundry:') ? p.dndBeyondId.slice(8) : null);
          if (aid) playerActorId.set(p.id, aid);
        });
    } catch { /* column may not exist on older deployments */ }

    return combatants.map((combatant: any) => {
      const vulnerabilities = safeJson(combatant.vulnerabilities, []);
      const resistances = safeJson(combatant.resistances, []);
      const damageImmunities = safeJson(combatant.damageImmunities, []);
      const conditionImmunities = safeJson(combatant.conditionImmunities, []);
      const libraryMonster = combatant.type === 'monster' && !vulnerabilities.length && !resistances.length && !damageImmunities.length && !conditionImmunities.length
        ? monstersByName.get((combatant.name ?? '').toLowerCase())
        : null;

      return {
        ...combatant,
        hp: { current: combatant.hp_current, max: combatant.hp_max },
        tempHp: combatant.tempHp ?? 0,
        isCurrentTurn: !!combatant.isCurrentTurn,
        isFriendly: !!combatant.isFriendly,
        conditions: safeJson(combatant.conditions, []),
        tags: safeJson(combatant.tags, []),
        customTagDescriptions: safeJson(combatant.customTagDescriptions, {}),
        conditionTimers: safeJson(combatant.conditionTimers, {}),
        concentratingOn: combatant.concentratingOn ?? undefined,
        concentrationTargets: combatant.concentrationTargets ? safeJson(combatant.concentrationTargets, undefined) : undefined,
        deathSaves: combatant.deathSaves ? safeJson(combatant.deathSaves, undefined) : undefined,
        stats: safeJson(combatant.stats, {}),
        actions: safeJson(combatant.actions, []),
        abilities: safeJson(combatant.abilities, []),
        spells: safeJson(combatant.spells, []),
        spellSlots: combatant.spellSlots ? safeJson(combatant.spellSlots, null) : undefined,
        featureUses: combatant.featureUses ? safeJson(combatant.featureUses, null) : undefined,
        spellIds: safeJson(combatant.spellIds, []),
        featureIds: safeJson(combatant.featureIds, []),
        legendaryActions: safeJson(combatant.legendaryActions, undefined),
        polymorphForm: combatant.polymorph_form ? safeJson(combatant.polymorph_form, undefined) : undefined,
        hidden: !!combatant.hidden,
        waveId: combatant.waveId ?? 'default',
        vulnerabilities: libraryMonster ? safeJson(libraryMonster.vulnerabilities, []) : vulnerabilities,
        resistances: libraryMonster ? safeJson(libraryMonster.resistances, []) : resistances,
        damageImmunities: libraryMonster ? safeJson(libraryMonster.damageImmunities, []) : damageImmunities,
        conditionImmunities: libraryMonster ? safeJson(libraryMonster.conditionImmunities, []) : conditionImmunities,
        foundrySync: (() => {
          const s = (combatant.foundryTokenId && syncByTokenId.get(combatant.foundryTokenId))
            ?? (combatant.playerId && playerActorId.has(combatant.playerId) ? syncByActorId.get(playerActorId.get(combatant.playerId)!) : undefined);
          return s ? { actorId: s.actorId, lastSyncedAt: s.lastSyncedAt ?? undefined, pending: !!s.pending } : undefined;
        })(),
      };
    });
  };

  router.get('/health', (req, res) => {
    res.json({ status: 'ok', dbAvailable, mode: dbAvailable ? 'persistent' : 'ephemeral' });
  });

  router.get('/folder-settings', (req, res) => {
    if (!dbAvailable) return res.json([]);
    const settings = db.prepare('SELECT * FROM folder_settings').all();
    res.json(settings);
  });

  router.post('/folder-settings', (req, res) => {
    if (!dbAvailable) return res.status(503).json({ success: false, message: 'DB not available' });
    const { folder, backgroundImage, musicUrl } = req.body;
    db.prepare('INSERT INTO folder_settings (folder, backgroundImage, musicUrl) VALUES (?, ?, ?) ON CONFLICT(folder) DO UPDATE SET backgroundImage = excluded.backgroundImage, musicUrl = excluded.musicUrl')
      .run(folder, backgroundImage || '', musicUrl || '');
    res.status(201).json({ success: true });
  });

  router.get('/session-stats', (req, res) => {
    if (!dbAvailable) return res.json({ encounters: [] });
    const rows = db.prepare(
      'SELECT id, name, completedAt, encounterStats FROM encounters WHERE completedAt IS NOT NULL ORDER BY completedAt DESC LIMIT 500'
    ).all() as any[];
    res.json({
      encounters: rows.map(e => ({
        id: e.id,
        name: e.name,
        completedAt: e.completedAt,
        stats: e.encounterStats ? JSON.parse(e.encounterStats) : null,
      })),
    });
  });

  router.post('/campaigns/import', (req, res) => {
    if (!dbAvailable) return res.status(503).json({ error: 'DB not available' });
    const { name, description, mapImage, chapters = [], encounters = [], players = [] } = req.body as CampaignImportInput;
    const hasChapterContent = (chapter: NonNullable<CampaignImportInput['chapters']>[number]) =>
      chapter.encounters.length > 0 || (typeof chapter.notes === 'string' && chapter.notes.trim().length > 0);
    const named = (value: any) => typeof value?.name === 'string' && value.name.trim().length > 0;
    const validEncounter = (encounter: any) => named(encounter) && (encounter.combatants === undefined ||
      (Array.isArray(encounter.combatants) && encounter.combatants.every(named)));
    if (!named({ name }) || !Array.isArray(chapters) || !Array.isArray(encounters) || !Array.isArray(players) ||
        !chapters.every(chapter => named(chapter) && Array.isArray(chapter.encounters) && chapter.encounters.every(validEncounter)) ||
        !encounters.every(validEncounter) || !players.every(named) ||
        (!encounters.length && !players.length && !chapters.some(hasChapterContent))) {
      return res.status(400).json({ error: 'A campaign name and at least one encounter, character or chapter with notes are required.' });
    }

    const campaignId = crypto.randomUUID();
    let conflict: string | undefined;
    const save = db.transaction(() => {
      db.prepare('INSERT INTO campaigns (id, name, description, mapImage) VALUES (?, ?, ?, ?)')
        .run(campaignId, name.trim(), typeof description === 'string' ? description : '', typeof mapImage === 'string' ? mapImage.trim() : '');
      const insert = (encounter: Encounter, sessionId: string | null, chapter?: string) => {
        const encounterId = crypto.randomUUID();
        db.prepare(`
          INSERT INTO encounters (id, name, campaignId, sessionId, folder, difficulty, notes, backgroundImage,
            youtubeUrl, musicUrl, soundIds, animationLevel, huePreset, backgroundOpacity, panelOpacity,
            waves, lairActionsEnabled, sceneStart, playerViewSettings, weather)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        `).run(
          encounterId, encounter.name.trim(), campaignId, sessionId, encounter.folder || chapter || '', encounter.difficulty ?? '',
          JSON.stringify(encounter.notes ?? { general: encounter.description ?? '', rounds: [] }),
          encounter.backgroundImage ?? '', encounter.youtubeUrl ?? '', encounter.musicUrl ?? '',
          JSON.stringify(encounter.soundIds ?? []), encounter.animationLevel ?? 'minimal', encounter.huePreset ?? '',
          encounter.backgroundOpacity ?? 0.22, encounter.panelOpacity ?? 0.92, JSON.stringify(encounter.waves ?? []),
          encounter.lairActionsEnabled ? 1 : 0, encounter.sceneStart ? JSON.stringify(encounter.sceneStart) : null,
          JSON.stringify(normalizePlayerViewSettings(encounter.playerViewSettings)), normalizeWeather(encounter.weather),
        );
        const copied = (encounter.combatants ?? []).map(combatant => ({ combatant, id: crypto.randomUUID() }));
        const ids = new Map(copied.filter(row => row.combatant.id).map(row => [row.combatant.id, row.id]));
        for (const { combatant, id } of copied) {
          const concentrationTargets = Object.fromEntries(Object.entries(combatant.concentrationTargets ?? {})
            .filter(([target]) => ids.has(target)).map(([target, conditions]) => [ids.get(target), conditions]));
          insertCombatant(id, encounterId, {
            ...combatant, isCurrentTurn: false, ownerId: combatant.ownerId ? ids.get(combatant.ownerId) : undefined,
            concentrationTargets: combatant.concentrationTargets ? concentrationTargets : undefined,
          });
        }
      };
      for (const chapter of chapters) {
        if (!hasChapterContent(chapter)) continue;
        const sessionId = crypto.randomUUID();
        db.prepare('INSERT INTO sessions (id, campaignId, name, notes) VALUES (?, ?, ?, ?)')
          .run(sessionId, campaignId, chapter.name.trim(), typeof chapter.notes === 'string' ? chapter.notes.trim() : '');
        for (const encounter of chapter.encounters) insert(encounter, sessionId, chapter.name);
      }
      for (const encounter of encounters) insert(encounter, null);
      for (const player of players) {
        const existing = player.dndBeyondId
          ? db.prepare('SELECT id, campaignId FROM players WHERE dndBeyondId = ?').get(player.dndBeyondId)
          : player.id ? db.prepare('SELECT id, campaignId FROM players WHERE id = ?').get(player.id) : null;
        if (existing?.campaignId && existing.campaignId !== campaignId) {
          conflict = `${player.name} already belongs to another campaign. Unassign that character before importing them here.`;
          throw new Error(conflict);
        }
        if (existing) db.prepare('UPDATE players SET campaignId = ? WHERE id = ?').run(campaignId, existing.id);
        else saveImportedPlayer(db, player, campaignId, false);
      }
    });
    try {
      save();
      res.status(201).json({ id: campaignId, name: name.trim() });
    } catch (error) {
      if (conflict) return res.status(409).json({ error: conflict });
      console.error('[campaigns/import] Could not import campaign', error);
      res.status(400).json({ error: 'Campaign data could not be saved.' });
    }
  });

  router.get('/encounters', (req, res) => {
    if (!dbAvailable) return res.json([]);
    const encounters = db.prepare(`
      SELECT e.*, s.name as sessionName, c.name as campaignName, c.id as campaignId 
      FROM encounters e
      LEFT JOIN sessions s ON e.sessionId = s.id
      LEFT JOIN campaigns c ON COALESCE(s.campaignId, e.campaignId) = c.id
      ORDER BY e.createdAt DESC
    `).all();
    const allCombatants = db.prepare('SELECT encounterId, type, subtitle, name, avatar FROM combatants').all() as any[];
    const combatantsByEncounter: Record<string, { type: string; subtitle: string; name: string; avatar: string }[]> = {};
    for (const c of allCombatants) {
      (combatantsByEncounter[c.encounterId] ??= []).push({ type: c.type, subtitle: c.subtitle, name: c.name, avatar: c.avatar });
    }
    res.json(encounters.map((e: any) => ({
      ...formatEncounter(e, 'list'),
      combatants: combatantsByEncounter[e.id] ?? [],
    })));
  });

  router.get('/encounters/find-by-name/:name', (req, res) => {
    if (!dbAvailable) return res.status(404).json({ error: 'DB not available' });
    const e = db.prepare('SELECT id FROM encounters WHERE LOWER(name) = LOWER(?) OR LOWER(folder) = LOWER(?) ORDER BY createdAt DESC LIMIT 1').get(req.params.name, req.params.name) as any;
    if (!e) return res.status(404).json({ error: 'Not found' });
    res.json({ id: e.id });
  });

  router.get('/encounters/:id', (req, res) => {
    if (!dbAvailable) return res.status(404).json({ error: 'DB not available' });
    const e = db.prepare(`
      SELECT e.*, s.name as sessionName, c.name as campaignName, c.id as campaignId 
      FROM encounters e
      LEFT JOIN sessions s ON e.sessionId = s.id
      LEFT JOIN campaigns c ON COALESCE(s.campaignId, e.campaignId) = c.id
      WHERE e.id = ?
    `).get(req.params.id) as any;
    if (!e) return res.status(404).json({ error: 'Not found' });
    res.json(formatEncounter(e, 'detail'));
  });

  router.post('/encounters', (req, res) => {
    if (!dbAvailable) return res.status(503).json({ success: false, message: 'DB not available' });
    const { id, name, currentRound, isEncounterActive, showSummary, backgroundImage, youtubeUrl, musicUrl, folder, difficulty, backgroundOpacity, panelOpacity, sessionId, campaignId, soundIds, huePreset, animationLevel, waves, playerViewSettings, weather, budget, variants } = req.body;
    const session = sessionId ? db.prepare('SELECT campaignId FROM sessions WHERE id = ?').get(sessionId) : null;
    if (sessionId && !session) return res.status(404).json({ error: 'Session not found.' });
    const assignedCampaign = session?.campaignId ?? campaignId ?? null;
    if (assignedCampaign && !db.prepare('SELECT id FROM campaigns WHERE id = ?').get(assignedCampaign)) {
      return res.status(404).json({ error: 'Campaign not found.' });
    }
    const create = db.transaction(() => {
      db.prepare('INSERT INTO encounters (id, name, currentRound, isEncounterActive, showSummary, backgroundImage, youtubeUrl, musicUrl, folder, difficulty, backgroundOpacity, panelOpacity, sessionId, soundIds, huePreset, animationLevel, playerViewSettings, weather, combatTiming, campaignId, budget, variants) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)')
      .run(id, name, currentRound || 1, isEncounterActive ? 1 : 0, showSummary ? 1 : 0, backgroundImage || '', youtubeUrl || '', musicUrl || '', folder || '', difficulty || '', backgroundOpacity ?? 0.22, panelOpacity ?? 0.92, sessionId || null, soundIds ? JSON.stringify(soundIds) : null, huePreset || '', animationLevel ?? 'minimal', JSON.stringify(normalizePlayerViewSettings(playerViewSettings)), normalizeWeather(weather),
        isEncounterActive ? JSON.stringify(updateEncounterTiming({ combatTiming: null, isEncounterActive: 0, currentRound: 1 }, true, currentRound || 1, null).clock) : null, assignedCampaign, budget ? JSON.stringify(budget) : null, variants ? JSON.stringify(variants) : null);
      if (waves) db.prepare('UPDATE encounters SET waves = ? WHERE id = ?').run(JSON.stringify(waves), id);
      if (req.body.combatants !== undefined) saveEncounterRoster(id, req.body.combatants);
    });
    try { create(); } catch (error) {
      return res.status(409).json({ error: error instanceof Error ? error.message : 'Encounter could not be saved.' });
    }
    io.emit('encounter-updated', { encounterId: id });
    res.status(201).json({ id, name });
  });

  router.put('/encounters/:id', (req, res) => {
    if (!dbAvailable) return res.status(503).json({ success: false, message: 'DB not available' });
    const existing = db.prepare('SELECT * FROM encounters WHERE id = ?').get(req.params.id) as any;
    if (!existing) return res.status(404).json({ error: 'Encounter not found' });
    const previousSession = existing.sessionId
      ? db.prepare('SELECT campaignId FROM sessions WHERE id = ?').get(existing.sessionId)
      : null;
    const sessionId = req.body.sessionId === undefined ? existing.sessionId : req.body.sessionId;
    const session = sessionId ? db.prepare('SELECT campaignId FROM sessions WHERE id = ?').get(sessionId) : null;
    if (req.body.sessionId != null && !session) return res.status(404).json({ error: 'Session not found.' });
    const campaignId = session?.campaignId ?? previousSession?.campaignId ?? existing.campaignId;
    const {
      name = existing.name, currentRound = existing.currentRound,
      currentTurnIndex = existing.currentTurnIndex, isEncounterActive = existing.isEncounterActive,
      showSummary = existing.showSummary, backgroundImage = existing.backgroundImage,
      youtubeUrl = existing.youtubeUrl, musicUrl = existing.musicUrl,
      encounterStats = existing.encounterStats, folder = existing.folder,
      completedAt = existing.completedAt, difficulty = existing.difficulty,
      backgroundOpacity = existing.backgroundOpacity, panelOpacity = existing.panelOpacity,
      soundIds = undefined, animationLevel = existing.animationLevel ?? 'minimal',
      huePreset = existing.huePreset ?? '',
      trackingData = undefined, favorite = existing.favorite ?? 0,
      lairActionsEnabled = existing.lairActionsEnabled ?? 0,
      notes = undefined,
      waves = undefined,
      playerViewSettings = undefined,
      weather = existing.weather ?? 'none',
      budget = undefined,
      variants = undefined,
      sceneStart = undefined,
    } = req.body;
    const suppliedStats = parseStats(encounterStats);
    const { clock, stats } = updateEncounterTiming(existing, !!isEncounterActive, currentRound, suppliedStats);
    const statsJson = stats ? JSON.stringify(stats) : null;
    const clockJson = clock ? JSON.stringify(clock) : null;
    const soundIdsJson = soundIds !== undefined ? JSON.stringify(soundIds) : existing.soundIds;
    const trackingJson = trackingData !== undefined ? (typeof trackingData === 'string' ? trackingData : JSON.stringify(trackingData)) : existing.trackingData;
    const notesJson = notes !== undefined ? JSON.stringify(notes) : existing.notes;
    const wavesJson = waves !== undefined ? JSON.stringify(waves) : existing.waves;
    const playerViewSettingsJson = playerViewSettings !== undefined ? JSON.stringify(normalizePlayerViewSettings(playerViewSettings)) : existing.playerViewSettings;
    const budgetJson = budget !== undefined ? JSON.stringify(budget) : existing.budget;
    const variantsJson = variants !== undefined ? JSON.stringify(variants) : existing.variants;
    const sceneStartJson = sceneStart !== undefined ? JSON.stringify(sceneStart) : existing.sceneStart;
    if (req.body.combatants !== undefined && existing.isEncounterActive) {
      return res.status(409).json({ error: 'Use the live encounter editor to edit this roster.' });
    }
    const save = db.transaction(() => {
    db.prepare(`
      UPDATE encounters
      SET name = ?, currentRound = ?, currentTurnIndex = ?, isEncounterActive = ?,
          showSummary = ?, backgroundImage = ?, youtubeUrl = ?, musicUrl = ?,
          encounterStats = ?, combatTiming = ?, folder = ?, completedAt = ?, difficulty = ?,
          backgroundOpacity = ?, panelOpacity = ?, soundIds = ?, huePreset = ?, animationLevel = ?,
          trackingData = ?, favorite = ?, lairActionsEnabled = ?, notes = ?, waves = ?, playerViewSettings = ?, weather = ?,
          budget = ?, variants = ?, sceneStart = ?, sessionId = ?, campaignId = ?
      WHERE id = ?
    `).run(
      name, currentRound, currentTurnIndex, isEncounterActive ? 1 : 0,
      showSummary ? 1 : 0, backgroundImage, youtubeUrl, musicUrl,
      statsJson, clockJson, folder, completedAt, difficulty,
      backgroundOpacity, panelOpacity, soundIdsJson, huePreset, animationLevel,
      trackingJson, favorite ? 1 : 0, lairActionsEnabled ? 1 : 0, notesJson, wavesJson, playerViewSettingsJson, normalizeWeather(weather),
      budgetJson, variantsJson, sceneStartJson, sessionId, campaignId, req.params.id
    );
      if (req.body.combatants !== undefined) saveEncounterRoster(req.params.id, req.body.combatants);
    });
    try { save(); } catch (error) {
      return res.status(409).json({ error: error instanceof Error ? error.message : 'Encounter could not be saved.' });
    }
    io.to(`encounter:${req.params.id}`).emit('encounter-updated', { encounterId: req.params.id });
    res.json({ success: true, encounterStats: stats });
  });

  router.delete('/encounters/bulk', (req, res) => {
    if (!dbAvailable) return res.status(503).json({ success: false, message: 'DB not available' });
    const { ids } = req.body as { ids: string[] };
    if (!Array.isArray(ids) || ids.length === 0) return res.status(400).json({ error: 'ids required' });
    const del = db.transaction((list: string[]) => {
      for (const id of list) db.prepare('DELETE FROM encounters WHERE id = ?').run(id);
    });
    del(ids);
    res.json({ success: true, deleted: ids.length });
  });

  router.delete('/encounters/:id', (req, res) => {
    if (!dbAvailable) return res.status(503).json({ success: false, message: 'DB not available' });
    db.prepare('DELETE FROM encounters WHERE id = ?').run(req.params.id);
    res.json({ success: true });
  });

  // Sessions → encounters (nested route)
  router.get('/sessions/:sessionId/encounters', (req, res) => {
    if (!dbAvailable) return res.json([]);
    const rows = db.prepare('SELECT * FROM encounters WHERE sessionId = ? ORDER BY createdAt DESC').all(req.params.sessionId);
    res.json(rows.map((e: any) => formatEncounter(e, 'session')));
  });

  // Combatants
  router.delete('/encounters/:id/combatants', (req, res) => {
    if (!dbAvailable) return res.status(503).json({ success: false, message: 'DB not available' });
    db.prepare('DELETE FROM combatants WHERE encounterId = ?').run(req.params.id);
    res.json({ success: true });
  });

  router.get('/encounters/:id/combatants', (req, res) => {
    if (!dbAvailable) return res.json([]);
    const combatants = db.prepare('SELECT * FROM combatants WHERE encounterId = ?').all(req.params.id);
    res.json(formatCombatants(combatants));
  });

  router.get('/encounters/:id/player-combatants', (req, res) => {
    if (!dbAvailable) return res.json([]);
    const combatants = db.prepare('SELECT * FROM combatants WHERE encounterId = ? AND (hidden = 0 OR hidden IS NULL)').all(req.params.id);
    res.json(formatCombatants(combatants));
  });

  router.post(['/encounters/:id/waves/:waveId/reveal', '/encounters/:id/waves/:waveId/conceal'], (req, res) => {
    if (!dbAvailable) return res.status(503).json({ error: 'DB not available' });
    const encounterId = req.params.id;
    const waveId = req.params.waveId;
    const hidden = /\/conceal\/?$/i.test(req.path);
    const updated = db.transaction(() => {
      const result = db.prepare("UPDATE combatants SET hidden = ? WHERE encounterId = ? AND COALESCE(waveId, 'default') = ? AND type = 'monster'").run(hidden ? 1 : 0, encounterId, waveId);
      const existing = db.prepare('SELECT waves FROM encounters WHERE id = ?').get(encounterId) as any;
      if (existing) {
        let waves: any[] = [];
        try { waves = JSON.parse(existing.waves || '[]'); } catch { waves = []; }
        if (Array.isArray(waves)) {
          waves = waves.map(w => w?.id === waveId ? { ...w, revealed: !hidden } : w);
          db.prepare('UPDATE encounters SET waves = ? WHERE id = ?').run(JSON.stringify(waves), encounterId);
        }
      }
      return result.changes;
    })();
    io.to(`encounter:${encounterId}`).emit('encounter-updated', { encounterId });
    res.json({ success: true, [hidden ? 'concealed' : 'revealed']: updated });
  });

  const insertCombatant = (id: string, encounterId: string, combatant: any) => {
    db.prepare(`
      INSERT OR REPLACE INTO combatants (id, encounterId, name, initiative, hp_current, hp_max, tempHp, ac, speed, subtitle, avatar, type, isCurrentTurn, isFriendly, conditions, tags, customTagDescriptions, conditionTimers, concentratingOn, concentrationTargets, deathSaves, stats, actions, abilities, spells, ownerId, playerId, vulnerabilities, resistances, damageImmunities, conditionImmunities, spellSlots, featureUses, spellIds, featureIds, legendaryActions, polymorph_form)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      id, encounterId, ...combatantValues(combatant)
    );
    db.prepare('UPDATE combatants SET hidden = ?, waveId = ? WHERE id = ?').run(combatant.hidden ? 1 : 0, combatant.waveId ?? 'default', id);
  };

  router.post('/combatants', (req, res) => {
    if (!dbAvailable) return res.status(503).json({ success: false, message: 'DB not available' });
    const { id, encounterId, name } = req.body;

    // Ensure the parent encounter row exists (FK constraint). If the encounter
    // was created in-memory but not yet saved, create a minimal stub now.
    if (encounterId) {
      const exists = db.prepare('SELECT id FROM encounters WHERE id = ?').get(encounterId);
      if (!exists) {
        db.prepare(`INSERT OR IGNORE INTO encounters (id, name) VALUES (?, ?)`).run(encounterId, name ?? 'Encounter');
      }
    }

    insertCombatant(id, encounterId, req.body);
    io.to(`encounter:${encounterId}`).emit('encounter-updated', { encounterId });
    res.status(201).json({ success: true });
  });

  router.put('/combatants/:id', (req, res) => {
    if (!dbAvailable) return res.status(503).json({ success: false, message: 'DB not available' });
    const { encounterId } = req.body;
    db.prepare(`
      UPDATE combatants
      SET name = ?, initiative = ?, hp_current = ?, hp_max = ?, tempHp = ?, ac = ?, speed = ?, subtitle = ?, avatar = ?, type = ?, isCurrentTurn = ?, isFriendly = ?, conditions = ?, tags = ?, customTagDescriptions = ?, conditionTimers = ?, concentratingOn = ?, concentrationTargets = ?, deathSaves = ?, stats = ?, actions = ?, abilities = ?, spells = ?, ownerId = ?, playerId = ?, vulnerabilities = ?, resistances = ?, damageImmunities = ?, conditionImmunities = ?, spellSlots = ?, featureUses = ?, spellIds = ?, featureIds = ?, legendaryActions = ?, polymorph_form = ?
      WHERE id = ?
    `).run(
      ...combatantValues(req.body), req.params.id
    );
    if (req.body.hidden !== undefined || req.body.waveId !== undefined) {
      const current = db.prepare('SELECT hidden, waveId FROM combatants WHERE id = ?').get(req.params.id) as any;
      db.prepare('UPDATE combatants SET hidden = ?, waveId = ? WHERE id = ?').run(req.body.hidden === undefined ? current?.hidden ?? 0 : (req.body.hidden ? 1 : 0), req.body.waveId ?? current?.waveId ?? 'default', req.params.id);
    }
    if (encounterId) io.to(`encounter:${encounterId}`).emit('encounter-updated', { encounterId });
    res.json({ success: true });
  });

  const prepareCombatantUpdate = () => db.prepare(`
    UPDATE combatants
    SET name = ?, initiative = ?, hp_current = ?, hp_max = ?, tempHp = ?, ac = ?, speed = ?, subtitle = ?, avatar = ?, type = ?, isCurrentTurn = ?, isFriendly = ?, conditions = ?, tags = ?, customTagDescriptions = ?, conditionTimers = ?, concentratingOn = ?, concentrationTargets = ?, deathSaves = ?, stats = ?, actions = ?, abilities = ?, spells = ?, ownerId = ?, playerId = ?, vulnerabilities = ?, resistances = ?, damageImmunities = ?, conditionImmunities = ?, spellSlots = ?, featureUses = ?, spellIds = ?, featureIds = ?, legendaryActions = ?, polymorph_form = ?
    WHERE id = ? AND encounterId = ?
  `);

  const saveEncounterRoster = (encounterId: string, roster: unknown) => {
    if (!Array.isArray(roster) || roster.some(combatant => !combatant?.id || !combatant.hp)
      || new Set(roster.map(combatant => combatant.id)).size !== roster.length) {
      throw new Error('Invalid encounter roster.');
    }
    const find = db.prepare('SELECT encounterId FROM combatants WHERE id = ?');
    const all = db.prepare('SELECT id FROM combatants WHERE encounterId = ?').all(encounterId) as { id: string }[];
    const ids = new Set(roster.map(combatant => combatant.id));
    const remove = db.prepare('DELETE FROM combatants WHERE id = ? AND encounterId = ?');
    for (const { id } of all) if (!ids.has(id)) remove.run(id, encounterId);
    const update = prepareCombatantUpdate();
    const updateVisibility = db.prepare('UPDATE combatants SET hidden = ?, waveId = ? WHERE id = ? AND encounterId = ?');
    for (const combatant of roster) {
      const existing = find.get(combatant.id) as { encounterId: string } | undefined;
      if (!existing) insertCombatant(combatant.id, encounterId, combatant);
      else {
        if (existing.encounterId !== encounterId) throw new Error('A combatant already belongs to another encounter.');
        update.run(...combatantValues(combatant), combatant.id, encounterId);
        updateVisibility.run(combatant.hidden ? 1 : 0, combatant.waveId ?? 'default', combatant.id, encounterId);
      }
    }
  };

  router.put('/encounters/:id/live-draft', (req, res) => {
    if (!dbAvailable) return res.status(503).json({ error: 'DB not available' });
    const encounterId = req.params.id;
    const { original, roster, settings } = req.body;
    if (!Array.isArray(original) || !Array.isArray(roster) || !settings || typeof settings !== 'object'
      || roster.some(combatant => !combatant?.id || !combatant.hp)
      || new Set(roster.map(combatant => combatant.id)).size !== roster.length) {
      return res.status(400).json({ error: 'Invalid encounter draft.' });
    }

    const saveDraft = db.transaction(() => {
      const existing = db.prepare('SELECT * FROM encounters WHERE id = ?').get(encounterId) as any;
      if (!existing?.isEncounterActive) throw new Error('This encounter is no longer live.');
      const latest = formatCombatants(db.prepare('SELECT * FROM combatants WHERE encounterId = ? ORDER BY rowid').all(encounterId));
      const result = applyLiveRosterDraft(latest, { original, roster }, existing.currentTurnIndex);
      const old = new Map(latest.map(combatant => [combatant.id, combatant]));
      const remaining = new Set(result.roster.map(combatant => combatant.id));
      const remove = db.prepare('DELETE FROM combatants WHERE id = ? AND encounterId = ?');
      for (const id of old.keys()) {
        if (!remaining.has(id)) remove.run(id, encounterId);
      }
      const update = prepareCombatantUpdate();
      const findCombatant = db.prepare('SELECT id FROM combatants WHERE id = ?');
      for (const combatant of result.roster) {
        const previous = old.get(combatant.id);
        if (!previous) {
          if (findCombatant.get(combatant.id)) throw new Error('A combatant already belongs to another encounter.');
          insertCombatant(combatant.id, encounterId, combatant);
        } else if (JSON.stringify(combatantValues(previous)) !== JSON.stringify(combatantValues(combatant))) {
          update.run(...combatantValues(combatant), combatant.id, encounterId);
        }
      }

      const { name, folder, backgroundImage, youtubeUrl, backgroundOpacity, panelOpacity, animationLevel, soundIds, huePreset } = settings;
      db.prepare(`UPDATE encounters SET name = ?, folder = ?, backgroundImage = ?, youtubeUrl = ?,
        backgroundOpacity = ?, panelOpacity = ?, animationLevel = ?, soundIds = ?, huePreset = ?,
        currentTurnIndex = ? WHERE id = ?`).run(
        name ?? existing.name, folder ?? existing.folder, backgroundImage ?? existing.backgroundImage,
        youtubeUrl ?? existing.youtubeUrl, backgroundOpacity ?? existing.backgroundOpacity,
        panelOpacity ?? existing.panelOpacity, animationLevel ?? existing.animationLevel,
        soundIds ? JSON.stringify(soundIds) : existing.soundIds, huePreset ?? existing.huePreset,
        result.currentTurnIndex, encounterId,
      );
      return result;
    });

    try {
      const result = saveDraft();
      io.to(`encounter:${encounterId}`).emit('encounter-updated', { encounterId });
      res.json(result);
    } catch (error) {
      res.status(409).json({ error: error instanceof Error ? error.message : 'Could not apply encounter changes.' });
    }
  });

  router.put('/encounters/:id/combatants/bulk', (req, res) => {
    if (!dbAvailable) return res.status(503).json({ success: false, message: 'DB not available' });
    const encounterId = req.params.id;
    const { combatants: combatantList, encounter } = req.body;
    if (!Array.isArray(combatantList)) return res.status(400).json({ success: false, message: 'combatants must be an array' });

    const bulkUpdate = db.transaction(() => {
      let encounterStatsResult;
      if (encounter) {
        const existing = db.prepare('SELECT * FROM encounters WHERE id = ?').get(encounterId) as any;
        if (existing) {
          const {
            name = existing.name, currentRound = existing.currentRound,
            currentTurnIndex = existing.currentTurnIndex, isEncounterActive = existing.isEncounterActive,
            showSummary = existing.showSummary, backgroundImage = existing.backgroundImage,
            youtubeUrl = existing.youtubeUrl, musicUrl = existing.musicUrl,
            encounterStats = existing.encounterStats, folder = existing.folder,
            completedAt = existing.completedAt, difficulty = existing.difficulty,
            backgroundOpacity = existing.backgroundOpacity, panelOpacity = existing.panelOpacity,
            soundIds = undefined, trackingData = undefined,
            lairActionsEnabled = existing.lairActionsEnabled,
            playerViewSettings = undefined, weather = existing.weather ?? 'none',
            budget = undefined, variants = undefined, sceneStart = undefined,
          } = encounter;
          const suppliedStats = parseStats(encounterStats);
          const startsNewRun = isEncounterActive && encounter.encounterStats === null;
          const previous = startsNewRun ? { ...existing, isEncounterActive: 0, combatTiming: null } : existing;
          const { clock, stats } = updateEncounterTiming(previous, !!isEncounterActive, currentRound, suppliedStats);
          encounterStatsResult = stats;
          const statsJson = stats ? JSON.stringify(stats) : null;
          const clockJson = clock ? JSON.stringify(clock) : null;
          const soundIdsJson = soundIds !== undefined ? JSON.stringify(soundIds) : existing.soundIds;
          const trackingJson = trackingData !== undefined ? (typeof trackingData === 'string' ? trackingData : JSON.stringify(trackingData)) : existing.trackingData;
          const playerViewSettingsJson = playerViewSettings !== undefined ? JSON.stringify(normalizePlayerViewSettings(playerViewSettings)) : existing.playerViewSettings;
          const budgetJson = budget !== undefined ? JSON.stringify(budget) : existing.budget;
          const variantsJson = variants !== undefined ? JSON.stringify(variants) : existing.variants;
          const sceneStartJson = sceneStart !== undefined ? JSON.stringify(sceneStart) : existing.sceneStart;
          db.prepare(`
            UPDATE encounters
            SET name = ?, currentRound = ?, currentTurnIndex = ?, isEncounterActive = ?,
                showSummary = ?, backgroundImage = ?, youtubeUrl = ?, musicUrl = ?,
                encounterStats = ?, combatTiming = ?, folder = ?, completedAt = ?, difficulty = ?,
                backgroundOpacity = ?, panelOpacity = ?, soundIds = ?, trackingData = ?,
                lairActionsEnabled = ?, playerViewSettings = ?, weather = ?,
                budget = ?, variants = ?, sceneStart = ?
            WHERE id = ?
          `).run(
            name, currentRound, currentTurnIndex, isEncounterActive ? 1 : 0,
            showSummary ? 1 : 0, backgroundImage, youtubeUrl, musicUrl,
            statsJson, clockJson, folder, completedAt, difficulty,
            backgroundOpacity, panelOpacity, soundIdsJson, trackingJson,
            lairActionsEnabled ? 1 : 0, playerViewSettingsJson, normalizeWeather(weather),
            budgetJson, variantsJson, sceneStartJson, encounterId
          );
        }
      }

      const stmt = prepareCombatantUpdate();

      let updated = 0;
      for (const c of combatantList) {
        if (!c.id) { console.warn('Skipping combatant without id in bulk update'); continue; }
        stmt.run(
          ...combatantValues(c), c.id, encounterId
        );
        updated++;
      }
      return { updated, encounterStats: encounterStatsResult };
    });

    try {
      const result = bulkUpdate();
      io.to(`encounter:${encounterId}`).emit('encounter-updated', { encounterId });
      res.json({ success: true, ...result });
    } catch (e: any) {
      res.status(500).json({ success: false, message: e.message });
    }
  });

  router.delete('/combatants/:id', (req, res) => {
    if (!dbAvailable) return res.status(503).json({ success: false, message: 'DB not available' });
    const deleteCombatant = db.transaction((id: string) => {
      const combatant = db.prepare('SELECT encounterId FROM combatants WHERE id = ?').get(id) as any;
      db.prepare('DELETE FROM combatants WHERE id = ?').run(id);
      return combatant;
    });
    const combatant = deleteCombatant(req.params.id);
    if (combatant) io.to(`encounter:${combatant.encounterId}`).emit('encounter-updated', { encounterId: combatant.encounterId });
    res.json({ success: true });
  });

  return router;
}
