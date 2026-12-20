import type { GameState } from "./engine";

export type Reply = "a" | "b";
type Effects = Partial<
  Record<"bank" | "morale" | "energy" | "reputation" | "fans" | "skill", number>
>;
interface Answer {
  label: string;
  effect: Effects;
  reply: string;
}
interface Story {
  text: string;
  a: Answer;
  b: Answer;
}

// One conversation per four-week chapter. The decision is optional and expires
// at the end of its week.
const stories: Story[] = [
  {
    text: "West End Radio want us live at seven tomorrow morning. That’s seven in the morning. Before Kelvingrove. Are we in?",
    a: {
      label: "Take the slot",
      effect: { energy: -12, fans: 25 },
      reply:
        "Half the band came in pyjamas. The station’s phone lit up during the break.",
    },
    b: {
      label: "Send a demo",
      effect: { bank: -90, reputation: 3 },
      reply:
        "We paid for a proper mix. They’ve made the opening break their new jingle.",
    },
  },
  {
    text: "The hall’s double-booked us with a wedding. The bride wants to know if we do entrances.",
    a: {
      label: "Play them in",
      effect: { bank: 180, energy: -15 },
      reply: "The groom missed his cue. His gran didn’t.",
    },
    b: {
      label: "Give them the hall",
      effect: { morale: 6, reputation: 2 },
      reply: "Free Saturday! Their families left us a slice of cake each.",
    },
  },
  {
    text: "Two cracked skins in the kit bag. We can patch them tonight or dip into the festival fund.",
    a: {
      label: "Patch them",
      effect: { energy: -9, skill: 1 },
      reply: "The new players can all tune a surdo now.",
    },
    b: {
      label: "Buy new skins",
      effect: { bank: -130, morale: 6 },
      reply: "We can hear the low end from the other side of the Clyde.",
    },
  },
  {
    text: "The school down the road has lost its music budget. Could we run a drum club for a month?",
    a: {
      label: "Volunteer",
      effect: { energy: -16, reputation: 6 },
      reply: "One of the kids conducted the last tune. Absolutely fearless.",
    },
    b: {
      label: "Lend some drums",
      effect: { bank: -80, fans: 18 },
      reply:
        "Delivery paid for. We got a video back of thirty kids playing our break.",
    },
  },
  {
    text: "Someone’s put our worst rehearsal take online. It’s getting a ridiculous number of views.",
    a: {
      label: "Own the blooper",
      effect: { fans: 45, reputation: -4 },
      reply: "That dropped stick has its own fan account now.",
    },
    b: {
      label: "Film a clean take",
      effect: { energy: -12, reputation: 4 },
      reply: "One take. Even the dog stayed quiet.",
    },
  },
  {
    text: "We can squeeze one more thing into the minibus. Merch table or the spare kit?",
    a: {
      label: "Sell shirts",
      effect: { bank: 220, morale: -5 },
      reply: "Sold out before lunch. Nobody enjoyed the folding shift.",
    },
    b: {
      label: "Pack the spares",
      effect: { morale: 5, skill: 1 },
      reply:
        "Everyone got a turn on a different drum during the stop at Stirling.",
    },
  },
  {
    text: "A youth band from Paisley wants to swap breaks. They play theirs at a terrifying speed.",
    a: {
      label: "Learn their break",
      effect: { skill: 3, energy: -18 },
      reply: "We finally hit the stop together on the seventeenth go.",
    },
    b: {
      label: "Teach our groove",
      effect: { fans: 20, energy: -5 },
      reply: "Their whole brass section came down to watch.",
    },
  },
  {
    text: "A drinks company wants its logo on the bass drums for the summer. Big cheque, very big logo.",
    a: {
      label: "Take the deal",
      effect: { bank: 450, reputation: -6 },
      reply: "Cheque cleared. The photos look like a fridge aisle.",
    },
    b: {
      label: "Paint our own",
      effect: { bank: -100, morale: 8, fans: 15 },
      reply: "Every drum now carries a different bit of the Glasgow skyline.",
    },
  },
  {
    text: "The dancers want a joint show. Their only free night is our night off.",
    a: {
      label: "Go full parade",
      effect: { fans: 36, energy: -14 },
      reply: "The last row was still dancing when the bus came.",
    },
    b: {
      label: "Share the hall",
      effect: { bank: 105, morale: -2 },
      reply: "Rent split. It’s a tight squeeze with all those costumes.",
    },
  },
  {
    text: "The neighbours have started a petition about the noise. Can we invite them in?",
    a: {
      label: "Host an open day",
      effect: { bank: -150, reputation: 6 },
      reply: "The man from upstairs turns out to play a mean agogô.",
    },
    b: {
      label: "Finish early",
      effect: { energy: 12, skill: -1 },
      reply: "Home in time for tea. We’ll have to relearn that ending.",
    },
  },
  {
    text: "There’s a cancellation at a recording studio tonight. They can fit us in if we leave now.",
    a: {
      label: "Cut a single",
      effect: { bank: -250, fans: 60 },
      reply: "The local record shop wants a whole box.",
    },
    b: {
      label: "Make a live tape",
      effect: { energy: -8, fans: 15 },
      reply: "The clatter of the hall keys is staying in the intro.",
    },
  },
  {
    text: "Our old bandleader’s back in town for one night. Workshop or a proper reunion?",
    a: {
      label: "Book a workshop",
      effect: { bank: -200, skill: 3 },
      reply:
        "She fixed our turnaround without saying a word. Just raised one eyebrow.",
    },
    b: {
      label: "Throw a party",
      effect: { morale: 12, energy: -12 },
      reply: "We found the original band banner behind the bar.",
    },
  },
  {
    text: "Last push before the Christmas busk. The market’s offered us a stall and a tiny stage.",
    a: {
      label: "Pass the hat",
      effect: { bank: 280, energy: -16 },
      reply: "The hat split. We had to borrow a bucket.",
    },
    b: {
      label: "Invite the city",
      effect: { bank: -110, fans: 40 },
      reply: "The last bundle of flyers went out on the night bus.",
    },
  },
];

export function storyFor(week: number) {
  return week % 4 === 1 ? stories[(week - 1) / 4] : undefined;
}

export function effectText(effect: Effects) {
  return Object.entries(effect)
    .map(
      ([key, value]) =>
        (value > 0 ? "+" : "−") +
        (key === "bank" ? "£" : "") +
        Math.abs(value) +
        (key === "bank" ? "" : " " + (key === "morale" ? "spirit" : key)),
    )
    .join(" · ");
}

export function applyEffects(game: GameState, effect: Effects): GameState {
  const limit = (n: number) => Math.min(100, Math.max(0, n));
  return {
    ...game,
    bank: game.bank + (effect.bank ?? 0),
    morale: limit(game.morale + (effect.morale ?? 0)),
    fans: game.fans + (effect.fans ?? 0),
    reputation: limit(game.reputation + (effect.reputation ?? 0)),
    members: game.members.map((m) =>
      m.status === "active"
        ? {
            ...m,
            energy: limit(m.energy + (effect.energy ?? 0)),
            skill: limit(m.skill + (effect.skill ?? 0)),
          }
        : m,
    ),
  };
}
