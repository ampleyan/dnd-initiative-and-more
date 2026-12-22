import { Router } from 'express';

export function createCampaignsRouter(db: any, dbAvailable: boolean) {
  const router = Router();

  router.get('/campaigns', (req, res) => {
    if (!dbAvailable) return res.json([]);
    res.json(db.prepare(`
      SELECT c.*, COALESCE(s.sessionCount, 0) as sessionCount
      FROM campaigns c
      LEFT JOIN (SELECT campaignId, COUNT(*) as sessionCount FROM sessions GROUP BY campaignId) s ON s.campaignId = c.id
      ORDER BY c.createdAt DESC
    `).all());
  });

  router.post('/campaigns', (req, res) => {
    if (!dbAvailable) return res.status(503).json({ success: false, message: 'DB not available' });
    const { id, name, description, mapImage } = req.body as { id: string; name: string; description?: string; mapImage?: string };
    if (!id || !name) return res.status(400).json({ error: 'id and name required' });
    db.prepare('INSERT INTO campaigns (id, name, description, mapImage) VALUES (?, ?, ?, ?)').run(id, name, description ?? '', mapImage ?? '');
    res.status(201).json({ id, name });
  });

  router.put('/campaigns/:id', (req, res) => {
    if (!dbAvailable) return res.status(503).json({ success: false });
    const existing = db.prepare('SELECT * FROM campaigns WHERE id = ?').get(req.params.id) as any;
    if (!existing) return res.status(404).json({ error: 'Not found' });
    const { name = existing.name, description = existing.description, mapImage = existing.mapImage } = req.body;
    db.prepare('UPDATE campaigns SET name = ?, description = ?, mapImage = ? WHERE id = ?').run(name, description, mapImage, req.params.id);
    res.json({ success: true });
  });

  router.delete(['/campaigns/:id', '/campaigns/:id/contents'], (req, res) => {
    if (!dbAvailable) return res.status(503).json({ success: false });
    const campaignId = req.params.id;
    const removeCampaign = db.transaction(() => {
      // Prefer session ownership so older encounters with no direct campaign ID
      // are included without deleting encounters that belong to another session.
      const ownedEncounter = 'COALESCE((SELECT campaignId FROM sessions WHERE id = encounters.sessionId), encounters.campaignId) = ?';
      const deletedEncounters = db.prepare(`DELETE FROM encounters WHERE ${ownedEncounter} RETURNING id`).all(campaignId) as { id: string }[];
      // Keep combatant snapshots in other campaigns and remove the deleted
      // character link so they no longer refer to a missing character.
      db.prepare('UPDATE combatants SET playerId = NULL WHERE playerId IN (SELECT id FROM players WHERE campaignId = ?)').run(campaignId);
      const deletedPlayers = db.prepare('DELETE FROM players WHERE campaignId = ? RETURNING id').all(campaignId) as { id: string }[];
      const deletedSessions = db.prepare('DELETE FROM sessions WHERE campaignId = ? RETURNING id').all(campaignId) as { id: string }[];
      db.prepare('DELETE FROM campaigns WHERE id = ?').run(campaignId);
      return {
        deletedEncounterIds: deletedEncounters.map(row => row.id),
        deletedPlayerIds: deletedPlayers.map(row => row.id),
        deletedSessionIds: deletedSessions.map(row => row.id),
      };
    });
    try {
      res.json({ success: true, ...removeCampaign() });
    } catch (error) {
      res.status(500).json({ error: error instanceof Error ? error.message : 'Campaign deletion failed.' });
    }
  });

  router.put('/campaign-assignments', (req, res) => {
    if (!dbAvailable) return res.status(503).json({ error: 'DB not available' });
    const { campaignId, kind, ids } = req.body;
    if ((kind !== 'encounters' && kind !== 'players') ||
        !Array.isArray(ids) || !ids.length || ids.some(id => typeof id !== 'string' || !id) ||
        (campaignId !== null && (typeof campaignId !== 'string' || !campaignId))) {
      return res.status(400).json({ error: 'Choose a campaign and at least one record.' });
    }
    if (campaignId && !db.prepare('SELECT id FROM campaigns WHERE id = ?').get(campaignId)) {
      return res.status(404).json({ error: 'Campaign not found.' });
    }

    const read = kind === 'encounters'
      ? db.prepare('SELECT e.id, s.campaignId AS sessionCampaignId FROM encounters e LEFT JOIN sessions s ON s.id = e.sessionId WHERE e.id = ?')
      : db.prepare('SELECT id FROM players WHERE id = ?');
    const update = db.prepare(`UPDATE ${kind} SET campaignId = ? WHERE id = ?`);
    const status = db.transaction(() => {
      const records = [...new Set<string>(ids)].map(id => read.get(id));
      if (records.some(record => !record)) return 404;
      if (records.some(record => record.sessionCampaignId && record.sessionCampaignId !== campaignId)) return 409;
      for (const record of records) update.run(campaignId, record.id);
      return 200;
    })();
    if (status === 404) return res.status(status).json({ error: 'A selected record was not found.' });
    if (status === 409) return res.status(status).json({ error: 'Unlink the encounter from its session before moving it to another campaign.' });
    res.json({ success: true });
  });

  router.get('/campaigns/:campaignId/sessions', (req, res) => {
    if (!dbAvailable) return res.json([]);
    res.json(db.prepare('SELECT * FROM sessions WHERE campaignId = ? ORDER BY createdAt DESC').all(req.params.campaignId));
  });

  router.post('/campaigns/:campaignId/sessions', (req, res) => {
    if (!dbAvailable) return res.status(503).json({ success: false });
    const { id, name, date, notes } = req.body as { id: string; name: string; date?: string; notes?: string };
    if (!id || !name) return res.status(400).json({ error: 'id and name required' });
    db.prepare('INSERT INTO sessions (id, campaignId, name, date, notes) VALUES (?, ?, ?, ?, ?)').run(id, req.params.campaignId, name, date ?? '', notes ?? '');
    res.status(201).json({ id, name });
  });

  router.put('/sessions/:id', (req, res) => {
    if (!dbAvailable) return res.status(503).json({ success: false });
    const existing = db.prepare('SELECT * FROM sessions WHERE id = ?').get(req.params.id) as any;
    if (!existing) return res.status(404).json({ error: 'Not found' });
    const { name = existing.name, date = existing.date, notes = existing.notes } = req.body;
    db.prepare('UPDATE sessions SET name = ?, date = ?, notes = ? WHERE id = ?').run(name, date, notes, req.params.id);
    res.json({ success: true });
  });

  router.delete('/sessions/:id', (req, res) => {
    if (!dbAvailable) return res.status(503).json({ success: false });
    db.transaction(() => {
      db.prepare('UPDATE encounters SET campaignId = (SELECT campaignId FROM sessions WHERE id = ?), sessionId = NULL WHERE sessionId = ?').run(req.params.id, req.params.id);
      db.prepare('DELETE FROM sessions WHERE id = ?').run(req.params.id);
    })();
    res.json({ success: true });
  });

  return router;
}
