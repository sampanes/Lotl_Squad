/**
 * Qualitative axolotl pigment model, independent of UI and rendering.
 * See research/phenotype-evidence.md for evidence and limits.
 */

export const LOCI = Object.freeze([
  { id: "D", dominant: "D", recessive: "d", trait: "white", gene: "EDN3", chromosome: "3", evidence: "molecular" },
  { id: "A", dominant: "A", recessive: "a", trait: "albino", gene: "TYR", chromosome: "7q", evidence: "molecular" },
  { id: "M", dominant: "M", recessive: "m", trait: "melanoid", gene: "LTK", chromosome: "14q", evidence: "molecular" },
  { id: "Cu", dominant: "Cu", recessive: "cu", trait: "copper", gene: "TYRP1", chromosome: "6p", evidence: "molecular" },
  { id: "Ax", dominant: "Ax", recessive: "ax", trait: "axanthic", gene: null, chromosome: null, evidence: "classical-mendelian-line-dependent" },
  { id: "H", dominant: "H", recessive: "h", trait: "hypomelanistic", gene: null, chromosome: null, evidence: "provisional-breeder-model" },
  { id: "GFP", dominant: "GFP", recessive: "gfp", trait: "GFP", gene: "GFP transgene", chromosome: null, evidence: "line-dependent-transgene" },
].map(Object.freeze));

const LOCUS_BY_ID = new Map(LOCI.map(locus => [locus.id, locus]));
const UNKNOWN = "x";
const AXANTHIC_LINES = new Set(["unspecified", "laboratory"]);

function canonicalPair(locus, first, second) {
  const order = [locus.dominant, locus.recessive, UNKNOWN];
  for (const allele of [first, second]) {
    if (!order.includes(allele)) {
      throw new TypeError(`Invalid allele ${allele} at ${locus.id}`);
    }
  }
  return [first, second].sort((a, b) => order.indexOf(a) - order.indexOf(b)).join("/");
}

/**
 * Every omitted locus is unknown. D/x is not silently converted to D/D.
 * Input pairs may be slash-separated strings or two-element arrays.
 */
export function normalizeGenotype(input = {}) {
  if (!input || typeof input !== "object" || Array.isArray(input)) {
    throw new TypeError("Genotype must be an object keyed by locus");
  }
  for (const id of Object.keys(input)) {
    if (!LOCUS_BY_ID.has(id)) throw new TypeError(`Unknown locus ${id}`);
  }
  return Object.fromEntries(LOCI.map(locus => {
    const raw = input[locus.id] ?? "x/x";
    const pair = typeof raw === "string" ? raw.split("/") : raw;
    if (!Array.isArray(pair) || pair.length !== 2) {
      throw new TypeError(`Expected two alleles at ${locus.id}`);
    }
    return [locus.id, canonicalPair(locus, ...pair)];
  }));
}

/** Explicit reference genotype. This is never inferred from an animal's appearance. */
export function referenceGenotype(overrides = {}) {
  const normal = Object.fromEntries(LOCI.map(locus => {
    const allele = locus.id === "GFP" ? locus.recessive : locus.dominant;
    return [locus.id, `${allele}/${allele}`];
  }));
  return normalizeGenotype({ ...normal, ...overrides });
}

function completePairs(locus, pair) {
  const [first, second] = pair.split("/");
  const alternatives = allele => allele === UNKNOWN
    ? [locus.dominant, locus.recessive] : [allele];
  const options = new Set();
  for (const a of alternatives(first)) {
    for (const b of alternatives(second)) options.add(canonicalPair(locus, a, b));
  }
  return [...options];
}

function* completions(genotype, index = 0, partial = {}) {
  if (index === LOCI.length) {
    yield { ...partial };
    return;
  }
  const locus = LOCI[index];
  for (const pair of completePairs(locus, genotype[locus.id])) {
    partial[locus.id] = pair;
    yield* completions(genotype, index + 1, partial);
  }
}

function expressed(genotype) {
  const traits = {};
  for (const locus of LOCI) {
    const pair = genotype[locus.id].split("/");
    traits[locus.trait] = locus.id === "GFP"
      ? pair.includes(locus.dominant)
      : pair.every(allele => allele === locus.recessive);
  }
  return traits;
}

function optionsFor(options) {
  const axanthicLine = options?.axanthicLine ?? "unspecified";
  if (!AXANTHIC_LINES.has(axanthicLine)) {
    throw new TypeError("Axanthic line must be unspecified or laboratory");
  }
  return { axanthicLine };
}

/**
 * Output categorical render constraints, not RGB values or exact cell counts.
 * Skin distribution, melanin synthesis, yellow pigment and ocular effects
 * are kept separate because they have different genetic dependencies.
 */
function phenotypeOfComplete(genotype, { axanthicLine }) {
  const t = expressed(genotype);
  const melanin = t.albino ? "absent"
    : t.copper && t.hypomelanistic ? "copper-and-hypomelanistic-unresolved"
    : t.copper ? "copper-modified"
    : t.hypomelanistic ? "reduced"
    : "typical";
  const iridophores = t.melanoid || (t.axanthic && axanthicLine === "laboratory")
    ? "absent" : t.axanthic ? "line-dependent" : "present";
  const yellow = t.axanthic ? "strongly-reduced-dietary-yellow-possible"
    : t.melanoid ? "reduced-or-masked"
    : "available";
  return {
    skinDistribution: t.white ? "strongly-restricted-local-residual-possible" : "broad",
    melanin,
    darkPattern: t.albino ? "no-visible-melanin"
      : t.melanoid ? "more-uniform" : "pattern-variable",
    yellow,
    skinIridophores: iridophores === "present" && t.white ? "mostly-restricted" : iridophores,
    ocularMelanin: t.albino ? "absent"
      : t.copper || t.hypomelanistic ? "present-appearance-uncertain" : "present",
    irisIridophores: iridophores,
    gillVascularColor: "independent-of-pigment-mutations",
    GFP: t.GFP ? "excitation-dependent" : "absent",
    cranialFluorescence: t.axanthic || t.hypomelanistic
      ? "reported-in-some-lines" : "not-predicted",
  };
}

function notesFor(traits, { axanthicLine }) {
  const notes = [];
  if (traits.white) notes.push("Residual skin freckles vary; dark ocular pigment can remain.");
  if (traits.albino && (traits.copper || traits.hypomelanistic)) {
    notes.push("Albino masks the melanin effects of copper and hypomelanism.");
  }
  if (traits.axanthic) {
    notes.push(axanthicLine === "laboratory"
      ? "Laboratory axanthic strain: adult skin may retain dietary yellow pigment."
      : "Commercial axanthic lines are not all characterized; reflective pigment is uncertain unless melanoid also removes it.");
  }
  if (traits.hypomelanistic) {
    notes.push("Hypomelanistic inheritance and the extent of pigment reduction are provisional.");
  }
  if (traits.GFP) notes.push("Simple dominant single-insertion GFP model; expression varies by transgenic line.");
  return notes;
}

/**
 * Possible phenotype constraints for an individual. Unknown alleles produce
 * possible values without fabricated probabilities or population frequencies.
 */
export function evaluateGenotype(input, options = {}) {
  const genotype = normalizeGenotype(input);
  const settings = optionsFor(options);
  const values = new Map();
  const traitValues = new Map();
  const notes = new Set();
  const alternatives = new Map();
  let completionCount = 0;
  for (const complete of completions(genotype)) {
    const traits = expressed(complete);
    const phenotype = phenotypeOfComplete(complete, settings);
    for (const [field, value] of Object.entries(phenotype)) {
      if (!values.has(field)) values.set(field, new Set());
      values.get(field).add(value);
    }
    for (const [trait, value] of Object.entries(traits)) {
      if (!traitValues.has(trait)) traitValues.set(trait, new Set());
      traitValues.get(trait).add(value);
    }
    for (const note of notesFor(traits, settings)) notes.add(note);
    alternatives.set(JSON.stringify(phenotype), phenotype);
    completionCount++;
  }
  return {
    genotype,
    traits: Object.fromEntries([...traitValues].map(([field, states]) =>
      [field, states.size === 1 ? [...states][0] : "unknown"])),
    fields: Object.fromEntries([...values].map(([field, states]) =>
      [field, [...states].sort()])),
    alternatives: [...alternatives.values()],
    completionCount,
    notes: [...notes],
    axanthicLine: settings.axanthicLine,
  };
}

function knownPair(locus, pair) {
  const alleles = pair.split("/");
  if (alleles.includes(UNKNOWN)) {
    throw new TypeError(`Cannot calculate exact probabilities with unknown alleles at ${locus.id}`);
  }
  return alleles;
}

/** Four equally likely cells for a single fully specified diploid locus. */
export function punnettSquare(id, firstPair, secondPair) {
  const locus = LOCUS_BY_ID.get(id);
  if (!locus) throw new TypeError(`Unknown locus ${id}`);
  const first = knownPair(locus, normalizeGenotype({ [id]: firstPair })[id]);
  const second = knownPair(locus, normalizeGenotype({ [id]: secondPair })[id]);
  const cells = first.map(a => second.map(b => canonicalPair(locus, a, b)));
  const counts = new Map();
  for (const pair of cells.flat()) counts.set(pair, (counts.get(pair) ?? 0) + 1);
  const outcomes = [...counts].map(([genotype, count]) => ({
    genotype, count, probability: count / 4,
  }));
  return { locus: id, rows: first, columns: second, cells, outcomes };
}

/**
 * Full genotype probabilities under the explicitly labeled independent-
 * assortment model. Integer counts avoid cumulative rounding error.
 * Unknown parental alleles are a separate conditional-analysis problem.
 */
export function crossParents(firstInput, secondInput, options = {}) {
  const first = normalizeGenotype(firstInput);
  const second = normalizeGenotype(secondInput);
  const settings = optionsFor(options);
  const squares = LOCI.map(locus => punnettSquare(locus.id, first[locus.id], second[locus.id]));
  let results = [{ genotype: {}, count: 1 }];
  for (const square of squares) {
    results = results.flatMap(result => square.outcomes.map(outcome => ({
      genotype: { ...result.genotype, [square.locus]: outcome.genotype },
      count: result.count * outcome.count,
    })));
  }
  const denominator = 4 ** LOCI.length;
  const groups = new Map();
  for (const result of results) {
    result.probability = result.count / denominator;
    const phenotype = phenotypeOfComplete(result.genotype, settings);
    const key = JSON.stringify(phenotype);
    if (!groups.has(key)) groups.set(key, { phenotype, count: 0, genotypes: [] });
    const group = groups.get(key);
    group.count += result.count;
    group.genotypes.push(result);
  }
  const phenotypeGroups = [...groups.values()].map(group => ({
    ...group, probability: group.count / denominator,
  }));
  return {
    first, second, squares, genotypeOutcomes: results, phenotypeGroups, denominator,
    assumptions: [
      "Fully specified diploid biallelic loci under independent assortment.",
      "No differential viability or selection; probabilities are at conception.",
      "Hypomelanistic and GFP are simplified provisional/line-dependent models.",
      "Phenotype groups describe categorical appearance, not exact color or spots.",
    ],
    axanthicLine: settings.axanthicLine,
  };
}
