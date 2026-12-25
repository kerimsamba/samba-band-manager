/** Works out where an 8-bar recording really starts and ends, and how fast it is. */
export interface Fit {
  start: number;
  duration: number;
  beats: number;
  bpm: number;
}
/** MP3 encoders pad the ends. More extra than this is music, not padding. */
const PADDING = 0.09;

/**
 * @param length seconds of decoded audio
 * @param lead   seconds of silence before the first sound
 * @param bpm    tempo from the filename, if it had one
 */
export function fitLoop(length: number, lead: number, bpm?: number): Fit {
  // Eight bars of 2/4 or 4/4, whichever gives a tempo a person could march to.
  const beats = bpm
    ? [16, 32, 64].sort((a, b) => Math.abs((a * 60) / bpm - length) - Math.abs((b * 60) / bpm - length))[0]
    : (32 * 60) / length > 170
      ? 16
      : 32;
  const natural = (beats * 60) / length;
  // Sessions are nearly always at a whole-number tempo, so use that to spot padding.
  for (const guess of bpm ? [bpm] : [Math.round(natural), Math.ceil(natural)]) {
    const exact = (beats * 60) / guess;
    const spare = length - exact;
    if (spare >= -0.004 && spare <= PADDING) {
      const start = Math.max(0, Math.min(lead, spare));
      return { start, duration: Math.min(exact, length - start), beats, bpm: guess };
    }
  }
  return { start: 0, duration: length, beats, bpm: natural };
}
export const bpmFromName = (name: string): number | undefined => {
  const found = /(\d{2,3}(?:\.\d+)?)\s*bpm/i.exec(name);
  return found ? Number(found[1]) : undefined;
};
/** `3-street-groove-112bpm.mp3` is level 3. */
export const levelFromName = (name: string): number | null => {
  // Without its ending, or every "mp3" would count as level 3.
  const base = name
    .split("/")
    .pop()!
    .replace(/\.\w+$/, "");
  const found = /^\D*?(\d)(?!\d)/.exec(base);
  const level = found ? Number(found[1]) : 0;
  return level >= 1 && level <= 6 ? level : null;
};
/** A phrase is one loop, or a few short ones, so gigs last about as long whatever the tempo. */
export const loopsPerPhrase = (duration: number) => Math.max(1, Math.round(15 / duration));
