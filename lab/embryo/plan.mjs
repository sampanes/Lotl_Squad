/**
 * Turns one genotype into a storyboard of pigment cells for the embryo view.
 * Pure logic: the rules engine says what each cell type can do, and this file
 * decides where example cells start, where they stop and when.
 *
 * Order of events follows Epperlein and Lofberg (1984, 1990) and Frost and
 * colleagues (1984): dark cells leave the neural crest first and spread
 * evenly, yellow cells gather in groups and then push the dark cells into
 * transverse bars, and shiny cells appear well into the larval stage.
 * Exact cell positions are examples from a seed, never a prediction.
 * Cells on the gill stalks follow the same rules as the skin, but how many
 * settle there and when is an example, not something the papers report.
 */

import { evaluateGenotype } from "../../genetics/morph-rules.mjs";
import { finHeight, girth } from "./shape.mjs";

export const MELANOPHORE = 0;
export const XANTHOPHORE = 1;
export const IRIDOPHORE = 2;

export const STAGES = Object.freeze([
  Object.freeze({ at: 0, label: "Cells are born" }),
  Object.freeze({ at: 0.1, label: "Dark cells set off" }),
  Object.freeze({ at: 0.36, label: "Yellow cells gather" }),
  Object.freeze({ at: 0.5, label: "Pattern sets" }),
  Object.freeze({ at: 0.84, label: "Shine and eye ring" }),
]);

const MELANIN_LOOK = Object.freeze({
  typical: { fill: 1, tint: [0.13, 0.09, 0.07] },
  "copper-modified": { fill: 1, tint: [0.56, 0.3, 0.14] },
  reduced: { fill: 0.5, tint: [0.2, 0.15, 0.12] },
  "copper-and-hypomelanistic-unresolved": { fill: 0.5, tint: [0.62, 0.38, 0.2] },
  absent: { fill: 0, tint: [0.09, 0.07, 0.06] },
});
const YELLOW_TINT = [0.97, 0.76, 0.14];
const SHINE_TINT = [1, 0.9, 0.62];
const SHINE_LEVEL = Object.freeze({ present: 1, "mostly-restricted": 0.14, "line-dependent": 0.5, absent: 0 });

const BAR_CENTERS = [];
for (let s = 0.235; s < 0.9; s += 0.07) BAR_CENTERS.push(s);
const BAR_HALF = 0.017;
const MAX_GIRTH = 1.06;
const PLASTIC = 1.324717957244746;
const NEVER = 9;
/** When the outline of a cell that stays clear starts to dim, and how much of it is left. */
const CLEAR_DIMS_AT = 0.76;
const CLEAR_LEFT = 0.16;
/** How far a cell that cannot spread opens out (0 compact, as on the crest; 1 fully spread). */
const STUCK_OPEN = 0.2;

function seededRandom(seed) {
  let state = (seed >>> 0) || 1;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let mixed = Math.imul(state ^ (state >>> 15), 1 | state);
    mixed = (mixed + Math.imul(mixed ^ (mixed >>> 7), 61 | mixed)) ^ mixed;
    return ((mixed ^ (mixed >>> 14)) >>> 0) / 4294967296;
  };
}

function ease(x) {
  const k = x <= 0 ? 0 : x >= 1 ? 1 : x;
  return k * k * (3 - 2 * k);
}

function fraction(x) {
  return x - Math.floor(x);
}

/** How far down the side dark cells settle: upper flank on the trunk, whole side on the tail. */
function sideReach(s) {
  return 1.52 - 0.07 * ease((s - 0.18) / 0.15) + 1.15 * ease((s - 0.52) / 0.2);
}

/**
 * Where a Lucy's freckles tend to sit: along the spine, on top of the head and
 * toward the eyes. This follows what keepers see, not a cited source.
 */
function freckleWeight(s, v) {
  const spine = Math.exp(-((v / 0.3) ** 2)) * (1 - 0.75 * ease((s - 0.4) / 0.4));
  const head = 0.8 * Math.exp(-((v / 0.75) ** 2)) * (1 - ease((s - 0.15) / 0.08));
  const eyes = 0.6 * Math.exp(-(((s - 0.09) / 0.05) ** 2) - ((v - 1) / 0.3) ** 2);
  return spine + head + eyes;
}

function nearestBar(s) {
  let best = BAR_CENTERS[0];
  for (const center of BAR_CENTERS) if (Math.abs(center - s) < Math.abs(best - s)) best = center;
  return best;
}

/**
 * Build the cell storyboard for a fully specified genotype.
 * options: seed (pattern example), freckles 0..1 (white only, illustrative),
 * axanthicLine ("unspecified" or "laboratory"), density (cell count scale).
 */
export function buildPlan(genotype, options = {}) {
  const seed = options.seed ?? 1;
  const freckles = Math.min(1, Math.max(0, options.freckles ?? 0));
  const density = options.density ?? 1;
  const report = evaluateGenotype(genotype, { axanthicLine: options.axanthicLine ?? "unspecified" });
  if (report.alternatives.length !== 1) {
    throw new TypeError("Choose both alleles at every locus before animating");
  }
  const look = report.alternatives[0];
  const random = seededRandom(seed);
  const white = look.skinDistribution !== "broad";
  const evenDark = look.darkPattern === "more-uniform";
  const melanin = evenDark && look.melanin === "typical"
    ? { ...MELANIN_LOOK.typical, tint: [0.16, 0.15, 0.17] }
    : MELANIN_LOOK[look.melanin];
  const yellowTint = look.yellow === "reduced-or-masked" ? [0.67, 0.55, 0.22] : YELLOW_TINT;
  const yellowMade = !look.yellow.startsWith("strongly-reduced");
  const yellowShare = look.yellow === "available" ? 1 : look.yellow === "reduced-or-masked" ? 0.16 : 0.22;
  const bars = !white && !evenDark && look.yellow === "available";
  const cells = [];

  const add = (type, where, fields) => {
    cells.push({
      type, where, side: random() < 0.5 ? 1 : -1, seed: random(), sway: random() * 2 - 1,
      fadeAt: NEVER, fadeTo: 1, straggler: false, open: 1, ...fields,
    });
    return cells[cells.length - 1];
  };
  /** White: the cell is born, cannot spread and never finishes developing. */
  const stall = (cell) => {
    cell.s = cell.s0;
    cell.v = cell.where === "fin" ? 0.02 + random() * 0.06 : 0.04 + random() * 0.15;
    cell.arrive = cell.depart + 0.06;
    cell.open = STUCK_OPEN;
    cell.pigment = 0;
    cell.fadeAt = 0.4 + random() * 0.2;
    cell.fadeTo = 0;
  };

  // Dark cells: evenly spread over the upper sides and into the fin.
  const darkTotal = Math.round(1500 * density * (evenDark ? 1.45 : 1));
  for (let index = 1, made = 0; made < darkTotal; index++) {
    const s = 0.03 + 0.95 * fraction(0.5 + index / PLASTIC);
    const u = fraction(0.5 + index / (PLASTIC * PLASTIC));
    if (random() > girth(s) / MAX_GIRTH + 0.25) continue;
    if (u > 0.85 && random() < ((u - 0.85) / 0.15) * 0.7) continue;
    const inFin = finHeight(s) > 0.08 && random() < 0.14;
    const reach = evenDark ? Math.min(2.95, sideReach(s) + 0.95) : sideReach(s);
    const v = inFin ? 0.06 + 0.8 * u : 0.1 + (reach - 0.1) * u;
    const birth = 0.015 + 0.08 * s + random() * 0.03;
    const depart = birth + 0.05 + random() * 0.06;
    const cell = add(MELANOPHORE, inFin ? "fin" : "body", {
      s0: s, s, v0: 0.02, v, birth, depart,
      arrive: depart + 0.16 + 0.12 * random() + (inFin ? 0 : 0.05 * (v / 2.4)),
      pigment: melanin.fill, pigmentAt: depart + 0.03 + random() * 0.05, pigmentSpan: 0.14,
      tint: melanin.tint, size: 0.09 + random() * 0.035,
    });
    if (bars && !inFin && s > 0.2 && v < 1.25 && Math.abs(nearestBar(s) - s) < BAR_HALF * 1.25) {
      cell.fadeAt = 0.52 + 0.06 * s + random() * 0.1;
      cell.fadeTo = 0.05 + random() * 0.09;
    }
    made++;
  }

  if (white) {
    const dark = cells.filter(cell => cell.type === MELANOPHORE);
    // A weighted draw: each cell's chance of slipping through follows freckleWeight.
    const candidates = dark.filter(cell => cell.where === "body" && freckleWeight(cell.s, cell.v) > 0.05)
      .map(cell => ({ cell, key: random() ** (1 / freckleWeight(cell.s, cell.v)) }))
      .sort((a, b) => b.key - a.key);
    const wanted = Math.min(candidates.length, Math.round(freckles * 55 * density));
    for (let i = 0; i < wanted; i++) candidates[i].cell.straggler = true;
    for (const cell of dark) if (!cell.straggler) stall(cell);
  }

  // Yellow cells: start in groups on the back, then spread as bars.
  const yellowTotal = Math.round(760 * density * yellowShare);
  for (let made = 0; made < yellowTotal; made++) {
    const center = BAR_CENTERS[Math.floor(random() * BAR_CENTERS.length)];
    const spread = (random() + random() + random() - 1.5) / 1.5;
    const onHead = random() < 0.12;
    const inFin = !onHead && random() < 0.08;
    const s0 = onHead ? 0.04 + random() * 0.16 : center + spread * 0.006;
    const s = onHead ? s0 : bars
      ? center + Math.max(-1.3, Math.min(1.3, spread * 1.5)) * BAR_HALF * 0.8
      : 0.22 + random() * 0.7;
    const u = random();
    const birth = 0.36 + 0.06 * s + random() * 0.04;
    const depart = 0.47 + 0.05 * s + random() * 0.05;
    const cell = add(XANTHOPHORE, inFin ? "fin" : "body", {
      s0, s, v0: 0.03 + random() * 0.05, v: inFin ? 0.05 + 0.6 * u : 0.08 + 1.2 * u ** 0.9,
      birth, depart, arrive: depart + 0.16 + 0.08 * random(),
      pigment: yellowMade ? 1 : 0, pigmentAt: birth + 0.01, pigmentSpan: 0.08,
      tint: yellowTint, size: 0.074 + random() * 0.026,
    });
    if (white) stall(cell);
  }

  // Shiny cells: appear in place, late. Fewest of the three.
  const shine = SHINE_LEVEL[look.skinIridophores];
  const shinyTotal = Math.round(380 * density * shine);
  const restricted = look.skinIridophores === "mostly-restricted";
  for (let made = 0; made < shinyTotal; made++) {
    const s = restricted ? 0.04 + random() * 0.28 : 0.04 + random() * 0.92;
    const v = restricted ? 0.15 + random() * 0.9 : 0.2 + random() * (sideReach(s) + 0.05);
    const birth = 0.845 + random() * 0.12;
    add(IRIDOPHORE, "body", {
      s0: s, s, v0: v, v, birth, depart: birth, arrive: birth + 0.001,
      pigment: 1, pigmentAt: birth, pigmentSpan: 0.02, tint: SHINE_TINT, size: 0.05 + random() * 0.03,
    });
  }

  // Gill stalks take the same cells as the skin around them, once the gills have grown.
  // For these cells s is the way up the stalk and v the angle around it, measured from
  // the side the filaments hang from.
  const stalkSpot = () => {
    const v = 0.7 + random() * (2 * Math.PI - 1.4);
    return { gill: Math.floor(random() * 3), s0: 0.03, s: 0.03 + 0.82 * random() ** 1.2, v0: v, v };
  };
  if (!white) {
    const darkOnGills = Math.round(260 * density * (evenDark ? 1.45 : 1));
    for (let made = 0; made < darkOnGills; made++) {
      const spot = stalkSpot();
      const birth = 0.5 + random() * 0.08;
      add(MELANOPHORE, "gill", {
        ...spot, birth, depart: birth + 0.01, arrive: birth + 0.1 + 0.14 * spot.s + 0.05 * random(),
        pigment: melanin.fill, pigmentAt: birth - 0.2, pigmentSpan: 0.14,
        tint: melanin.tint, size: 0.072 + random() * 0.028,
      });
    }
    const yellowOnGills = Math.round(170 * density * yellowShare);
    for (let made = 0; made < yellowOnGills; made++) {
      const spot = stalkSpot();
      const birth = 0.56 + random() * 0.06;
      add(XANTHOPHORE, "gill", {
        ...spot, birth, depart: birth + 0.01, arrive: birth + 0.08 + 0.1 * spot.s + 0.03 * random(),
        pigment: yellowMade ? 1 : 0, pigmentAt: birth - 0.1, pigmentSpan: 0.08,
        tint: yellowTint, size: 0.058 + random() * 0.02,
      });
    }
  }
  // A white animal keeps its few shiny cells on the head, which is where the gills are,
  // so the stalks get the same share as the skin beside them.
  const shinyOnGills = Math.round(220 * density * (restricted ? shine * 0.92 / 0.28 : shine));
  for (let made = 0; made < shinyOnGills; made++) {
    const spot = stalkSpot();
    const birth = 0.845 + random() * 0.12;
    add(IRIDOPHORE, "gill", {
      ...spot, s0: spot.s, birth, depart: birth, arrive: birth + 0.001,
      pigment: 1, pigmentAt: birth, pigmentSpan: 0.02, tint: SHINE_TINT, size: 0.045 + random() * 0.025,
    });
  }

  // A cell that never makes pigment is clear, which in life means it cannot be seen. Its outline
  // is drawn while the story is about it, then dims so the finished animal is not veiled by it.
  for (const cell of cells) {
    if (cell.type === IRIDOPHORE || cell.pigment > 0 || cell.fadeTo < 1) continue;
    cell.fadeAt = Math.max(cell.arrive + 0.05, CLEAR_DIMS_AT + 0.06 * cell.seed);
    cell.fadeTo = CLEAR_LEFT;
  }

  return {
    genotype: report.genotype, look, traits: report.traits, notes: report.notes, cells,
    tints: { dark: melanin.tint, yellow: yellowTint },
    gills: { shade: white ? 0 : melanin.fill * (evenDark ? 1 : 0.75), tint: melanin.tint },
    eye: {
      ocular: look.ocularMelanin === "absent" ? 0 : 1,
      ocularTint: look.ocularMelanin === "present-appearance-uncertain" ? [0.3, 0.17, 0.1] : [0.03, 0.03, 0.04],
      ocularUncertain: look.ocularMelanin === "present-appearance-uncertain",
      iris: SHINE_LEVEL[look.irisIridophores],
      irisUncertain: look.irisIridophores === "line-dependent",
    },
    gfp: look.GFP !== "absent",
    bars,
  };
}

/** Where one cell is and how it looks at time t (0 to 1). */
export function cellState(cell, t, out = {}) {
  const travel = ease((t - cell.depart) / Math.max(1e-6, cell.arrive - cell.depart));
  const wander = Math.sin(travel * Math.PI) * cell.sway * 0.012 * Math.sin(cell.seed * 91 + travel * 7);
  out.s = cell.s0 + (cell.s - cell.s0) * travel + wander;
  out.v = cell.v0 + (cell.v - cell.v0) * travel;
  const fade = cell.fadeTo < 1 ? 1 - (1 - cell.fadeTo) * ease((t - cell.fadeAt) / 0.12) : 1;
  out.alpha = ease((t - cell.birth) / 0.035) * fade;
  // A cell sits compact on the crest and opens out its arms as it travels.
  out.open = cell.open * travel;
  out.fill = cell.pigment * ease((t - cell.pigmentAt) / cell.pigmentSpan);
  return out;
}

/** The eye's dark layer grows in place; the ring arrives with the shiny cells. */
export function eyeState(plan, t) {
  return {
    ocular: plan.eye.ocular * ease((t - 0.22) / 0.28),
    iris: plan.eye.iris * ease((t - 0.85) / 0.13),
  };
}

/**
 * Gill buds lengthen, then flush pink with blood whatever the color genes say.
 * Where the animal makes melanin on its skin, that pigment then dulls the red.
 */
export function gillState(t, plan) {
  return {
    growth: ease((t - 0.3) / 0.5),
    flush: ease((t - 0.55) / 0.35),
    shade: (plan ? plan.gills.shade : 0) * ease((t - 0.55) / 0.3),
  };
}

export function stageIndex(t) {
  let index = 0;
  for (let i = 0; i < STAGES.length; i++) if (t >= STAGES[i].at) index = i;
  return index;
}

/** One caption per stage, in plain words, for this animal. */
export function captionsFor(look, freckles = 0) {
  const white = look.skinDistribution !== "broad";
  const lines = [
    "Pigment cells are born on the neural crest, along the top of the back. Each one starts out clear and fills with pigment later.",
    "Dark cells (melanophores) leave first. They spread evenly down the sides and up into the fin.",
    "Yellow cells (xanthophores) gather in clumps along the back.",
    "Where the yellow cells spread, dark cells fade. That makes the baby's bars.",
    "",
  ];
  if (look.melanin === "absent") {
    lines[1] = "Dark cells travel as usual. An albino cannot make melanin, so they stay clear.";
  } else if (look.melanin === "copper-modified") {
    lines[1] = "Dark cells leave first and spread down the sides. In a copper their pigment comes out brown.";
  }
  if (look.darkPattern === "more-uniform") {
    lines[2] = "A melanoid has few yellow cells.";
    lines[3] = "With so few yellow cells the dark cells stay evenly spread: no bars.";
  }
  if (look.yellow.startsWith("strongly-reduced")) {
    lines[2] = "An axanthic has only a few altered yellow cells, and they make no yellow.";
    lines[3] = "Whether bars still form without yellow is not known, so none are drawn.";
  }
  if (white) {
    lines[1] = "In a Lucy the skin lacks a signal the cells need (Edn3). They pile up near the back instead of spreading.";
    lines[2] = "The yellow cells get stuck the same way.";
    lines[3] = freckles > 0
      ? "A few cells slip through and become freckles, mostly along the spine and on top of the head. How many varies by animal; these genes do not set it."
      : "The stuck cells never make pigment. They fade away and the skin stays pale.";
  }
  const shine = {
    present: "Weeks later the shiny cells (iridophores) appear",
    "mostly-restricted": "Weeks later a few shiny cells appear",
    "line-dependent": "Shiny cells depend on which axanthic line this is",
    absent: "No shiny cells form",
  }[look.skinIridophores];
  const ring = {
    present: ", and the eye gets its glittering ring.",
    "line-dependent": ", and so does the eye ring.",
    absent: look.skinIridophores === "absent"
      ? ", so the eye has no glittering ring." : ", and the eye has no glittering ring.",
  }[look.irisIridophores];
  const eye = look.ocularMelanin === "absent" ? " The eye cannot make melanin either, so it stays pale."
    : white ? " The eye's dark layer grows in place, so a Lucy keeps dark eyes." : "";
  lines[4] = shine + ring + eye;
  return lines;
}

/**
 * The captions as single sentences, each with its own slice of the timeline,
 * so they can be shown one at a time. A sentence's share of its stage grows
 * with its length. pace[stage] says how much to slow playback in that stage
 * (1 or less) so that every sentence stays up long enough to read; the very
 * last sentence needs little, because it stays up after the end.
 */
export function storyBeats(captions, seconds) {
  const beats = [];
  const pace = [];
  STAGES.forEach((stage, index) => {
    const last = index === STAGES.length - 1;
    const end = last ? 1 : STAGES[index + 1].at;
    const lines = captions[index].split(/(?<=[.!?])\s+/).filter(Boolean);
    const need = lines.map(line => 1.2 + 0.26 * line.split(/\s+/).length);
    if (last) need[need.length - 1] = Math.min(need[need.length - 1], 1.5);
    const total = need.reduce((sum, value) => sum + value, 0);
    let from = stage.at;
    lines.forEach((text, i) => {
      const to = i === lines.length - 1 ? end : from + (end - stage.at) * need[i] / total;
      beats.push({ stage: index, from, to, text });
      from = to;
    });
    pace.push(Math.min(1, (end - stage.at) * seconds / total));
  });
  return { beats, pace };
}

const READOUT_WORDS = Object.freeze({
  skinDistribution: {
    broad: "cells spread over the sides",
    "strongly-restricted-local-residual-possible": "cells stall near the back; a few may slip through",
  },
  melanin: {
    typical: "made", absent: "none, though the cells still travel", "copper-modified": "brown instead of black",
    reduced: "reduced", "copper-and-hypomelanistic-unresolved": "copper and reduced; the mix is not known",
  },
  yellow: {
    available: "made", "reduced-or-masked": "few yellow cells",
    "strongly-reduced-dietary-yellow-possible": "almost none",
  },
  skinIridophores: {
    present: "appear late", "mostly-restricted": "only a few", absent: "none",
    "line-dependent": "depends on the axanthic line",
  },
  ocularMelanin: {
    present: "dark", absent: "no dark pigment", "present-appearance-uncertain": "pigmented, shade not known",
  },
  irisIridophores: {
    present: "glittering ring", absent: "no ring", "line-dependent": "ring depends on the axanthic line",
  },
});

/** Plain-language rows for the side panel, plus which recessives are carried unseen. */
export function describePlan(plan) {
  const { look, genotype } = plan;
  const word = field => READOUT_WORDS[field][look[field]];
  const carried = [];
  for (const [locus, pair] of Object.entries(genotype)) {
    const [first, second] = pair.split("/");
    if (locus !== "GFP" && first !== second) carried.push(second);
  }
  return {
    rows: [
      ["Skin", word("skinDistribution")],
      ["Dark pigment", word("melanin")],
      ["Yellow pigment", word("yellow")],
      ["Shiny cells", word("skinIridophores")],
      ["Eye", `${word("ocularMelanin")}, ${word("irisIridophores")}`],
      ["Glow", plan.gfp ? "green under blue light" : "none"],
    ],
    carried,
    notes: plan.notes,
  };
}
