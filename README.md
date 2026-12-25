# Samba Band Manager

Lead a samba band through grey Glasgow and colour it in. A browser game: six gigs, about fifteen minutes.

**Play the live version:** https://samba-band-manager.vercel.app/

## How it plays

The street starts grey and wet. As the band marches, colour climbs the buildings behind them: the better they play, the higher it goes.

- **On the street** the music is the clock. Every eight bars you pick the next call, and it lands on the downbeat. _Hold it_ builds groove, _Push_ is loud but costs puff, _Break_ stops everyone dead until you bring them back in on the one, and _Feature_ lets one section shine while the rest recover. Each stretch of road suits a different call, and repeating yourself pays less.
- **Players lose the beat.** Tap them, or press Space, to bring them back.
- **Between gigs** you rearrange the formation, hire people, pay for lessons, buy kit, deal with whoever is at the door and choose where to play next.
- **As the band improves, the arrangement does too.** There are six, and a steady season unlocks about one per gig.

Keys: `1` to `4` for calls, `Space` for the whistle or a lost player, `P` to pause. The season is saved in the browser between gigs.

## Adding the music

The game has a slot for each of six 8-bar recordings and plays computer-made stand-ins until they arrive. Drop files into `src/music`, named by level, or into `src/music/local` if they aren't yours to publish. [src/music/README.md](src/music/README.md) has the details.

## Working on it

```bash
npm install
npm run dev
```

| Command              | What it does                                                            |
| -------------------- | ----------------------------------------------------------------------- |
| `npm test`           | Rules, saves, loop fitting, beat timing, camera rules and model files   |
| `npm run test:e2e`   | Plays whole seasons in Chrome, at desktop and phone size                |
| `npm run balance`    | Simulates seasons for six kinds of player and prints how they get on    |
| `npm run loops`      | Writes the stand-in loops as WAV files, to `test-results/loops`         |
| `npm run standalone` | Packs everything into `Samba Band Manager.html`, which opens on its own |
| `npm run art`        | Rebuilds the 3D models from `art` (needs Blender 5)                     |

Add `?speed=8` to the dev server's address to run gigs silently at eight times normal speed. `?quality=high` or `?quality=low` picks the computer or phone version of the graphics, whichever device you're on.

### Where things are

- `src/game`: the rules. No clock, no sound, no graphics; the same seed and choices always give the same season.
- `src/audio`: the audio clock, loop loading and the stand-in synthesiser.
- `src/session.ts`: runs a gig, keeping rules, music and calls on the same downbeat.
- `src/world`: the 3D street, band, crowd and hall, drawn with three.js. `paint.ts` is how the colour spreads, `director.ts` decides when the camera cuts and to what, `framing.ts` keeps the whole band in shot, and `film.ts` adds focus, glow and grain on computers.
- `art`: Python that models the band, crowd and city in Blender. `npm run art` turns it into `src/models`; add names to rebuild only some, such as `npm run art -- cast:a city:b`. Everything comes in two weights, the lighter one for phones and distance.
- `src/ui`: everything flat on top of it.
- `src/photos`: pictures for the gig cards, made with an image generator. They show no real people or events.

The first version of the game is still at `/classic/`, so its saves can be opened. The second, _Samba Social_, is the git tag `v2-samba-social`.
