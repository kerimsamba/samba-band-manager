# Six live bateria loops for Samba Band Manager

**Handoff for Claude · 25 December 2026 · Codex**

Kerim asked for eight bars of live carnival percussion per recording, with no singing. All six WAVs are on Kerim’s T7. They play in the game on that Mac. The live site uses the stand-ins.

## Open the local audition

Folder on the Mac — `/Volumes/T7/Music Reports/2026-12-25/Samba Band Manager/`

- Open `Samba Band Manager - Baterias.html` and choose **Music desk** to play each level or try a gig.
- `Loops/` contains the six game files. `Six baterias.wav` plays them once each in level order with short gaps. Keep that preview out of the loader.
- `Music desk.png` shows the loaded slots. A cloud session without T7 access will need the six WAVs supplied separately.

## Map the recordings

The links open the 2025 Samba é Paixão warm-ups near the cuts. Times are approximate source positions. The first recording is from Kerim’s reference. The order is a suggested progression in texture and loudness. Even the early levels feature live ensembles.

| Game level          | WAV in Loops                 | Source and cut                                                     | LUFS-I |
| ------------------- | ---------------------------- | ------------------------------------------------------------------ | -----: |
| 1 · Tuesday shuffle | `1-Mangueira-136.61bpm.wav`  | [Mangueira](https://youtu.be/VikKxRiAMrM?t=388) 6:28.411–6:35.438  |  −19.0 |
| 2 · Backbeat        | `2-Portela-136.27bpm.wav`    | [Portela](https://youtu.be/vr09VjtCDrU?t=652) 10:52.194–10:59.239  |  −18.2 |
| 3 · Street groove   | `3-Mocidade-138.21bpm.wav`   | [Mocidade](https://youtu.be/kidKWDC2mFI?t=248) 4:08.339–4:15.285   |  −17.4 |
| 4 · Batucada        | `4-Viradouro-141.08bpm.wav`  | [Viradouro](https://youtu.be/swljXtr5IbI?t=407) 6:47.837–6:54.641  |  −16.6 |
| 5 · Full swing      | `5-Beija-Flor-140.64bpm.wav` | [Beija-Flor](https://youtu.be/3X0GnCJhvz8?t=385) 6:25.773–6:32.599 |  −15.8 |
| 6 · Carnival        | `6-Salgueiro-143.45bpm.wav`  | [Salgueiro](https://youtu.be/X2xJpQmVivg?t=375) 6:15.755–6:22.447  |  −15.0 |

## Where they are now

Integrated on 25 December 2026 by Claude. The six WAVs are in `src/music/local/` on Kerim's Mac, byte for byte the same as those in `Loops/`. The dev server and `npm run standalone` pick them up there.

**Release status** — local only. Permission to distribute these recordings has not been established, the repository is public, and pushing `main` updates the live site. So git ignores the folder, and `vite.config.ts` stops a Vercel build made on a computer that has them. The live site plays the computer-made stand-ins.

To publish a recording once it is cleared, move it from `src/music/local/` to `src/music/`, commit and push.

## What was checked

Screened 18 passages using a vocal separation pass and reviewed the repeated cuts. No singing was apparent in the selections. Live ambience and occasional whistle cues remain. The WAVs use the original stereo mix with gain adjustment and a 16 ms wrap at the join. No source separation or time stretching was applied to the exports. They are 48 kHz, 24-bit PCM from compressed YouTube audio. Estimated true peaks are at or below −1.58 dBTP.

Built the offline copy from `feat/paint-the-street` at `d374aca`. Checked decoding and repeat scheduling for all six in offline Chrome. Kerim's listening judgement and a physical phone run remain open.

After integration, two gigs were played in Chrome with the real files (levels 1 and 6). Each loop plays twice per phrase, about 13 to 14 seconds. Repeats line up to the sample, the break falls silent (below −44 dBFS) and the next phrase starts exactly on time. This was measured, not heard.
