export const SECTIONS = ["surdo", "caixa", "repinique", "tamborim", "agogo", "chocalho"] as const;
export type Section = (typeof SECTIONS)[number];

export const SECTION_INFO: Record<Section, { name: string; plural: string; rule: string; color: string }> = {
  surdo: {
    name: "Surdo",
    plural: "surdos",
    rule: "Neighbours lose the beat half as often",
    color: "#ff3d6e",
  },
  caixa: {
    name: "Caixa",
    plural: "caixas",
    rule: "+1 for each caixa next to them",
    color: "#ff8a1f",
  },
  repinique: {
    name: "Repinique",
    plural: "repiniques",
    rule: "+3 in the front row",
    color: "#ffd21f",
  },
  tamborim: {
    name: "Tamborim",
    plural: "tamborims",
    rule: "+1 for each other tamborim in the row",
    color: "#23c48e",
  },
  agogo: {
    name: "Agogô",
    plural: "agogôs",
    rule: "+3 as the only agogô in the row",
    color: "#1fb2e8",
  },
  chocalho: {
    name: "Chocalho",
    plural: "chocalhos",
    rule: "Every neighbour gets +1",
    color: "#a56bff",
  },
};

export const TRAITS = {
  steady: { name: "Steady", text: "Never loses the beat" },
  showoff: { name: "Show-off", text: "+3 in the front row" },
  keen: { name: "Keen", text: "+1 skill after a two-star gig" },
  lungs: { name: "Big lungs", text: "Band starts with 6 more puff" },
  van: { name: "Has a van", text: "+£15 every gig" },
  spark: { name: "Spark", text: "Breaks pull 10% more" },
} as const;
export type TraitId = keyof typeof TRAITS;

export const TERRAIN = {
  open: { name: "Open road", tip: "Nothing special. Set something up." },
  windows: { name: "Tenements", tip: "Everyone's at the window. Features ×1.5" },
  bridge: { name: "Railway bridge", tip: "Huge echo. Breaks ×1.5" },
  square: { name: "Square", tip: "Room to dance. Push ×1.4" },
  hill: { name: "Hill", tip: "Costs double the puff" },
  rain: { name: "Downpour", tip: "Slack skins, −12 groove. Hold ×1.4" },
} as const;
export type Terrain = keyof typeof TERRAIN;

export const CALLS = {
  hold: { name: "Hold it", text: "Lock in. Groove goes up." },
  push: { name: "Push", text: "Loud and proud. Costs puff." },
  break: { name: "Break", text: "Stop dead, then land the one." },
  feature: { name: "Feature", text: "One section shines, the rest breathe." },
} as const;
export type CallId = keyof typeof CALLS;
export const CALL_IDS = Object.keys(CALLS) as CallId[];

export const KIT = {
  skins: { name: "Waterproof skins", cost: 60, text: "Downpours can't touch your groove" },
  flask: { name: "Giant flask of tea", cost: 50, text: "Start every gig with 20 more puff" },
  whistle: { name: "Proper whistle", cost: 55, text: "40% longer to land a break" },
  megaphone: { name: "Megaphone", cost: 65, text: "Hold pulls 40% more crowd" },
  banners: { name: "Carnival banners", cost: 70, text: "Front row gets +2 each" },
  shoes: { name: "Comfy shoes", cost: 45, text: "Hills cost normal puff" },
  bucket: { name: "Bigger bucket", cost: 40, text: "Crowds tip 40% more" },
  mallets: { name: "Heavy mallets", cost: 70, text: "Every surdo gets +2" },
} as const;
export type KitId = keyof typeof KIT;

export type SkyId = "drizzle" | "peach" | "gold" | "rose" | "violet" | "night";
export interface Gig {
  id: string;
  stage: number;
  name: string;
  when: string;
  blurb: string;
  route: Terrain[];
  /** Crowd points per phrase that count as a full street. */
  par: number;
  fee: number;
  hat: number;
  /** People on the street when it is completely full. */
  size: number;
  sky: SkyId;
  inks: [string, string, string];
}

export const GIGS: Gig[] = [
  {
    id: "byres",
    stage: 0,
    name: "Byres Road",
    when: "Wet Tuesday, 5.40pm",
    blurb: "Five of you, one umbrella. Nobody asked for this.",
    route: ["open", "windows", "bridge", "square"],
    par: 21,
    fee: 50,
    hat: 70,
    size: 180,
    sky: "drizzle",
    inks: ["#ffd21f", "#ff8a1f", "#ff3d6e"],
  },
  {
    id: "dennistoun",
    stage: 1,
    name: "Dennistoun",
    when: "Saturday, street party",
    blurb: "Four floors of neighbours with pots and opinions.",
    route: ["windows", "open", "windows", "hill", "square"],
    par: 37,
    fee: 60,
    hat: 80,
    size: 420,
    sky: "peach",
    inks: ["#ff9fb8", "#ff3d6e", "#ff8a1f"],
  },
  {
    id: "kelvin",
    stage: 1,
    name: "Kelvingrove",
    when: "Sunday, picnic weather",
    blurb: "Picnic weather in Glasgow means rain at two o'clock.",
    route: ["open", "square", "rain", "bridge", "square"],
    par: 38,
    fee: 70,
    hat: 100,
    size: 520,
    sky: "peach",
    inks: ["#b7f060", "#23c48e", "#1fb2e8"],
  },
  {
    id: "barras",
    stage: 2,
    name: "The Barras",
    when: "Sunday, market day",
    blurb: "Win over the stallholders. Guard your chips.",
    route: ["open", "square", "bridge", "rain", "bridge"],
    par: 59,
    fee: 75,
    hat: 105,
    size: 800,
    sky: "gold",
    inks: ["#7fe3ff", "#1fb2e8", "#a56bff"],
  },
  {
    id: "shields",
    stage: 2,
    name: "Pollokshields",
    when: "Friday, a very big wedding",
    blurb: "Eight hundred guests. Two dance floors. One hill.",
    route: ["windows", "square", "hill", "open", "square"],
    par: 61,
    fee: 110,
    hat: 100,
    size: 900,
    sky: "rose",
    inks: ["#ffd21f", "#ff3d6e", "#a56bff"],
  },
  {
    id: "govan",
    stage: 3,
    name: "Govan",
    when: "Friday, shipyard gala",
    blurb: "They build ships here. They'll know if you're loose.",
    route: ["open", "hill", "bridge", "windows", "rain", "square"],
    par: 78,
    fee: 100,
    hat: 135,
    size: 1500,
    sky: "gold",
    inks: ["#ffd21f", "#ff8a1f", "#e8452c"],
  },
  {
    id: "sauchie",
    stage: 3,
    name: "Sauchiehall Street",
    when: "Saturday, kicking-out time",
    blurb: "Everyone will dance. Some of them on purpose.",
    route: ["square", "windows", "open", "bridge", "hill", "square"],
    par: 82,
    fee: 90,
    hat: 170,
    size: 1800,
    sky: "violet",
    inks: ["#ff5fd0", "#a56bff", "#1fb2e8"],
  },
  {
    id: "merchant",
    stage: 4,
    name: "Merchant City",
    when: "Festival night",
    blurb: "Fairy lights, fancy pints, a proper stage crew.",
    route: ["windows", "bridge", "square", "hill", "windows", "bridge"],
    par: 111,
    fee: 130,
    hat: 170,
    size: 2600,
    sky: "rose",
    inks: ["#ff8a1f", "#ff3d6e", "#a56bff"],
  },
  {
    id: "necropolis",
    stage: 4,
    name: "The Necropolis",
    when: "Midsummer, lantern walk",
    blurb: "A tough crowd. Fifty thousand of them haven't moved in years.",
    route: ["open", "hill", "windows", "rain", "bridge", "square"],
    par: 108,
    fee: 150,
    hat: 150,
    size: 2200,
    sky: "violet",
    inks: ["#b7f060", "#23c48e", "#a56bff"],
  },
  {
    id: "clyde",
    stage: 5,
    name: "Carnival on the Clyde",
    when: "Tonight. All of it.",
    blurb: "The whole city, the whole band, the big crane lit up.",
    route: ["windows", "square", "rain", "bridge", "hill", "windows", "square"],
    par: 124,
    fee: 250,
    hat: 250,
    size: 6000,
    sky: "night",
    inks: ["#ffd21f", "#ff3d6e", "#a56bff"],
  },
];
export const STAGES = 6;
export const gigById = (id: string) => {
  const gig = GIGS.find((g) => g.id === id);
  if (!gig) throw new Error(`Unknown gig: ${id}`);
  return gig;
};

export const LEVELS = [
  { name: "Tuesday shuffle", text: "Two surdos and a prayer" },
  { name: "Backbeat", text: "The caixas have found each other" },
  { name: "Street groove", text: "Tamborims cutting through" },
  { name: "Batucada", text: "Repiniques calling the shots" },
  { name: "Full swing", text: "Agogôs singing, chocalhos flying" },
  { name: "Carnival", text: "All of it, all at once" },
] as const;
export const MAX_LEVEL = LEVELS.length;

export const NAMES = [
  "Morag",
  "Davie",
  "Priya",
  "Kwame",
  "Isla",
  "Big Tam",
  "Agnieszka",
  "Femi",
  "Rosa",
  "Hamish",
  "Nadia",
  "Jun",
  "Moira",
  "Shug",
  "Farah",
  "Callum",
  "Bea",
  "Olu",
  "Senga",
  "Dougie",
  "Yusuf",
  "Effie",
  "Marisol",
  "Rab",
  "Leila",
  "Struan",
  "Chidi",
  "Una",
  "Matteo",
  "Catriona",
  "Sanjay",
  "Wee Jo",
  "Thandi",
  "Fergus",
  "Ines",
  "Archie",
  "Mei",
  "Gregor",
  "Zainab",
  "Lorna",
];
