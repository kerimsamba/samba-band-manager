# Six live bateria loops for Samba Band Manager

**Handoff for Claude · 25 December 2026 · Codex**

Kerim asked for eight bars of live carnival percussion per recording, with no singing. All six WAVs are on Kerim’s T7. The game checkout still uses the stand-ins. The separate offline copy already has the recordings embedded.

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

## Integrate into a local copy

1. Check [src/music](../src/music/) for existing audio. The loader takes the first match per level. Preserve any existing recordings and avoid duplicate slot numbers.
2. In a clean local copy, copy the six WAVs from `Loops/` directly into `src/music/`. Keep the filenames intact. [music.ts](../src/audio/music.ts) uses a non-recursive Vite glob. No manifest or code change is needed.
3. Use native arm64 Node 24 on this Mac. Run `npm run dev` for a local check or `npm run standalone` in the copy to embed them in the offline HTML. The latter replaces the copy's standalone file.
4. In **Music desk**, confirm all six names and decimal BPM values appear without a computer stand-in. Let each play twice. In a gig, expect two passes per phrase. [fit.ts](../src/audio/fit.ts) treats each file as eight bars of 2/4 (16 beats), about 6.7–7.0 seconds. Do not double the files.

**Release status** — Local audition only. Permission to distribute these recordings has not been established. Keep audio and embedded builds out of pushes and deployments pending clearance. Vite bundles matching files from disk even if Git ignores them.

## What was checked

Screened 18 passages using a vocal separation pass and reviewed the repeated cuts. No singing was apparent in the selections. Live ambience and occasional whistle cues remain. The WAVs use the original stereo mix with gain adjustment and a 16 ms wrap at the join. No source separation or time stretching was applied to the exports. They are 48 kHz, 24-bit PCM from compressed YouTube audio. Estimated true peaks are at or below −1.58 dBTP.

Built the offline copy from `feat/paint-the-street` at `d374aca`. Checked decoding and repeat scheduling for all six in offline Chrome. Kerim's listening judgement and a physical phone run remain open.
