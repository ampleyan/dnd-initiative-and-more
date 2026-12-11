---
name: Initiative Tracker
description: Self-hosted D&D 5e combat tracker — a dark tactical console for the DM and a live, spoiler-safe view for the table.
colors:
  void: "#0c0e12"
  surface-lowest: "#0a0c10"
  surface-low: "#111318"
  surface: "#1a1d24"
  surface-high: "#23262c"
  surface-highest: "#2a2e36"
  neon-pink: "#ff87bd"
  neon-pink-deep: "#ff6cb3"
  on-neon-pink: "#60003a"
  arcane-indigo: "#a18eff"
  indigo-slate: "#42465a"
  ink-light: "#f6f6fc"
  ink-muted: "#c0bfd0"
  outline: "#8891a8"
  outline-ghost: "#46484d40"
  error: "#f87171"
  error-deep: "#5c0010"
  state-healthy: "#34d399"
  state-danger: "#f87171"
  state-warning: "#fbbf24"
  state-magic: "#a78bfa"
  state-temp: "#38bdf8"
typography:
  display:
    fontFamily: "Space Grotesk, sans-serif"
    fontSize: "2.25rem"
    fontWeight: 700
    lineHeight: 1.1
    letterSpacing: "-0.025em"
  headline:
    fontFamily: "Space Grotesk, sans-serif"
    fontSize: "1.25rem"
    fontWeight: 700
    lineHeight: 1.25
  title:
    fontFamily: "Space Grotesk, sans-serif"
    fontSize: "1rem"
    fontWeight: 700
    lineHeight: 1.3
  body:
    fontFamily: "Manrope, sans-serif"
    fontSize: "0.875rem"
    fontWeight: 500
    lineHeight: 1.45
  body-small:
    fontFamily: "Manrope, sans-serif"
    fontSize: "0.75rem"
    fontWeight: 500
    lineHeight: 1.4
  label:
    fontFamily: "Manrope, sans-serif"
    fontSize: "10px"
    fontWeight: 700
    lineHeight: 1.2
    letterSpacing: "0.1em"
  numeral:
    fontFamily: "Space Grotesk, sans-serif"
    fontSize: "1.5rem"
    fontWeight: 900
    lineHeight: 1
rounded:
  sm: "4px"
  md: "6px"
  lg: "8px"
  xl: "12px"
  2xl: "16px"
  full: "9999px"
spacing:
  hair: "2px"
  xs: "4px"
  sm: "8px"
  md: "12px"
  lg: "16px"
  xl: "24px"
components:
  button-primary:
    backgroundColor: "{colors.neon-pink}"
    textColor: "{colors.on-neon-pink}"
    typography: "{typography.body}"
    rounded: "{rounded.xl}"
    padding: "10px 16px"
  button-primary-hover:
    backgroundColor: "{colors.neon-pink-deep}"
  button-ghost:
    backgroundColor: "transparent"
    textColor: "{colors.neon-pink}"
    rounded: "{rounded.sm}"
    padding: "4px 6px"
  button-icon-action:
    backgroundColor: "{colors.surface-high}"
    textColor: "{colors.neon-pink}"
    rounded: "{rounded.lg}"
    size: "36px"
  input:
    backgroundColor: "{colors.surface-high}"
    textColor: "{colors.ink-light}"
    typography: "{typography.body}"
    rounded: "{rounded.lg}"
    padding: "8px 12px"
  combatant-row:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.ink-light}"
    rounded: "{rounded.2xl}"
    padding: "16px"
  status-chip:
    backgroundColor: "{colors.surface-high}"
    textColor: "{colors.ink-muted}"
    typography: "{typography.label}"
    rounded: "{rounded.lg}"
    padding: "0 8px"
    height: "32px"
  hp-bar:
    backgroundColor: "{colors.state-healthy}"
    rounded: "{rounded.full}"
    height: "6px"
  hp-pad-key:
    backgroundColor: "{colors.surface-high}"
    textColor: "{colors.ink-light}"
    typography: "{typography.numeral}"
    rounded: "{rounded.xl}"
    height: "56px"
  hp-pad-apply-damage:
    backgroundColor: "{colors.state-danger}"
    textColor: "#450a0a"
    rounded: "{rounded.xl}"
    height: "56px"
---

# Design System: Initiative Tracker

## Overview

**Creative North Star: "The War Room at Midnight"**

The tracker is a tactical command console in a dark room. The DM is coordinating a fight while talking to people, so every screen is dense, readable at a glance, and calm until something needs attention. Near-black surfaces step up in tone instead of using hard borders. Scene art glows through translucent panels so the room never feels like a spreadsheet, and the table is never lit up by the screen. Neon pink means the DM can act here. The remaining colors in the palette belong to the game: health, harm, warnings, magic, and temporary HP.

The default theme is **Midnight Void**: an obsidian base, a neon pink primary, and a violet secondary. A **Light** theme exists for convenience. It must stay usable, but every design decision is made and judged in Midnight Void first. Two surfaces share the system. The DM console (laptop prep, tablet control) is tight and information-dense. The player view on the TV or projector uses the same vocabulary at larger scale and shows only what the DM allows.

**Key Characteristics:**
- Dark tonal layering over atmospheric scene art; borders are ghosted or absent.
- One action accent (neon pink); game state uses a fixed semantic palette.
- Space Grotesk for names, numbers, and headings; Manrope for running text and controls.
- Small uppercase tracked labels as the scanning layer above heavy numerals.
- Rounded but not soft: 8–12px corners on rows and controls, pills only for chips, bars, and avatars.

## Colors

The obsidian base is broken by one neon accent, and a strict semantic set is reserved for game state.

### Primary
- **Neon Pink** (#ff87bd): Primary actions (Start, Save, Apply), the active combatant's ring and its "now acting" marker, selected tabs, the active navigation indicator, and the round counter. It is the DM's hand on the console.
- **Neon Pink Deep** (#ff6cb3): Hover and pressed states of primary actions, and the container shade behind primary elements.
- **On Neon Pink** (#60003a): Text and icons placed on pink fills.

### Secondary
- **Arcane Indigo** (#a18eff): Secondary emphasis and supporting highlights. It sits next to the magic state color without replacing it.
- **Indigo Slate** (#42465a): Secondary containers, such as quiet selected backgrounds.

### Semantic (game state)
These come from the Tailwind palette in code (`emerald-400`, `red-400`, `amber-400`, `violet-400`, `sky-400` and their 300/500 siblings). Their meaning is fixed:
- **Healthy** (#34d399): HP bars at health, healing, the "Healthy" status, and successful death saves.
- **Danger** (#f87171): Damage, enemies down or bloodied, failed saves, and destructive actions. In Midnight Void the `--color-error` token is the same red, so errors never read as the pink primary.
- **Warning** (#fbbf24): Cautions, abilities and features, and resource limits running low.
- **Magic** (#a78bfa): Spells, spell slots, and magical effects.
- **Temp** (#38bdf8): Temporary HP and other shields.

### Neutral
- **Void** (#0c0e12): The page base behind everything.
- **Surface Lowest → Highest** (#0a0c10, #111318, #1a1d24, #23262c, #2a2e36): Five tonal steps. Wells and sidebars sit low, rows and cards use the middle step, and inputs, hover states, and raised controls sit high.
- **Ink Light** (#f6f6fc): Primary text.
- **Ink Muted** (#c0bfd0): Secondary text, meta lines (class and level, CR), and placeholders.
- **Outline** (#8891a8) / **Outline Ghost** (#46484d at 25%): Dividers and field edges. They should be felt more than seen.

### Light theme (secondary)
This is a paper palette: surfaces from #ffffff to #d8dde4, a background of #f7f8fa, ink at #1a1c1e, a blue primary of #2456d6 on white, and errors at #ba1a1a. Base fonts revert to Inter for body text. It overrides the same CSS variables, so components never branch by theme.

### Named Rules
**The One Hand Rule.** Neon pink is used only where the DM acts or where the turn currently is. It is never used for decoration, never used to tint headings for flavor, and never used to show game state.

**The Fixed Meaning Rule.** Green, red, amber, violet, and sky each mean one thing everywhere: on the DM console, on the player view, and in both themes. Before you add a hue, check whether one of these five already says it.

**The Dim Room Rule.** Large fills stay dark. Bright color appears in thin bars, rings, icons, and small chips, never as full-panel floods that would light up the table.

## Typography

**Display font:** Space Grotesk (fallback: sans-serif). It is geometric, a little mechanical, and has character in numerals. Use it for encounter titles, combatant names, initiative numbers, HP readouts, and headings.
**Body font:** Manrope (fallback: sans-serif) in Midnight Void, and Inter in the Light theme. It is neutral and compact, and is used for descriptions, controls, form fields, and meta text.
**Mono:** The system monospace font, used sparingly for dice expressions and raw values.

### Hierarchy
- **Display** (700, 2.25rem, line-height 1.1, tight tracking): The encounter title in the combat header and page titles.
- **Headline** (700, 1.25rem): Panel titles such as Active Conditions, Tactical Summary, and the detail-panel name.
- **Title** (700, 1rem): Combatant names in rows and list item names.
- **Numeral** (900, about 1.5rem, line-height 1): Initiative order, round number, and the big HP readouts. Numbers are the main thing the DM reads, so they get the heaviest weight in the system.
- **Body** (500, 0.875rem): Descriptions, buttons, and inputs.
- **Body Small** (500, 0.75rem): Meta lines and secondary row content.
- **Label** (700, 10px, uppercase, 0.1em tracking): Section labels (ACTIONS, NEXT IN ORDER, INIT, HP), status chips, and column headers. Labels are the scanning layer that sits above the numerals.

### Named Rules
**The Numbers Lead Rule.** In any row or card, the number the DM needs (initiative, HP, AC, round) is the heaviest element. The label above it is small, uppercase, and quiet.

**The Distance Rule.** Text on the player view is read from across a room. New player-view text stays at body size or larger, and labels there are no smaller than 10px.

## Layout

The DM console is a three-zone shell. On the left is a narrow icon rail (about 88px) with navigation, theme and settings controls, and a floating pink "+" action. The center column holds the encounter header, an action toolbar, and the initiative list. On the right is a collapsible detail sidebar (about 380px) with tabs (Details / Notes; Atk / Abil / Spells). The player view is three columns: conditions, the initiative order with the active combatant enlarged, and next-in-order with the tactical summary.

- **Spacing rhythm:** Built on a 4px base. Tight internal gaps (8px) dominate, then 12px and 6px. Row and card padding is 12–16px, and sections separate at 16–24px.
- **Density:** High on the DM console, where most text is 10–14px. The player view runs larger and airier.
- **Breakpoints:** Standard Tailwind (`sm` 640px, `md` 768px, `lg` 1024px, `xl` 1280px). `sm` and `lg` carry most of the adaptation. Settings use container queries (`@container/settings`).
- **Touch:** Primary row and toolbar controls are sized for tablet use (`min-h-11`, 44px, where explicitly set). Safe-area padding (`pb-safe`) protects bottom controls on iPad.

## Elevation & Depth

Depth comes mainly from **tonal layering plus translucency** over scene art. Panels use `surface` at 80% opacity with a backdrop blur (the `glass-panel` class: `backdrop-blur-xl` with a 10% outline border), so the background illustration reads faintly through. Shadows are reserved for things that float above the page.

**Shadow Vocabulary**
- **Float** (`shadow-lg`, about `0 10px 15px -3px rgb(0 0 0 / 0.1), 0 4px 6px -4px rgb(0 0 0 / 0.1)`): Dropdowns, popovers, and floating action buttons.
- **Overlay** (`shadow-2xl`, `0 25px 50px -12px rgb(0 0 0 / 0.25)`): Modals and drawers.
- **Pink Glow** (`shadow-primary/20`): Primary buttons and the active pink state, for a faint neon halo.
- **Ambient Pink** (`0 0 32px 0 rgba(255,135,189,0.08)`): Highlighted player-view panels.

### Named Rules
**The Float-Only Rule.** Rows, cards, and panels that sit in the page are flat and separated by tone. A shadow means "this is above the page" (a modal, menu, or floating control).

## Shapes

Corners are rounded but not soft. Controls and inputs use 8px. Combatant rows, cards, primary buttons, and modal sections use 12px. Large modal shells and hero panels use 16px. Small chips and inline ghost buttons use 4px. Pills (`full`) are reserved for HP and progress bars, avatars, toggles, and count badges. Avatars are circular, and the active combatant's avatar carries a pink ring. Borders are a single pixel in ghosted outline, or pink at about 70% on the active row.

## Components

### Buttons
Buttons are confident but compact. The primary button is solid neon pink.
- **Primary:** A pink fill with dark pink-ink text, 700 weight at 0.875rem, 12px corners, and 10px × 16px padding. Hover uses `brightness-110` or the deep pink. Disabled sits at 40–50% opacity. It may carry the Pink Glow shadow.
- **Secondary / toolbar:** A `surface-high` fill, light text, 8px corners, and a leading icon (for example "Add Players").
- **Ghost:** Pink text with no fill, 4px corners, and tight padding. Hover adds a 10% pink wash. Use it for inline links such as "Edit" or "Add".
- **Icon action:** A square button (44px) with 8px corners and a tinted fill and border. The tint follows the action's semantic color: red for damage, green for heal, violet for spells, pink for general DM actions. Damage and Heal are always tinted, never solid, so Next stays the only solid fill on a combat screen.
- **Confirm (two-tap):** Anything that can't be taken back at the table (revealing to the TV, a lethal death save, healing everyone, clearing every condition, removing a combatant) uses `ConfirmButton`: the first tap re-labels the button with the consequence ("Show 3 on the TV?", "Confirm death"), the second tap acts, and it disarms after four seconds or on blur. No popup dialogs for these.

### Inputs
Inputs are quiet wells. They use a `surface-high` (or `surface-low` for search) fill, a ghost 10% white border, 8px corners, 8px × 12px padding, and 0.875rem text. Focus turns the border pink at 50–60% with no outline glow. Search fields carry a leading icon inset (`pl-9`).

### Combatant row (signature)
The row is the heart of the console: a card with 16px corners and a full one-pixel border, never a colored stripe down one side. From left to right:
- **Initiative:** the creature's real initiative value as the heaviest numeral (Space Grotesk 900, 1.5rem, neutral ink; pink only on the active row), with a 10px INIT label.
- **Identity:** a circular avatar, then the name in Title style with italic meta (class and level, or CR, plus spell DC) in muted ink.
- **State chips:** Defeated, Hidden (neutral, never amber), polymorph, the concentration spell by name, and conditions as text chips on one line: the three most fight-changing first (incapacitating ones lead), then a "+N" chip that expands the rest.
- **HP:** one tappable block showing AC, the current HP numeral (1.25rem, 900, colored by HP tone) over max, temp HP in sky, and the HP bar. Tapping it opens the HP pad for this creature.
- **Action rail:** 44px icon buttons for temp HP, conditions, damage, heal, and a More menu.

The active row gets a pink border, a pink ring on the avatar, and a 10% pink wash. A monster at 0 HP is **Defeated**: dimmed, name struck through, red Defeated chip. Death-save pips and the concentration prompt sit full-width under the row. When the roster is narrower than about 46rem, the row wraps onto two lines (identity, then HP and actions).

### HP pad (signature)
All HP changes go through one sheet. A mode switch (Damage red, Heal green, Temp HP sky, Set HP neutral) sits above two columns: the target list grouped into Enemies, Party and Allies (initiative order within each, recent targets first, defeated last; tap one, or turn on "Several targets"), and the amount side with a large numeral readout, wrapping damage-type chips (common types first, the rest behind "More types"), a 3×4 keypad with 56px keys, a live preview per target ("12 → 0 · defeated", "resists fire (½)", "concentration check DC 10"), and a full-width apply button in the mode's color that names what it will do ("Deal 14 fire to Strongheart #1"). It opens from the HP block, the row's damage and heal buttons, the Turn Command Center, the sidebar's HP button, and the D/H/T keys. Applying shows a toast that states the result ("Strongheart #1: 12 → 0 HP · defeated") with Undo. A creature that drops to 0 loses concentration outright; the pad never asks for a save on it.

### HP bar
A 6px pill. Its fill follows one shared tone scale (`hpTone`): green above 66%, amber above 33%, red below, with a sky segment for temp HP. The track is the lowest surface tone.

### Status chips
Chips are text labels at 11px, 700 weight, uppercase and tracked, on a tinted fill with a matching border at about 40%, at least 32px tall. Conditions are colored by what they mean for the fight (`conditionTone`): harm is red, help is green, magic and tracking (concentration, Hunter's Mark) are violet, bookkeeping is neutral. Identity is always the text, never color alone. Tapping a condition chip expands its rules text under the row.

### Navigation
The left icon rail stacks 24px line icons (lucide) in groups separated by hairline dividers. The active item gets a tinted `surface-high` tile. Tabs in panels are text tabs with a 2px pink underline on the active tab. The Abil/Atk/Spells selector uses an outlined segment in the matching semantic color.

### Modals and drawers
These use 16px corners on `surface`, the Overlay shadow, and a dimmed, blurred backdrop. The header pairs a Headline title with a close icon top-right. The primary action is bottom-right in pink.

### Combat header and Turn Command Center
During combat one sticky header carries the round counter (pink numeral, not a link), a red "dying" chip with save and failure dots whenever a player is making death saves, an "N not saved · Retry" chip when writes fail, undo and redo, and the only Previous and Next controls (Next is the large pink button). Below it, one toolbar row holds the Waves chip, Select several, the "Room & layout" menu, the overflow menu and an outlined End combat button. The Turn Command Center follows: the active creature, who is on deck, tinted Damage and Heal buttons, death-save buttons when the active player is dying, and the creature's actions. It is sticky: once the roster scrolls under it, it collapses to one line (name, HP, AC, Damage, Heal; death saves stay). "Room & layout" splits table ambience (Hue, weather, What players see) from tablet display preferences. The DM note shrinks to a pill.

## Do's and Don'ts

### Do:
- **Do** reserve neon pink (#ff87bd) for primary actions, selection, and the current turn.
- **Do** express game state only through the five semantic colors: Healthy, Danger, Warning, Magic, and Temp.
- **Do** separate in-page elements by surface tone (#0a0c10 → #2a2e36) and use shadows only for floating layers.
- **Do** use the theme tokens (`bg-surface-container*`, `text-on-surface*`, `bg-primary`) so both themes follow automatically.
- **Do** make numerals (initiative, HP, AC, round) the heaviest element in Space Grotesk, with small uppercase tracked labels above them.
- **Do** design and check in Midnight Void first, then confirm that the Light theme still reads.
- **Do** keep tablet controls at least 44px (`min-h-11`) for live-combat actions.
- **Do** guard every action that can't be taken back with the two-tap `ConfirmButton`.
- **Do** route every HP change through `applyHpChange` and the HP pad, so temp HP, resistances, death saves and concentration checks behave the same everywhere.

### Don't:
- **Don't** use pink to decorate headings, show status, or fill large areas.
- **Don't** put a colored bar down one side of a row or card. Mark state with a full border, a tint, or a labeled chip.
- **Don't** apply typed values when a field loses focus. Live-combat input applies only on an explicit Enter or apply button.
- **Don't** introduce new hardcoded background hexes (`bg-[#0A0C12]` and similar). They already need `!important` overrides in `index.css` to survive theme switching.
- **Don't** flood panels with bright color. Brightness lives in thin bars, rings, icons, and chips (The Dim Room Rule).
- **Don't** show anything on the player view that the DM has not chosen to reveal, including exact enemy HP, hidden combatants, and notes.
- **Don't** add player-view text smaller than 10px. It is read from across the room.
- **Don't** add drop shadows to rows or cards that sit in the page.
