# Easy Self-Hosting Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Let another DM run their own tracker from a published image with one Compose file and one command, with no required `.env`.

**Architecture:** The server resolves its session secret from the environment or a persisted file next to the database. A tag-triggered GitHub workflow builds and smoke-tests native amd64 and arm64 images and publishes one multi-arch manifest to GHCR. A host-oriented Compose file and a guide complete the path.

**Tech Stack:** Node 26 + Express + express-session, Vitest (backend project in `tests/`), Docker/Compose, GitHub Actions with `docker buildx imagetools`.

**Spec:** `docs/superpowers/specs/2026-12-11-easy-self-hosting-design.md`

## Global Constraints

- Branch: `feature/easy-self-hosting` from `main`. No worktrees (AGENTS.md).
- Image name: `ghcr.io/ampleyan/dnd-initiative-and-more`; release tags `:X.Y.Z`, `:X.Y`, `:latest`; trigger: push of tag `v*` plus `workflow_dispatch`.
- `.github/workflows/deploy-kodi.yml` must not change.
- Secret file: `<dirname(DB_PATH)>/.session-secret`, mode `0600`, 48 random bytes base64. Never logged, never stored in SQLite.
- An explicit non-empty `SESSION_SECRET` always wins; development (`NODE_ENV !== 'production'`) keeps `'dev-only-insecure-secret'`.
- Host Compose: port `3001:3000`, volumes `./data:/app/data` and `./uploads:/app/uploads`, `restart: unless-stopped`, optional `.env`.
- Docs must say the app is not safe to expose publicly and explain `DISABLE_LAN_AUTH_BYPASS=true` behind a reverse proxy (AGENTS.md LAN-auth rule).
- Never commit `.env`, databases, uploads, credentials or personal paths. Commit trailer: `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.

## Review Focus

- **Whitespace-only `SESSION_SECRET`** (e.g. `"  "` from a hand-edited `.env`): treat as missing, like empty. Test in Task 1.
- **Unreadable or empty existing secret file** (truncated by a crash): regenerate and overwrite rather than start with an empty secret. Test in Task 1.
- **Data directory does not exist yet** (first start before the volume folder is created): create it recursively before writing. Test in Task 1.
- **`DB_PATH=':memory:'` or unset in production**: fall back to `<cwd>/data` for the secret file instead of writing next to a non-path. Test in Task 1.
- **Restart keeps sessions**: a second resolve with the same directory returns the same secret, so logins survive `docker compose up -d` after an update. Test in Task 1.

---

### Task 1: Persisted session secret

**Files:**
- Create: `db/sessionSecret.ts`
- Modify: `server.ts:63-66` (session middleware `secret`)
- Test: `tests/sessionSecret.test.ts`

**Interfaces:**
- Produces: `resolveSessionSecret(options: { envSecret: string | undefined; nodeEnv: string | undefined; dbPath: string | undefined; cwd: string; log?: (message: string) => void }): string`
- Produces: `sessionSecretDir(dbPath: string | undefined, cwd: string): string` (returns `path.dirname(dbPath)` for a real file path, else `path.join(cwd, 'data')`)

- [ ] **Step 1: Write the failing tests** in `tests/sessionSecret.test.ts`, each using a fresh `mkdtempSync` directory and `nodeEnv: 'production'` unless stated:
  - `uses an explicit secret` → `resolveSessionSecret({ envSecret: 'abc', ... })` returns `'abc'` and creates no `.session-secret` file.
  - `treats empty and whitespace secrets as missing` → for `''` and `'  '`, the result has length ≥ 64 and the file exists.
  - `creates the secret file with mode 0600` → `(statSync(file).mode & 0o777) === 0o600` (skip the mode assertion when `process.platform === 'win32'`).
  - `reuses the stored secret across restarts` → two calls with the same dir return the same value.
  - `regenerates when the stored file is empty` → write `''` to the file first; result is non-empty and the file now holds it.
  - `creates a missing data directory` → `dbPath` inside a not-yet-existing subfolder; file is created there.
  - `falls back to <cwd>/data for in-memory databases` → `dbPath: ':memory:'`, file appears at `join(cwd, 'data', '.session-secret')`.
  - `never logs the secret` → collect `log` calls; exactly one message mentions the file path and none contains the returned secret.
  - `keeps the development fallback` → `nodeEnv: 'development'`, `envSecret: undefined` returns `'dev-only-insecure-secret'`, no file written.

- [ ] **Step 2: Run the tests to verify they fail**

Run: `npx vitest run tests/sessionSecret.test.ts`
Expected: FAIL, cannot resolve `../db/sessionSecret`.

- [ ] **Step 3: Implement `db/sessionSecret.ts`** with the two functions above. Use `node:crypto` `randomBytes(48).toString('base64')`, `mkdirSync(dir, { recursive: true })`, `writeFileSync(file, secret, { mode: 0o600 })`, and trim when reading. Log `Generated a session secret at <file>` only when a new one is written.

- [ ] **Step 4: Wire it into `server.ts`**: replace the inline `process.env.SESSION_SECRET ?? (...)` expression with `resolveSessionSecret({ envSecret: process.env.SESSION_SECRET, nodeEnv: process.env.NODE_ENV, dbPath: process.env.DB_PATH, cwd: __dirname, log: console.log })`.

- [ ] **Step 5: Run the tests and the full suite**

Run: `npx vitest run tests/sessionSecret.test.ts && npm run lint && npm test`
Expected: all pass.

- [ ] **Step 6: Commit**

```bash
git add db/sessionSecret.ts tests/sessionSecret.test.ts server.ts
git commit -m "Generate and keep a session secret when none is configured"
```

### Task 2: Host Compose file

**Files:**
- Create: `deploy/docker-compose.yml`

**Interfaces:**
- Consumes: Task 1 (the image starts without `SESSION_SECRET`).
- Produces: `deploy/docker-compose.yml` with `image: ${TRACKER_IMAGE:-ghcr.io/ampleyan/dnd-initiative-and-more:latest}` (the variable lets the guide and local checks point at another tag).

- [ ] **Step 1: Write `deploy/docker-compose.yml`** with the values from Global Constraints, `environment` `DB_PATH=/app/data/dnd_tracker.db` and `NODE_ENV=production`, and `env_file: [{ path: .env, required: false }]`.

- [ ] **Step 2: Verify locally with a fresh folder** (Podman or Docker; build the image from this branch first):

```bash
docker build -t tracker-local .
mkdir -p /tmp/tracker-host && cp deploy/docker-compose.yml /tmp/tracker-host/
cd /tmp/tracker-host && TRACKER_IMAGE=tracker-local docker compose up -d
curl -s -o /dev/null -w '%{http_code}\n' http://127.0.0.1:3001/api/auth/me
```

Expected: `200` (localhost uses the LAN bypass), the logs show the generated-secret line and the generated admin password, and `/tmp/tracker-host/data/.session-secret` exists. Then `docker compose down` and delete the scratch folder. (Use a free port if 3001 is taken.)

- [ ] **Step 3: Commit**

```bash
git add deploy/docker-compose.yml
git commit -m "Add a Compose file for hosts using the published image"
```

### Task 3: Release image workflow

**Files:**
- Create: `.github/workflows/release-image.yml`

**Interfaces:**
- Consumes: Task 1 (smoke test runs without `SESSION_SECRET`).
- Produces: multi-arch tags `:X.Y.Z`, `:X.Y`, `:latest` from tag `vX.Y.Z`.

- [ ] **Step 1: Write the workflow** with three jobs, actions pinned by SHA as in `deploy-kodi.yml`, `permissions: { contents: read, packages: write }`:
  - `test` (`ubuntu-24.04`, Node 26): `npm ci`, `npm run lint`, `npm test`.
  - `build` (needs `test`; matrix `{ arch: amd64, runner: ubuntu-24.04 }`, `{ arch: arm64, runner: ubuntu-24.04-arm }`): build `${IMAGE}:${GITHUB_SHA}-${arch}` with the same OCI labels as `deploy-kodi.yml`, run the smoke test **without** `SESSION_SECRET` and with `DISABLE_LAN_AUTH_BYPASS=true` (expect `/encounters` HTML with `/assets/index-` and `401` from `/api/auth/me` and `/api/encounters`), then push the per-arch tag.
  - `publish` (needs `build`): derive `X.Y.Z` from `GITHUB_REF_NAME` (strip leading `v`; on `workflow_dispatch` without a tag, use `package.json` version) and run `docker buildx imagetools create -t ${IMAGE}:X.Y.Z -t ${IMAGE}:X.Y -t ${IMAGE}:latest ${IMAGE}:${GITHUB_SHA}-amd64 ${IMAGE}:${GITHUB_SHA}-arm64`.

- [ ] **Step 2: Validate syntax locally**

Run: `npx --yes @action-validator/cli .github/workflows/release-image.yml` (or `actionlint` if installed).
Expected: no errors. Confirm `git diff --stat main -- .github/workflows/deploy-kodi.yml` is empty.

- [ ] **Step 3: Commit**

```bash
git add .github/workflows/release-image.yml
git commit -m "Publish multi-arch release images on version tags"
```

### Task 4: Self-hosting guide

**Files:**
- Create: `docs/self-hosting.md`
- Modify: `README.md` (Docker section near line 74; Node version near line 51)

**Interfaces:**
- Consumes: Task 2 file path and `TRACKER_IMAGE` variable; Task 3 tag scheme.

- [ ] **Step 1: Write `docs/self-hosting.md`** covering, in order, the seven steps in spec §4: requirements; folder + download (`curl -fsSLO https://raw.githubusercontent.com/ampleyan/dnd-initiative-and-more/main/deploy/docker-compose.yml`) + `docker compose up -d`; first login via `docker compose logs app | grep -i password` and changing it; LAN bypass, no public exposure, `DISABLE_LAN_AUTH_BYPASS=true` behind a proxy; Hue/Home Assistant in Settings on the host's own network; player view URL on the TV; updating (`docker compose pull && docker compose up -d`, pinning a version with `TRACKER_IMAGE`) and backups (copy `data/` and `uploads/`, or Settings export). Mention the optional `.env` keys from `.env.example` that still matter.

- [ ] **Step 2: Update `README.md`**: link the guide from the Docker section as the quickest way to run a copy, keep build-from-source instructions for contributors, and correct "Node.js 22" to match the Dockerfile (Node 26).

- [ ] **Step 3: Check every command in the guide** against Task 2's local run (same folder layout, same log line).

- [ ] **Step 4: Commit**

```bash
git add docs/self-hosting.md README.md
git commit -m "Add a self-hosting guide for running your own copy"
```

### After merge (author, one-time)

- Push tag `v1.14.0` (or the next version) to run the release workflow.
- In GitHub → Packages → `dnd-initiative-and-more` → Package settings, set visibility to Public.
