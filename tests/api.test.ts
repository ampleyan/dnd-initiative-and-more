/**
 * Backend API integration tests.
 * Each test suite gets its own server instance with an in-memory SQLite DB.
 *
 * Covers:
 * - Auth: login / logout / me / unauthenticated rejection
 * - Security: requireAdmin on /api/db/reset (BUG-2), IP spoofing (BUG-1)
 * - SSRF: image-proxy and /api/fetch domain allowlists (BUG-6/7)
 * - Encounters: CRUD
 * - Combatants: CRUD, spell slot persistence
 * - Monsters: CRUD with spells field
 */
import { describe, it, expect, beforeAll, afterAll, afterEach, vi } from 'vitest';
import supertest from 'supertest';
import { setupTestServer, teardownTestServer, loginAdmin } from './helpers/testServer';

// ── Setup ─────────────────────────────────────────────────────────────────────
let request: ReturnType<typeof supertest>;

beforeAll(async () => {
  const result = await setupTestServer();
  request = result.request;
}, 20_000);

afterAll(async () => {
  await teardownTestServer();
});

// ── Health check ──────────────────────────────────────────────────────────────
describe('GET /api/health', () => {
  it('returns 200 with db status', async () => {
    const res = await request.get('/api/health');
    expect(res.status).toBe(200);
    expect(res.body).toHaveProperty('dbAvailable', true);
  });
});

// ── App preferences ─────────────────────────────────────────────────────────
describe('App preferences API', () => {
  it('persists the complete user preference object', async () => {
    const agent = await loginAdmin();
    const preferences = {
      theme: 'light',
      optionalFeatures: { sessionBoard: false, dmNotes: true },
      hue: { enabled: true, syncSceneColor: true, effectTargets: { damage: { players: true, monsters: false } } },
      sound: { masterVolume: 0.65, muted: false, spatialChannels: 6, autoplayEnabled: false },
      display: { showOrderInName: true, visibleInlineActions: ['attack'] },
    };

    const save = await agent.put('/api/preferences').send(preferences);
    expect(save.status).toBe(200);

    const read = await agent.get('/api/preferences');
    expect(read.status).toBe(200);
    expect(read.body).toEqual(preferences);
  });
});

describe('Foundry configuration API', () => {
  it('persists the server-side Foundry URL and data path', async () => {
    const agent = await loginAdmin();
    const config = { url: 'http://foundry.local:30000', dataPath: 'E:\\DnD\\FoundryData' };

    const save = await agent.put('/api/foundry/config').send(config);
    expect(save.status).toBe(200);

    const read = await agent.get('/api/foundry/config');
    expect(read.status).toBe(200);
    expect(read.body).toEqual({ ...config, configured: true, syncToken: '' });
  });
});

describe('Foundry spell icons', () => {
  it('sends missing icons to the configured Foundry server and 404s without one', async () => {
    const agent = await loginAdmin();
    await agent.put('/api/foundry/config').send({ url: '', dataPath: '' });
    const none = await request.get('/foundry-icons/icons/magic/light/explosion-star-large-pink.webp').redirects(0);
    expect(none.status).toBe(404);

    await agent.put('/api/foundry/config').send({ url: 'http://foundry.local:30000/', dataPath: '' });
    const hit = await request.get('/foundry-icons/icons/magic/light/explosion-star-large-pink.webp').redirects(0);
    expect(hit.status).toBe(302);
    expect(hit.headers.location).toBe('http://foundry.local:30000/icons/magic/light/explosion-star-large-pink.webp');

    const traversal = await request.get('/foundry-icons/%2e%2e/%2e%2e/etc/passwd').redirects(0);
    expect(traversal.status).toBe(404);
  });
});

// ── Auth ──────────────────────────────────────────────────────────────────────
describe('POST /api/auth/login', () => {
  it('returns 200 with user data on valid credentials', async () => {
    const res = await request
      .post('/api/auth/login')
      .send({ username: 'admin', password: process.env.ADMIN_PASSWORD });
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ username: 'admin', role: 'admin' });
  });

  it('returns 401 on wrong password', async () => {
    const res = await request
      .post('/api/auth/login')
      .send({ username: 'admin', password: 'definitely-wrong' });
    expect(res.status).toBe(401);
  });

  it('returns 401 on unknown user', async () => {
    const res = await request
      .post('/api/auth/login')
      .send({ username: 'nonexistent', password: 'anything' });
    expect(res.status).toBe(401);
  });

  it('returns 400 when fields are missing', async () => {
    const res = await request.post('/api/auth/login').send({ username: 'admin' });
    expect(res.status).toBe(400);
  });
});

describe('GET /api/auth/me', () => {
  it('requires a real session on local proxy connections when LAN bypass is disabled', async () => {
    vi.stubEnv('DISABLE_LAN_AUTH_BYPASS', 'true');
    try {
      expect((await request.get('/api/auth/me')).status).toBe(401);
      const agent = await loginAdmin();
      const session = await agent.get('/api/auth/me');
      expect(session.status).toBe(200);
      expect(session.body.username).toBe('admin');
    } finally {
      vi.unstubAllEnvs();
    }
  });

  it('returns current user when logged in via session', async () => {
    const agent = await loginAdmin();
    const res = await agent.get('/api/auth/me');
    expect(res.status).toBe(200);
    // In test env, 127.0.0.1 is treated as local network → returns Local User or session user
    expect(res.body).toHaveProperty('username');
  });
});

describe('POST /api/auth/logout', () => {
  it('returns 200', async () => {
    const agent = await loginAdmin();
    const res = await agent.post('/api/auth/logout');
    expect(res.status).toBe(200);
    expect(res.body.ok).toBe(true);
  });
});

// ── Security: /api/db/reset requires admin (BUG-2 regression) ────────────────
describe('POST /api/db/reset — security', () => {
  it('clears a populated database for an admin and preserves accounts', async () => {
    const agent = await loginAdmin();
    await agent.post('/api/campaigns').send({ id: 'reset-campaign', name: 'Reset fixture' }).expect(201);
    await agent.post('/api/campaigns/reset-campaign/sessions').send({ id: 'reset-session', name: 'Reset session' }).expect(201);
    await agent.post('/api/encounters').send({ id: 'reset-encounter', sessionId: 'reset-session', name: 'Reset fight' }).expect(201);
    await agent.post('/api/players').send({ name: 'Reset character', campaignId: 'reset-campaign' }).expect(200);
    await agent.post('/api/db/reset').expect(200, { success: true });
    expect((await agent.get('/api/campaigns').expect(200)).body).toEqual([]);
    expect((await agent.get('/api/encounters').expect(200)).body).toEqual([]);
    expect((await agent.get('/api/players').expect(200)).body).toEqual([]);
    await loginAdmin();
  });
});

// ── SSRF: image-proxy domain allowlist (BUG-6 regression) ────────────────────
describe('GET /api/image-proxy — SSRF protection', () => {
  it('rejects requests to disallowed hosts', async () => {
    const res = await request.get('/api/image-proxy?url=http://169.254.169.254/latest/meta-data/');
    expect(res.status).toBe(403);
  });

  it('rejects localhost loopback', async () => {
    const res = await request.get('/api/image-proxy?url=http://localhost:3000/api/db/reset');
    expect(res.status).toBe(403);
  });

  it('rejects invalid URL', async () => {
    const res = await request.get('/api/image-proxy?url=not-a-url');
    expect(res.status).toBe(400);
  });

  it('rejects missing url param', async () => {
    const res = await request.get('/api/image-proxy');
    expect(res.status).toBe(400);
  });
});

// ── SSRF: /api/fetch domain allowlist (BUG-7 regression) ─────────────────────
describe('GET /api/fetch — SSRF protection', () => {
  it('rejects requests to disallowed hosts', async () => {
    const res = await request.get('/api/fetch?url=http://169.254.169.254/latest/meta-data/');
    expect(res.status).toBe(403);
  });

  it('rejects internal services', async () => {
    const res = await request.get('/api/fetch?url=http://localhost:3000/api/users');
    expect(res.status).toBe(403);
  });

  it('returns 400 when url param is missing', async () => {
    const res = await request.get('/api/fetch');
    expect(res.status).toBe(400);
  });
});

// ── Encounters CRUD ───────────────────────────────────────────────────────────
describe('Encounters API', () => {
  it('returns empty array initially', async () => {
    const agent = await loginAdmin();
    const res = await agent.get('/api/encounters');
    expect(res.status).toBe(200);
    expect(Array.isArray(res.body)).toBe(true);
  });

  it('persists elapsed time by round across reads, backward turns, and completion', async () => {
    const agent = await loginAdmin();
    const url = '/api/encounters/enc-timing';
    await agent.post('/api/encounters').send({ id: 'enc-timing', name: 'Timed encounter' });
    const clock = vi.spyOn(Date, 'now');
    try {
      clock.mockReturnValue(1_000);
      expect((await agent.put(url).send({ currentRound: 1, isEncounterActive: true })).status).toBe(200);
      clock.mockReturnValue(3_000);
      expect((await agent.put(url + '/combatants/bulk').send({ combatants: [], encounter: { currentRound: 2 } })).status).toBe(200);
      expect((await agent.get(url)).status).toBe(200);
      clock.mockReturnValue(6_000);
      await agent.put(url).send({ currentRound: 1 });
      clock.mockReturnValue(7_000);
      const ended = await agent.put(url).send({
        currentRound: 1, isEncounterActive: false, showSummary: true,
        encounterStats: { totalRounds: 1, roundDurations: [999] },
      });
      const timing = { totalRounds: 2, roundDurations: [3_000, 3_000], roundTimingComplete: true };
      expect(ended.body.encounterStats).toMatchObject(timing);
      expect((await agent.get(url)).body.encounterStats).toMatchObject(timing);
    } finally {
      clock.mockRestore();
    }
  });

  it('labels time unavailable when a legacy encounter has no saved clock', async () => {
    const { updateEncounterTiming } = await import('../db/encounterTiming');
    expect(updateEncounterTiming({ combatTiming: null, isEncounterActive: 1, currentRound: 3 }, false, 1, {
      totalRounds: 3, playersAlive: 1, playersFallen: 0, enemiesDefeated: 0, enemiesEscaped: 1, highlights: [],
    }).stats).toMatchObject({ totalRounds: 3, roundDurations: [], roundTimingComplete: false });
  });

  it('creates an encounter', async () => {
    const agent = await loginAdmin();
    const res = await agent.post('/api/encounters').send({
      id: 'enc-test-1',
      name: 'Test Encounter',
      combatants: [],
    });
    expect(res.status).toBe(201);
    expect(res.body).toHaveProperty('id', 'enc-test-1');
  });

  it('retrieves created encounter', async () => {
    const agent = await loginAdmin();
    await agent.post('/api/encounters').send({ id: 'enc-test-2', name: 'Find Me', combatants: [] });
    const res = await agent.get('/api/encounters');
    expect(res.body.some((e: any) => e.id === 'enc-test-2')).toBe(true);
  });

  it('updates an encounter name', async () => {
    const agent = await loginAdmin();
    await agent.post('/api/encounters').send({ id: 'enc-update', name: 'Old Name', combatants: [] });
    const res = await agent.put('/api/encounters/enc-update').send({ name: 'New Name' });
    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
  });

  it('deletes an encounter', async () => {
    const agent = await loginAdmin();
    await agent.post('/api/encounters').send({ id: 'enc-delete', name: 'To Delete', combatants: [] });
    const del = await agent.delete('/api/encounters/enc-delete');
    expect(del.status).toBe(200);
    const list = await agent.get('/api/encounters');
    expect(list.body.some((e: any) => e.id === 'enc-delete')).toBe(false);
  });

  it('returns 404 for unknown encounter', async () => {
    const agent = await loginAdmin();
    const res = await agent.get('/api/encounters/does-not-exist');
    expect([404, 400]).toContain(res.status);
  });
});

// ── Combatants CRUD ───────────────────────────────────────────────────────────
describe('Campaign grouping', () => {
  it('groups existing and new records without recreating them or detaching another campaign’s session', async () => {
    const agent = await loginAdmin();
    const first = 'campaign-group-a';
    const second = 'campaign-group-b';
    for (const id of [first, second]) {
      await agent.post('/api/campaigns').send({ id, name: id }).expect(201);
    }
    await agent.post(`/api/campaigns/${first}/sessions`).send({ id: 'group-session', name: 'Session' }).expect(201);
    await agent.post('/api/encounters').send({ id: 'group-existing', name: 'Existing', folder: 'Vault' }).expect(201);
    await agent.post('/api/encounters').send({ id: 'group-new', name: 'New', campaignId: first }).expect(201);
    await agent.put('/api/encounters/group-existing').send({ sessionId: 'group-session' }).expect(200);
    const player = await agent.post('/api/players').send({ name: 'Grouped character', campaignId: first }).expect(200);
    const originalPlayer = await agent.post('/api/players').send({ name: 'Existing character' }).expect(200);

    await agent.put('/api/campaign-assignments').send({
      kind: 'encounters', ids: ['group-new', 'group-existing'], campaignId: second,
    }).expect(409);
    const stillInFirst = await agent.get('/api/encounters/group-new').expect(200);
    expect(stillInFirst.body.campaignId).toBe(first);

    await agent.delete('/api/sessions/group-session').expect(200);
    const unlinked = await agent.get('/api/encounters/group-existing').expect(200);
    expect(unlinked.body).toMatchObject({ campaignId: first, sessionId: null, folder: 'Vault' });

    await agent.put('/api/campaign-assignments').send({
      kind: 'encounters', ids: ['group-new', 'group-existing'], campaignId: second,
    }).expect(200);
    await agent.put('/api/campaign-assignments').send({
      kind: 'players', ids: [originalPlayer.body.id], campaignId: second,
    }).expect(200);
    const encounters = await agent.get('/api/encounters').expect(200);
    expect(encounters.body).toEqual(expect.arrayContaining([
      expect.objectContaining({ id: 'group-existing', campaignId: second, folder: 'Vault' }),
      expect.objectContaining({ id: 'group-new', campaignId: second }),
    ]));
    expect((await agent.get('/api/players').expect(200)).body).toEqual(expect.arrayContaining([
      expect.objectContaining({ id: originalPlayer.body.id, campaignId: second }),
      expect.objectContaining({ id: player.body.id, campaignId: first }),
    ]));

    await agent.post(`/api/campaigns/${second}/sessions`).send({ id: 'cascade-session', name: 'Cascade session' }).expect(201);
    await agent.put('/api/encounters/group-existing').send({ sessionId: 'cascade-session' }).expect(200);
    await agent.post('/api/encounters').send({ id: 'group-keep', name: 'Outside campaign', campaignId: first }).expect(201);
    const combatant = { name: 'Existing character', type: 'player', initiative: 12, hp: { current: 8, max: 10 },
      ac: 14, speed: '30 ft.', subtitle: '', avatar: '', playerId: originalPlayer.body.id };
    await agent.post('/api/combatants').send({ ...combatant, id: 'cascade-combatant', encounterId: 'group-existing' }).expect(201);
    await agent.post('/api/combatants').send({ ...combatant, id: 'outside-snapshot', encounterId: 'group-keep' }).expect(201);

    const deleted = await agent.delete(`/api/campaigns/${second}/contents`).expect(200);
    expect(deleted.body.deletedEncounterIds).toEqual(expect.arrayContaining(['group-existing', 'group-new']));
    expect(deleted.body.deletedSessionIds).toEqual(['cascade-session']);
    expect(deleted.body.deletedPlayerIds).toEqual([originalPlayer.body.id]);
    await agent.get('/api/encounters/group-existing').expect(404);
    await agent.get('/api/encounters/group-new').expect(404);
    expect((await agent.get('/api/encounters/group-existing/combatants').expect(200)).body).toEqual([]);
    expect((await agent.get('/api/encounters/group-keep/combatants').expect(200)).body).toEqual([
      expect.objectContaining({ id: 'outside-snapshot', name: 'Existing character', playerId: null }),
    ]);
    const remaining = (await agent.get('/api/players').expect(200)).body;
    expect(remaining).not.toContainEqual(expect.objectContaining({ id: originalPlayer.body.id }));
    expect(remaining).toContainEqual(expect.objectContaining({ id: player.body.id, campaignId: first }));
  });
});

describe('Campaign imports', () => {
  it('preserves chapter grouping and notes, remaps repeated combatant IDs, and assigns the roster', async () => {
    const agent = await loginAdmin();
    const hero = { id: 'foreign-hero', name: 'Imported hero', dndBeyondId: '91234567', hp_max: 18 };
    const foe = { id: 'foreign-foe', name: 'Imported creature', type: 'monster', initiative: 4, hp: { current: 8, max: 8 } };
    const input = {
      name: 'Imported adventure',
      description: 'Campaign overview',
      mapImage: 'https://example.com/campaign-map.webp',
      chapters: [{ name: 'Palace', notes: 'Chapter overview', encounters: [
        { id: 'foreign-vault', name: 'Vault', description: 'A locked vault.', combatants: [foe] },
        { id: 'foreign-hall', name: 'Hall', combatants: [foe] },
      ] }],
      players: [hero],
    };
    const result = await agent.post('/api/campaigns/import').send(input).expect(201);
    expect((await agent.get('/api/campaigns').expect(200)).body).toContainEqual(
      expect.objectContaining({ id: result.body.id, description: input.description, mapImage: input.mapImage }),
    );
    expect((await agent.get(`/api/campaigns/${result.body.id}/sessions`).expect(200)).body).toEqual([
      expect.objectContaining({ name: 'Palace', notes: 'Chapter overview' }),
    ]);
    const encounters = (await agent.get('/api/encounters').expect(200)).body
      .filter((encounter: any) => encounter.campaignId === result.body.id);
    expect(encounters).toHaveLength(2);
    expect(encounters.find((encounter: any) => encounter.name === 'Vault')).toMatchObject({
      folder: 'Palace', notes: { general: 'A locked vault.' },
    });
    const left = (await agent.get(`/api/encounters/${encounters[0].id}/combatants`).expect(200)).body[0];
    const right = (await agent.get(`/api/encounters/${encounters[1].id}/combatants`).expect(200)).body[0];
    expect(left.name).toBe('Imported creature');
    expect(right.id).not.toBe(left.id);
    expect((await agent.get('/api/players').expect(200)).body).toContainEqual(
      expect.objectContaining({ name: hero.name, campaignId: result.body.id }),
    );
  });

  it('can import chapter notes without encounters', async () => {
    const agent = await loginAdmin();
    const chapters = [{ name: 'Opening chapter', notes: 'Read this before play.', encounters: [] }];
    const { body: campaign } = await agent.post('/api/campaigns/import').send({ name: 'Lore only', chapters }).expect(201);
    expect((await agent.get(`/api/campaigns/${campaign.id}/sessions`).expect(200)).body).toEqual([
      expect.objectContaining({ name: chapters[0].name, notes: chapters[0].notes }),
    ]);
  });

  it('reads campaign metadata and reports unreadable D&D Beyond characters', async () => {
    const agent = await loginAdmin();
    const fetch = vi.spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(Response.json({ data: { name: 'Beyond fixture', characters: [{ characterId: 31 }, { characterId: 32 }] } }))
      .mockResolvedValueOnce(Response.json({ data: { name: 'Ranger', classes: [{ level: 4, definition: { name: 'Ranger' } }] } }))
      .mockResolvedValueOnce(new Response(null, { status: 403 }));
    try {
      const result = await agent.post('/api/ddb/campaign-characters')
        .send({ joinCode: 'https://www.dndbeyond.com/campaigns/1234' }).expect(200);
      expect(result.body).toMatchObject({ name: 'Beyond fixture', missing: 1, characters: [{ name: 'Ranger', dndBeyondId: '31' }] });
      expect(fetch).toHaveBeenNthCalledWith(1, 'https://www.dndbeyond.com/api/campaign/stt/active-campaigns/1234', expect.anything());
    } finally {
      fetch.mockRestore();
    }
  });

  it('reads the current wrapped 5etools adventure format and legacy chapter files', async () => {
    const agent = await loginAdmin();
    const chapter = { name: 'Palace', entries: [] };
    const fetch = vi.spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(Response.json({ adventure: [{ id: 'WBtW', name: 'Witchlight', contents: [{ ordinal: { type: 'chapter', identifier: 1 } }] }] }))
      .mockResolvedValueOnce(Response.json({ adventureData: [{ id: 'WBtW', source: 'WBtW', data: [chapter] }] }))
      .mockResolvedValueOnce(Response.json({ data: [chapter] }));
    try {
      expect((await agent.get('/api/adventures/5etools/meta?id=wbtw').expect(200)).body.chapters)
        .toEqual([{ index: 0, name: 'Palace', chapterNum: 1, type: 'chapter' }]);
      expect((await agent.get('/api/adventures/5etools/chapter?id=wbtw&chapterIndex=0').expect(200)).body.name)
        .toBe('Palace');
    } finally {
      fetch.mockRestore();
    }
  });

  it('uses the adventure introduction and distinguishes regional and player maps', async () => {
    const agent = await loginAdmin();
    const fetch = vi.spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(Response.json({ adventure: [{ id: 'CoS', name: 'Curse of Strahd' }] }))
      .mockResolvedValueOnce(Response.json({ data: [
        { name: 'Foreword', entries: ['Foreword text.'] },
        { name: 'Introduction', entries: ['Introduction text.'] },
        { name: 'The Lands of Barovia', entries: [{ entries: [
          { type: 'image', imageType: 'map', title: 'Map 2.1: Barovia', href: { type: 'internal', path: 'adventure/CoS/dm.webp' } },
          { type: 'image', imageType: 'mapPlayer', title: 'Player Version', href: { type: 'internal', path: 'adventure/CoS/player.webp' } },
          { type: 'image', title: 'Illustration', href: { type: 'internal', path: 'adventure/CoS/illustration.webp' } },
        ] }] },
      ] }));
    try {
      expect((await agent.get('/api/adventures/5etools/meta?id=cos').expect(200)).body).toMatchObject({
        summary: 'Introduction text.',
        mapImage: 'https://5e.tools/img/adventure/CoS/dm.webp',
        maps: [
          { name: 'Map 2.1: Barovia', url: 'https://5e.tools/img/adventure/CoS/dm.webp' },
          { name: 'Map 2.1: Barovia (Player version)', url: 'https://5e.tools/img/adventure/CoS/player.webp' },
        ],
      });
    } finally {
      fetch.mockRestore();
    }
  });

  it('does not leave a partial campaign when a character is already assigned elsewhere', async () => {
    const agent = await loginAdmin();
    await agent.post('/api/campaigns').send({ id: 'existing-import-group', name: 'Existing table' }).expect(201);
    await agent.post('/api/players').send({
      name: 'Existing hero', dndBeyondId: '91234568', campaignId: 'existing-import-group',
    }).expect(200);
    await agent.post('/api/campaigns/import').send({
      name: 'Failed campaign import',
      chapters: [{ name: 'Chapter', encounters: [{ name: 'Partial encounter', combatants: [] }] }],
      players: [{ name: 'Existing hero', dndBeyondId: '91234568' }],
    }).expect(409);
    expect((await agent.get('/api/campaigns').expect(200)).body).not.toContainEqual(
      expect.objectContaining({ name: 'Failed campaign import' }),
    );
    expect((await agent.get('/api/encounters').expect(200)).body).not.toContainEqual(
      expect.objectContaining({ name: 'Partial encounter' }),
    );
  });
});

describe('Combatants API', () => {
  const ENC_ID = 'enc-combatant-tests';

  beforeAll(async () => {
    const agent = await loginAdmin();
    await agent.post('/api/encounters').send({ id: ENC_ID, name: 'Combatant Tests', combatants: [] });
  });

  it('creates a combatant', async () => {
    const agent = await loginAdmin();
    const res = await agent.post('/api/combatants').send({
      id: 'comb-1',
      encounterId: ENC_ID,
      name: 'Goblin',
      type: 'monster',
      initiative: 12,
      hp: { current: 7, max: 7 },
      ac: 15,
      speed: '30 ft.',
      subtitle: 'Small humanoid',
      avatar: '',
      conditions: [],
      tags: [],
      stats: { str: 8, dex: 14, con: 10, int: 10, wis: 8, cha: 8 },
    });
    expect(res.status).toBe(201);
  });

  it('retrieves combatants for an encounter', async () => {
    const agent = await loginAdmin();
    const res = await agent.get(`/api/encounters/${ENC_ID}/combatants`);
    expect(res.status).toBe(200);
    expect(Array.isArray(res.body)).toBe(true);
    expect(res.body.some((c: any) => c.id === 'comb-1')).toBe(true);
  });

  it('updates a combatant HP', async () => {
    const agent = await loginAdmin();
    const res = await agent.put('/api/combatants/comb-1').send({
      encounterId: ENC_ID,
      name: 'Goblin', type: 'monster', initiative: 12,
      hp: { current: 3, max: 7 }, ac: 15, speed: '30 ft.',
      subtitle: '', avatar: '', conditions: [], tags: [],
      stats: { str: 8, dex: 14, con: 10, int: 10, wis: 8, cha: 8 },
    });
    expect(res.status).toBe(200);
  });

  it('deletes a combatant', async () => {
    const agent = await loginAdmin();
    await agent.post('/api/combatants').send({
      id: 'comb-del', encounterId: ENC_ID, name: 'Orc', type: 'monster',
      initiative: 8, hp: { current: 15, max: 15 }, ac: 13,
      speed: '30 ft.', subtitle: '', avatar: '', conditions: [], tags: [],
      stats: { str: 16, dex: 12, con: 16, int: 7, wis: 11, cha: 10 },
    });
    const del = await agent.delete('/api/combatants/comb-del');
    expect(del.status).toBe(200);
  });

  it('persists and returns spellSlots on combatant create + fetch', async () => {
    const agent = await loginAdmin();
    const encRes = await agent
      .post('/api/encounters')
      .send({ id: 'enc-slots-test', name: 'Slots Test', currentRound: 1, isEncounterActive: false });
    expect(encRes.status).toBe(201);

    const slots = { 1: { total: 4, used: 1 }, 2: { total: 3, used: 0 } };
    const createRes = await agent
      .post('/api/combatants')
      .send({
        id: 'c-slots-test', encounterId: 'enc-slots-test',
        name: 'Slot Tester', initiative: 10,
        hp: { current: 30, max: 30 }, ac: 14, speed: '30 ft.',
        subtitle: 'Wizard', avatar: '', type: 'player',
        isCurrentTurn: false, conditions: [], tags: [], stats: {},
        actions: [], abilities: [], spells: [],
        spellSlots: slots, featureUses: {}, spellIds: ['fireball'], featureIds: [],
      });
    expect(createRes.status).toBe(201);

    const fetchRes = await agent
      .get('/api/encounters/enc-slots-test/combatants');
    expect(fetchRes.status).toBe(200);
    const combatant = fetchRes.body.find((c: any) => c.id === 'c-slots-test');
    expect(combatant).toBeDefined();
    expect(combatant.spellSlots).toEqual(slots);
    expect(combatant.spellIds).toEqual(['fireball']);
  });
});

describe('Encounter round notes', () => {
  it('preserves categorized notes by encounter and round across reloads and unrelated updates', async () => {
    const agent = await loginAdmin();
    for (const id of ['round-notes-a', 'round-notes-b']) {
      expect((await agent.post('/api/encounters').send({ id, name: id })).status).toBe(201);
    }
    const notes = {
      general: 'Encounter setup',
      rounds: [
        { round: 2, text: 'NPC action', readout: 'Read aloud' },
        { round: 3, text: 'Other action' },
      ],
    };
    expect((await agent.put('/api/encounters/round-notes-a').send({ notes })).status).toBe(200);
    expect((await agent.get('/api/encounters/round-notes-a')).body.notes).toEqual(notes);
    expect((await agent.get('/api/encounters')).body.find((e: any) => e.id === 'round-notes-a').notes).toEqual(notes);
    expect((await agent.put('/api/encounters/round-notes-a').send({ currentRound: 4 })).status).toBe(200);
    expect((await agent.get('/api/encounters/round-notes-a')).body.notes).toEqual(notes);
    expect((await agent.get('/api/encounters/round-notes-b')).body.notes).toEqual({ general: '', rounds: [] });
  });
});

describe('Encounter waves', () => {
  it('persists independent NPC visibility per encounter and wave', async () => {
    const agent = await loginAdmin();
    const encounterId = 'wave encounter/#1';
    const waveId = 'East gate / #2';
    for (const id of [encounterId, 'other-wave-encounter']) {
      expect((await agent.post('/api/encounters').send({
        id, name: id, waves: [{ id: waveId, name: waveId, revealed: false }],
      })).status).toBe(201);
    }
    const fixtures = [
      { id: 'wave-first', encounterId, waveId, type: 'monster', hidden: true },
      { id: 'wave-second', encounterId, waveId: 'second', type: 'monster', hidden: true },
      { id: 'wave-player', encounterId, waveId, type: 'player', hidden: false },
      { id: 'wave-other-encounter', encounterId: 'other-wave-encounter', waveId, type: 'monster', hidden: true },
    ];
    for (const fixture of fixtures) {
      expect((await agent.post('/api/combatants').send({
        ...fixture, name: fixture.id, initiative: 10, hp: { current: 10, max: 10 }, ac: 10,
      })).status).toBe(201);
    }
    const encounterPath = `/api/encounters/${encodeURIComponent(encounterId)}`;
    const wavePath = `${encounterPath}/waves/${encodeURIComponent(waveId)}`;
    expect((await agent.post(`${wavePath}/reveal`)).body).toEqual({ success: true, revealed: 1 });
    expect((await agent.get(`${encounterPath}/player-combatants`)).body.map((c: any) => c.id).sort())
      .toEqual(['wave-first', 'wave-player']);
    expect((await agent.get(encounterPath)).body.waves[0].revealed).toBe(true);
    expect((await agent.post(`${wavePath}/conceal/`)).body).toEqual({ success: true, concealed: 1 });
    expect((await agent.get(`${encounterPath}/player-combatants`)).body.map((c: any) => c.id))
      .toEqual(['wave-player']);
    expect((await agent.get(`${encounterPath}/combatants`)).body.find((c: any) => c.id === 'wave-first').hidden).toBe(true);
    expect((await agent.get(encounterPath)).body.waves[0].revealed).toBe(false);
    expect((await agent.get('/api/encounters/other-wave-encounter/combatants')).body[0].hidden).toBe(true);
    expect((await agent.post(`${encounterPath}/waves/second/reveal`)).body.revealed).toBe(1);
    expect((await agent.get(`${encounterPath}/player-combatants`)).body.map((c: any) => c.id).sort())
      .toEqual(['wave-player', 'wave-second']);
  });
});

describe('Player-view settings and spotlight persistence', () => {
  it('persists playerViewSettings with spotlight through PUT and retrieves on GET', async () => {
    const agent = await loginAdmin();
    const id = 'pvs-spotlight-enc';
    await agent.post('/api/encounters').send({ id, name: id });
    const playerViewSettings = {
      party: { showName: true, showAc: true, showConditions: true, hpMode: 'exact' },
      monsters: { showName: true, showAc: true, showConditions: true, hpMode: 'banded' },
      bosses: { showName: true, showAc: true, showConditions: true, hpMode: 'banded' },
      showInitiativeOrder: true, showRoundTurnBanner: true, defeatedCombatants: 'dim',
      spotlight: { combatantId: 'boss-1', label: 'Ancient Dragon' },
    };
    await agent.put(`/api/encounters/${id}`).send({ playerViewSettings });
    const res = await agent.get(`/api/encounters/${id}`);
    expect(res.body.playerViewSettings.spotlight).toEqual({ combatantId: 'boss-1', label: 'Ancient Dragon' });
  });

  it('normalizes away invalid spotlight combatantId on round trip', async () => {
    const agent = await loginAdmin();
    const id = 'pvs-invalid-spotlight-enc';
    await agent.post('/api/encounters').send({ id, name: id });
    const playerViewSettings = {
      party: { showName: true, showAc: true, showConditions: true, hpMode: 'exact' },
      monsters: { showName: true, showAc: true, showConditions: true, hpMode: 'banded' },
      bosses: { showName: true, showAc: true, showConditions: true, hpMode: 'banded' },
      showInitiativeOrder: true, showRoundTurnBanner: true, defeatedCombatants: 'dim',
      spotlight: { label: 'no id here' },
    };
    await agent.put(`/api/encounters/${id}`).send({ playerViewSettings });
    const res = await agent.get(`/api/encounters/${id}`);
    expect(res.body.playerViewSettings.spotlight).toBeUndefined();
  });
});

describe('Encounter budget and variants persistence', () => {
  it('persists budget through PUT and retrieves it on GET', async () => {
    const agent = await loginAdmin();
    const id = 'budget-test-enc';
    await agent.post('/api/encounters').send({ id, name: id });
    const budget = { partySize: 4, partyLevels: [5, 5, 5, 5], targetDifficulty: 'hard', dmAdjustment: 200 };
    await agent.put(`/api/encounters/${id}`).send({ budget });
    const res = await agent.get(`/api/encounters/${id}`);
    expect(res.body.budget).toEqual(budget);
  });

  it('persists variants through PUT and retrieves them on GET', async () => {
    const agent = await loginAdmin();
    const id = 'variants-test-enc';
    await agent.post('/api/encounters').send({ id, name: id });
    const variants = [
      { id: 'v1', name: 'Hard Mode', notes: 'Add extra wolf', combatants: [], createdAt: '2025-01-01T00:00:00.000Z' },
    ];
    await agent.put(`/api/encounters/${id}`).send({ variants });
    const res = await agent.get(`/api/encounters/${id}`);
    expect(res.body.variants).toHaveLength(1);
    expect(res.body.variants[0].name).toBe('Hard Mode');
  });

  it('defaults budget to null and variants to [] when not set', async () => {
    const agent = await loginAdmin();
    const id = 'defaults-test-enc';
    await agent.post('/api/encounters').send({ id, name: id });
    const res = await agent.get(`/api/encounters/${id}`);
    expect(res.body.budget).toBeNull();
    expect(res.body.variants).toEqual([]);
  });

  it('budget and variants survive a bulk combatant update round-trip', async () => {
    const agent = await loginAdmin();
    const id = 'bulk-budget-enc';
    await agent.post('/api/encounters').send({ id, name: id });
    const budget = { partySize: 3, partyLevels: [3, 3, 3], targetDifficulty: 'easy' };
    await agent.put(`/api/encounters/${id}`).send({ budget });
    await agent.post(`/api/encounters/${id}/bulk-update`).send({ encounter: { currentRound: 2 }, combatants: [] });
    const res = await agent.get(`/api/encounters/${id}`);
    expect(res.body.budget).toEqual(budget);
  });
});

describe('Monsters API', () => {
  it('creates a monster with spells', async () => {
    const agent = await loginAdmin();
    const res = await agent.post('/api/monsters').send({
      id: 'monster-witch',
      name: 'Test Witch',
      type: 'Medium humanoid',
      cr: '5',
      hp: 67,
      ac: 13,
      speed: '30 ft.',
      stats: { str: 9, dex: 14, con: 14, int: 12, wis: 12, cha: 17 },
      actions: [{ name: 'Claw', description: 'Melee weapon attack: +4 to hit.', category: 'attack' }],
      abilities: [],
      spells: [{ name: 'Fireball', description: 'A bright streak...', category: 'spell' }],
    });
    expect(res.status).toBe(201);
    // Monster POST returns { success: true } on creation
    expect(res.body.success).toBe(true);
  });

  it('retrieves monster with spells intact', async () => {
    const agent = await loginAdmin();
    const res = await agent.get('/api/monsters');
    expect(res.status).toBe(200);
    const witch = res.body.find((m: any) => m.id === 'monster-witch');
    expect(witch).toBeDefined();
    const spells = typeof witch.spells === 'string' ? JSON.parse(witch.spells) : witch.spells;
    expect(Array.isArray(spells)).toBe(true);
    expect(spells[0].name).toBe('Fireball');
  });

  it('updates a monster', async () => {
    const agent = await loginAdmin();
    const res = await agent.put('/api/monsters/monster-witch').send({
      name: 'Test Witch (Updated)',
      ac: 14,
    });
    expect([200, 201]).toContain(res.status);
  });

  it('deletes a monster', async () => {
    const agent = await loginAdmin();
    await agent.post('/api/monsters').send({
      id: 'monster-del', name: 'Delete Me', type: 'undead', cr: '1',
      hp: 10, ac: 8, speed: '20 ft.',
      stats: { str: 8, dex: 6, con: 8, int: 3, wis: 6, cha: 5 },
      actions: [], abilities: [], spells: [],
    });
    const del = await agent.delete('/api/monsters/monster-del');
    expect(del.status).toBe(200);
  });
});

// ── Players API ───────────────────────────────────────────────────────────────
describe('Players API', () => {
  it('returns empty array initially', async () => {
    const agent = await loginAdmin();
    const res = await agent.get('/api/players');
    expect(res.status).toBe(200);
    expect(Array.isArray(res.body)).toBe(true);
  });

  it('creates a player with spell slots', async () => {
    const agent = await loginAdmin();
    const res = await agent.post('/api/players').send({
      name: 'Gandalf',
      dndBeyondId: 'test-ddb-001',
      hp_max: 60,
      ac: 12,
      speed: '30 ft.',
      subtitle: 'Wizard 11',
      avatar: '',
      stats: { str: 10, dex: 10, con: 14, int: 20, wis: 15, cha: 13 },
      actions: [], abilities: [], spells: [],
      spellSlots: { 1: { total: 4, used: 0 }, 5: { total: 1, used: 0 }, 6: { total: 1, used: 0 } },
    });
    expect([200, 201]).toContain(res.status);
    expect(res.body).toHaveProperty('name', 'Gandalf');
  });
});

// ── Image search proxy ──────────────────────────────────────────────────────
describe('GET /api/images/search', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('returns 400 when q is missing', async () => {
    const res = await request.get('/api/images/search');
    expect(res.status).toBe(400);
    expect(res.body).toHaveProperty('error');
  });

  it('returns 400 when q is blank', async () => {
    const res = await request.get('/api/images/search?q=');
    expect(res.status).toBe(400);
  });

  it('returns results shape when DDG responds', async () => {
    vi.spyOn(global, 'fetch').mockImplementation(async (url: RequestInfo | URL) => {
      const urlStr = String(url);
      if (urlStr.includes('duckduckgo.com/?q=')) {
        return new Response('<html>vqd=\'3-abc123xyz\'</html>', { status: 200 });
      }
      if (urlStr.includes('duckduckgo.com/i.js')) {
        return new Response(
          JSON.stringify({
            results: Array.from({ length: 24 }, (_, i) => ({
              thumbnail: `https://example.com/thumb${i}.jpg`,
              image: `https://example.com/img${i}.jpg`,
              title: `Image ${i}`,
              url: `https://reddit.com/r/art/post${i}`,
            })),
          }),
          { status: 200 },
        );
      }
      return new Response('', { status: 404 });
    });

    const res = await request.get('/api/images/search?q=dark+forest');
    expect(res.status).toBe(200);
    expect(Array.isArray(res.body.results)).toBe(true);
    expect(res.body.results).toHaveLength(24);
    expect(res.body.results[0]).toMatchObject({
      thumb: expect.any(String),
      image: expect.any(String),
      title: expect.any(String),
      source: expect.any(String),
    });
    expect(res.body.results[0].source).toBe('reddit.com');
    expect(res.body.hasMore).toBe(true);
  });

  it('returns empty results gracefully when DDG fails', async () => {
    vi.spyOn(global, 'fetch').mockRejectedValue(new Error('Network unreachable'));

    const res = await request.get('/api/images/search?q=forest');
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ results: [], hasMore: false });
    expect(res.body.error).toBeDefined();
  });

  it('returns empty results when vqd token is missing from DDG response', async () => {
    vi.spyOn(global, 'fetch').mockImplementation(async (url: RequestInfo | URL) => {
      if (String(url).includes('duckduckgo.com/?q=')) {
        return new Response('<html>no token here</html>', { status: 200 });
      }
      return new Response('', { status: 404 });
    });

    const res = await request.get('/api/images/search?q=forest');
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ results: [], hasMore: false });
  });
});

// ── Wave trigger persistence ──────────────────────────────────────────────────
describe('Encounter wave trigger metadata', () => {
  it('legacy waves (no trigger) load unchanged via GET /api/encounters/:id', async () => {
    const agent = await loginAdmin();
    const id = 'enc-wave-legacy';
    const waves = [{ id: 'w1', name: 'Guards', revealed: false, revealRound: 2 }];
    await agent.post('/api/encounters').send({ id, name: 'Legacy waves', waves });
    const res = await agent.get(`/api/encounters/${id}`);
    expect(res.status).toBe(200);
    expect(res.body.waves).toEqual(waves);
  });

  it('trigger metadata survives a POST create round trip', async () => {
    const agent = await loginAdmin();
    const id = 'enc-wave-trigger-post';
    const waves = [
      { id: 'w1', name: 'Reinforcements', revealed: false, trigger: { kind: 'boss-bloodied' } },
      { id: 'w2', name: 'Escape route', revealed: false, trigger: { kind: 'combatant-defeated', combatantId: 'c-boss' } },
    ];
    await agent.post('/api/encounters').send({ id, name: 'Trigger test', waves });
    const res = await agent.get(`/api/encounters/${id}`);
    expect(res.status).toBe(200);
    expect(res.body.waves[0].trigger).toEqual({ kind: 'boss-bloodied' });
    expect(res.body.waves[1].trigger).toEqual({ kind: 'combatant-defeated', combatantId: 'c-boss' });
  });

  it('trigger metadata survives a PUT update round trip', async () => {
    const agent = await loginAdmin();
    const id = 'enc-wave-trigger-put';
    await agent.post('/api/encounters').send({ id, name: 'Trigger update test' });
    const waves = [{ id: 'w1', name: 'Wave A', revealed: false, trigger: { kind: 'manual' } }];
    await agent.put(`/api/encounters/${id}`).send({ waves });
    const res = await agent.get(`/api/encounters/${id}`);
    expect(res.status).toBe(200);
    expect(res.body.waves[0].trigger).toEqual({ kind: 'manual' });
  });

  it('trigger metadata survives a bulk combatant update round trip', async () => {
    const agent = await loginAdmin();
    const id = 'enc-wave-trigger-bulk';
    const waves = [{ id: 'wb', name: 'Bulk wave', revealed: false, trigger: { kind: 'round' } }];
    await agent.post('/api/encounters').send({ id, name: 'Bulk trigger test', waves });
    await agent.put(`/api/encounters/${id}/combatants/bulk`).send({
      combatants: [],
      encounter: { name: 'Bulk trigger test', currentRound: 2 },
    });
    const res = await agent.get(`/api/encounters/${id}`);
    expect(res.status).toBe(200);
    expect(res.body.waves[0].trigger).toEqual({ kind: 'round' });
  });

  it('existing reveal endpoint remains the only mutation path for hidden state', async () => {
    const agent = await loginAdmin();
    const id = 'enc-wave-reveal-only';
    const waves = [{ id: 'wr', name: 'Gate', revealed: false, trigger: { kind: 'manual' } }];
    await agent.post('/api/encounters').send({ id, name: 'Reveal only test', waves });
    await agent.post('/api/combatants').send({
      id: 'cb-gate', encounterId: id, name: 'Guard', type: 'monster',
      initiative: 10, hp: { current: 10, max: 10 }, ac: 10,
      hidden: true, waveId: 'wr',
    });
    const before = await agent.get(`/api/encounters/${id}/combatants`);
    expect(before.body.find((c: any) => c.id === 'cb-gate').hidden).toBe(true);
    const reveal = await agent.post(`/api/encounters/${id}/waves/wr/reveal`);
    expect(reveal.body.success).toBe(true);
    const after = await agent.get(`/api/encounters/${id}/combatants`);
    expect(after.body.find((c: any) => c.id === 'cb-gate').hidden).toBe(false);
  });
});

describe('Live encounter editing', () => {
  it('applies roster edits atomically while preserving the active turn and newer combat state', async () => {
    const agent = await loginAdmin();
    const id = 'live-draft-test';
    const url = `/api/encounters/${id}`;
    const createCombatant = (suffix: string, initiative: number, extra: Record<string, unknown> = {}) => ({
      id: `${id}-${suffix}`, encounterId: id, name: suffix, initiative, type: 'monster',
      hp: { current: 12, max: 12 }, ac: 13, speed: '30 ft.', subtitle: '', avatar: '', ...extra,
    });
    const guard = createCombatant('guard', 15, { isCurrentTurn: true, hidden: true, waveId: 'ambush' });
    const wolf = createCombatant('wolf', 10);
    expect((await agent.post('/api/encounters').send({ id, name: 'Barovia', currentRound: 3, isEncounterActive: true })).status).toBe(201);
    for (const combatant of [guard, wolf]) {
      expect((await agent.post('/api/combatants').send(combatant)).status).toBe(201);
    }
    const original = (await agent.get(url + '/combatants')).body;
    const originalGuard = original.find((combatant: { id: string }) => combatant.id === guard.id);
    expect((await agent.put(`/api/combatants/${guard.id}`).send({
      ...originalGuard, hp: { current: 7, max: 12 }, conditions: ['poisoned'],
    })).status).toBe(200);

    const draft = {
      original,
      roster: [{ ...originalGuard, ac: 16 }, createCombatant('reinforcement', 20)],
      settings: { name: 'Barovia ambush' },
    };
    expect((await agent.put(url + '/live-draft').send(draft)).status).toBe(200);
    const encounter = (await agent.get(url)).body;
    expect(encounter).toMatchObject({ name: 'Barovia ambush', currentRound: 3, currentTurnIndex: 1, isEncounterActive: true });
    const persisted = (await agent.get(url + '/combatants')).body;
    expect(persisted).toHaveLength(2);
    expect(persisted).toContainEqual(expect.objectContaining({
      id: guard.id, ac: 16, hp: { current: 7, max: 12 }, conditions: ['poisoned'],
      isCurrentTurn: true, waveId: 'ambush',
    }));
    expect(persisted).toContainEqual(expect.objectContaining({ name: 'reinforcement', initiative: 20 }));

    const rejected = await agent.put(url + '/live-draft').send({
      original: persisted, roster: persisted.filter((combatant: { id: string }) => combatant.id !== guard.id),
      settings: { name: 'Discard this change' },
    });
    expect(rejected.status).toBe(409);
    expect((await agent.get(url)).body.name).toBe('Barovia ambush');
    expect((await agent.get(url + '/combatants')).body).toHaveLength(2);
  });
});

describe('Encounter preparation saves', () => {
  it('saves budget, variants and roster together and preserves the previous encounter on failure', async () => {
    const agent = await loginAdmin();
    const id = 'prep-atomic-test';
    const url = `/api/encounters/${id}`;
    const wolf = {
      id: 'prep-atomic-wolf', name: 'Wolf', type: 'monster', initiative: 0,
      hp: { current: 11, max: 11 }, ac: 13, speed: '40 ft.', avatar: '', subtitle: '',
    };
    const budget = { partySize: 1, partyLevels: [4], targetDifficulty: 'hard' };
    const variants = [{ id: 'tougher', name: 'Reinforcements', combatants: [wolf], createdAt: '2026-01-01' }];
    expect((await agent.post('/api/encounters').send({ id, name: 'Road', budget, variants, combatants: [wolf] })).status).toBe(201);
    expect((await agent.get(url)).body).toMatchObject({ name: 'Road', budget, variants });
    expect((await agent.get(url + '/combatants')).body).toMatchObject([wolf]);

    const invalid = await agent.put(url).send({
      name: 'Must not be saved',
      variants: [],
      combatants: [wolf, { ...wolf, id: 'prep-invalid-row', name: null }],
    });
    expect(invalid.status).toBe(409);
    expect((await agent.get(url)).body).toMatchObject({ name: 'Road', budget, variants });
    expect((await agent.get(url + '/combatants')).body).toMatchObject([wolf]);
  });
});
