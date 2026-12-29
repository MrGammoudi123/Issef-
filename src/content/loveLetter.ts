/**
 * ─────────────────────────────────────────────────────────────
 *  A GARDEN WRITTEN FOR YOU · V2 — editable template.
 * ─────────────────────────────────────────────────────────────
 * `quotes` contains drafted editorial lines, not real conversation quotes.
 * Only add dated or attributed quotes when actually supplied.
 *  After editing: `npm run build`. See docs/PERSONALIZATION.md
 */

export interface RosePalette {
  deep: string;
  mid: string;
  light: string;
  edge: string;
}

export interface Quote {
  text: string;
  /** YYYY-MM-DD when known; used to place the memory on the right day-light */
  date?: string;
  /** Optional attribution for a verified quotation. */
  by?: string;
}

/* ───────────── EDITORIAL SAMPLE MESSAGES (not actual chat quotes) ───────────── */
export const quotes = {
  warda: { text: "Dima m3ak, farachaa" },
  maktba1: { text: "N7eb n7a99e9 a7lemi m3ak" },
  maktba2: { text: "Bch nebniw mosta9belna" },
  maktba3: { text: "Kol nhar 5otwa jdida" },
  akther1: { text: "Kol nhar n7ebek akther" },
  akther2: { text: "N7eb neb9a 9rib lik" },
  sbah: { text: "Sbe7 el 7ob" },
  gamra: { text: "N7ebek ya rou7i" },
  rouhGamra: { text: "Ta7t nafs el sma" },
  wjhk: { text: "Far7ti m3ak" },
  tfarhedt: { text: "Dima tfarra7ni" },
  hnin: { text: "N7eb 7enitek" },
  hninWqwi: { text: "Enti m3aya" },
  wakti: { text: "A7la wa9t m3ak" },
  nashr: { text: "N7eb n7ki m3ak" },
  nakra: { text: "N7eb net3allem m3ak" },
  sout: { text: "Tw7achtek" },
} satisfies Record<string, Quote>;

export type QuoteId = keyof typeof quotes;

export interface Chapter {
  id: "beginning" | "butterfly" | "language" | "moon" | "maktba" | "mirror" | "akther";
  title: string;
  palette: RosePalette;
  seed: number;
  bloomStage: number;
  /** narration written for the gift */
  narration: string[];
  secretMessage: string;
}

export const loveLetter = {
  sender: "Issef",
  recipient: "Raja",
  startDate: "2026-09-01",
  /** null = count from 00:00 Africa/Tunis (the exact hour is not known) */
  startTime: null as string | null,
  timeZone: "Africa/Tunis",
  title: "A Garden Written for You",
  subtitle: "A Garden That Remembers",

  opening: {
    lines: ["Raja…", "Fama 7aja 7abbit n9olhelek.", "El jnina hedhi 3maltha 5atrek enti."],
    touch: "Emess el 7arf",
  },

  chapters: [
    {
      id: "beginning",
      title: "Bidayet 7keyetna",
      palette: { deep: "#3f0614", mid: "#b01a3c", light: "#ff8c94", edge: "#ffe4c0" },
      seed: 101,
      bloomStage: 0.9,
      narration: ["01 Aout 2026…\nNhar bdet 7keyetna.", "Bdit n7ki m3ak 3la 9raya.", "W b chwaya chwaya 9rabna l b3adhna."],
      secretMessage: "01 Septembre 2026…\nBdet 7keyet 7obna.",
    },
    {
      id: "butterfly",
      title: "M3ak a7la",
      palette: { deep: "#4a1834", mid: "#cf6a97", light: "#ffc4dd", edge: "#bfe4ff" },
      seed: 207,
      bloomStage: 0.82,
      narration: ["M3ak kol nhar ywali a7la.", "N7eb kol la7dha m3ak.", "Win ma nkoun, n7eb nkoun 9rib lik."],
      secretMessage: "Dima n7eb nkoun m3ak.",
    },
    {
      id: "language",
      title: "Bibi & rou7i",
      palette: { deep: "#6a2a3e", mid: "#e7a3ac", light: "#fff2ea", edge: "#f3d9a4" },
      seed: 313,
      bloomStage: 0.94,
      narration: ["Enti t9olli Bibi…\nW ena n9ollek rou7i.", "Kol kelma mennek tfarra7ni.", "W zouz n7ebbou b3adhna."],
      secretMessage: "Bibi w rou7i…\n9alb wa7ed.",
    },
    {
      id: "moon",
      title: "Ta7t nafs el gamra",
      palette: { deep: "#1b1446", mid: "#7468b8", light: "#d9d4ff", edge: "#e8efff" },
      seed: 419,
      bloomStage: 0.78,
      narration: ["Ta7t nafs el gamra…", "Ki netwa7chek…", "Dima net5aylek 9rib menni."],
      secretMessage: "Win ma nkounou, n5amem fik.",
    },
    {
      id: "maktba",
      title: "A7lemna",
      palette: { deep: "#5a2a18", mid: "#d98a72", light: "#ffe3c9", edge: "#f2c27a" },
      seed: 523,
      bloomStage: 0.9,
      narration: ["Mazelt fama barcha 7ajet n7eb n3ichhom m3ak.", "N7eb nebniw mosta9belna m3a b3adhna."],
      secretMessage: "N7eb a7lemna ywaliw 7a9i9a.",
    },
    {
      id: "mirror",
      title: "3lech n7ebek",
      palette: { deep: "#2c0312", mid: "#8e0f36", light: "#e8688a", edge: "#d9b271" },
      seed: 631,
      bloomStage: 0.92,
      narration: ["Raja…\nT7eb ta3ref 3lech n7ebek?"],
      secretMessage: "N7ebek 5ater enti enti.",
    },
    {
      id: "akther",
      title: "Kol nhar m3ak",
      palette: { deep: "#6b2a1c", mid: "#f0937c", light: "#ffe2b8", edge: "#fff0cf" },
      seed: 743,
      bloomStage: 0.98,
      narration: ["Kol dhaw tchouf fih…\nHowa nhar men 7keyetna.", "W mazelt barcha ayem nastannew fihom."],
      secretMessage: "N7ebek kol nhar akther.",
    },
  ] as Chapter[],

  butterfly: {
    wingWords: ["Bibi", "rou7i", "N7ebek", "M3ak", "Dima", "Far7a"],
    colors: { inner: "#2b6cff", mid: "#57e1ea", outer: "#f6e2a6", pearl: "#fdf6ff", glow: "#ffd27a" },
    playHint: "Haret sob3ek… wala 5allih wa9ef",
  },

  /** Illustrative visual weights, not conversation statistics. */
  streams: {
    sender: { color: "#f6c66e", words: [{ w: "rou7i", n: 1000, q: "sbah" }, { w: "M3ak", n: 500, q: "gamra" }, { w: "Dima", n: 250, q: "wjhk" }, { w: "N7ebek", n: 200, q: "gamra" }] },
    recipient: { color: "#ff9cc4", words: [{ w: "Bibi", n: 1000, q: "tfarhedt" }, { w: "7obbi", n: 500, q: "rouhGamra" }, { w: "Far7a", n: 250, q: "wakti" }, { w: "Dima", n: 200, q: "nashr" }] },
    extra: ["N7bk", "Nhbkk"],
    hint: "Emess kelma",
  },

  moon: {
    /** words waiting under the water */
    hidden: ["Gamra", "Nhbkk", "7enitk", "M3ak", "Dima", "Akther"],
    constellation: "I ♡ a",
    hint: "Emess el me",
    connect: "Lam el njoum",
  },

  shop: {
    sign: "A7lemna ♡",
    notebook: ["A7lemna", "M3a b3adhna", "Kol nhar 5otwa jdida.", "Dima m3ak.", "Most9belna."],
    calculator: "Issef + Raja = ♡",
    receipt: ["A7lemna", "Issef & Raja", "01.09.2026", "Total: 7ob bla 7doud ♡"],
    writes: "Raja",
    objects: [
      { id: "door", label: "El beb" },
      { id: "pencil", label: "El 9alam" },
      { id: "notebook", label: "El korrasa" },
      { id: "calculator", label: "La calculatrice" },
      { id: "colors", label: "El alwen" },
      { id: "counter", label: "El comptoir" },
    ],
  },

  mirror: {
    touch: "Emess el mraya",
    fragments: [
      { id: "dhohka", title: "Dho7ktek", text: "Dho7ktek tfarra7ni." },
      { id: "hnin", title: "7enitek", text: "N7eb 7enitek." },
      { id: "sout", title: "Soutik", text: "Soutik yrawwa7 3liya." },
      { id: "tbi3a", title: "Tbi3tek", text: "N7ebek kif ma enti." },
      { id: "tafasil", title: "Tafasilek", text: "N7eb el 7ajet essghar fik." },
      { id: "enti", title: "Enti", text: "N7ebek 5ater enti enti." },
    ],
    crystal: "AAA",
    inspect: "Dawwer el crystal b sob3ek",
  },

  counter: {
    heading: "Mel nhar elli bdet fih 7keyetna…",
    labels: { days: "nhar", hours: "sa3a", minutes: "d9i9a", seconds: "theniya" },
    tapHint: "Emess dhaw bech tchouf nharou",
    dayLabel: "Nhar",
    /** shown for days without a documented memory (editorial, not a memory) */
    plainDay: ["Nhar zeyed m3ak.", "Dhaw sghir, ama mte3na.", "Warda jdida fel jnina."],
  },

  unwritten: {
    narration: ["El warda hedhi…\nMazelt ma ktebthech.", "5ater 7keyetha mazelt bech n3ichouha ena w enti."],
    palette: { deep: "#8d87a8", mid: "#e9e4f4", light: "#ffffff", edge: "#ffffff" } as RosePalette,
    seed: 77,
    invite: "Emessha",
  },

  finale: {
    lines: ["Raja…", "El ward hedha ma yedhbelch.", "W 7obbi lik dima yekber.", "N7ebek ya rou7i."],
    signature: "— Issef ♡",
    ribbon: ["Issef", "Raja", "01.09.2026", "N7ebek"],
  },

  secretLetter: {
    opening: ["Ahh 7a9a…", "Nsit ma 9otlekch 7aja."],
    touch: "Emess el warka",
    lines: ["Hakka n7ebna dima.", "Omri ma nensek.", "Bik nhari ywali a7la."],
    hint: "3awed a9ra awel 7arf men kol star…",
    /** idle seconds after the declaration before the butterfly returns */
    delay: 10,
  },

  /** quotes that may float by inside memory bubbles */
  bubbles: ["sbah", "wakti", "nashr", "nakra", "sout", "hnin", "hninWqwi", "wjhk", "tfarhedt"] as QuoteId[],
  dewWords: ["Warda", "Farachaa", "Gamra", "M3ak", "Dima", "3inaya", "Akther", "7enitk"],
  petalWords: ["Bibi", "rou7i", "M3ak", "N7ebek", "Far7a", "Dima"],

  ui: {
    next: "Kammel",
    nextRose: "El warda el jeya",
    back: "‹ Erja3",
    auto: "khalliha temchi",
    manual: "b ra7tek",
    secret: "✦ Famma sirr",
    secretHint: "(dghott 3al warda)",
    closeSecret: "Rajja3 el 7rouf",
    bouquet: "Lam el ward",
    explore: "Ektachef el jnina",
    replay: "3awed men louel",
    menu: "El jnina",
    photo: "Taswira",
    memories: "Edhekrayet",
    write: "Ekteb warda",
    letter: "El warka el msakra",
    close: "Sakker",
    save: "Sajjel",
    export: "Hbat el fichier",
    share: "Partagi",
    realtime: "Dhaw Tounes taw",
    localNote: "El kelmet hedhom yetsajlou fi téléphone mte3ek barka. Ma yousslouch l Issef wa7dhom — ken t7eb, ab3athhom enti.",
    memoriesEmpty: "Mazel ma l9it 7atta sirr…",
    fallback: "Version khfifa: 7keya kemla, ama bla 3D.",
  },
};

export type LoveLetter = typeof loveLetter;
