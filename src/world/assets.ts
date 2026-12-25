/** Everything made in Blender, in the weight this machine can carry. */
import { loadSurfaces, type Surfaces } from "./kit";
import { loadPacks, type Pack, type Skeleton } from "./models";

const params = new URLSearchParams(location.search);
/** Phones and small GPUs get lighter models and skip the costly effects. ?quality=high or low overrides it. */
export const rich = params.get("quality") ? params.get("quality") === "high" : !matchMedia("(pointer: coarse)").matches;

export interface Assets {
  /** The band's bodies, clothes and drums. */
  cast: Pack;
  skeleton: Skeleton;
  /** Everybody else, each in one piece. */
  crowd: Pack;
  crowdFar?: Pack;
  /** Tenement parts and street things. */
  city: Pack;
  cityFar?: Pack;
  surfaces: Surfaces;
}
export async function loadAssets(): Promise<Assets> {
  const weight = rich ? "cast" : "lean";
  const light = rich ? "" : "-lean";
  const [cast, crowd, city, surfaces, crowdFar, cityFar] = await Promise.all([
    loadPacks(["a", "b", "c", "d", "e"].map((job) => `${weight}-${job}`)),
    loadPacks([`crowd${light}`]),
    loadPacks(["a", "b", "c"].map((job) => `city-${job}${light}`)),
    loadSurfaces(),
    rich ? loadPacks(["crowd-lean"]) : null,
    rich ? loadPacks(["a", "b", "c"].map((job) => `city-${job}-lean`)) : null,
  ]);
  if (!cast.skeleton) throw new Error("The cast has no skeleton");
  for (const name of ["ann", "bob", "eve", "fin"]) crowd.parts.get(name)!.userData.coat = true;
  return {
    cast: cast.parts,
    skeleton: cast.skeleton,
    crowd: crowd.parts,
    city: city.parts,
    surfaces,
    crowdFar: crowdFar?.parts,
    cityFar: cityFar?.parts,
  };
}
