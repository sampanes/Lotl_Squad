# Evidence for the morph rules engine

December 31, 2026. This is the implementation-facing companion to the [genetics reference](axolotl-genetics-reference.md) and [biological visualizer model](morph-visualizer-model.md). It documents the limits of the initial model in [genetics/morph-rules.mjs](../genetics/morph-rules.mjs).

## Status of the modeled traits

The letters in the engine are breeder notation, following Strohl's practical convention. They are not a universal scientific naming scheme. For example, the historical laboratory symbol h has also denoted a limb mutation, so the engine uses H/h only as its expressly defined hobby hypomelanism label. Do not represent an uncharacterized trade morph as a known DNA sequence.

| Trait | Evidence | Location | Consequence for the model |
| --- | --- | --- | --- |
| White, d/d | Molecularly characterized in 2017, including expression defects and rescue experiments | LG3 | Restrict pigment cell distribution in skin. Preserve melanin synthesis and ocular pigmentation where other loci permit. |
| Albino, a/a | Molecularly characterized in 2017. Laboratory allele derived from a tiger salamander, with a 142 bp deletion in tyrosinase; engineered edits reproduced the phenotype. | Chromosome 7q | Disable melanin synthesis, including ocular melanin. Preserve other pigment classes subject to their own rules. |
| Melanoid, m/m | Molecular mapping and genome editing implicate Ltk, reported in 2023. | Chromosome 14q | Remove iris and skin iridophores; shift skin pigmentation toward less patterned dark coloration while reducing the apparent yellow component. |
| Copper, cu/cu | 2024 work identified a Tyrp1 coding deletion and demonstrated a similar phenotype with targeted editing. | Chromosome 6p | Modify melanin coloration and amount when melanin is available. Juvenile and adult appearance differ. |
| Axanthic, ax/ax | Established recessive laboratory phenotype and biochemical studies. The 2024 copper paper still reported its underlying gene as unidentified. | Unresolved here | Restrict yellow pigmentation; loss of iridophores is established in the laboratory line, with commercial-line equivalence unresolved. |
| Hypomelanistic, h/h | Heritability and reduced melanin described by breeders; the 2024 scientific paper acknowledges the trade phenotype. | Unresolved here | Show qualitative reduced melanin, with a provisional inheritance and appearance label. |
| GFP | Transgenic fluorescence; expression depends on the actual construct and integration. | Insertion-dependent | A separate illumination-dependent feature. The two-allele model is appropriate only for a compatible single-insertion line. |

Primary references:

- L. D. Strohl II, [Axolotl Genetics (2018)](https://docs.google.com/document/d/1kjdtH5JjnsXTe-IvbrT4kRnwCQTeHXTwmcSyUZtV4d4/edit?usp=sharing).
- Woodcock and colleagues, [Identification of mutant genes and introgressed tiger salamander DNA in the laboratory axolotl (2017)](https://www.nature.com/articles/s41598-017-00059-1).
- [TYR reference-genome annotation at NCBI](https://www.ncbi.nlm.nih.gov/gene/138528009).
- [Leukocyte tyrosine kinase (Ltk) is the Mendelian determinant of the axolotl melanoid color variant (2023)](https://www.mdpi.com/2073-4425/14/4/904).
- [Tyrp1 is the Mendelian determinant of the axolotl copper mutant (2024)](https://www.nature.com/articles/s41598-024-73283-1).
- [Ambystoma Genetic Stock Center mutant descriptions](https://ambystoma.uky.edu/education/mutant-genes/) and [Axobase reference strains](https://axobase.org/transgenic_axolotl_lines).

These results give strong support for treating white, albino, melanoid and copper as independently assorting in the simple calculator because their characterized loci are on different chromosomes. The engine still states independent assortment as an assumption for the full seven-locus model. Linkage for the unlocated traits or a particular GFP integration has not been established here.

## Distinguish pigment cells from their contents

The classic axanthic studies help resolve a misleading simplification in many hobby guides. The absence of a mature yellow-pigment phenotype does not establish that the embryo produced no xanthophore precursors. Electron microscopy and biochemical work found occasional altered cells and a loss of pteridine pigments. Possible mechanisms included an early differentiation or pigment synthesis defect.

The stock-center axanthic description also records absent iridophores, while its strain notes describe some yellow appearance from diet-derived riboflavin. Thus an axanthic animal should not automatically be rendered as perfectly grayscale. The trade label alone cannot identify the precise laboratory allele or predict every reflective detail. The engine has two explicit axanthic profiles: unspecified commercial line and laboratory reference.

References: [Axanthic phenotype analysis (1986)](https://paperity.org/p/45259826/the-pigmentary-system-of-developing-axolotls-iv-an-analysis-of-the-axanthic-phenotype), [Historical axolotl mutant gene catalogue](https://ambystoma.uky.edu/genetic-stock-center/newsletters/Older_archive/Issues-1-12/archive/Issue%201/13-14mutant%20genes.pdf), [AGSC strains](https://ambystoma.as.uky.edu/education/axolotl-strains/). Strohl's proposed distinctions between historical and newer axanthic lines require further genotype and phenotype evidence.

Similarly, the melanophore lineage is not directly equivalent to visible melanin. An albino can have pigment-cell lineages lacking the dark pigment. The melanoid mutation changes relative pigment-cell contributions, so albino and melanoid can be simultaneously expressed without producing a black animal.

## Development and lighting

The early larval skin and adult skin have different chromatophore composition and yellow-pigment chemistry. Melanophores become apparent early; iridophores are present later. The 2024 copper experiments also found a more yellowish appearance earlier in development and increased brown pigmentation with maturity.

These observations prohibit one universal RGB value per locus. The first engine produces categorical render constraints and leaves age, pigment intensity, spot locations, dietary appearance, camera/lighting and reference calibration to later stages.

Sources: [Developmental chromatophore study (1984)](https://pubmed.ncbi.nlm.nih.gov/6470605/), [Copper validation and age-dependent images (2024)](https://pmc.ncbi.nlm.nih.gov/articles/PMC11436669/).

The copper paper also mentions hypomelanistic cranium fluorescence and increased iridophore appearance in the trade phenotype called starburst. This provides scientific acknowledgment of their appearance, but not a demonstrated causal gene or inheritance model. Strohl describes similar cranial fluorescence in axanthic lines. Keep this observation distinct from GFP transgene fluorescence. Neither the commercial starburst label nor cranial glow should be assigned a new Mendelian locus without evidence.

## Rules for the calculator

- All seven input loci accept two alleles. An omitted locus or x means unknown. A reference genotype with all non-mutant states is explicit and available for starting a preview, but is not inferred from a particular animal's appearance.
- A heterozygote with a recessive allele can have the same representative appearance as the homozygous normal animal. The carrier status remains visible in the results.
- A partially unknown genotype is expanded to its possible fully specified genotypes. The engine returns alternative phenotype constraints without probabilities. For example, A/x assures melanin synthesis is possible but leaves carrier status uncertain; a/x may be an ordinary carrier or albino.
- A full cross calculates integer counts for all per-locus Punnett squares, combines them under independent assortment, and reports both genotype outcomes and appearance categories. Total counts use 4^7 = 16,384 gamete pairs. An all-heterozygous cross can produce 3^7 = 2,187 distinct offspring genotypes.
- Unknown parent alleles require a conditional-analysis feature before exact offspring probabilities are possible. The initial engine explicitly rejects them for a full cross.
- Probabilities are at conception and do not predict the fraction surviving to adulthood. The model has no data for differential viability, non-Mendelian inheritance, uncertain construct dosage, linkage or modifier loci.
- An appearance category is a qualitative rule output, not a guarantee of identical visible animals. The engine exposes all hidden genotype combinations. Reports of line-dependent cranial fluorescence remain separate from ordinary pigment and GFP.

## Implementation handoff

The pure JavaScript module can later be imported into a web UI. It has no rendering or external dependencies. It exposes locus metadata, genotype normalization, an explicit reference genotype, individual phenotype evaluation, single-locus Punnett squares and a multi-locus cross.

The initial render contract consists of skin distribution, melanin, dark pattern, yellow pigment, skin iridophores, ocular melanin, iris iridophores, independent vascular gill color, GFP and reported cranial fluorescence. For each of these fields the possible values remain separate. A frontend must not turn an uncertain state into an unqualified numerical pigment color.

Run the independent tests with:

    node --test genetics/morph-rules.test.mjs

In a Windows sandbox that restricts child process creation, Node 24 can run the same suite with:

    node --test --test-isolation=none genetics/morph-rules.test.mjs

The automated suite includes the complete 2,187-genotype set under the simple independent model, known masking and carrier behavior, single-locus Punnett squares and the 9:4:3 albino/copper phenotype example. Passing those tests confirms arithmetic and encoded rules, not experimental validation of every visual phenotype.

## Still to investigate

- The two additional breeder documents require access.
- Locate experimental inheritance data for the particular commercial hypomelanistic and axanthic lines to be modeled, including whether separate lines cross-complement.
- Seek mutation-confirmed or breeder-pedigree-confirmed reference images of juvenile and adult copper, axanthic, hypomelanistic, MAC and albino combinations. Calibrate eye and gill appearances separately.
- Examine evidence for iridophore quantity modifiers, mosaicism, piebald patterning and other trade names. Do not introduce a single-locus toggle solely from a commercial name.
- Determine whether orange/red pigments beyond the known reference xanthophore contributions require separate visual controls. In gills, vascular appearance should remain independent of melanin and yellow pigment.
