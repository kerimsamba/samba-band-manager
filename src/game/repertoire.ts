import type { Member } from "./engine";

export interface Tune {
  id: string;
  band: string;
  title: string;
  difficulty: number;
  unlockWeek: number;
  durationSeconds: number;
  audioSrc: string | null;
  placeholderPath: string;
  color: string;
}

// Fictional practice arrangements inspired by samba-school names. These are
// game difficulty values, not ratings of the schools or licensed recordings.
export const TUNES: readonly Tune[] = (
  [
    ["mocidade", "Mocidade", "Green spark", 35, 1, 12, "#55bc78"],
    ["mangueira", "Mangueira", "Pink horizon", 45, 1, 14, "#e486ab"],
    ["portela", "Portela", "Blue flight", 55, 1, 16, "#76b8ee"],
    ["salgueiro", "Salgueiro", "Red signal", 60, 6, 14, "#ed706b"],
    ["beija-flor", "Beija-Flor", "Silver wings", 65, 12, 16, "#b0c7ef"],
    [
      "unidos-da-tijuca",
      "Unidos da Tijuca",
      "Golden turn",
      70,
      18,
      18,
      "#e4c260",
    ],
    [
      "imperatriz-leopoldinense",
      "Imperatriz Leopoldinense",
      "Crown of rhythm",
      75,
      24,
      16,
      "#79bd94",
    ],
    ["vila-isabel", "Vila Isabel", "Moonlit avenue", 80, 30, 18, "#b2a8ec"],
    ["grande-rio", "Grande Rio", "River rush", 85, 38, 20, "#e5a067"],
    [
      "unidos-de-padre-miguel",
      "Unidos de Padre Miguel",
      "Last light",
      90,
      46,
      20,
      "#d98192",
    ],
  ] as const
).map(([id, band, title, difficulty, unlockWeek, durationSeconds, color]) => ({
  id,
  band,
  title,
  difficulty,
  unlockWeek,
  durationSeconds,
  audioSrc: null,
  placeholderPath: `/audio/repertoire/${id}.mp3`,
  color,
}));

export const MIN_SETLIST = 2;
export const MAX_SETLIST = 3;

export function getUnlockedTunes(week: number): Tune[] {
  return TUNES.filter((tune) => tune.unlockWeek <= week);
}

export function getDefaultSetlist(week: number): string[] {
  return getUnlockedTunes(week)
    .slice(0, MIN_SETLIST)
    .map((tune) => tune.id);
}

export function validateSetlist(
  ids: unknown,
  week: number,
): asserts ids is string[] {
  if (
    !Array.isArray(ids) ||
    ids.length < MIN_SETLIST ||
    ids.length > MAX_SETLIST
  )
    throw new Error("Choose two or three tunes for the setlist.");
  if (
    ids.some((id) => typeof id !== "string") ||
    new Set(ids).size !== ids.length
  )
    throw new Error("Each setlist tune must be different.");
  for (const id of ids) {
    const tune = TUNES.find((entry) => entry.id === id);
    if (!tune) throw new Error("Choose a known repertoire tune.");
    if (tune.unlockWeek > week)
      throw new Error(`${tune.band} unlocks in week ${tune.unlockWeek}.`);
  }
}

export function getSetlistDuration(ids: string[]): number {
  return ids.reduce(
    (sum, id) =>
      sum + (TUNES.find((tune) => tune.id === id)?.durationSeconds ?? 0),
    0,
  );
}

export function getBandAbility(members: Member[]): number {
  const active = members.filter((member) => member.status === "active");
  return active.length
    ? Math.round(
        active.reduce((sum, member) => sum + member.skill, 0) / active.length,
      )
    : 0;
}

export function assessSetlist(
  ids: string[],
  ability: number,
): {
  difficulty: number;
  skillGap: number;
  scorePenalty: number;
  moralePenalty: number;
  label: string;
} {
  validateSetlist(ids, 52);
  const difficulty = Math.round(
    ids.reduce(
      (sum, id) => sum + TUNES.find((tune) => tune.id === id)!.difficulty,
      0,
    ) / ids.length,
  );
  // Easy tunes cannot cancel the strain of an arrangement beyond the band.
  const skillGap = Math.round(
    ids.reduce(
      (sum, id) =>
        sum +
        Math.max(0, TUNES.find((tune) => tune.id === id)!.difficulty - ability),
      0,
    ) / ids.length,
  );
  return {
    difficulty,
    skillGap,
    scorePenalty: Math.round(skillGap * 0.75),
    moralePenalty: Math.ceil(skillGap * 0.6),
    label:
      skillGap === 0
        ? "Within reach"
        : skillGap <= 10
          ? "A stretch"
          : "Overreaching",
  };
}
