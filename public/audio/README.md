# Gig audio

No real music or audience recordings are bundled. Until you supply excerpts,
the gig uses the same generated percussion preview for every tune. This is a
synthetic placeholder, not a recording or musical imitation of the named school.
Sound starts off and is enabled by the player's sound button.

## Add real tune excerpts

1. Put audio you own or have permission to use in `public/audio/repertoire/`.
   Use short MP3, WAV, or OGG files supported by your target browsers. MP3 is a
   practical default. Keep each file below 12 MiB.
2. In `src/game/repertoire.ts`, set each supplied tune's `audioSrc` to its public
   URL, for example `/audio/repertoire/mocidade.mp3`. `placeholderPath` documents
   a suggested future path; setting it alone does not enable audio.
3. Set `durationSeconds` to the excerpt length, normally 10–20 seconds. A setlist
   has two or three tunes, for a 20–60 second gig. Edit the excerpt itself to
   choose the musical passage; playback starts at the beginning of that file.

The catalogue currently constructs tune objects with a `.map()`. To enable one
supplied excerpt, replace `audioSrc: null` in that map with, for example:

```ts
audioSrc: id === "mocidade" ? "/audio/repertoire/mocidade.mp3" : null,
```

Suggested filenames match the catalogue IDs:

| School                   | Filename                       |
| ------------------------ | ------------------------------ |
| Mocidade                 | `mocidade.mp3`                 |
| Mangueira                | `mangueira.mp3`                |
| Portela                  | `portela.mp3`                  |
| Salgueiro                | `salgueiro.mp3`                |
| Beija-Flor               | `beija-flor.mp3`               |
| Unidos da Tijuca         | `unidos-da-tijuca.mp3`         |
| Imperatriz Leopoldinense | `imperatriz-leopoldinense.mp3` |
| Vila Isabel              | `vila-isabel.mp3`              |
| Grande Rio               | `grande-rio.mp3`               |
| Unidos de Padre Miguel   | `unidos-de-padre-miguel.mp3`   |

The visual gig clock controls playback. Excerpts pause during conducting
decisions, resume at the current tune offset, stop at tune transitions and gig
completion, and stop when the dialog is closed or sound is muted. Audio plays at
its original speed. A missing, undecodable, or prematurely ended file falls back
to generated percussion for that tune and reports an audio error to the UI.
Loading is limited to seven seconds. A URL on another host must allow browser
cross-origin requests.

## Audience response

Add optional files under `public/audio/audience/`, then edit `AUDIENCE_AUDIO` in
`src/components/useGigAudio.ts`:

```ts
export const AUDIENCE_AUDIO: {
  clapping: string | null;
  cheering: string | null;
} = {
  clapping: "/audio/audience/clapping.mp3",
  cheering: "/audio/audience/cheering.mp3",
};
```

Use a short recording of about 2–3 seconds. Playback is capped at three seconds
per recording and uses a low playback level. Without a clapping file (or if it
fails), the response uses about two seconds of quiet generated clap-like noise.
Cheering requires both a real configured file and the player's cheering option;
there is no generated crowd-voice substitute. A quiet crowd response is silent.

Audience feedback occurs once when the result reaction changes. Toggling sound
on after a muted result does not replay it. Closing the dialog or muting sound
stops an active response and cancels pending loads.

## Hook integration

Call the hook's `unlockAudio()` directly in the click handler for enabling sound
or taking/resuming the stage with sound enabled, before awaiting other work.
Pass the tune-local `offsetSeconds` from the same clock used for the animation,
set `playing` false while conducting decisions pause the clock, and set
`reaction` to null before a fresh performance. Unmount the hook when closing the
gig dialog. The returned `status` distinguishes `placeholder`, real `playing`,
`loading`, `error`, and `off`; an error can still have audible placeholder drums.
