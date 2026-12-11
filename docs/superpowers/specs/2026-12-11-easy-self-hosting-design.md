# Easy self-hosting for another DM — design

Date: 2026-12-11 · Status: proposed

## Intent

A friend wants to run their own Curse of Strahd campaign with this tracker. They will host their own
copy on their own PC (comfortable with a terminal), with their own lights, TV and data. Today a new
host has to clone the repo, build the image from source for several minutes, and find out that the
app starts but answers every request with HTTP 500 when `SESSION_SECRET` is missing. Success: the
friend goes from nothing to a working tracker with one downloaded file and one command, and updates
with one more.

## Goals

- A ready-made image on GHCR for both x86-64 (typical PC) and ARM64, tagged by version and `latest`.
- A minimal Compose file that uses that image, with persistent `data/` and `uploads/`.
- No required `.env`: the server creates and keeps its own session secret on first start.
- A short guide written for a terminal-comfortable DM: install, first login, Hue, player view on the
  TV, updating, backing up, and what is (not) safe to expose.

## Non-goals

- Several DMs on one server (accounts with separate data). The friend runs their own copy instead.
- Moving campaigns, characters and monsters between installs: the next, separate piece of work.
- Install scripts, auto-update (Watchtower), or a non-Docker Windows install.

## Anti-goals

- The friend must never need to build from source or install Node.
- The generated secret must not end up in logs, the database, or backup exports.
- The existing `develop` → `ghcr.io/ampleyan/dnd-initiative-and-more:develop` ARM64 publish (used by the
  author's own deployment) must keep working unchanged.

## Approaches considered

- **A. Published multi-arch image + small Compose file + guide (chosen by the user).** Fastest start
  and one-command updates; costs nothing because the repository is public.
- B. Keep building from source with better docs. Least work, but slow builds on every install and update.
- C. One-line install script. Shell-specific (awkward on Windows) and opaque; unneeded for this user.

## Design

### 1. Session secret (server)

- Treat `SESSION_SECRET` that is unset **or empty** as missing (Compose passes `${SESSION_SECRET:-}`,
  i.e. an empty string, which today crashes every request).
- When missing in production: read `<data dir>/.session-secret` if present, otherwise generate 48 random
  bytes (base64), write the file with mode `0600`, and use it. `<data dir>` is the directory of
  `DB_PATH` (`/app/data` in Docker), so it persists in the mounted volume.
- Log one line that a secret was generated and where it is stored, never the value.
- Kept as a file, not in SQLite, so the backup export never contains it.
- An explicit `SESSION_SECRET` still wins. Development keeps its current fallback.

### 2. Release image (CI)

- New workflow `.github/workflows/release-image.yml`, triggered by pushing a `v*` tag (for example
  `v1.14.0`) and by manual dispatch.
- Runs lint and tests once, builds natively on `ubuntu-24.04` (amd64) and `ubuntu-24.04-arm` (arm64)
  runners, smoke-tests each image the same way `deploy-kodi.yml` does, pushes per-arch digests, then
  publishes one multi-arch manifest as `:X.Y.Z`, `:X.Y` and `:latest`.
- `deploy-kodi.yml` is left as it is.

### 3. Compose file for hosts

- New `deploy/docker-compose.yml`: `image: ghcr.io/ampleyan/dnd-initiative-and-more:latest`, port
  `3001:3000`, volumes `./data:/app/data` and `./uploads:/app/uploads`, `DB_PATH=/app/data/dnd_tracker.db`,
  `NODE_ENV=production`, `restart: unless-stopped`, and an optional `.env` (`env_file` with
  `required: false`) for the app name, admin password and audio folders.
- The root `docker-compose.yml` stays the build-from-source file for development.

### 4. Guide

- New `docs/self-hosting.md`, linked from the README's Docker section:
  1. Requirements: Docker Desktop (Windows/macOS) or Docker Engine + Compose (Linux).
  2. Make a folder, download `docker-compose.yml`, run `docker compose up -d`.
  3. First login: read the generated admin password with `docker compose logs`, then change it.
  4. LAN behaviour: devices on the home network skip login by design. **Do not expose the port to the
     internet**, and note that behind a reverse proxy every visitor can look local; set
     `DISABLE_LAN_AUTH_BYPASS=true` in that case.
  5. Hue and Home Assistant: configured in Settings, talking to devices on the host's own network.
  6. Player view on the TV: open `http://<pc-address>:3001/player/<encounter>` from the TV's browser.
  7. Updating: `docker compose pull && docker compose up -d`. Backing up: copy the `data/` and
     `uploads/` folders, or use the export in Settings.
- Fix the README's stated Node version (it says 22; the Dockerfile and Kodi workflow use 26).

### 5. Publishing the first image (one-time, by the author)

- After this is merged to `main`, tag a release (for example `v1.14.0`) to run the workflow.
- GHCR packages may start private: the author makes the `dnd-initiative-and-more` package public once
  in GitHub's package settings so the friend can pull without logging in.

## Tests

- Unit test for secret resolution: explicit value, empty value, existing file reused, new file created
  with mode 0600, value never logged.
- The release workflow's smoke test starts the image with **no** `SESSION_SECRET` and expects
  `/api/auth/me` to answer (401 with the bypass disabled), not 500.
- Local check: `docker compose -f deploy/docker-compose.yml up` against a locally built image.

## Left to the builder

- Exact workflow action versions (pin by SHA like `deploy-kodi.yml`), manifest tooling
  (`docker buildx imagetools create`), and job layout.
- Wording of the guide, as long as it covers the steps above.

## Noted, out of scope

- `docker-compose-win.yml` contains machine-specific `E:\` paths; AGENTS.md says personal paths should
  not be committed. Worth turning into a documented example later.
