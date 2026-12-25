import { KIT, MAX_LEVEL, SECTIONS, type KitId, type Section, type TraitId } from "./data";

export const COLS = 4;
export const MAX_ROWS = 4;
export const MAX_SKILL = 5;

export interface Player {
  id: number;
  name: string;
  section: Section;
  skill: number;
  trait: TraitId | null;
  /** Picks hair, skin and clothes. */
  look: number;
}
export interface Band {
  players: Player[];
  /** Player ids by position, front row first, four to a row. */
  slots: (number | null)[];
  kit: KitId[];
}
export interface Part {
  label: string;
  value: number;
}

export const rowOf = (slot: number) => Math.floor(slot / COLS);
export const colOf = (slot: number) => slot % COLS;
export const slotOf = (b: Band, id: number) => b.slots.indexOf(id);
export const playerAt = (b: Band, slot: number) => b.players.find((p) => p.id === b.slots[slot]);

/** Players directly beside, in front of or behind a position. */
export function neighbours(b: Band, slot: number): Player[] {
  const r = rowOf(slot);
  const c = colOf(slot);
  return (
    [
      [r - 1, c],
      [r + 1, c],
      [r, c - 1],
      [r, c + 1],
    ] as const
  )
    .filter(([y, x]) => x >= 0 && x < COLS && y >= 0 && y < MAX_ROWS)
    .map(([y, x]) => playerAt(b, y * COLS + x))
    .filter((p): p is Player => !!p);
}

/** Every reason a player is worth what they are, so the interface can explain the number. */
export function powerParts(b: Band, player: Player): Part[] {
  const slot = slotOf(b, player.id);
  const parts: Part[] = [{ label: `Skill ${player.skill}`, value: player.skill + 2 }];
  if (slot < 0) return parts;
  const add = (label: string, value: number) => value && parts.push({ label, value });
  const near = neighbours(b, slot);
  const front = rowOf(slot) === 0;
  const inRow = b.players.filter(
    (p) => p.id !== player.id && p.section === player.section && slotOf(b, p.id) >= 0 && rowOf(slotOf(b, p.id)) === rowOf(slot),
  ).length;

  if (player.section === "caixa") add("Caixa line", near.filter((p) => p.section === "caixa").length);
  if (player.section === "repinique" && front) add("Calling from the front", 3);
  if (player.section === "tamborim") add("Tamborim row", inRow);
  if (player.section === "agogo" && inRow === 0) add("Only agogô in the row", 3);
  if (player.section === "surdo" && b.kit.includes("mallets")) add(KIT.mallets.name, 2);
  add("Chocalho shimmer", near.filter((p) => p.section === "chocalho").length);
  if (player.trait === "showoff" && front) add("Showing off", 3);
  if (front && b.kit.includes("banners")) add(KIT.banners.name, 2);
  return parts;
}
export const powerOf = (b: Band, p: Player) => powerParts(b, p).reduce((sum, part) => sum + part.value, 0);
export const onStreet = (b: Band) => b.players.filter((p) => slotOf(b, p.id) >= 0);
export const bandPower = (b: Band) => onStreet(b).reduce((sum, p) => sum + powerOf(b, p), 0);
export const sectionPower = (b: Band, s: Section) =>
  onStreet(b)
    .filter((p) => p.section === s)
    .reduce((sum, p) => sum + powerOf(b, p), 0);
export const sectionsIn = (b: Band) => SECTIONS.filter((s) => onStreet(b).some((p) => p.section === s));

/** Chance that a player wanders off the beat during one phrase. */
export function driftChance(b: Band, p: Player): number {
  if (p.trait === "steady") return 0;
  const base = 0.62 - p.skill * 0.1;
  const steadied = neighbours(b, slotOf(b, p.id)).some((n) => n.section === "surdo");
  return Math.max(0.04, steadied ? base / 2 : base);
}

/** Points towards the next arrangement: how good, how many and how varied. */
export const bandPoints = (b: Band) => onStreet(b).reduce((sum, p) => sum + p.skill, 0) + sectionsIn(b).length * 2;
export const LEVEL_AT = [0, 17, 27, 38, 49, 60] as const;
export function bandLevel(b: Band): number {
  const points = bandPoints(b);
  let level = 1;
  while (level < MAX_LEVEL && points >= LEVEL_AT[level]) level++;
  return level;
}
export const strongest = (b: Band) => [...onStreet(b)].sort((x, y) => powerOf(b, y) - powerOf(b, x))[0];
