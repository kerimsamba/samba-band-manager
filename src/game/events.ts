/** Things that happen to a samba band on a weeknight. One turns up between gigs. */
import { MAX_SKILL, onStreet, powerOf, strongest, type Player } from "./band";
import type { Section, TraitId } from "./data";
import { pick } from "./rng";
import type { Run } from "./run";

type NewPlayer = (r: Run, section: Section, skill: number, trait: TraitId | null) => Player;
export interface Option {
  label: string;
  effect: string;
  cost?: number;
  /** Changes the run and says what happened. */
  run: (r: Run, newPlayer: NewPlayer) => string;
}
interface Event {
  title: string;
  text: string;
  when: (r: Run) => boolean;
  options: [Option, Option];
}
const room = (r: Run) => {
  const rows = Math.min(4, 2 + Math.floor(r.stage / 2));
  return r.slots.findIndex((id, i) => id === null && i < rows * 4);
};
const weakest = (r: Run) => [...onStreet(r)].sort((a, b) => a.skill - b.skill || powerOf(r, a) - powerOf(r, b))[0];
const improve = (p: Player) => {
  p.skill = Math.min(MAX_SKILL, p.skill + 1);
};

export const EVENTS = {
  dugs: {
    title: "Mrs McCafferty, upstairs",
    text: "“Your big drums have walked my china dogs clean off the mantelpiece.”",
    when: (r) => room(r) >= 0,
    options: [
      {
        label: "Hand her an agogô",
        effect: "£10 for biscuits. She joins.",
        cost: 10,
        run: (r, newPlayer) => {
          const p = newPlayer(r, "agogo", 2, "steady");
          p.name = "Mrs McC";
          r.players.push(p);
          r.slots[room(r)] = p.id;
          return "She has better time than any of you. The dogs come to rehearsal.";
        },
      },
      {
        label: "Rehearse quietly",
        effect: "Next gig starts with +15 groove",
        run: (r) => {
          r.bonus.groove += 15;
          return "A whole evening on knees and tabletops. Annoyingly, it helped.";
        },
      },
    ],
  },
  radio: {
    title: "Seven in the morning, live on radio",
    text: "A producer wants the band in the car park. Before breakfast. In the dark.",
    when: () => true,
    options: [
      {
        label: "Set the alarms",
        effect: "+£60, start the next gig 20 puff down",
        run: (r) => {
          r.cash += 60;
          r.bonus.puff -= 20;
          return "You were brilliant. Nobody has any memory of it.";
        },
      },
      {
        label: "Long lie",
        effect: "+15 puff for the next gig",
        run: (r) => {
          r.bonus.puff += 15;
          return "They booked a man with a singing parrot. Everyone slept beautifully.";
        },
      },
    ],
  },
  poach: {
    title: "A rival band's been sniffing about",
    text: "They've offered your best player matching trousers and a parking space.",
    when: (r) => r.players.length >= 6,
    options: [
      {
        label: "Buy the good curry",
        effect: "£35. Your best player stays and gets +1 skill",
        cost: 35,
        run: (r) => {
          const p = strongest(r);
          improve(p);
          return `${p.name} had thirds, and says the trousers were nylon.`;
        },
      },
      {
        label: "Send a different one",
        effect: "Your least experienced player leaves. You get £70",
        run: (r) => {
          const p = weakest(r);
          r.slots[r.slots.indexOf(p.id)] = null;
          r.players = r.players.filter((x) => x.id !== p.id);
          r.cash += 70;
          return `${p.name} loves the trousers. Everybody wins.`;
        },
      },
    ],
  },
  workshop: {
    title: "A mestre's in town for one night",
    text: "Thirty years in a Rio bateria, stuck in Glasgow with a cancelled flight.",
    when: (r) => r.stage >= 2,
    options: [
      {
        label: "Whole-band workshop",
        effect: "£60. Three players get +1 skill",
        cost: 60,
        run: (r) => {
          const names: string[] = [];
          for (let i = 0; i < 3; i++) {
            const p = weakest(r);
            if (!p || p.skill >= MAX_SKILL) break;
            improve(p);
            names.push(p.name);
          }
          return `${names.join(", ")} went in talking and came out counting.`;
        },
      },
      {
        label: "Just buy them a pint",
        effect: "+20 groove for the next gig",
        run: (r) => {
          r.bonus.groove += 20;
          return "“You're all rushing,” said the mestre, kindly. You were. You've stopped.";
        },
      },
    ],
  },
  bus: {
    title: "The drums are on the number 38",
    text: "You are not. It's heading for Easterhouse with two surdos and a flask.",
    when: () => true,
    options: [
      {
        label: "Taxi, fast",
        effect: "£25 and it never happened",
        cost: 25,
        run: () => "“Follow that bus.” The driver had waited a whole career for it.",
      },
      {
        label: "Wait for it to come back",
        effect: "Start the next gig 15 puff down",
        run: (r) => {
          r.bonus.puff -= 15;
          return "Ninety minutes at a bus stop. Someone started a groove on the shelter.";
        },
      },
    ],
  },
  kids: {
    title: "The primary sevens want a shot",
    text: "Twenty-eight of them. One hour. They have already found the whistles.",
    when: () => true,
    options: [
      {
        label: "Give them the hour",
        effect: "Someone gets +1 skill from teaching, −10 puff next gig",
        run: (r) => {
          const p = pick(
            r.rng,
            r.players.filter((x) => x.skill < MAX_SKILL),
          );
          if (p) improve(p);
          r.bonus.puff -= 10;
          return p
            ? `${p.name} explained the beat twenty-eight times and finally understood it.`
            : "Twenty-eight new fans, and not one whistle returned.";
        },
      },
      {
        label: "Sell them the old tamborims",
        effect: "+£35",
        run: (r) => {
          r.cash += 35;
          return "Their parents have your number. They ring it often.";
        },
      },
    ],
  },
} satisfies Record<string, Event>;
export type EventId = keyof typeof EVENTS;
