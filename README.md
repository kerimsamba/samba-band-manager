# Samba Social · Band Manager

**Big rhythms. Beautiful chaos.** A playable management game about building a community samba band in Glasgow. Develop the musicians, book Scottish gigs, conduct the show, and keep the group chat from falling apart.

This is the second-generation version of Samba Band Manager, rebuilt in React and TypeScript with an animated gig world. The untouched original is preserved in [`docs/original.html`](docs/original.html).

## Play locally

Requires Node.js 22+ and npm.

```sh
npm ci
npm run dev
```

Open the localhost address Vite prints. The game works on desktop and phone-sized screens. No accounts, API keys, backend, or paid services are required.

## What you can do

- **Clubhouse:** choose equally presented actions for rehearsal, players, invitations, this week’s bookings, finances, and finishing the weekly turn. See the next gig, morale, readiness, energy, and band news.
- **The band:** search and sort 30 distinct starting players, inspect their strengths, recruit, and cross-train across eight samba instruments.
- **Gigs & calendar:** book future events, release future bookings, avoid same-day clashes, and review past performances.
- **Rehearsal room:** choose groove, showmanship, or rest; run one £80 rehearsal each week.
- **Finances:** pay weekly running costs and invest in three levels each of transport, kit, and promotion.
- **Band journal:** follow gig outcomes, expenses, grants, injuries, and rehearsal-room drama.
- **Live gig day:** watch animated drummers, dancing crowds, lights, and confetti. Choose your opening approach, call a mid-show cue, and decide how to finish. Build a two- or three-tune setlist from your unlocked record box. Optional audio plays only when enabled, with applause and optional cheering after the show.

Shows contain 20–60 seconds of music (two or three 10–20 second excerpts), with pauses for conducting choices. Shows support pause and skipping to the result. Playback stays at normal speed for recorded music. Closing an unfinished show stores the performance position in the current browser tab; reopening the gig resumes from that point as long as the band state has not changed. The stage is a stylized representation of the band, not a one-avatar-per-attendee visualization.

## The season

Start with **30 musicians, £2,400, reputation 42, and band spirit 76**. Your first booking is the Kelvingrove Community Social.

1. Each turn is one week. During planning, choose a rehearsal focus, develop your band, manage money, and book gigs at your own pace.
2. Select **Finish weekly turn** when your plans are set. This locks management decisions for the week.
3. Play each booked gig as an intermediate event between weekly turns. Closing a gig does not advance the week or reopen management.
4. After every due gig is complete, select **Start next week** to pay upkeep once, recover energy, progress training, and open the next planning turn. A week without gigs moves directly to the next turn.
5. Play through **52 weekly turns**. The Glasgow Christmas busk is a fixed community booking in week 52 and closes the year. Twenty successful gigs no longer ends the season. Running out of money, losing all reputation, or falling below 12 available players can still end a season early.

Attendance is uncertain. Reliability, energy, morale, travel, scheduling, and transport upgrades affect who arrives. Every required instrument slot needs a different musician. Cross-trained musicians can cover either role; the engine finds a full assignment when one exists.

Musicianship, fatigue, coverage, kit quality, and conducting decisions affect performance. Bold arrangements and encores can improve the show but consume more energy; tired bands can struggle. Crowd-focused choices reward community growth. Forecast confidence estimates lineup completeness, not a guaranteed gig score.

## Repertoire and audio

The rehearsal room contains ten placeholder arrangements, labelled with samba-school names including Mocidade, Mangueira, and Portela. Three start unlocked; the rest open at weeks 6, 12, 18, 24, 30, 38, and 46. These are fictional game arrangements: their titles and difficulty values do not rate the real schools.

Choose two or three distinct unlocked tunes before each gig. Selection order is playback order. The preview compares difficulty with the active band’s skill; the final result uses the players who actually attend. Overreaching lowers both the score and morale, even though a tune is unlocked. Results record the setlist, playing ability, difficulty, morale change, and crowd reaction.

No real recordings are bundled yet. Audio slots are in `src/game/repertoire.ts`; set `audioSrc` when adding your excerpts. Until then, the game uses a clearly labelled synthetic groove. Clapping has a short synthetic fallback; cheering clips are optional. See [`public/audio/README.md`](public/audio/README.md) for filenames and configuration. Muting, pausing, changing tunes, and closing the dialog stop the relevant audio.

## Saves

The game auto-saves under `sambaSocial_v2` in browser local storage. Open the manager avatar to download or restore a JSON backup. Storage failure shows a backup warning. Save imports validate nested data before accepting it. The weekly phase is saved too. Compatible active v2 saves within the year migrate to the 52-week rules and gain the fixed busk booking; already finished saves remain finished. New saves validate season and repertoire data.

The original `sambaBandManager_v1` save is left untouched. Version 1 saves are not imported into the new ruleset; use the preserved original to continue an old season. Local saves belong to a browser and origin, so export before changing devices, ports, or deployments.

## Development

```sh
npm test              # deterministic simulation and save-integrity tests
npm run test:e2e      # Playwright desktop and mobile flows
npm run build        # TypeScript check + production bundle
npm run preview      # serve the production build locally
npm run format:check # source formatting check
```

Playwright uses its installed Chromium, with a local Google Chrome fallback on macOS. If neither is available, run `npx playwright install chromium` first. E2E tests start their own Vite server on port 5174.

```text
src/
  App.tsx                  App shell, clubhouse, rehearsal, journal, save management
  components/
    HomeActions.tsx        Weekly planning choices and intermediate gig events
    Band.tsx               Roster, filtering, recruitment
    Gigs.tsx               Calendar, invitations, gig history
    Finances.tsx           Budget and investments
    LiveGig.tsx            Performance lifecycle and conducting decisions
    GigStage.tsx           Responsive animated SVG world
    Repertoire.tsx         Unlock library and gig setlist picker
    useGigAudio.ts         Clip playback and audience feedback
    useSambaAudio.ts       Procedural Web Audio samba groove
    Dialog.tsx             Keyboard-accessible modal
    ui.tsx                 Shared avatars, meters, tags
  game/
    engine.ts              Pure deterministic simulation; no browser APIs
    repertoire.ts          Tune slots, unlocks, duration and difficulty
    engine.test.ts         Economy, matching, progression, persistence invariants
```

All artwork and percussion are generated locally by SVG/CSS and Web Audio. Fonts are bundled with the app, so the production build makes no external font or asset requests. The UI respects reduced-motion preferences; sound is off initially.

## Deploy

This is a static Vite application. On Vercel, Netlify, or another static host:

- Install: `npm ci`
- Build: `npm run build`
- Output directory: `dist`

No server-side environment variables are needed. Opening the source `index.html` directly is no longer supported; use the dev server or the built site.

See [`docs/REVIEW.md`](docs/REVIEW.md) for the review findings, changes, and remaining limits.
