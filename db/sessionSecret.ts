import { randomBytes } from 'node:crypto';
import { chmodSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';

const DEV_FALLBACK = 'dev-only-insecure-secret';
const FILE_NAME = '.session-secret';

export function sessionSecretDir(dbPath: string | undefined, cwd: string): string {
  if (!dbPath || dbPath === ':memory:') return path.join(cwd, 'data');
  return path.dirname(path.resolve(cwd, dbPath));
}

export function resolveSessionSecret(options: {
  envSecret: string | undefined;
  nodeEnv: string | undefined;
  dbPath: string | undefined;
  cwd: string;
  log?: (message: string) => void;
}): string {
  const explicit = options.envSecret?.trim();
  if (explicit) return explicit;
  if (options.nodeEnv !== 'production') return DEV_FALLBACK;

  const dir = sessionSecretDir(options.dbPath, options.cwd);
  const file = path.join(dir, FILE_NAME);
  if (existsSync(file)) {
    const stored = readFileSync(file, 'utf8').trim();
    if (stored) return stored;
  }

  mkdirSync(dir, { recursive: true });
  const secret = randomBytes(48).toString('base64');
  writeFileSync(file, secret, { mode: 0o600 });
  chmodSync(file, 0o600);
  options.log?.(`Generated a session secret at ${file}`);
  return secret;
}
