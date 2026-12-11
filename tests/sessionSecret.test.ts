import { describe, expect, it } from 'vitest';
import { existsSync, mkdtempSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { resolveSessionSecret } from '../db/sessionSecret';

const fresh = () => mkdtempSync(join(tmpdir(), 'session-secret-'));
const prod = (dir: string, extra: Partial<Parameters<typeof resolveSessionSecret>[0]> = {}) =>
  resolveSessionSecret({ envSecret: undefined, nodeEnv: 'production', dbPath: join(dir, 'tracker.db'), cwd: dir, ...extra });

describe('resolveSessionSecret', () => {
  it('uses an explicit secret', () => {
    const dir = fresh();
    expect(prod(dir, { envSecret: 'abc' })).toBe('abc');
    expect(existsSync(join(dir, '.session-secret'))).toBe(false);
  });

  it('treats empty and whitespace secrets as missing', () => {
    for (const envSecret of ['', '  ']) {
      const dir = fresh();
      expect(prod(dir, { envSecret }).length).toBeGreaterThanOrEqual(64);
      expect(existsSync(join(dir, '.session-secret'))).toBe(true);
    }
  });

  it('creates the secret file with mode 0600', () => {
    const dir = fresh();
    prod(dir);
    if (process.platform !== 'win32') {
      expect(statSync(join(dir, '.session-secret')).mode & 0o777).toBe(0o600);
    }
  });

  it('reuses the stored secret across restarts', () => {
    const dir = fresh();
    expect(prod(dir)).toBe(prod(dir));
  });

  it('regenerates when the stored file is empty', () => {
    const dir = fresh();
    writeFileSync(join(dir, '.session-secret'), '', { mode: 0o644 });
    const secret = prod(dir);
    expect(secret).not.toBe('');
    expect(readFileSync(join(dir, '.session-secret'), 'utf8').trim()).toBe(secret);
    if (process.platform !== 'win32') {
      expect(statSync(join(dir, '.session-secret')).mode & 0o777).toBe(0o600);
    }
  });

  it('creates a missing data directory', () => {
    const dir = fresh();
    prod(dir, { dbPath: join(dir, 'nested', 'data', 'tracker.db') });
    expect(existsSync(join(dir, 'nested', 'data', '.session-secret'))).toBe(true);
  });

  it('falls back to <cwd>/data for in-memory databases', () => {
    const dir = fresh();
    prod(dir, { dbPath: ':memory:' });
    expect(existsSync(join(dir, 'data', '.session-secret'))).toBe(true);
  });

  it('never logs the secret', () => {
    const dir = fresh();
    const messages: string[] = [];
    const secret = prod(dir, { log: (m) => messages.push(m) });
    expect(messages.filter((m) => m.includes(join(dir, '.session-secret')))).toHaveLength(1);
    expect(messages.some((m) => m.includes(secret))).toBe(false);
  });

  it('keeps the development fallback', () => {
    const dir = fresh();
    expect(prod(dir, { nodeEnv: 'development' })).toBe('dev-only-insecure-secret');
    expect(existsSync(join(dir, '.session-secret'))).toBe(false);
  });
});
