import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import Database from 'better-sqlite3';
import express from 'express';
import session from 'express-session';
import request from 'supertest';
import { expect, it } from 'vitest';
import { SqliteSessionStore } from '../db/sessionStore';

it('restores a signed-in session after restart and removes it on logout', async () => {
  const temp = mkdtempSync(join(tmpdir(), 'initiative-sessions-'));
  let db = new Database(join(temp, 'tracker.db'));
  const server = () => {
    const app = express();
    app.use(session({
      secret: 'test-secret',
      store: new SqliteSessionStore(db),
      saveUninitialized: false,
      resave: false,
      rolling: true,
      cookie: { maxAge: 60_000 },
    }));
    app.post('/login', (req, res) => {
      Object.assign(req.session, { userId: 'player-1' });
      res.sendStatus(204);
    });
    app.get('/me', (req, res) => {
      const current = req.session as typeof req.session & { userId?: string };
      if (!current.userId) return res.sendStatus(401);
      res.json({ id: current.userId });
    });
    app.post('/logout', (req, res, next) => {
      req.session.destroy(error => error ? next(error) : res.sendStatus(204));
    });
    return app;
  };

  try {
    const login = await request(server()).post('/login').expect(204);
    const cookie = (login.headers['set-cookie'] as unknown as string[])[0].split(';')[0];
    db.close();
    db = new Database(join(temp, 'tracker.db'));
    const afterRestart = server();
    await request(afterRestart).get('/me').set('Cookie', cookie).expect(200, { id: 'player-1' });
    await request(afterRestart).post('/logout').set('Cookie', cookie).expect(204);
    await request(afterRestart).get('/me').set('Cookie', cookie).expect(401);
  } finally {
    db.close();
    rmSync(temp, { recursive: true, force: true });
  }
});
