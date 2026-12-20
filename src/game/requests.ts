import type { Gig, GigType } from "./engine";
import { getUnlockedTunes } from "./repertoire";

export interface ShowPlan {
  approach: "steady" | "bold" | "party";
  cue: "tighten" | "solo" | "crowd";
  finale: "classic" | "encore";
  setlist: string[];
}

const requests = {
  Community: {
    step: "cue",
    pick: "crowd",
    call: "Get them involved",
    line: "Give us a part to sing back!",
  },
  Parade: {
    step: "approach",
    pick: "party",
    call: "Bring the party",
    line: "Get the street dancing from the first bar!",
  },
  Festival: {
    step: "finale",
    pick: "encore",
    call: "One more tune!",
    line: "Don’t stop when the lights go down!",
  },
  Corporate: {
    step: "cue",
    pick: "solo",
    call: "Give them a solo",
    line: "Let your best player take the spotlight!",
  },
} as const satisfies Record<
  GigType,
  { step: keyof ShowPlan; pick: string; call: string; line: string }
>;

// A request stays the same from the first offer through a save and a resumed show.
export function crowdRequest(gig: Gig) {
  const tunes = getUnlockedTunes(gig.week);
  // Debut a new arrangement when it unlocks. Otherwise rotate between
  // recent tunes, with a stable choice for each invitation.
  const latest = tunes[tunes.length - 1];
  const recent = tunes.slice(-3);
  const tune =
    latest.unlockWeek === gig.week
      ? latest
      : recent[(gig.fee + gig.week) % recent.length];
  const request = requests[gig.type];
  return { ...request, tune, bonus: gig.type === "Festival" ? 32 : 20 };
}

export function requestMet(gig: Gig, plan: ShowPlan) {
  const { tune, step, pick } = crowdRequest(gig);
  return plan.setlist.includes(tune.id) && plan[step] === pick;
}

// A larger following gives the band leverage at paid shows. Flat fees stay
// visible on the calendar. Only successful gigs earn the extra door money.
export const fanTiers = [
  { name: "Local regulars", fans: 0, share: 0 },
  { name: "West End favourites", fans: 200, share: 5 },
  { name: "City draw", fans: 400, share: 10 },
  { name: "Festival favourites", fans: 800, share: 15 },
  { name: "Headliners", fans: 1400, share: 20 },
];

export function following(fans: number) {
  const next = fanTiers.find((tier) => tier.fans > fans);
  const current =
    fanTiers[next ? fanTiers.indexOf(next) - 1 : fanTiers.length - 1];
  return { current, next };
}
