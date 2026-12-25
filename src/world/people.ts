/** Who everybody is: forty people who always look like themselves. */
import { Color } from "three";
import { NAMES } from "../game/data";

export type Build = "slim" | "broad" | "curvy";
export type Face = "a" | "b" | "c" | "d";
export type Hair = "crop" | "quiff" | "bob" | "bun" | "afro" | "curls" | "long" | "locs";
export interface Person {
  build: Build;
  face: Face;
  hair: Hair;
  beard: boolean;
  skin: Color;
  hairColor: Color;
  tall: number;
}

// Light to dark, and pinker to more golden.
export const SKIN = ["#efc0a2", "#dfa27e", "#c98d63", "#a86d45", "#7f4d30", "#593321", "#3f241a"].map((c) => new Color(c));
const HAIR = { k: "#0f0c0b", b: "#2b1810", c: "#4c2c18", g: "#8d3a14", y: "#b98a4a", s: "#a4a3a0" };
export const HAIR_COLORS = Object.values(HAIR).map((c) => new Color(c));
/** Build, face, hair, hair colour, skin, height in hundredths, beard. */
const CAST: Record<string, [Build, Face, Hair, keyof typeof HAIR, number, number, true?]> = {
  Morag: ["curvy", "a", "bob", "s", 0, 97],
  Davie: ["broad", "b", "crop", "g", 0, 101, true],
  Priya: ["slim", "a", "long", "k", 3, 95],
  Kwame: ["slim", "d", "crop", "k", 6, 105],
  Isla: ["slim", "c", "bun", "y", 0, 98],
  "Big Tam": ["broad", "b", "crop", "s", 1, 108, true],
  Agnieszka: ["slim", "a", "bob", "y", 0, 101],
  Femi: ["broad", "d", "locs", "k", 5, 103],
  Rosa: ["curvy", "c", "curls", "b", 2, 95],
  Hamish: ["slim", "b", "quiff", "g", 0, 104],
  Nadia: ["curvy", "a", "long", "k", 2, 97],
  Jun: ["slim", "d", "quiff", "k", 1, 100],
  Moira: ["curvy", "c", "curls", "s", 0, 94],
  Shug: ["broad", "d", "crop", "s", 1, 99],
  Farah: ["slim", "c", "long", "k", 3, 98],
  Callum: ["slim", "b", "curls", "c", 0, 103],
  Bea: ["curvy", "c", "afro", "k", 5, 98],
  Olu: ["broad", "b", "crop", "k", 6, 104, true],
  Senga: ["curvy", "c", "bob", "g", 0, 95],
  Dougie: ["broad", "d", "quiff", "c", 0, 101],
  Yusuf: ["slim", "b", "crop", "k", 3, 102, true],
  Effie: ["slim", "a", "bun", "s", 0, 93],
  Marisol: ["curvy", "c", "long", "b", 2, 96],
  Rab: ["broad", "b", "crop", "c", 1, 98, true],
  Leila: ["slim", "a", "curls", "k", 3, 97],
  Struan: ["slim", "d", "locs", "y", 0, 105, true],
  Chidi: ["slim", "d", "crop", "k", 5, 102],
  Una: ["slim", "c", "bob", "k", 0, 96],
  Matteo: ["slim", "b", "quiff", "k", 2, 101, true],
  Catriona: ["curvy", "a", "long", "g", 0, 99],
  Sanjay: ["broad", "d", "quiff", "k", 3, 99],
  "Wee Jo": ["slim", "c", "crop", "y", 0, 90],
  Thandi: ["curvy", "a", "bun", "k", 5, 97],
  Fergus: ["broad", "b", "curls", "g", 0, 103, true],
  Ines: ["slim", "a", "bob", "b", 2, 96],
  Archie: ["slim", "d", "crop", "c", 0, 100],
  Mei: ["slim", "c", "long", "k", 1, 94],
  Gregor: ["broad", "d", "crop", "y", 0, 105],
  Zainab: ["curvy", "c", "locs", "k", 6, 98],
  Lorna: ["curvy", "a", "curls", "c", 1, 98],
};
const known = new Map<string, Person>();
export function personOf(name: string, look: number): Person {
  const key = name in CAST ? name : NAMES[Math.abs(look) % NAMES.length];
  let who = known.get(key);
  if (!who) {
    const [build, face, hair, color, skin, tall, beard] = CAST[key];
    who = { build, face, hair, beard: !!beard, skin: SKIN[skin], hairColor: new Color(HAIR[color]), tall: tall / 100 };
    known.set(key, who);
  }
  return who;
}
export const MESTRE: Person = {
  build: "slim",
  face: "d",
  hair: "crop",
  beard: true,
  skin: SKIN[4],
  hairColor: new Color(HAIR.s),
  tall: 1.03,
};
/** Big hair has to be tucked in to get a hat on. */
export const UNDER_HAT: Partial<Record<Hair, Hair>> = { afro: "curls", bun: "long", quiff: "crop" };
