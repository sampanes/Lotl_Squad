import { test } from "node:test";
import assert from "node:assert/strict";
import { LOCI, referenceGenotype, normalizeGenotype, evaluateGenotype, punnettSquare, crossParents } from "./morph-rules.mjs";

const phenotype = (overrides, options) =>
  evaluateGenotype(referenceGenotype(overrides), options).alternatives[0];

test("each recessive heterozygote carries the trait without changing normal appearance", () => {
  const normal = phenotype();
  for (const locus of LOCI.filter(locus => locus.id !== "GFP")) {
    const pair = `${locus.dominant}/${locus.recessive}`;
    const result = evaluateGenotype(referenceGenotype({ [locus.id]: pair }));
    assert.equal(result.traits[locus.trait], false);
    assert.deepEqual(result.alternatives, [normal]);
  }
});

test("leucistic retains ocular pigment and iris reflectors; melanoid removes reflectors", () => {
  const lucy = phenotype({ D: "d/d" });
  assert.equal(lucy.skinDistribution, "strongly-restricted-local-residual-possible");
  assert.equal(lucy.melanin, "typical");
  assert.equal(lucy.ocularMelanin, "present");
  assert.equal(lucy.skinIridophores, "mostly-restricted");
  assert.equal(lucy.irisIridophores, "present");
  const melLucy = phenotype({ D: "d/d", M: "m/m" });
  assert.equal(melLucy.ocularMelanin, "present");
  assert.equal(melLucy.irisIridophores, "absent");
  assert.equal(melLucy.skinIridophores, "absent");
});

test("albino masks copper melanin while preserving the carried genotype", () => {
  const first = evaluateGenotype(referenceGenotype({ A: "a/a", Cu: "cu/cu" }));
  const second = evaluateGenotype(referenceGenotype({ A: "a/a", Cu: "Cu/Cu" }));
  assert.deepEqual(first.alternatives, second.alternatives);
  assert.equal(first.traits.copper, true);
  assert.equal(second.traits.copper, false);
  assert.equal(first.alternatives[0].ocularMelanin, "absent");
  assert.equal(first.alternatives[0].yellow, "available");
  assert.equal(first.alternatives[0].irisIridophores, "present");
  assert.equal(phenotype({ A: "a/a", M: "m/m" }).irisIridophores, "absent");
  assert.equal(phenotype({ A: "a/a", H: "h/h" }).melanin, "absent");
});

test("copper and hypomelanistic interaction does not invent pigment values", () => {
  assert.equal(phenotype({ Cu: "cu/cu" }).melanin, "copper-modified");
  assert.equal(phenotype({ H: "h/h" }).melanin, "reduced");
  assert.equal(phenotype({ Cu: "cu/cu", H: "h/h" }).melanin, "copper-and-hypomelanistic-unresolved");
});

test("axanthic reflection is line-dependent unless melanoid overrides it", () => {
  assert.equal(phenotype({ Ax: "ax/ax" }).irisIridophores, "line-dependent");
  assert.equal(phenotype({ Ax: "ax/ax" }, { axanthicLine: "laboratory" }).irisIridophores, "absent");
  assert.equal(phenotype({ Ax: "ax/ax", M: "m/m" }).irisIridophores, "absent");
  assert.match(phenotype({ Ax: "ax/ax" }).yellow, /dietary-yellow-possible/);
});

test("GFP is independent of skin pigmentation and illumination dependent", () => {
  const gfp = phenotype({ D: "d/d", GFP: "GFP/gfp" });
  assert.equal(gfp.GFP, "excitation-dependent");
  assert.equal(gfp.skinDistribution, "strongly-restricted-local-residual-possible");
  assert.equal(phenotype({ D: "d/d" }).GFP, "absent");
});

test("unknown dominant/recessive allele state produces possible values, no invented odds", () => {
  const dominantUnknown = evaluateGenotype(referenceGenotype({ A: "A/x" }));
  assert.equal(dominantUnknown.completionCount, 2);
  assert.equal(dominantUnknown.alternatives.length, 1);
  assert.deepEqual(dominantUnknown.fields.melanin, ["typical"]);
  const recessiveUnknown = evaluateGenotype(referenceGenotype({ A: "a/x" }));
  assert.deepEqual(recessiveUnknown.fields.melanin, ["absent", "typical"]);
  assert.equal(recessiveUnknown.traits.albino, "unknown");
  assert.equal("probability" in recessiveUnknown, false);
  assert.throws(() => crossParents(referenceGenotype({ A: "A/x" }), referenceGenotype()), /unknown alleles/);
});

test("omitted loci are unknown rather than inferred from appearance", () => {
  assert.equal(normalizeGenotype({ D: "D/d" }).A, "x/x");
  const result = evaluateGenotype({});
  assert.equal(result.completionCount, 3 ** 7);
  assert.deepEqual(result.fields.ocularMelanin, ["absent", "present", "present-appearance-uncertain"]);
  assert.throws(() => normalizeGenotype({ D: "B/b" }), /Invalid allele/);
  assert.throws(() => normalizeGenotype({ unexpected: "A/a" }), /Unknown locus/);
});

test("single-locus Punnett squares return exact 1:2:1 and 1:1 ratios", () => {
  const het = punnettSquare("D", "D/d", "d/D");
  assert.deepEqual(het.cells, [["D/D", "D/d"], ["D/d", "d/d"]]);
  assert.deepEqual(het.outcomes.map(o => o.count), [1, 2, 1]);
  const result = punnettSquare("D", "D/d", "d/d");
  assert.deepEqual(result.outcomes.map(o => o.probability), [0.5, 0.5]);
});

test("albino/copper cross aggregates masked genotypes into 9:4:3 phenotypes", () => {
  const parent = referenceGenotype({ A: "A/a", Cu: "Cu/cu" });
  const result = crossParents(parent, parent);
  assert.equal(result.genotypeOutcomes.length, 9);
  assert.equal(result.phenotypeGroups.length, 3);
  const groups = new Map(result.phenotypeGroups.map(g => [g.phenotype.melanin, g.probability]));
  assert.equal(groups.get("typical"), 9 / 16);
  assert.equal(groups.get("absent"), 4 / 16);
  assert.equal(groups.get("copper-modified"), 3 / 16);
});

test("three-locus MAC cross has eight equally likely genotypes", () => {
  const parent1 = referenceGenotype({ M: "m/m", Cu: "cu/cu", Ax: "ax/ax" });
  const parent2 = referenceGenotype({ M: "M/m", Cu: "Cu/cu", Ax: "Ax/ax" });
  const result = crossParents(parent1, parent2);
  assert.equal(result.genotypeOutcomes.length, 8);
  assert.ok(result.genotypeOutcomes.every(outcome => outcome.probability === 1 / 8));
});

test("maximum independent assortment covers all 2187 fully specified genotypes", () => {
  const allHet = Object.fromEntries(LOCI.map(locus =>
    [locus.id, `${locus.dominant}/${locus.recessive}`]));
  const result = crossParents(allHet, allHet);
  assert.equal(result.denominator, 16384);
  assert.equal(result.genotypeOutcomes.length, 2187);
  assert.equal(result.genotypeOutcomes.reduce((n, g) => n + g.count, 0), result.denominator);
  assert.equal(result.phenotypeGroups.reduce((n, g) => n + g.count, 0), result.denominator);
  for (const { genotype } of result.genotypeOutcomes) {
    const p = evaluateGenotype(genotype, { axanthicLine: "laboratory" }).alternatives[0];
    if (genotype.A === "a/a") {
      assert.equal(p.melanin, "absent");
      assert.equal(p.ocularMelanin, "absent");
    }
    if (genotype.M === "m/m" || genotype.Ax === "ax/ax") {
      assert.equal(p.skinIridophores, "absent");
      assert.equal(p.irisIridophores, "absent");
    }
    if (genotype.D === "d/d") assert.match(p.skinDistribution, /^strongly-restricted/);
  }
});
