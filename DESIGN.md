---
name: AXIOM Campus
description: Calm academic workspace pairing midnight-navy architectural framing with daylight study surfaces.
colors:
  cobalt-primary: "#3B5BDB"
  cobalt-action: "#3D67EA"
  cobalt-action-hover: "#325CE0"
  cobalt-soft: "#EEF2FF"
  midnight-canopy-zenith: "#15254D"
  midnight-canopy: "#0E1A3B"
  midnight-canopy-deep: "#0B1531"
  midnight-pill: "#0E1838"
  midnight-rail: "#182744"
  sidebar-indigo: "#1F3264"
  sidebar-indigo-deep: "#182750"
  sidebar-spark: "#A5B4FC"
  emerald-signal: "#0F9F6E"
  emerald-soft: "#E9FAF3"
  amber-signal: "#D98A0E"
  amber-soft: "#FFF7E6"
  study-highlighter: "#F6F1BD"
  rose-alert: "#E0485A"
  rose-soft: "#FFF0F2"
  violet-accent: "#7048E8"
  violet-soft: "#F3F0FF"
  orange-accent: "#EA6A25"
  orange-soft: "#FFF3EB"
  daylight-canvas: "#F4F7FB"
  pure-surface: "#FFFFFF"
  surface-elevated: "#F1F5FA"
  surface-subtle: "#E6EDF6"
  ink-primary: "#162033"
  ink-editorial-secondary: "#475569"
  ink-secondary: "#5B677E"
  ink-muted: "#8C98AF"
  horizon-ink: "#F7F8FA"
  horizon-silver: "#B1BBD0"
  horizon-nav-ink: "#A8B2C8"
  border-subtle: "rgba(15, 23, 42, 0.075)"
  border-strong: "rgba(15, 23, 42, 0.14)"
  border-horizon-outline: "#5C6A83"
  dark-canvas: "#0C101A"
  dark-surface: "#141A29"
  dark-ink-primary: "#F1F5FB"
typography:
  display:
    fontFamily: "Plus Jakarta Sans, Inter, sans-serif"
    fontSize: "4.3125rem"
    fontWeight: 700
    lineHeight: 1.09
    letterSpacing: "-0.026em"
  headline:
    fontFamily: "Plus Jakarta Sans, Inter, sans-serif"
    fontSize: "2.5rem"
    fontWeight: 700
    lineHeight: 1.14
    letterSpacing: "-0.024em"
  title:
    fontFamily: "Plus Jakarta Sans, Inter, sans-serif"
    fontSize: "1.5rem"
    fontWeight: 700
    lineHeight: 1.2
    letterSpacing: "-0.02em"
  body:
    fontFamily: "Inter, -apple-system, BlinkMacSystemFont, Segoe UI, sans-serif"
    fontSize: "0.9375rem"
    fontWeight: 400
    lineHeight: 1.6
    letterSpacing: "0em"
  label:
    fontFamily: "Inter, -apple-system, BlinkMacSystemFont, Segoe UI, sans-serif"
    fontSize: "0.75rem"
    fontWeight: 600
    lineHeight: 1.33
    letterSpacing: "0em"
  mono:
    fontFamily: "JetBrains Mono, ui-monospace, SFMono-Regular, Menlo, monospace"
    fontSize: "0.75rem"
    fontWeight: 500
    lineHeight: 1.4
    letterSpacing: "0em"
rounded:
  xs: "5px"
  chip: "7px"
  sm: "8px"
  md: "10px"
  lg: "12px"
  card: "16px"
  panel: "18px"
  full: "999px"
spacing:
  xs: "4px"
  sm: "8px"
  md: "12px"
  lg: "16px"
  xl: "24px"
  2xl: "32px"
  section-md: "80px"
  section-lg: "112px"
components:
  button-primary:
    backgroundColor: "{colors.cobalt-primary}"
    textColor: "{colors.pure-surface}"
    rounded: "{rounded.md}"
    padding: "10px 16px"
  button-primary-hero:
    backgroundColor: "{colors.cobalt-action}"
    textColor: "{colors.pure-surface}"
    rounded: "{rounded.md}"
    padding: "0 24px"
    height: "48px"
  button-primary-hero-hover:
    backgroundColor: "{colors.cobalt-action-hover}"
  button-secondary-surface:
    backgroundColor: "{colors.pure-surface}"
    textColor: "{colors.ink-primary}"
    rounded: "{rounded.md}"
    padding: "10px 16px"
  button-ghost-horizon:
    backgroundColor: "transparent"
    textColor: "{colors.horizon-ink}"
    rounded: "{rounded.sm}"
    padding: "0 16px"
    height: "38px"
  button-quick-create:
    backgroundColor: "{colors.cobalt-soft}"
    textColor: "{colors.cobalt-primary}"
    rounded: "{rounded.md}"
    padding: "6px 12px"
  card-workspace:
    backgroundColor: "{colors.pure-surface}"
    textColor: "{colors.ink-primary}"
    rounded: "{rounded.card}"
    padding: "24px"
  panel-elevated:
    backgroundColor: "{colors.pure-surface}"
    textColor: "{colors.ink-primary}"
    rounded: "{rounded.panel}"
    padding: "32px"
  input-field:
    backgroundColor: "{colors.daylight-canvas}"
    textColor: "{colors.ink-primary}"
    rounded: "{rounded.md}"
    padding: "10px 12px 10px 36px"
  nav-sidebar:
    backgroundColor: "{colors.sidebar-indigo}"
    textColor: "{colors.pure-surface}"
    width: "236px"
  nav-sidebar-item:
    backgroundColor: "transparent"
    textColor: "rgba(255, 255, 255, 0.8)"
    rounded: "{rounded.md}"
    padding: "10px 12px"
  nav-sidebar-item-active:
    backgroundColor: "rgba(255, 255, 255, 0.16)"
    textColor: "{colors.pure-surface}"
  chip-sync-status:
    backgroundColor: "{colors.emerald-soft}"
    textColor: "{colors.emerald-signal}"
    rounded: "{rounded.sm}"
    padding: "6px 12px"
---

# Design System: AXIOM Campus

## Overview

**Creative North Star: "The Nocturne Horizon Desk"**

AXIOM Campus balances deep architectural framing with sunlit academic paper. Navigation chrome, authentication showcases, and landing horizon bands settle into calm midnight navy and academic indigo with subtle radial atmospheric depth, allowing every reading surface, lecture outline, timetable grid, and project portfolio to stay bright, crisp, and effortless to scan across an entire semester.

The interface avoids loud SaaS marketing patterns—no competing bento walls, no decorative eyebrow badges or stacked course kickers above headlines, no neon glows on study sheets, and no fabricated social-proof blocks. Density shifts intentionally by task: generous open breathing room on the signed-out landing horizon and split authentication shell, transitioning to compact, scannable daylight cards and hairline lists inside the authenticated workspace.

The authenticated app builds on CSS custom properties in `src/index.css`, supporting light and dark themes (`data-theme`) across five user-selectable palettes (`indigo`, `crimson`, `maritime`, `midnight`, `botanical`), with the Academic Indigo daylight system (`#F4F7FB` canvas, `#FFFFFF` surfaces) unified across both the root token foundation and the signed-out landing page.

**Key Characteristics:**
- Deep midnight-navy radial canopy (with subtle matte grain) and indigo structural chrome framing unified `#F4F7FB` daylight study surfaces
- Self-hosted variable type trio pairing Plus Jakarta Sans headings, Inter UI prose, and JetBrains Mono inline metadata
- Tonal surface hierarchy with whisper-soft cool-slate shadows, flush borderless dark rails, and `1px` hairline structural borders
- Functional semantic color signals—cobalt for action and focus, emerald for sync and completion, warm amber for study highlights
- Reduced-motion-safe exponential easing, WCAG AA `≥ 6:1` secondary editorial contrast (`#475569`), and print-ready portfolio layouts

## Colors

A cool academic daylight palette anchored by midnight-navy structural chrome and disciplined cobalt, emerald, and warm amber semantic signals.

### Primary
- **Cobalt Primary** (`#3B5BDB`, `--accent-cobalt`): Primary workspace buttons, active focus outlines, text caret color, inline links, and the default subject accent. Dark theme lifts this token to `#5C7CFA`.
- **Hero Cobalt Action** (`#3D67EA`, hover `#325CE0`): Primary conversion buttons (`Get Started Free`), active pillar hairline underline, and highlighted depth rule on the signed-out landing surface.
- **Soft Cobalt Wash** (`#EEF2FF`, `--accent-cobalt-soft`): Tinted background for the top-bar `+ New` quick-create trigger, hover washes on icon buttons, and soft subject badges.
- **Midnight Canopy Ramp** (`#15254D` zenith → `#0E1A3B` mid → `#0B1531` deep horizon): Elliptical radial gradient (`radial-gradient(ellipse 92% 78% at 50% 18%, #15254D 0%, #0E1A3B 58%, #0B1531 100%)` in the hero; `90% 80% at 50% 25%` ending in `#0B1430` in the closing band) overlaid with an SVG `fractalNoise` matte grain at `4%`–`4.5%` opacity (`mix-blend-mode: soft-light`).
- **Midnight Pill & Rail** (`#0E1838` active pill, `#182744` workspace rail): Solid dark navy fills for active module pills on daylight surfaces and the flush `56px` left preview rail.
- **Sidebar Indigo** (`#1F3264` to `#182750`, `--sidebar-bg` / `--sidebar-bg-end`): Vertical linear gradient backing the `236px` authenticated workspace sidebar and the left editorial brand column of `AuthGate`. Dark theme deepens this gradient to `#10172B` → `#0B1020`.
- **Sidebar Spark** (`#A5B4FC`, `--sidebar-spark`): Periwinkle-lavender accent reserved for the Study Co-Pilot sparkle icon inside dark brand chrome.

### Secondary
- **Emerald Signal** (`#0F9F6E`, `--accent-emerald`) & **Soft Emerald** (`#E9FAF3`, `--accent-emerald-soft`): Live Google Calendar sync badges, completed task checkboxes, verified student portfolio links, and success notifications. Landing sync pills step to `#1C9968` / `#21986C` on `#E3F8EC`.
- **Amber Signal** (`#D98A0E`, `--accent-amber`) & **Soft Amber** (`#FFF7E6`, `--accent-amber-soft`): Upcoming deadline indicators, lab/seminar timetable blocks, and warning states.
- **Study Highlighter** (`#F6F1BD`): Soft academic highlighter mark (`<mark>`) applied to key phrases inside split-pane Library annotations.

### Tertiary
- **Rose Alert** (`#E0485A`, `--accent-rose`) & **Soft Rose** (`#FFF0F2`, `--accent-rose-soft`): Authentication error callouts, destructive confirmations, and the Projects overview stat ring.
- **Violet Accent** (`#7048E8`, `--accent-violet`) & **Soft Violet** (`#F3F0FF`, `--accent-violet-soft`): Active Subjects metric ring and categorical accents inside the authenticated workspace.
- **Orange Accent** (`#EA6A25`, `--accent-orange`) & **Soft Orange** (`#FFF3EB`, `--accent-orange-soft`): Secondary subject color coding in `SUBJECT_COLOR_STYLES`.

### Neutral
- **Daylight Canvas** (`#F4F7FB`, `--bg-canvas`): Unified backdrop across the authenticated workspace, authentication shell, and signed-out landing page.
- **Pure Surface** (`#FFFFFF`, `--bg-surface`): Primary cards, workspace panels, top bar, form panes, and reading sheets.
- **Elevated Surface** (`#F1F5FA`, `--bg-elevated`) & **Subtle Surface** (`#E6EDF6`, `--bg-subtle`): Segmented switch wells, subtle hover fills, and secondary panel headers.
- **Primary Ink** (`#162033`, `--ink-primary`): High-contrast slate-navy body copy, headings, and input text on light surfaces.
- **Editorial Secondary Ink** (`#475569`): Darkened secondary prose, metadata, and inactive tab copy on daylight paper ensuring WCAG AA `≥ 6:1` contrast on both `#F4F7FB` and `#FFFFFF`.
- **Workspace Secondary Ink** (`#5B677E`, `--ink-secondary`) & **Muted Ink** (`#8C98AF`, `--ink-muted`): Supporting workspace controls, input placeholders, divider captions, and quiet icons.
- **Horizon Off-White** (`#F7F8FA`), **Horizon Silver** (`#B1BBD0`), & **Horizon Nav Ink** (`#A8B2C8`): Hierarchical light ink ramp for headlines, subtitles, and navigation links resting on the midnight canopy.
- **Hairline Borders** (`rgba(15, 23, 42, 0.075)` `--border-subtle`, `rgba(15, 23, 42, 0.14)` `--border-strong`, `#5C6A83` horizon outline): Subtle structural definition on daylight surfaces (`#D8DFEA` / `#DCE3EE` on landing stages) and quiet outlined buttons on midnight navy.
- **Dark Mode & Alternate Palettes**: `[data-theme="dark"]` shifts the core neutral ramp to `#0C101A` canvas, `#141A29` surface, `#1B2336` elevated, and `#F1F5FB` primary ink. Four additional `data-palette` themes (`crimson`, `maritime`, `midnight`, `botanical`) override these same CSS custom properties in `src/index.css` without altering component structure.

### Named Rules
**The Midnight Frame, Daylight Desk Rule.** Deep indigo and midnight navy stay in the structural frame—the workspace sidebar, auth showcase column, and landing horizon bands—while active note-taking, calendars, PDF reading, and portfolios remain on unified `#F4F7FB` daylight paper and pure white surfaces in light mode.

**The Semantic Signal Rule.** Saturated accents carry functional meaning only—cobalt for primary actions and focus, emerald for sync and completion, amber for highlights and deadlines, rose for errors—never decorative fills across whole layouts.

**The Token-First Palette Rule.** Authenticated workspace components bind to `:root` CSS custom properties (`--bg-canvas`, `--bg-surface`, `--accent-cobalt`, etc.) rather than hardcoded hex values so light/dark modes and all five student palettes switch cleanly.

## Typography

**Display Font:** Plus Jakarta Sans (self-hosted variable WOFF2 `200–800`, fallback `Inter, sans-serif`)
**Body Font:** Inter (self-hosted variable WOFF2 `100–900`, fallback `-apple-system, BlinkMacSystemFont, Segoe UI, sans-serif`)
**Label/Mono Font:** JetBrains Mono (self-hosted variable WOFF2 `100–800`, fallback `ui-monospace, SFMono-Regular, Menlo, monospace`)

**Character:** Geometric clarity with academic warmth. Tightly tracked Plus Jakarta Sans gives headings quiet architectural weight, Inter sustains long-session readability across dense schedules and notes, and JetBrains Mono isolates course codes, keyboard shortcuts, and portfolio links inline without stacking eyebrows above headings.

### Hierarchy
- **Display** (`700`, `40px` mobile → `54px` `sm` → `69px` `lg` / `4.3125rem`, line-height `1.09`, tracking `-0.026em`): Hero opening thesis on the signed-out landing canopy.
- **Headline** (`700`, `32px` → `40px` / `2.5rem`, line-height `1.14`, tracking `-0.024em`; closing CTA band `34px` → `46px` at `1.12`): Primary landing section headers.
- **Title** (`700`–`800`, `18px`–`26px` / workspace page `h1` `24px` (`1.5rem`), line-height `1.2`, tracking `-0.02em`): Workspace view headers (`Dashboard`), auth showcase heading (`26px`), interactive stage headings (`19px`–`21px`), and card titles (`15px`–`18px`).
- **Body** (`400`, `15px` (`0.9375rem`) editorial / `13.5px` dense workspace controls / `16.5px`–`21px` hero lead, line-height `1.58`–`1.65`): Descriptions, lecture outlines, reader paragraphs, and form values. Constrain reading blocks to `490px`–`640px` (`~60–72ch`).
- **Label** (`600`, `12px` (`0.75rem`)–`13px`, line-height `1.33`, sentence case): Form field labels, day headers, module index metadata, and secondary links.
- **Mono** (`500`–`600`, `10px`–`12.5px` / `0.75rem`, line-height `1.4`): Inline course codes (`CHEM 204 · Updated today`), timetable timestamps (`09:00`), public handle links (`axiom.campus/u/maya`), and shortcut chips (`⌘K`, `⌘J`).

### Named Rules
**The Tight Display, Tabular Schedule Rule.** Apply `-0.02em` to `-0.026em` tracking on `Plus Jakarta Sans` headings (`h1`–`h3` and `.font-display`) and `tabular-nums` on every timetable slot, calendar column, and numeric metric so columns align without jitter.

**The Mono-For-Precision Rule.** Restrict `JetBrains Mono` strictly to structured technical strings—inline course metadata, timestamps, shortcut keys, and `/u/<handle>` URLs—never for prose paragraphs, marketing subtitles, or stacked kickers above titles.

## Layout

AXIOM Campus uses three clean spatial shells tuned to each task's density, built on Tailwind's standard responsive breakpoints (`sm` `640px`, `md` `768px`, `lg` `1024px`, `xl` `1280px`).

- **Authenticated Workspace Shell (`App.tsx`, `CampusSidebar.tsx`, `CampusTopBar.tsx`):** Full-viewport height (`100vh`) split with a fixed `236px` left `.axiom-sidebar` on `lg` (`≥1024px`, collapsible via top-bar button, slide-in overlay drawer below `1024px`), a sticky `64px` top bar (`border-b border-subtle`), and an independently scrolling main canvas capped at `1440px` with `20px` mobile / `28px` `sm` horizontal padding and `24px` vertical section spacing.
- **Signed-Out Landing Horizon (`LandingPage.tsx`):** Edge-to-edge `1440px` top navigation bar (`74px` mobile, `84px` desktop) over a full-bleed midnight-navy radial canopy (`500px` → `530px` → `567px` height) bridged directly onto `#F4F7FB` daylight paper by a `1204px`-max (`92%` mobile, `87.35%` desktop) workspace preview sheet (`min-h-[330px]` on desktop, pairing a flush borderless `56px` `#182744` left rail against a `#D8DFEA`-bordered daylight right pane with proportional 4-column desktop grid `254fr 236fr 336fr 254fr`). Below the fold, interior `1204px` containers hold `20px` mobile / `32px` `sm`–`lg` / `0` `xl` horizontal padding, opening into an asymmetric `400px` left hairline index paired with a `1fr` interactive stage (`56px` desktop gap), a white `border-y` depth band (`md:grid-cols-3`, `48px` column gap, `80px`–`96px` vertical padding), and a closing midnight radial CTA band (`80px`–`112px` vertical padding).
- **Split Authentication Shell (`AuthGate.tsx`):** Vertically and horizontally centered `896px` (`max-w-4xl`) `.axiom-panel` splitting `1.08fr` indigo brand column against `1fr` white form column on `md` (`≥768px`), with `32px` (`p-8`) internal padding on each half and a quiet top-left `Back to AXIOM Campus` link above the card.
- **Print & PDF Portfolio Mode (`src/index.css`):** `@media print` hides sidebar/top-bar chrome via `.no-print`, removes container scroll locks via `.print-full-width`, flattens card shadows, applies crisp `1px solid #d4dae5` outlines, and prevents mid-card page splits (`break-inside: avoid`).

### Named Rules
**The Hairline Index Over Card-Grid Rule.** Secondary feature indexes, project lists, and four-pillar switchers organize rows with `1px` horizontal hairlines rather than wrapping every item in a separate shadowed card, reserving box elevation for the primary interactive stage.

## Elevation & Depth

Depth relies primarily on tonal layering (`#F4F7FB` canvas stepping cleanly to `#FFFFFF` pure surfaces bounded by `1px` `rgba(15, 23, 42, 0.075)` borders), reinforced by diffuse, low-opacity cool-slate ambient shadows that never muddy the daylight canvas. Where a dark structural rail sits against a dark canopy (as in the landing workspace stage), keep the dark rail flush and borderless so outer daylight hairline borders (`#D8DFEA`) wrap only the bright right pane. In dark mode (`[data-theme="dark"]`), tonal stepping (`#0C101A` → `#141A29` → `#1B2336`) carries structure alongside deeper neutral black shadows.

### Shadow Vocabulary
- **Subtle Micro Lift** (`--shadow-xs`, `0 1px 2px rgba(15, 23, 42, 0.03)`; dark `0 1px 2px rgba(0, 0, 0, 0.25)`): Logo badges, active segmented pills, and inline command-search hover states.
- **Workspace Card** (`--shadow-sm`, `0 2px 10px rgba(15, 23, 42, 0.04), 0 1px 2px rgba(15, 23, 42, 0.025)`; dark `0 2px 10px rgba(0, 0, 0, 0.32)`): Default resting shadow for `.axiom-card` modules across Dashboard and study views.
- **Medium Lift** (`--shadow-md`, `0 8px 24px rgba(15, 23, 42, 0.065), 0 2px 6px rgba(15, 23, 42, 0.03)`; dark `0 10px 28px rgba(0, 0, 0, 0.45)`): Interactive hover states and elevated content cards.
- **Floating Panel** (`--shadow-lg`, `0 18px 46px rgba(15, 23, 42, 0.11), 0 4px 12px rgba(15, 23, 42, 0.05)`; dark `0 22px 54px rgba(0, 0, 0, 0.65)`): `.axiom-panel` surfaces including the `AuthGate` split shell, top-bar dropdown menus, and modal dialogs.
- **Horizon Workspace Stage** (`0 22px 60px rgba(7, 14, 36, 0.22)`): Anchors the elevated white workspace preview sheet as it crosses from the midnight-navy canopy onto `#F4F7FB` daylight paper.
- **Canopy Primary CTA** (`0 8px 24px rgba(10, 20, 56, 0.42)`): Grounds the primary cobalt action button against the dark midnight canopy.

### Named Rules
**The Tonal-First Lift Rule.** Establish hierarchy with tonal surface contrast and a `1px` hairline border first; reserve `--shadow-lg` and deep ambient shadows strictly for floating menus, modals, the auth shell, and the landing horizon stage.

## Shapes

Corners follow a soft architectural progression proportional to container scale—never sharp brutalist `0px` cuts on interactive surfaces and never overly bubbly pills on large cards:
- **Micro Controls (`5px`–`7px`):** Task checkboxes (`5px`), `Sample workspace` pill (`6px`), segmented tab pills and compact metadata tags (`7px`).
- **Standard Controls (`8px`–`10px`):** Outlined horizon CTAs, filter tabs, and status pills (`8px`); primary buttons, form inputs, sidebar navigation items, segmented switch containers, and the `AxiomLogo` brand tile (`10px`).
- **Nested & Utility Surfaces (`12px`):** Inner workspace preview columns, Library reader sub-panes, top-bar command search button, and `36px × 36px` icon buttons (`rounded-xl`).
- **Major Containers (`16px`–`18px`):** Standard workspace `.axiom-card` containers and landing stage frames (`16px`, with the flush left preview rail rounding left corners `rounded-l-[16px]` and the bordered right pane squaring its left seam on `sm+`); floating `.axiom-panel` shells, dropdown popovers, and the split `AuthGate` container (`18px`).
- **Circular (`999px`):** Photographic student avatars (`30px` in workspace preview header and `44px` in Portfolio stage via `public/landing-avatar.png` with `object-cover ring-1 ring-[#D8DFEA]`), online/sync indicator dots, and precision `6px` custom scrollbars.

**Brand Mark & Canvas Texture:** `public/axiom-logo.png` is rendered via `AxiomLogo` inside a `10px` translucent white badge (`bg-white/14` with `1px` `rgba(255,255,255,0.2)` ring) on brand-colored chrome, inverted cleanly with `.axiom-logo-on-brand` (`filter: invert(1) brightness(1.15)`) and `.axiom-logo-mark` in dark mode (`filter: invert(1) brightness(1.08)`). The visual Study Studio canvas applies `.studio-dot-grid`: a `22px × 22px` radial `1px` dot matrix of `var(--border-strong)` on `var(--bg-canvas)`.

## Components

Controls feel crisp, immediate, and restrained—`150ms` color/border transitions, subtle tactile press feedback (`scale(0.985)` / `scale(0.95)`), and a universal `2px solid var(--accent-cobalt)` focus ring offset by `2px` on `:focus-visible`.

### Buttons
- **Primary Workspace Button:** Rounded medium (`10px`), solid Cobalt Primary (`#3B5BDB`), pure white `13.5px` semibold label, `10px 16px` padding (compact bar variant `6px 14px` at `12.5px`), `--shadow-xs`. Hover drops opacity subtly to `0.95`; disabled drops to `0.55`.
- **Hero Primary CTA:** Rounded medium (`10px`), `48px` height (`min-width: 174px`), horizontal padding `24px`, Hero Cobalt Action (`#3D67EA`) with `15.5px` semibold white label and canopy shadow (`0 8px 24px rgba(10, 20, 56, 0.42)`). Hover darkens cleanly to `#325CE0`; active presses to `scale(0.985)`.
- **Secondary Surface Button:** Rounded medium (`10px`), pure white surface (`#FFFFFF`), `1px solid var(--border-strong)`, Primary Ink `13px` semibold label, `10px 16px` padding (used for `Sign in with Google` in `AuthGate`). Hover shifts fill to `--bg-elevated`.
- **Horizon Outlined Button:** Rounded small (`8px`), `36px`–`38px` height (`48px` in closing CTA band), transparent fill on midnight navy with `1px solid #5C6A83` border and `#E5EBF5` label. Hover shifts border to `rgba(255,255,255,0.7)` and fill to `rgba(255,255,255,0.1)`.
- **Quick-Create Tinted Button (`+ New`):** Rounded medium (`10px`), `6px 12px` padding, translucent Soft Cobalt Wash with `1px` `rgba(59, 91, 219, 0.4)` border and Cobalt Primary `12.5px` semibold text; hover inverts cleanly to solid `--accent-cobalt` with white text.

### Chips & Status Badges
- **Sync & Verified Handle Pill:** Rounded small (`7px`–`8px`), soft emerald fill (`#E3F8EC` / `--accent-emerald-soft`) with crisp emerald hairline border (`#8BB6A6` / `#9CD9B8`), deep emerald text (`#155940` / `#174D38`), leading check badge or `8px` status dot, and `JetBrains Mono` for `/u/<handle>` links.
- **Timetable Course Blocks:** Rounded `9px` tinted blocks with matching `1px` borders in three semantic tones—cobalt blue (`#E5ECFA` / `#C6D5F6` / `#132245`), emerald green (`#DFF5E8` / `#BAE7CE` / `#103324`), and warm amber (`#FCF0D8` / `#F2D9AA` / `#3B2A0C`)—with `tabular-nums` timestamps.
- **Segmented Mode Switch (`AuthGate`):** Rounded medium (`10px`) elevated well (`--bg-elevated`, `1px solid var(--border-subtle)`, `4px` padding) containing `7px`-radius buttons; active option lifts onto pure white `--bg-surface` with `--border-subtle` and `--shadow-sm`.
- **Keyboard Shortcut `<kbd>`:** `4px`–`6px` radius, `JetBrains Mono` `10px` semibold (`⌘K` on `--bg-surface` with `--border-subtle`; `⌘J` on `rgba(255,255,255,0.15)` inside dark sidebar chrome).

### Cards / Containers
- **Workspace Card (`.axiom-card`):** `16px` radius, pure surface (`--bg-surface`), `1px solid var(--border-subtle)`, `--shadow-sm`, `20px`–`24px` internal padding (`p-5 sm:p-6`).
- **Elevated Panel (`.axiom-panel`):** `18px` radius, `--bg-surface`, `1px solid var(--border-subtle)`, `--shadow-lg`; houses dropdown popovers (`p-1.5` to `p-4`) and the split `AuthGate` shell (`p-8` per column).
- **Interactive Pillar Stage & Hairline Index (`LandingPage`):** Left column renders borderless rows separated by `1px solid #DCE3EE` with Editorial Secondary Ink (`#475569`) descriptions and a `2px` cobalt top indicator animated via Framer Motion `layoutId` (`280ms`, `cubic-bezier(0.22, 1, 0.36, 1)`). Right column renders a `16px`-radius white stage (`border-[#D8DFEA]`, `0 16px 44px rgba(15, 23, 42, 0.065)`) where headings lead cleanly with inline `JetBrains Mono` metadata on the right baseline and module views crossfade vertically (`8px` rise, `240ms`, `cubic-bezier(0.22, 1, 0.36, 1)`), falling back to instant swaps when `useReducedMotion()` is active.

### Inputs / Fields
- **Standard Form Input (`AuthGate`):** Rounded medium (`10px`), `--bg-canvas` fill (`#F4F7FB`), `1px solid var(--border-subtle)`, leading `16px` muted icon positioned `12px` from left, `10px` vertical / `36px` left / `12px` right padding, `13.5px` Primary Ink text with Muted Ink placeholders. Focus shifts border directly to `--accent-cobalt` (`#3B5BDB`).
- **Command Search Trigger (`CampusTopBar`):** Rounded large (`12px`), `max-w-md` full-width button on translucent `--bg-canvas/65` with `--border-subtle`, leading search icon, muted placeholder, and trailing `⌘K` `<kbd>` chip; hover warms to translucent `--accent-cobalt-soft/45` with `--accent-cobalt/45` border.

### Navigation
- **Workspace Sidebar (`CampusSidebar`):** Fixed `236px` vertical gradient (`.axiom-sidebar`, `--sidebar-bg` → `--sidebar-bg-end`), `64px` brand header with `34px` `AxiomLogo` (`on-brand`), scrollable primary nav (`14px` horizontal padding, `4px` item gap), and `1px solid var(--sidebar-border)` bottom utility section holding Portfolio, Settings, and an elevated translucent Study Co-Pilot launcher card (`11px` radius, `bg-white/12`, `ring-1 ring-white/18`, `⌘J`). Active items carry `10px` radius, `--sidebar-active` fill, `ring-1 ring-white/15`, and pure white semibold text; inactive items slide `2px` right (`translate-x-0.5`) on hover. Slide-over drawers (`SettingsDrawer`) animate with a crisp spring (`stiffness: 320, damping: 28`).
- **Sticky Workspace Top Bar (`CampusTopBar`):** `64px` height, `--bg-surface` fill, `1px` bottom `--border-subtle`, left command-search trigger and sidebar collapse/mobile menu toggle, right utility cluster (`+ New` menu, `36px × 36px` `12px`-radius icon triggers for Voice AI, Notifications, Help, Light/Dark toggle, and Profile menu).
- **Landing Top Bar (`LandingPage`):** `74px` mobile / `84px` desktop height over the midnight canopy: AXIOM Campus mark left, four centered links (`Notes`, `Calendar`, `Library`, `Portfolio`) in Horizon Nav Ink (`#A8B2C8` → `#FFFFFF` on hover) on `md+`, and `Sign In` + outlined `Get Started Free` right.

## Do's and Don'ts

### Do:
- **Do** frame unified daylight workspace surfaces (`#F4F7FB` canvas, `#FFFFFF` cards) against midnight-navy or indigo navigation chrome, keeping dark preview rails flush and borderless against dark backdrops.
- **Do** use CSS custom properties (`--bg-canvas`, `--bg-surface`, `--ink-primary`, `--accent-cobalt`, etc.) in all workspace and auth components so Light/Dark modes and all five student palettes work automatically.
- **Do** pair `Plus Jakarta Sans` (`-0.02em` to `-0.026em` tracking) for headings with `Inter` (`#475569` secondary editorial ink for WCAG AA `≥ 6:1` contrast) for UI copy and `JetBrains Mono` inline for course codes, timestamps, shortcut chips, and `/u/<handle>` links.
- **Do** apply `tabular-nums` to weekly timetables, due-date strips, and dashboard statistics, and wrap Framer Motion transitions in `useReducedMotion()` guards.
- **Do** organize secondary lists and multi-pillar indexes with `1px` hairline dividers rather than stacking boxed cards inside boxed cards.
- **Do** preserve `public/axiom-logo.png` legibility on dark surfaces using `.axiom-logo-on-brand` and `.axiom-logo-mark` filters, keep portrait photography (`public/landing-avatar.png`) cleanly ring-framed (`ring-1 ring-[#D8DFEA]`), and preserve `.no-print` / `.print-full-width` hooks for portfolio PDF export.

### Don't:
- **Don't** place decorative uppercase eyebrow kickers, stacked metadata labels above headings, marketing badges, or fabricated social-proof counters above display or card headlines.
- **Don't** apply gradients or grain overlays behind note editors, PDF readers, forms, or timetables; gradients and subtle matte grain belong strictly to dark brand chrome (`.axiom-sidebar` vertical gradient and landing midnight radial canopies).
- **Don't** use hard offset shadows, high-opacity black drop shadows on light surfaces, or neon glows on reading cards.
- **Don't** introduce raw icon fonts, emoji placeholders, or third-party system display fonts—use `lucide-react` strokes (`1.7`–`1.9` width) and the self-hosted variable font trio.
- **Don't** drop body or interactive control text below `12px` outside miniature non-reading visual mock diagrams or `10px` `<kbd>` shortcut chips.
