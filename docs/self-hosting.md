# Run your own copy

This guide runs Initiative Tracker on your own computer from the published image. You do not need
Node.js or a copy of the source code. Your data stays in a folder you choose.

## 1. Requirements

- **Windows or macOS:** [Docker Desktop](https://www.docker.com/products/docker-desktop/).
- **Linux:** Docker Engine with the Compose plugin, version 2.24 or newer (`docker compose version`).
  Podman with `podman-compose` also works; replace `docker compose` with `podman-compose` below.

The image runs on both x86-64 and ARM64 machines.

## 2. Start it

Make a folder for the tracker, download the Compose file into it, and start it:

```bash
mkdir initiative-tracker && cd initiative-tracker
curl -fsSLO https://raw.githubusercontent.com/ampleyan/dnd-initiative-and-more/main/deploy/docker-compose.yml
docker compose up -d
```

Open <http://localhost:3001>. The folder now holds everything the tracker keeps:

| Path | Contents |
|---|---|
| `data/dnd_tracker.db` | Encounters, campaigns, players, monsters, sounds and settings |
| `data/.session-secret` | Signs login cookies. Created on first start; keep it private |
| `uploads/` | Images and sounds you upload |

To use a different port, change the left side of `"3001:3000"` in `docker-compose.yml`.

## 3. First login

Computers on your home network skip the login screen (see the next section), so you can start using
the tracker straight away. An `admin` account is still created on first start for logins from
elsewhere. Read its generated password from the log:

```bash
docker compose logs app | grep -i password
```

Store that password somewhere safe; there is no screen to change it yet. To choose it yourself,
create a `.env` file next to `docker-compose.yml` **before the first start** containing
`ADMIN_PASSWORD=your-password`. It is only used while the database has no users.

## 4. Who can reach it

Devices on your home network (private addresses such as `192.168.x.x`, `10.x.x.x` and localhost)
are treated as the DM and skip login. This is by design for a table at home.

**Do not expose port 3001 to the internet.** The tracker is not built to be safe on a public address.

If you put it behind a reverse proxy anyway, every visitor arrives from the proxy's local address and
would skip login. In that case add this line to `.env` and run `docker compose up -d` again:

```bash
DISABLE_LAN_AUTH_BYPASS=true
```

Then everyone, including you, signs in.

## 5. Lights and Home Assistant

Philips Hue and Home Assistant are configured in **Settings** inside the tracker. The tracker talks
to them from the computer it runs on, so the Hue bridge or Home Assistant must be on that computer's
network.

## 6. Player view on the TV

Start an encounter, then open the player view from the TV's browser at
`http://<this-computer's-address>:3001/player/<encounter-id>`. The player-view panel in the encounter
toolbar has a **Join URL** you can copy. Find the computer's address with `ipconfig` (Windows) or
`ip addr` (Linux) / System Settings → Network (macOS).

## 7. Updating and backups

Update to the newest release:

```bash
docker compose pull && docker compose up -d
```

To stay on a specific version, set it in `.env` and run the same commands, for example:

```bash
TRACKER_IMAGE=ghcr.io/ampleyan/dnd-initiative-and-more:1.14
```

Back up by copying the `data/` and `uploads/` folders while the tracker is stopped
(`docker compose stop`, copy, `docker compose start`). You can also export everything except
uploaded files and passwords from the backup section in **Settings** and restore it on another install.
The export includes integration settings such as Home Assistant and Hue tokens, so keep it private.

## Optional settings

Put any of these in `.env` next to `docker-compose.yml`, then run `docker compose up -d`. Only add
the lines you need; do not copy `.env.example` as-is, because its placeholder values would be used.

| Variable | Purpose |
|---|---|
| `ADMIN_PASSWORD` | Password for the first `admin` account (first start only) |
| `SESSION_SECRET` | Use your own login-signing secret instead of `data/.session-secret` |
| `DISABLE_LAN_AUTH_BYPASS` | `true` to require login from every network |
| `HUE_BRIDGE_IP`, `HUE_USERNAME` | Pre-fill Philips Hue (also editable in Settings) |
| `HA_URL`, `HA_TOKEN` | Pre-fill Home Assistant (also editable in Settings) |
| `AUDIO_SFX_DIR`, `AUDIO_AMBIENCES_DIR`, `FOUNDRY_DATA_PATH` | Container paths of extra folders you mount under `volumes:` |
| `TRACKER_IMAGE` | Image to run, for pinning a version |
