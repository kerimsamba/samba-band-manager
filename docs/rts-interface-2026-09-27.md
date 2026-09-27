# RTS interface — 27 September 2026

## Scope

Implemented from the user-approved portrait HQ and live-gig concepts. The existing React/Vite game remains the runtime. The design uses a forest-green/brass shell, an isometric Glasgow band headquarters, contextual building commands and large conducting controls.

- Rehearsal hall: choose groove, showmanship or rest and run the real £80 rehearsal.
- Clubhouse: open the roster to recruit, inspect and train players.
- Kit shed: open the budget and existing equipment/transport/promotion upgrades.
- Gig board: open invitations or this week's booked gigs.
- The weekly-turn action follows the existing planning, gig-events and next-week states.
- Band report expands the existing readiness, next-gig preview and journal information.
- Live gigs retain setlist selection, audio, pause/resume, conducting decisions, draft restoration and one-time resolution. The result crowd animation uses the actual resolved reaction.

All labels, actions and resources are DOM controls and current game values. The scenery contains no UI text or performers. The live musicians remain animated SVGs driven by the roster and deterministic gig attendance. See [asset provenance](art-assets.md).

## Preservation

Work began on `feature/roster-stage` at `514f036`, with pre-existing changes to App, GigStage, LiveGig, the attendance engine and browser tests. Those roster/attendance changes were retained. A copy of the initial working diff is at `/private/tmp/samba-pre-rts-20260927.patch` for this session. The implementation preserved the initial work without reset or clean. The subsequent user request authorizes committing the integrated interface and publishing it to `origin/main`.

No simulation rule, save key or save schema was added by this interface change. The existing `sambaSocial_v2` saves remain the source of game state. Selecting a building does not advance time or charge money.

## Verification

- Simulation suite: 27/27 passed.
- Browser suite: 39/39 passed in the final full run, including desktop and 320/390/430px mobile layouts, save import, 52-week ending, direct HQ rehearsal, building navigation, keyboard selection, pause/resume, actual roster retention and real browser audio timing/cleanup.
- Production TypeScript/Vite build, project formatting check and `git diff --check`: passed.
- First browser run surfaced small conducting text, a checkbox touch target below 44px during animation and a completed-season button with an outdated accessible name. All three were fixed and the complete suite rerun.
- Desktop HQ uses a split map/command layout; a browser assertion verifies commands remain alongside the map and the rehearsal action is inside a 1440×1000 viewport. The map help button has a 44px minimum width.
- Dedicated gig inspection: no horizontal overflow at 320px, 390px and 1280px; pause/resume and results exercised in isolated browser contexts.

Physical phone use, listening approval and hosted deployment have not been claimed. Generated concept images were visual references; this implementation combines static scenery with real UI and SVG animation rather than reproducing every painted detail as interactive geometry.

## Delivery

The interface, preserved roster/attendance work and bundled scenery are included together in the RTS interface commit. Publication target: `origin/main`, created from the existing feature history because no remote main branch existed. The exact delivered commit is recorded in the shared Music WIP and Notion handoff after remote verification.

The local Vite preview uses `http://127.0.0.1:5174`. No public hosting or device deployment was performed.
