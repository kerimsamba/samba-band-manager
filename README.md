# Samba Social · Band Manager

Run Clyde City Samba through a year in Glasgow. Take a breakfast radio slot on gig day, decide how hard to push the band, and try to get the whole park singing back.

## Play in a browser

Double-click **Samba Social.html** in this folder. This self-contained edition works offline. Build a fresh copy after changes with `npm run standalone` (after installing dependencies). The file is generated locally and excluded from Git.

The file and the development server have separate browser saves. Use **Settings → Download save** to move a season between them. File storage varies by browser, so keep a backup before moving or replacing the HTML.

## Development server

Requires Node.js 22+ and npm.

```sh
npm ci
npm run dev
```

Open the localhost address Vite prints. The game works on desktop and phone-sized screens. No accounts, API keys, backend, or paid services are required.

## What you can do

- **Clubhouse:** check your next fee and lineup forecast, reply to the band, rehearse and book from the diary. Every four weeks a player brings a dilemma. Each optional reply changes the season immediately and records the outcome in the journal.
- **Crowd requests:** include the requested tune and make the matching conducting call. Successful shows earn 20 extra fans, or 32 at festivals. At 200, 400, 800 and 1,400 fans, successful shows pay an extra 5%, 10%, 15% or 20% of the listed fee based on your following before the show.
- **Band HQ:** select the rehearsal hall, clubhouse, kit shed or gig board on the isometric map. The command panel gives access to the real rehearsal, roster, finance and booking actions. The resource bar shows money, active players, spirit, reputation and fans; expand **Band report** for readiness, the next gig and news.
- **The band:** search and sort 30 distinct starting players, inspect their strengths, recruit, and cross-train across eight samba instruments.
- **Gigs & calendar:** book future events, release future bookings, avoid same-day clashes, and review past performances.
- **Rehearsal room:** choose groove, showmanship, or rest; run one £80 rehearsal each week.
- **Finances:** pay weekly running costs and invest in three levels each of transport, kit, and promotion.
- **Band journal:** follow gig outcomes, expenses, grants, injuries, and rehearsal-room drama.
- **Live gig day:** watch animated drummers, dancing crowds, lights, and confetti. Choose your opening approach, call a mid-show cue, and decide how to finish. Build a two- or three-tune setlist from your unlocked record box. Optional audio plays only when enabled, with applause and optional cheering after the show.

Shows contain 20–60 seconds of music (two or three 10–20 second excerpts), with pauses for conducting choices. Shows support pause and skipping to the result. Playback stays at normal speed for recorded music. Closing an unfinished show stores the performance position in the current browser tab; reopening the gig resumes from that point as long as the band state has not changed. The stage shows one animated performer per attending musician, with surdos at the back. The same deterministic attendance is used for the show and its result. Crowd reactions on the result screen follow the resolved performance.

## The season

Start with **30 musicians, £2,400, reputation 42, and band spirit 76**. Your first booking is the Kelvingrove Community Social.

1. Each turn is one week. During planning, choose a rehearsal focus, develop your band, manage money, and book gigs at your own pace.
2. Select **Finish week & play** on gig weeks or **Finish weekly turn** on free weeks. This locks management decisions for the week.
3. Play each booked gig as an intermediate event between weekly turns. Closing a gig does not advance the week or reopen management.
4. After every due gig is complete, select **Start next week** to pay upkeep once, recover energy, progress training, and open the next planning turn. A week without gigs moves directly to the next turn.
5. Play through **52 weekly turns**. The Glasgow Christmas busk is a fixed community booking in week 52 and closes the year. Twenty successful gigs no longer ends the season. Running out of money, losing all reputation, or falling below 12 available players can still end a season early.

Attendance is uncertain. Reliability, energy, morale, travel, scheduling, and transport upgrades affect who arrives. Every required instrument slot needs a different musician. Cross-trained musicians can cover either role; the engine finds a full assignment when one exists.

Musicianship, fatigue, coverage, kit quality, and conducting decisions affect performance. Bold arrangements and encores can improve the show but consume more energy; tired bands can struggle. Crowd-focused choices reward community growth. Forecast confidence estimates lineup completeness, not a guaranteed gig score.

## Repertoire and audio

The rehearsal room contains ten placeholder arrangements, labelled with samba-school names including Mocidade, Mangueira, and Portela. Three start unlocked; the rest open at weeks 6, 12, 18, 24, 30, 38, and 46. These are fictional game arrangements: their titles and difficulty values do not rate the real schools.

Choose two or three distinct unlocked tunes before each gig. Selection order is playback order. The preview compares difficulty with the attending band’s skill; the final result uses the players who actually attend. Overreaching lowers both the score and morale, even though a tune is unlocked. Results record the setlist, playing ability, difficulty, morale change, and crowd reaction.

No real recordings are bundled yet. Audio slots are in `src/game/repertoire.ts`; set `audioSrc` when adding your excerpts. Until then, the game uses a clearly labelled synthetic groove. Clapping has a short synthetic fallback; cheering clips are optional. See [`public/audio/README.md`](public/audio/README.md) for filenames and configuration. Muting, pausing, changing tunes, and closing the dialog stop the relevant audio.

## Saves

The game auto-saves under `sambaSocial_v2` in browser local storage. Open the settings sliders to download or restore a JSON backup. Storage failure shows a backup warning. Save imports validate nested data before accepting it. The weekly phase is saved too. Compatible active v2 saves within the year migrate to the 52-week rules and gain the fixed busk booking; already finished saves remain finished. New saves validate season and repertoire data.

The original `sambaBandManager_v1` save is left untouched. Version 1 saves are not imported into the new ruleset; use the preserved original to continue an old season. Local saves belong to a browser and origin, so export before changing devices, ports, or deployments.

## Development

```sh
npm test              # deterministic simulation and save-integrity tests
npm run test:e2e      # Playwright desktop and mobile flows
npm run standalone    # build a single offline HTML file
node scripts/check-standalone.mjs # play one week offline in Chromium
npm run build        # TypeScript check + production bundle
npm run preview      # serve the production build locally
npm run format:check # source formatting check
```

Playwright uses its installed Chromium, with a local Google Chrome fallback on macOS. If neither is available, run `npx playwright install chromium` first. E2E tests start their own Vite server on port 5174. Set `PW_VIDEO=1` to keep videos on failures if Playwright’s FFmpeg is installed. For slow headless Chrome on this Mac, use `PW_SOFTWARE=1 npm run test:e2e -- --workers=2 --trace off --timeout=90000` or `PW_SOFTWARE=1 node scripts/check-standalone.mjs`.

```text
src/
  App.tsx                  App shell, clubhouse, rehearsal, journal, save management
  components/
    Week.tsx               Gig poster, band chat, rehearsal, diary and following
    HomeActions.tsx        Isometric HQ and selected-building commands
    band-hq.css            Responsive HQ map and command panel
    live-gig.css           Live performance HUD and conducting controls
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
    stories.ts             Band conversations and effects
    requests.ts            Song requests and following bonuses
    engine.ts              Pure deterministic simulation; no browser APIs
    repertoire.ts          Tune slots, unlocks, duration and difficulty
    engine.test.ts         Economy, matching, progression, persistence invariants
```

Musicians and crowd animations use SVG/CSS; synthetic percussion uses Web Audio. The HQ and park scenery are bundled WebP assets generated for this interface; their prompts and provenance are in [`docs/art-assets.md`](docs/art-assets.md). All labels, buttons, values and decisions remain real HTML controls rather than text baked into artwork. Fonts are bundled with the app, so the production build makes no external font or asset requests. The UI respects reduced-motion preferences; sound is off initially.

## Deploy

This is a static Vite application. On Vercel, Netlify, or another static host:

- Install: `npm ci`
- Build: `npm run build`
- Output directory: `dist`

No server-side environment variables are needed. Opening the source `index.html` directly is no longer supported; use the dev server or the built site.

See [`docs/REVIEW.md`](docs/REVIEW.md) for the review findings, changes, and remaining limits.

## Earlier RTS interface

The original map remains below the weekly decisions. Selecting a building is free and does not advance time. Rehearsal still costs £80 once per week; the weekly-turn button retains the existing planning → gig events → next week flow. The game uses the same v2 saves. Keyboard controls, reduced motion and 320–430px layouts are supported.

See [`docs/rts-interface-2026-09-27.md`](docs/rts-interface-2026-09-27.md) for the implementation and verification record.

## Phone and production checks

The [public game](https://samba-band-manager.vercel.app/) uses the same URL for phones and desktops. On a phone, tap **Finish week & play**, choose a tune and tap a full-width conducting row. On shorter screens scroll down to the yellow stage button. Use **Settings → Play the classic version** for a v1 season in the same browser and profile. The [classic edition](https://samba-band-manager.vercel.app/classic/) reads the original save key. The new game saves independently.

Vercel builds the Vite app into `dist`. The build also includes `docs/original.html` as `classic/index.html`. To check the deployed game with touch emulation in a fresh browser profile, run `PW_SOFTWARE=1 node scripts/check-mobile.mjs https://samba-band-manager.vercel.app/`. The check plays a gig, advances a week, reloads, opens the original edition and returns. It writes screenshots under `test-results/`.
