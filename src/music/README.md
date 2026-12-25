# Adding the recordings

There are two places for the 8-bar loops:

- **`src/music`** is for recordings you may publish. This repository is public and `main` goes straight to the live site.
- **`src/music/local`** is for everything else. Git ignores it, so those files stay off GitHub and the live site. `npm run standalone` does put them inside `Samba Band Manager.html`, so don't share that file. A local file wins over a shared one at the same level.

The game finds them the next time it is built or, while the dev server is running, straight away. Six live bateria loops are in use locally; [the notes](../../docs/bateria-loops.md) say where they came from.

| Level | In the game     | What the arrangement should feel like |
| ----- | --------------- | ------------------------------------- |
| 1     | Tuesday shuffle | Two surdos and a prayer               |
| 2     | Backbeat        | The caixas have found each other      |
| 3     | Street groove   | Tamborims cutting through             |
| 4     | Batucada        | Repiniques calling the shots          |
| 5     | Full swing      | Agogôs singing, chocalhos flying      |
| 6     | Carnival        | All of it, all at once                |

**Naming.** Start the file name with its level: `3-street-groove.mp3`. If you know the tempo, add it: `3-street-groove-112bpm.mp3`. MP3, WAV, M4A, AAC, OGG and FLAC all work.

**Length.** Exactly eight bars, with the first hit right at the start. The silence that MP3 encoders add at each end is trimmed for you. Without a tempo in the name, the game works it out from the length.

**Tempo.** Each level can have its own. Changes always land on a downbeat. A loop between about 85 and 130 bpm is played once per phrase; a much shorter one is repeated so that gigs still last about as long.

**Tails.** Let the last hit's ring-out wrap round to the start of the loop, or cut it on the bar line. The game doesn't overlap loops.

**Loudness.** Keep the six at a similar level. The stand-ins sit between -19 LUFS (level 1) and -15 LUFS (level 6).

Any level without a recording uses a computer-made stand-in, so you can add them one at a time. To try a file without adding it, open **Music desk** on the title screen and drop it on a level.
