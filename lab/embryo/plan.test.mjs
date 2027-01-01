import assert from "node:assert/strict";
import test from "node:test";

import { LOCI, referenceGenotype } from "../../genetics/morph-rules.mjs";
import {
  IRIDOPHORE, MELANOPHORE, STAGES, XANTHOPHORE, buildPlan, captionsFor, cellState, describePlan, eyeState, gillState,
  storyBeats,
} from "./plan.mjs";
import { bodyFrame, finPoint } from "./shape.mjs";

const plan = (overrides = {}, options = {}) => buildPlan(referenceGenotype(overrides), { seed: 3, ...options });
const ofType = (made, type) => made.cells.filter(cell => cell.type === type);
const median = values => [...values].sort((a, b) => a - b)[Math.floor(values.length / 2)];
const endOf = cell => cellState(cell, 1);
const onGills = (made, type) => ofType(made, type).filter(cell => cell.where === "gill");

test("the same seed gives the same example pattern, and a new seed changes it", () => {
  assert.deepEqual(plan().cells, plan().cells);
  assert.notDeepEqual(plan().cells[5], plan({}, { seed: 4 }).cells[5]);
});

test("nothing is visible before the first cell is born", () => {
  for (const cell of plan().cells) assert.equal(cellState(cell, 0).alpha, 0);
});

test("wild type: dark cells spread and darken, yellow bars fade the dark cells under them", () => {
  const made = plan();
  const dark = ofType(made, MELANOPHORE).filter(cell => cell.where === "body");
  assert.ok(median(dark.map(cell => endOf(cell).v)) > 0.5);
  assert.ok(dark.every(cell => endOf(cell).fill === 1));
  const faded = dark.filter(cell => endOf(cell).alpha < 0.2);
  assert.ok(faded.length > 40 && faded.length < dark.length / 2);
  assert.ok(ofType(made, XANTHOPHORE).every(cell => endOf(cell).fill === 1));
  assert.ok(made.bars);
});

test("dark cells set off before yellow cells, and shiny cells come last", () => {
  const made = plan();
  const first = type => Math.min(...ofType(made, type).map(cell => cell.depart));
  assert.ok(first(MELANOPHORE) < first(XANTHOPHORE));
  assert.ok(Math.max(...ofType(made, XANTHOPHORE).map(cell => cell.arrive)) < first(IRIDOPHORE));
});

test("a carrier looks exactly like the non-carrier", () => {
  const carrier = plan({ D: "D/d", A: "A/a", M: "M/m", Cu: "Cu/cu", Ax: "Ax/ax", H: "H/h" });
  assert.deepEqual(carrier.cells, plan().cells);
  assert.deepEqual(describePlan(carrier).carried, ["d", "a", "m", "cu", "ax", "h"]);
});

test("white: cells stall near the back and never finish, but the eye stays dark with its ring", () => {
  const made = plan({ D: "d/d" }, { freckles: 0 });
  for (const cell of ofType(made, MELANOPHORE).concat(ofType(made, XANTHOPHORE))) {
    const end = endOf(cell);
    assert.ok(end.v < 0.25 && end.alpha === 0 && end.fill === 0);
  }
  const onSkin = cell => cell.where !== "gill";
  assert.ok(ofType(made, IRIDOPHORE).filter(onSkin).length < ofType(plan(), IRIDOPHORE).filter(onSkin).length / 4);
  assert.deepEqual(eyeState(made, 1), { ocular: 1, iris: 1 });
  assert.equal(made.bars, false);
});

test("white freckles are an illustrative dial: pigmented stragglers along the spine and on top of the head", () => {
  const none = plan({ D: "d/d" }, { freckles: 0 }).cells.filter(cell => cell.straggler);
  const many = plan({ D: "d/d" }, { freckles: 1 }).cells.filter(cell => cell.straggler);
  assert.equal(none.length, 0);
  assert.ok(many.length > 20 && many.length <= 55);
  for (const cell of many) {
    const end = endOf(cell);
    assert.ok(end.alpha === 1 && end.fill === 1);
  }
  const nearSpine = many.filter(cell => cell.v < 0.45);
  const onHead = many.filter(cell => cell.s < 0.22);
  assert.ok(nearSpine.length > many.length * 0.5);
  assert.ok(onHead.length > many.length * 0.25);
  assert.ok(many.every(cell => cell.v < 0.6 || cell.s < 0.22));
  assert.ok(median(many.map(cell => cell.v)) < 0.4);
  const albino = plan({ D: "d/d", A: "a/a" }, { freckles: 1 }).cells.filter(cell => cell.straggler);
  assert.ok(albino.length > 0 && albino.every(cell => endOf(cell).fill === 0));
});

test("albino: dark cells still travel but hold no melanin, and the eye stays pale", () => {
  const made = plan({ A: "a/a" });
  const dark = ofType(made, MELANOPHORE).filter(cell => cell.where === "body");
  assert.ok(median(dark.map(cell => endOf(cell).v)) > 0.5);
  assert.ok(dark.every(cell => endOf(cell).fill === 0));
  assert.ok(ofType(made, XANTHOPHORE).every(cell => endOf(cell).fill === 1));
  assert.equal(eyeState(made, 1).ocular, 0);
  assert.equal(eyeState(made, 1).iris, 1);
});

test("a cell sits compact on the crest and opens out as it travels; a stuck cell stays compact", () => {
  const dark = ofType(plan(), MELANOPHORE).filter(cell => cell.where === "body");
  for (const cell of dark) {
    assert.equal(cellState(cell, cell.depart).open, 0);
    assert.equal(endOf(cell).open, 1);
  }
  const shiny = ofType(plan(), IRIDOPHORE);
  assert.ok(shiny.every(cell => cellState(cell, cell.birth + 0.01).open === 1));
  const lucy = plan({ D: "d/d" }, { freckles: 1 });
  const stuck = ofType(lucy, MELANOPHORE).concat(ofType(lucy, XANTHOPHORE)).filter(cell => !cell.straggler);
  assert.ok(stuck.length > 1000 && stuck.every(cell => endOf(cell).open > 0 && endOf(cell).open < 0.3));
  assert.ok(lucy.cells.filter(cell => cell.straggler).every(cell => endOf(cell).open === 1));
});

test("a cell that never makes pigment shows its outline during the story, then dims", () => {
  const settled = cell => cell.where === "body" && cell.fadeAt > 0.7;
  const albinoDark = ofType(plan({ A: "a/a" }), MELANOPHORE).filter(settled);
  const axanthicYellow = ofType(plan({ Ax: "ax/ax" }), XANTHOPHORE).filter(settled);
  for (const cells of [albinoDark, axanthicYellow]) {
    assert.ok(cells.length > 50);
    for (const cell of cells) {
      assert.equal(cellState(cell, cell.fadeAt).alpha, 1);
      const end = endOf(cell);
      assert.ok(end.alpha > 0.05 && end.alpha < 0.25 && end.fill === 0);
    }
  }
  // Cells that do make pigment are left alone.
  assert.ok(ofType(plan({ A: "a/a" }), XANTHOPHORE).every(cell => endOf(cell).alpha === 1));
  assert.ok(ofType(plan({ Ax: "ax/ax" }), MELANOPHORE).every(cell => endOf(cell).alpha === 1));
});

test("the plan names the skin colors, and copper or melanoid change them", () => {
  assert.deepEqual(plan().tints.dark, ofType(plan(), MELANOPHORE)[0].tint);
  assert.deepEqual(plan().tints.yellow, ofType(plan(), XANTHOPHORE)[0].tint);
  assert.notDeepEqual(plan({ Cu: "cu/cu" }).tints.dark, plan().tints.dark);
  assert.notDeepEqual(plan({ M: "m/m" }).tints.yellow, plan().tints.yellow);
});

test("melanoid: more dark cells, no bars, no shiny cells and no eye ring", () => {
  const made = plan({ M: "m/m" });
  assert.ok(ofType(made, MELANOPHORE).length > ofType(plan(), MELANOPHORE).length * 1.3);
  assert.ok(ofType(made, MELANOPHORE).every(cell => endOf(cell).alpha === 1));
  assert.ok(ofType(made, XANTHOPHORE).length < ofType(plan(), XANTHOPHORE).length / 4);
  assert.equal(ofType(made, IRIDOPHORE).length, 0);
  assert.equal(eyeState(made, 1).iris, 0);
});

test("axanthic: yellow cells hold no yellow; the laboratory line also loses shiny cells", () => {
  const trade = plan({ Ax: "ax/ax" });
  assert.ok(ofType(trade, XANTHOPHORE).every(cell => endOf(cell).fill === 0));
  assert.ok(trade.eye.irisUncertain && ofType(trade, IRIDOPHORE).length > 0);
  const laboratory = plan({ Ax: "ax/ax" }, { axanthicLine: "laboratory" });
  assert.equal(ofType(laboratory, IRIDOPHORE).length, 0);
  assert.equal(laboratory.eye.iris, 0);
});

test("gill stalks take the same cells as the skin, after the gills have grown", () => {
  const wild = plan();
  for (const type of [MELANOPHORE, XANTHOPHORE, IRIDOPHORE]) {
    const cells = onGills(wild, type);
    assert.ok(cells.length > 20);
    assert.equal(new Set(cells.map(cell => `${cell.side}:${cell.gill}`)).size, 6);
    for (const cell of cells) {
      const end = endOf(cell);
      assert.ok(cell.birth >= 0.5 && end.alpha === 1 && end.fill === 1 && end.s > 0 && end.s < 0.9);
    }
  }
  assert.ok(Math.min(...onGills(wild, IRIDOPHORE).map(cell => cell.birth)) > 0.84);
  const lucy = plan({ D: "d/d" }, { freckles: 1 });
  assert.equal(onGills(lucy, MELANOPHORE).length + onGills(lucy, XANTHOPHORE).length, 0);
  assert.ok(onGills(lucy, IRIDOPHORE).length > 0);
  assert.ok(onGills(lucy, IRIDOPHORE).length < onGills(wild, IRIDOPHORE).length);
  assert.equal(onGills(plan({ M: "m/m" }), IRIDOPHORE).length, 0);
  const albino = plan({ A: "a/a" });
  assert.ok(onGills(albino, MELANOPHORE).length > 20 && onGills(albino, MELANOPHORE).every(cell => endOf(cell).fill === 0));
  assert.ok(onGills(albino, XANTHOPHORE).every(cell => endOf(cell).fill === 1));
});

test("skin pigment dulls the red of the gills only where the animal makes melanin on its skin", () => {
  assert.ok(gillState(1, plan()).shade > 0.5);
  assert.ok(gillState(1, plan({ M: "m/m" })).shade > gillState(1, plan()).shade);
  assert.equal(gillState(0.5, plan()).shade, 0);
  assert.equal(gillState(1, plan({ A: "a/a" })).shade, 0);
  assert.equal(gillState(1, plan({ D: "d/d" })).shade, 0);
  assert.deepEqual(gillState(1), { growth: 1, flush: 1, shade: 0 });
});

test("copper changes the pigment color, and albino hides it", () => {
  const dark = made => ofType(made, MELANOPHORE)[0];
  assert.notDeepEqual(dark(plan({ Cu: "cu/cu" })).tint, dark(plan()).tint);
  assert.equal(dark(plan({ Cu: "cu/cu", A: "a/a" })).pigment, 0);
});

test("GFP is a light effect only: the cells are unchanged", () => {
  const glowing = plan({ GFP: "GFP/gfp" });
  assert.ok(glowing.gfp && !plan().gfp);
  assert.deepEqual(glowing.cells, plan().cells);
});

test("an unknown allele is refused instead of being guessed", () => {
  assert.throws(() => buildPlan({ D: "D/x" }), /every locus/);
});

test("captions follow the animal", () => {
  assert.match(captionsFor(plan().look)[3], /bars/);
  assert.match(captionsFor(plan({ D: "d/d" }).look, 0.5)[3], /freckles/);
  assert.match(captionsFor(plan({ D: "d/d" }).look, 0)[4], /keeps dark eyes/);
  assert.match(captionsFor(plan({ M: "m/m" }).look)[4], /no glittering ring/);
  assert.match(captionsFor(plan({ A: "a/a" }).look)[1], /cannot make melanin/);
});

test("the captions say that a cell starts out clear", () => {
  assert.match(captionsFor(plan().look)[0], /starts out clear and fills with pigment/);
  assert.match(captionsFor(plan({ A: "a/a" }).look)[1], /stay clear/);
});

test("the story shows one sentence at a time, in order, with time to read each", () => {
  const seconds = 30;
  for (const genes of [{}, { D: "d/d" }, { A: "a/a" }, { M: "m/m" }, { Ax: "ax/ax" }]) {
    for (const freckles of [0, 0.6]) {
      const captions = captionsFor(plan(genes).look, freckles);
      const { beats, pace } = storyBeats(captions, seconds);
      assert.equal(beats[0].from, 0);
      assert.equal(beats.at(-1).to, 1);
      beats.forEach((beat, i) => {
        assert.ok(beat.to > beat.from);
        if (i) assert.equal(beat.from, beats[i - 1].to);
        assert.ok(beat.from >= STAGES[beat.stage].at - 1e-9);
        assert.doesNotMatch(beat.text.trim().slice(0, -1), /[.!?]\s/);
      });
      STAGES.forEach((stage, index) => {
        assert.equal(beats.filter(beat => beat.stage === index).map(beat => beat.text).join(" "), captions[index]);
        assert.ok(pace[index] > 0.2 && pace[index] <= 1);
      });
      // Every sentence but the very last stays up long enough to read at an easy pace.
      for (const beat of beats.slice(0, -1)) {
        const shown = (beat.to - beat.from) * seconds / pace[beat.stage];
        assert.ok(shown >= 1.2 + 0.26 * beat.text.split(/\s+/).length - 1e-6, beat.text);
      }
    }
  }
});

test("every one of the 2187 genotypes builds a plan whose cells stay on the body", () => {
  const states = LOCI.map(({ dominant: d, recessive: r }) => [`${d}/${d}`, `${d}/${r}`, `${r}/${r}`]);
  const point = [0, 0, 0];
  let count = 0;
  const visit = (index, genotype) => {
    if (index === LOCI.length) {
      const made = buildPlan(genotype, { seed: count + 1, freckles: 0.5, density: 0.03 });
      for (const cell of made.cells) {
        for (const t of [0.3, 1]) {
          const { s, v, alpha, fill } = cellState(cell, t);
          if (cell.where === "gill") assert.ok([0, 1, 2].includes(cell.gill) && v > 0 && v < 2 * Math.PI);
          else if (cell.where === "fin") finPoint(s, v, true, point);
          else bodyFrame(s, v * cell.side, point, null);
          assert.ok(point.every(Number.isFinite) && s > 0 && s < 1);
          assert.ok(alpha >= 0 && alpha <= 1 && fill >= 0 && fill <= 1);
        }
      }
      assert.equal(describePlan(made).rows.every(([, text]) => typeof text === "string" && text), true);
      count++;
      return;
    }
    for (const pair of states[index]) visit(index + 1, { ...genotype, [LOCI[index].id]: pair });
  };
  visit(0, {});
  assert.equal(count, 2187);
});
