# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

University and high-school students managing classes, lectures, readings, deadlines, and projects across a semester. They need one calm, reliable place to keep coursework structured without juggling disconnected apps.

## Product Purpose

AXIOM Campus is an all-in-one academic workspace that brings daily study organization, reading, planning, and portfolio building together under one roof. Success means a student lands on the site, immediately understands how AXIOM Campus replaces fragmented note, calendar, reading, and portfolio tools with one calm system, and creates a free account to organize their semester.

## Positioning

Instead of splitting a student's academic life across separate note apps, calendar tools, PDF folders, group chats, and resume builders, AXIOM Campus unifies calm academic organization — Subjects & Notes, Calendar & Weekly Timetable (with Google Calendar sync), Private & Public Campus Library, and an exportable Student Project Portfolio — alongside collaborative visual Studio boards, study Rooms, and a built-in AI Study Co-Pilot.

## Operating Context

- Students return daily to check their upcoming classes and deadlines, take structured notes by subject, read PDFs/materials in a split-pane library, collaborate with classmates in visual whiteboards or study rooms, and curate finished coursework into a shareable public portfolio (`/u/<handle>`).
- Signed-out visitors arrive at `/` (the landing page), where primary actions ("Get Started Free" / "Sign In") lead to the existing Firebase authentication flow (`AuthGate` with Google or Email/Password + email verification).
- Signed-in and verified students bypass the landing page and go directly into their AXIOM Campus workspace (`/`, Dashboard).

## Capabilities and Constraints

- **Core Academic Pillars (primary focus for landing narrative):**
  1. **Subjects & Notes** — course-organized rich notes, structured study outlines, tasks, and quick capture.
  2. **Calendar & Weekly Timetable** — class schedules, assignment deadlines, and Google Calendar sync.
  3. **My Library** — private shelf plus shared Public Campus Library with a built-in split-pane reader.
  4. **Project Vault & Student Portfolio** — project showcase, GitHub import, and exportable/public portfolio (`/u/<handle>`).
- **Extended Workspace Capabilities (supporting depth without cluttering the landing page):**
  - **Studio** — infinite dot-grid collaborative Whiteboard, Mindmap, and active-recall Flashcards with real-time friend sharing.
  - **Study Rooms** — discoverable public and private study servers with custom text channels, voice/video study lounge, direct messages, and notifications.
  - **AI Study Co-Pilot & Voice (`Ctrl+Shift+G`)** — contextual study assistant and voice command bar integrated across the workspace.
- **Access & Pricing Truth:** Free to create a student account today (Google or Email sign-up with email verification). No paid tiers, paywalls, or institutional pricing exist.
- **Technical Constraints:** Single-page React 19 + TypeScript + Vite + Tailwind CSS v4 + Framer Motion app hosted on Firebase Hosting (`https://axiom-campus.web.app`). Existing `AuthGate`, `EmailVerificationGate`, onboarding, and authenticated workspace routes (`/notes`, `/calendar`, `/library`, `/projects`, `/rooms`, `/studio`, `/profile`, `/u/<handle>`) must remain intact and functional. Supports light/dark themes and five user-selectable palettes (default: Original Indigo).

## Brand Commitments

- **Name:** AXIOM Campus
- **Logo asset:** `public/axiom-logo.png` (and `src/components/AxiomLogo.tsx`)
- **Voice:** Calm, clear, student-first, grounded — no hype, no bloated feature lists, no vague buzzwords. Just enough concrete clarity so nothing feels missing and nothing feels crowded.

## Evidence on Hand

- **Live product & assets:** Real brand logo at `public/axiom-logo.png` and real authenticated product modules in `src/modules/` (`command`, `notes`, `calendar`, `library`, `projects`, `profile`, `studio`, `rooms`, `auth`).
- **Absences (must NOT be fabricated):** No user-supplied testimonials, student quotes, university partner logos, active user counts, uptime/grade-improvement statistics, or pricing tiers. Any interactive or visual product previews on the landing page must use realistic sample coursework clearly representing the real AXIOM Campus modules without inventing social-proof claims.

## Product Principles

1. **Calm clarity over feature sprawl:** Communicate the real academic workflow cleanly — neither too sparse nor overloaded with walls of text.
2. **Academic organization leads:** Anchor the story on Subjects & Notes, Calendar & Timetable, Library, and Student Portfolio, letting Studio, Rooms, and AI Co-Pilot appear as cohesive depth rather than competing headlines.
3. **Show the workspace honestly:** Demonstrate real student workflows (classes, notes, readings, portfolio) rather than abstract marketing claims or invented metrics.
4. **Frictionless entry to the real app:** Every CTA connects cleanly to the live Sign Up / Sign In experience (`AuthGate`) with zero dead buttons or fake forms.
