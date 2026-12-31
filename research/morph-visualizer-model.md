# Axolotl morph visualizer — biological model

Research and design specification, December 31, 2026. Companion to [Axolotl morph genetics](axolotl-genetics-reference.md). This is a research artifact for planning the interactive phenotype viewer and breeding calculator. It does not change the website. The two additional shared Strohl documents still require access.

The initial [JavaScript rules engine](../genetics/morph-rules.mjs) and its [evidence review](phenotype-evidence.md) now encode the qualitative pigment effects and independent-assortment probabilities described here. A first visual prototype, an embryo view of the pigment cells spreading, is in the [lab](../lab/README.md). The adult renderer is a separate later stage.

## 1. Model the process, then the appearance

The intended interaction is to select two alleles at each locus and watch the animal's likely phenotype change. Users can also select two parents, see their Punnett squares and inspect the possible offspring phenotypes. A genotype constrains the biological appearance, but the exact location of every spot, shade, and reflective fleck cannot be inferred from these loci alone.

For each selected genotype, resolve the following in order:

1. Determine which recessive traits are expressed and whether a fluorescent transgene is present.
2. Determine which skin pigment cells develop, migrate and persist.
3. Determine which pigments those cells can make, and which reflective structures are present.
4. Resolve eye pigmentation independently from the skin distribution.
5. Choose a representative appearance appropriate to the animal's age, with a reproducible pattern variation.
6. Apply ordinary lighting and, when selected, excitation lighting for fluorescence.

The same phenotype computation will be used for both single-animal preview and offspring groups. Keep genotype, biological effects and rendering settings distinct.

## 2. Where pigmentation comes from during development

### Neural crest and skin

The neural crest is an embryonic population of cells at the dorsal margins of the developing neural tube. It is close to the future spinal cord but is not the vertebral column. The migrating objects are pigment-cell precursors and developing pigment cells. Melanin is a pigment synthesized inside cells, and there is no literal stream of melanin traveling out of the spinal cord.

Axolotl trunk neural crest cells travel along a dorsolateral route between the superficial tissues and developing segmented muscle. Other neural crest derivatives take other routes. For skin pigment, the important consequence is that cells originating near the dorsal neural tube can populate the flanks, dorsal fin and other regions. Larval patterning involves organization of melanophores and xanthophores into groups; the exact route and timing differ between cell types. Iridophores become prominent later. This is a spatial developmental process, not a universal dark stripe or a simple top-to-bottom paint gradient.

Sources: [Trunk neural crest cell migration in axolotl embryos](https://anatomypubs.onlinelibrary.wiley.com/doi/10.1002/dvdy.21039), [Larval pigment pattern formation](https://pubmed.ncbi.nlm.nih.gov/2368640/), [Premigratory chromatophore groups](https://pubmed.ncbi.nlm.nih.gov/28305101/), [Developmental pigment-cell study](https://pubmed.ncbi.nlm.nih.gov/6470605/).

### The three pigment cell types

| Cell type | Biological feature | Visual representation |
| --- | --- | --- |
| Melanophore | Melanin pigment absorbs light. | Dark pigment pattern with variation in density and color. |
| Xanthophore | Yellow and orange pigments, including pteridines. | Warm yellow component and mottling, independent of dark pigment. |
| Iridophore | Reflective intracellular purine crystals, including guanine. | Small angle-dependent metallic highlights, not white spots painted into the base color. |

The chromatophore populations and their appearance change during development. Adult coloration can differ from larval coloration; diet-derived pigments also contribute to some yellow appearance. [Axolotl chromatophores during development](https://pubmed.ncbi.nlm.nih.gov/6470605/).

### White/leucistic is a distribution and developmental effect

In the established white mutant, recessive d/d affects the edn3 gene. The environment through which pigment cells migrate fails to support normal development and distribution. Experiments restoring Edn3 in the epidermis restored melanophore distribution and improved xanthophore migration. The animal retains the ability to synthesize melanin if its tyrosinase pathway is functional.

Art implication: suppress most skin pigment, preserving the possibility of limited localized pigment on the head, gill stalks, legs and tail. Do not force every leucistic to be completely blank white. A pattern seed or clearly labeled illustrative freckling control can vary these residual patches. Do not pretend its exact distribution is calculated from d/d.

Sources: [Molecular identification of the white mutation](https://www.nature.com/articles/s41598-017-00059-1), [Ambystoma Genetic Stock Center mutant descriptions](https://ambystoma.uky.edu/please-cite-the-sgp-sal-site/12-educationresources/9-mutant-genes).

## 3. The eye needs its own rules

An eye is more than one colored circle. Pigmented tissue at the back of the eye, the iris and the reflective ring around the pupil are distinct components.

- The retinal pigment epithelium (RPE) develops from the optic neuroepithelium, rather than being supplied by migrating cutaneous chromatophores. This explains why eliminating much of the skin pigmentation need not eliminate ocular melanin. [Vertebrate RPE development](https://pmc.ncbi.nlm.nih.gov/articles/PMC1564434/).
- The salamander iris can contain melanophores, xanthophores and iridophores. A white axolotl can retain these iris pigment cells despite having few skin chromatophores. [Review of axolotl pigmentation](https://ijdb.ehu.eus/article/pdf/8877441#page=1).
- Melanoid axolotls lack iris iridophores. Experimental Ltk disruption reproduced loss of iris iridescence and the dark skin pattern. [Ltk melanoid research](https://www.mdpi.com/2073-4425/14/4/904).
- Albino a/a disrupts melanin synthesis in both skin and eyes. Eyes become pale or pinkish/reddish, with the amount of visible reflection dependent on remaining pigment and lighting. A pale albino eye can still contain reflective iridophores if other loci permit them.

### Eye appearance examples

| Genotype pattern | Ocular melanin | Iris iridophore ring | Representative appearance |
| --- | --- | --- | --- |
| A/x M/x, ordinary wild type | Present | Present | Dark pupil and reflective ring. |
| d/d A/x M/x, Lucy | Present | Usually present | Dark eye, often shiny ring, pale surrounding skin. |
| A/x m/m, melanoid | Present | Absent | Uniformly dark, button-like eye. |
| d/d A/x m/m, leucistic melanoid | Present | Absent | Dark button-like eye on a pale animal. |
| a/a M/x, ordinary albino | Absent | Can remain | Pale/pinkish ocular tissue with reflective iris components. |
| a/a m/m, melanoid albino | Absent | Absent | Pale/pinkish eye without metallic iris ring. |
| ax/ax, laboratory axanthic | Depends on A locus | Absent in the reference stock | Dark/pale eye according to other loci; commercial line behavior requires verification. |
| cu/cu A/x | Altered pigment pathway | Depends on M and Ax loci | Variable copper-colored eye pigmentation; validate against actual copper photos before setting a fixed hue. |
| h/h A/x | Reduced dark pigment is reported | Depends on other loci | Lighter eye possible; exact ocular effect uncertain. |

The viewer should retain physical corneal reflections even when iris iridophores are absent. A real glossy eye may have a bright lighting catchlight regardless of morph. This must not be confused with the genetically controlled metallic iris ring.

For pale eyes, preserve pupil geometry and a transparent optical surface. The visible pupil color depends on what is seen through the pupil, ocular pigmentation and scene lighting. Avoid drawing each albino eye as a glowing red disc. Keep the extent of pigment loss in copper and hypomelanistic eyes as an explicit unresolved calibration item.

## 4. Other anatomy and separate visual layers

The pink/red of the gills includes blood seen through superficial vascular tissue. A white or albino animal can therefore retain vivid pink or red gills even with little or no melanin. Do not implement color-layer removal as removal of blood color. Gill stalk pigmentation and filament vascular coloration deserve separate material controls. [Axolotl vascular visualization including gills](https://pmc.ncbi.nlm.nih.gov/articles/PMC5608450/); [breeder observations on gill coloration](https://www.axolotlcentral.com/post/axolotl-color-morphs-guide).

Prepare region masks for head/face, dorsal trunk, flanks, underside, limbs, tail/fin, gill stalks, gill filaments, iris and posterior ocular pigment. Each region can have separate control of pigment-cell distribution. A basic neutral tissue material supplies the translucent pale base and underlying vascular tone. The three chromatophore contributions are independently controllable. Keep surface reflections and subsurface appearance separate from pigment.

GFP should be an excitation-dependent fluorescence effect. It is visible with appropriate illuminating wavelengths, especially where ordinary pigmentation does not strongly absorb the exciting or emitted light. It is not a constant green paint texture or a glow in complete darkness. [Research GFP axolotls shown under blue light](https://www.youtube.com/watch?v=Uleb3MlZ4JU).

An adult morphology, juvenile morphology and hatchling appearance cannot be treated as identical models with only scale changed. Developmental differences in pigment patterns, gill and fin proportions, and cell composition deserve consideration separately from the Mendelian color traits. Start calibration with a standardized juvenile or young adult view, then add age-dependent variants after collecting references.

## 5. Gene-to-phenotype rule matrix

These are qualitative effects, with no invented percentages for pigment density.

| Expressed trait | Skin distribution | Dark melanin | Yellow/orange | Iridescence | Eye | Evidence |
| --- | --- | --- | --- | --- | --- | --- |
| d/d white | Strong suppression and localized residual pigment | Synthesis retained if A permits | Skin coverage strongly reduced | Skin coverage strongly reduced | Ocular pigment and iris ring can remain | Molecular evidence, high |
| a/a albino | Other distribution rules still operate | Absent | Retained if other traits permit | Retained if other traits permit | Melanin absent | Molecular evidence, high |
| m/m melanoid | Dark cells more uniformly distributed | Increased relative melanophore representation when synthesis is possible | Reduced or visually masked; not automatically zero | Absent | Reflective iris ring absent | Molecular evidence, high |
| cu/cu copper | No general white-like migration gate | Modified/lighter pigmentation when A permits | Retained if other loci permit | Retained if other loci permit | Copper eye appearance needs calibration | Molecular evidence for Tyrp1, qualitative ocular detail incomplete |
| ax/ax axanthic | Line-dependent | Retained unless another locus blocks it | Strongly reduced; dietary yellow may remain | Laboratory strain lacks iridophores; other lines need confirmation | Line-dependent reflective ring | Laboratory stock description, commercial variant uncertainty |
| h/h hypomelanistic | No established general migration gate | Reduced | Retained if other loci permit | Retained if other loci permit | Potentially lighter | Breeder observations, causal gene unconfirmed here |
| GFP present | No universal change of cell migration | No universal change | No universal change | No universal change | Excitation-dependent fluorescence possible | Established transgene, line/expression-dependent |

References for the matrix: [edn3 and tyr](https://www.nature.com/articles/s41598-017-00059-1), [ltk](https://www.mdpi.com/2073-4425/14/4/904), [Tyrp1](https://pmc.ncbi.nlm.nih.gov/articles/PMC11436669/), [Axobase strains](https://www.axobase.org/transgenic_axolotl_lines), [AGSC strains and diet-derived pigment](https://ambystoma.as.uky.edu/education/axolotl-strains/), and [Strohl's 2018 genetics reference](https://docs.google.com/document/d/1kjdtH5JjnsXTe-IvbrT4kRnwCQTeHXTwmcSyUZtV4d4/edit?usp=sharing).

### Combination rules

1. The albino allele removes melanin wherever applicable. It takes precedence over copper, hypomelanistic, and any increased melanin production from melanoid. The animal still carries these other genotypes and may transmit them.
2. Apply the white allele as a skin distribution/development modifier separately from the eye pigment rules. Albino white and leucistic white can therefore look similar in the body but differ in eyes.
3. Melanoid affects relative pigment-cell representation and blocks iridophores. Its increased melanophore representation cannot restore a pigment that the albino pathway cannot make.
4. Copper and hypomelanism modify melanin appearance/amount when synthesis remains possible. Their combined numerical effects are unknown and should not be fabricated by multiplying fixed color values.
5. Axanthic reduces yellow pigmentation and, in the laboratory reference strain, removes iridophores. Do not automatically assign the same behavior to every trade-line axanthic.
6. Render GFP independently with an illumination setting.
7. Preserve all genotype fields even where an expressed allele has its visual effects concealed by another.

## 6. Punnett squares and unknown genotypes

For each normal diploid locus, the user selects states such as A/A, A/a or a/a. A/X or x/x indicates uncertainty and is never silently interpreted as A/A. The first release can generate exact probabilities for fully specified, simple Mendelian cases.

Seven modeled biallelic loci produce 3^7 = 2,187 possible unordered fully specified genotypes for one animal, assuming a simple two-state GFP inheritance model. Their visual appearances overlap extensively. A parent heterozygous at all seven independently assorting loci has 128 possible gamete allele combinations, so a two-parent calculation can have 16,384 equally weighted gamete pairings before aggregation. This is manageable for a browser-side calculator.

The visible controls should show the genotype and the phenotype effect side by side. For example, clicking A/a instead of A/A should change the carrier label and future offspring probabilities while preserving the expected visual pigmentation. Clicking a/a should alter the visual preview, remove melanin, and explain why some other selected traits are masked.

For unknown parent genotypes, show possible results conditional on the unknown allele (or ask for known genotype information). Do not manufacture population frequencies or exact probabilities when there is no evidence to assign priors. The simple calculator assumes complete dominance and independent assortment; if linkage is established for a particular pair of loci, the corresponding inheritance logic needs linkage information before reporting unconditional independent-assortment probabilities.

Keep individual genotype probabilities, phenotype-group probabilities, and representative visual appearance separate. Two offspring with different genotypes can have identical-looking previews. Selecting a cell or result group should expose masked alleles and the basis of the calculation.

## 7. Reference cases to verify before creating assets

| Fixture | Required appearance check |
| --- | --- |
| All normal alleles | Mottled dark/olive skin with yellow and iridescent details; reflective iris. |
| Heterozygous only at any single recessive locus | Same representative appearance as corresponding homozygous normal; carrier state differs. |
| d/d, A/x, M/x | Pale body, dark eye, reflective ring may remain; freckles variable. |
| d/d, A/x, m/m | Pale body with dark eye lacking the iris ring. |
| a/a, D/x, M/x | Golden/pale yellow skin, no dark melanin, reflective details if permitted; pale eyes. |
| d/d, a/a, M/x | Pale body, pale eye, iris reflectors can remain. |
| d/d, a/a, m/m | Pale body, pale eye, no iris ring. |
| m/m, A/x, D/x | Darker, comparatively uniform appearance; no iridophore glints in skin or iris. |
| cu/cu, A/x | Brown/copper pigment with reference-calibrated colors. |
| cu/cu, a/a compared with Cu/Cu, a/a | No copper-derived dark coloration in either; genotype still records copper. |
| ax/ax, A/x | Gray/cool reference phenotype, with line-specific yellow and reflectance behavior. |
| m/m cu/cu ax/ax, A/x | MAC combination; validate against identified breeder photography rather than invent an exact shade. |
| Any of the above with GFP | Ordinary-light appearance largely follows its underlying morph; green fluorescence when suitable excitation is selected. |

Arithmetic reference cases: D/d × D/d yields 25/50/25 genotype probabilities; D/d × d/d yields 50/50. In an A/a Cu/cu × A/a Cu/cu cross, an albino phenotype masks copper and produces 9/16 ordinary, 4/16 albino and 3/16 copper assuming other loci are normal and assortment is independent.

## 8. Open research before committing to visual fidelity

- Access and review the two additional shared documents, preferably in their original form with figures and captions.
- Obtain age-labeled, genotype-confirmed photographs for every fixture, especially copper eyes, hypomelanistic eyes, MAC, leucistic melanoid, and white albino combinations. Photographs of known individuals from Lotl Squad are valuable anchors; note any uncertain genotypes rather than assigning them from appearance.
- Determine which axanthic line(s) the interactive tool intends to model and whether their effects on iridophores differ. Collect current research on the molecular cause and health effects of those lines.
- Establish how reliably breeder labels such as dirty Lucy, blue-gilled Lucy, high iridophore, and hypomelanistic describe heritable variants versus appearance, modifiers or variation in a known genotype.
- Calibrate base tissue hue, gill perfusion, translucent skin, age-related changes, and lighting against actual animals. Use white-balanced photos where available. Avoid treating camera color as absolute biological color.
- Separate unknown and variable characteristics from Mendelian rules in any visualizer. A reproducible example should be plainly labeled an illustrative predicted phenotype.
- Keep the reference matrix versioned as research. Prioritize agreement on these biological effects before creating meshes, textures, shaders or the website interface.
