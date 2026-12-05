import type Database from 'better-sqlite3';
import session, { type SessionData } from 'express-session';

export const SESSION_MAX_AGE = 7 * 24 * 60 * 60 * 1000;

type Done = (error?: unknown) => void;

function sessionExpiry(data: SessionData): number {
  return data.cookie.expires
    ? new Date(data.cookie.expires).getTime()
    : Date.now() + SESSION_MAX_AGE;
}

export class SqliteSessionStore extends session.Store {
  private readonly selectSession;
  private readonly upsertSession;
  private readonly deleteSession;
  private readonly deleteExpired;
  private readonly refreshSession;

  constructor(db: InstanceType<typeof Database>) {
    super();
    db.exec(`
      CREATE TABLE IF NOT EXISTS auth_sessions (
        id TEXT PRIMARY KEY,
        payload TEXT NOT NULL,
        expires_at INTEGER NOT NULL
      );
      CREATE INDEX IF NOT EXISTS auth_sessions_expires_at ON auth_sessions (expires_at);
    `);
    this.selectSession = db.prepare('SELECT payload FROM auth_sessions WHERE id = ? AND expires_at > ?');
    this.upsertSession = db.prepare(`
      INSERT INTO auth_sessions (id, payload, expires_at) VALUES (?, ?, ?)
      ON CONFLICT(id) DO UPDATE SET payload = excluded.payload, expires_at = excluded.expires_at
    `);
    this.deleteSession = db.prepare('DELETE FROM auth_sessions WHERE id = ?');
    this.deleteExpired = db.prepare('DELETE FROM auth_sessions WHERE expires_at <= ?');
    this.refreshSession = db.prepare('UPDATE auth_sessions SET expires_at = MAX(expires_at, ?) WHERE id = ? AND expires_at > ?');
    this.deleteExpired.run(Date.now());
  }

  get(id: string, callback: (error: unknown, data?: SessionData | null) => void): void {
    let data: SessionData | null;
    try {
      const row = this.selectSession.get(id, Date.now()) as { payload: string } | undefined;
      data = row ? JSON.parse(row.payload) as SessionData : null;
    } catch (error) {
      callback(error);
      return;
    }
    callback(null, data);
  }

  set(id: string, data: SessionData, callback?: Done): void {
    try {
      this.deleteExpired.run(Date.now());
      this.upsertSession.run(id, JSON.stringify(data), sessionExpiry(data));
    } catch (error) {
      callback?.(error);
      return;
    }
    callback?.();
  }

  destroy(id: string, callback?: Done): void {
    try {
      this.deleteSession.run(id);
    } catch (error) {
      callback?.(error);
      return;
    }
    callback?.();
  }

  touch(id: string, data: SessionData, callback?: Done): void {
    try {
      this.refreshSession.run(sessionExpiry(data), id, Date.now());
    } catch (error) {
      callback?.(error);
      return;
    }
    callback?.();
  }
}
