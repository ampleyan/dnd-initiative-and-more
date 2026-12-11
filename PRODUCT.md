# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

**Primary: the Dungeon Master**, running D&D 5e sessions for an in-person table. The DM uses one product across three devices and moments:

- **Prep (laptop/PC):** building, importing, scaling, and organizing encounters, monsters, campaigns, and sessions ahead of play.
- **Live play (iPad or other tablet):** controlling combat at the table: initiative, HP and temp HP, conditions, concentration, spells, turn flow, sound and lighting cues. Touch-first, quick, often mid-conversation.
- **Player output (TV/projector):** the read-only player view (`/player/:id`) shown to the whole table.

**Secondary: players**, who only watch the shared player view (on the TV or their own devices) and never control it. Guests and new players may use Basic Mode.

The product is built for the author's own table first and published as an open-source, self-hosted tool for other DMs.

## Product Purpose

A self-hosted D&D 5e combat tracker that the DM owns end to end: prep encounters, run initiative and full 5e combat state, and share a live player view, running on the DM's own hardware and working at the table without internet. Success means the DM spends attention on the players and the story, not on bookkeeping, and the table always sees an accurate, spoiler-free picture of the fight.

## Positioning

An alternative to Improved Initiative and D&D Beyond's encounter tools that is not cloud-locked, subscription-gated, or tied to a single VTT. One Docker command, local SQLite data, LAN-first live sync to a player screen, and imports from D&D Beyond, Foundry VTT, and adventure text, plus table ambience (soundboard, Philips Hue, Home Assistant) in the same tool.

## Operating Context

- In-person sessions in a living-room/table setting, often in dim or low light.
- DM devices: laptop/PC for prep, tablet for live control, TV/projector for the player view; all on the same LAN, which bypasses login by design.
- Real-time updates to the player view over Socket.IO.
- Optional integrations: Foundry VTT, D&D Beyond data, local audio libraries, Philips Hue, Home Assistant.
- Hosted preview on Render exists for evaluation only; real campaigns are self-hosted.

## Capabilities and Constraints

- Encounter prep: create, save, filter, scale to party size, resume; encounter vault by location.
- Full 5e combat: initiative, HP/temp HP, conditions, concentration, death saves, spell slots, feature uses, polymorph, legendary and lair actions, AoE, undo/redo, combat log, encounter summary.
- Monster, spell, and ability libraries; campaigns and sessions with a configurable session board; dashboard.
- Imports: D&D Beyond, Foundry VTT, adventure text, sounds.
- Basic Mode: one toggle strips the UI to Encounters and Monsters for guests and new players.
- Backups: versioned JSON export/restore from Settings.
- Not safe to expose publicly without `DISABLE_LAN_AUTH_BYPASS`; never describe it as public-internet ready by default.
- No AI features exist; do not imply any.

## Brand Commitments

- Name: **Initiative Tracker** (repository: dnd-initiative-and-more).
- Open source, MIT licensed, self-hosted, own-your-data.

## Evidence on Hand

- Screenshots in `screenshots/` (combat tracker, player view, encounter creator, encounter vault, monster library, spellcasting, adventure import, sound import, soundboard).
- `docs/demo.gif` is referenced in the README as a placeholder for a real combat clip.
- No testimonials, user counts, or benchmarks exist; do not fabricate them.

## Product Principles

1. **Spoiler safety is absolute.** The player view never reveals hidden DM information (hidden monsters, exact enemy HP, notes) unless the DM chooses to.
2. **The table comes first.** Live controls must be fast and touch-friendly on a tablet so the DM keeps eye contact with players.
3. **Legible across the room.** The player view must read clearly from a TV or projector at distance.
4. **Built for dim rooms.** The UI must work in low light without glaring at the table.
5. **Own your table.** Local, offline-capable, no lock-in; integrations stay optional.

## Accessibility & Inclusion

No formal standard has been set. Known needs: low-light comfort, distance legibility on the player view, and touch-target sizing for tablet control.
