# akademiai

An all-in-one academic workspace, visual study studio, real-time study rooms, calendar & timetable, library, project vault, and shareable student portfolio.

**Live App:** https://akademiai-app.web.app

## Features

- **Dashboard & Planner:** Workspace overview metrics, subjects, quick notes, to-do tasks, and interactive weekly planner.
- **Subjects & Notes:** Subject directory and distraction-free Markdown writing studio with auto-save and highlight-to-ask AI.
- **Visual Study Studio:** Infinite Whiteboard Canvas (pen, highlighter, shapes, sticky notes, AI visual cards), interactive Mindmap View (`Tab` child / `Enter` sibling + inline editing), Active Recall Flashcards with AI grading, and real-time collaborator co-editing.
- **Rooms & Calls:** Public & Private study rooms, friends & direct messages, file/project sharing, `@ai` study tutor, and live WebRTC voice/video calls with screen sharing, call recording, ringtones, and clickable Chrome desktop call notifications.
- **My Library & Project Vault:** Private and public Campus PDFs/links/Markdown guides with split-pane reader, highlight clips, and portfolio-ready project showcase.
- **Calendar & Timetable:** Recurring Class Timetable, Month & Week views, `.ics` import/export, and Google Calendar links.
- **Student Portfolio:** Shareable public profile (`/u/handle`) with custom banner framing, honors, projects, blogs, and PDF export.
- **akademiai Co-Pilot & Multi-Language UI:** Full-workspace AI assistant (`Ctrl+J`), push-to-talk Voice AI (`Ctrl+Shift+G`), 5 color palettes (Academic Indigo default), Light/Dark themes, and 25-language localization.

## Tech Stack

- React 19, TypeScript, Vite 6, Tailwind CSS v4, Framer Motion, Zustand
- Firebase Authentication, Cloud Firestore, Firebase Hosting
- Cloudflare Workers Edge API (KV Cloud Storage & Plan Quotas, Encrypted AI Proxy, Realtime TURN Relay)
- WebRTC peer-to-peer Voice/Video & Screen Sharing

## Getting Started

```bash
npm install
cp .env.example .env.local
# Configure Firebase Web keys & VITE_EDGE_API_URL in .env.local
npm run dev
```

## Production Build & Hosting

```bash
npm run build
npx firebase-tools deploy --only hosting
```
