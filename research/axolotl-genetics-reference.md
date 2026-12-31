# Axolotl morph genetics

Research reference for Lotl Squad, kept separate from the published website. Compiled December 31, 2026 from [Axolotl Genetics by L. D. Strohl II, Strohl’s Herptiles (2018)](https://docs.google.com/document/d/1kjdtH5JjnsXTe-IvbrT4kRnwCQTeHXTwmcSyUZtV4d4/edit?usp=sharing), with selected molecular findings checked against later scientific literature. Acknowledge his contribution when adapting this material for the website.

Two additional breeder references are pending access and have not been incorporated.

For the subsequent implementation-oriented evidence review, including the axanthic line caveats and genomic locations of the characterized color genes, see [Evidence for the morph rules engine](phenotype-evidence.md).

## What determines an axolotl's appearance?

The familiar morphs arise from changes in the number, distribution, differentiation, and pigment production of three chromatophore classes. Multiple independently inherited traits can combine in an individual. An animal's visible appearance is its phenotype, while the alleles it carries constitute its genotype. Similar-looking animals can have different genotypes, especially when one mutation masks another.

| Chromatophore | Role |
| --- | --- |
| Melanophores | Produce dark melanin pigments, creating the brown or black coloration and dark patterns. Tyrosinase is essential to melanin synthesis. |
| Xanthophores | Supply yellow and orange pigmentation, including pteridines. |
| Iridophores | Reflect light using microscopic guanine crystals. These structural colors give the eyes, gills, and skin their metallic or shimmering highlights. |

Pigment-cell progenitors develop in the neural crest and migrate through the developing embryo. Variation in cell migration and differentiation changes the resulting pattern. The pale underside of many young axolotls reflects this developmental distribution.

## Mendelian inheritance

- An allele is a version of a gene at a particular genomic locus. At a typical diploid autosomal locus, an offspring inherits one allele from each parent.
- Homozygous means the two alleles match. Heterozygous (het) means they differ. A carrier of a recessive morph can appear wild type while passing the recessive allele to offspring.
- Dominance describes the phenotype of a heterozygote. A single functional allele may be sufficient for a normal phenotype, which is one common mechanism behind recessive mutations. Dominant variants are not universally functional or complete, and recessive variants are not universally deletions.
- A simple fully recessive trait with two heterozygous parents has expected offspring genotypes 25% homozygous normal, 50% heterozygous, and 25% homozygous mutant. These are probabilities, not guaranteed counts in a clutch.
- Several loci can interact. Pleiotropy is one locus influencing several traits. Epistasis is one locus changing the phenotype caused by another.
- The axolotl has 14 pairs of chromosomes and a haploid genome of approximately 32 billion base pairs, about ten times the size of the human genome. Repetitive DNA and expanded introns account for much of the size. This does not mean ten times as many protein-coding genes. [Genome sequencing study (2018)](https://www.nature.com/articles/nature25458).

## Core color loci and GFP

Strohl's breeder notation is used here. Letters are practical labels for allele states, not necessarily the formal gene symbols used by researchers. A slash separates the two alleles, and x means unknown or immaterial in the particular example.

| Locus | Normal or dominant allele | Mutant or recessive allele | Molecular evidence and effect |
| --- | --- | --- | --- |
| D | D, typical pigment distribution | d, white | The established laboratory d/d phenotype involves impaired endothelin-3 (edn3) signaling, which disrupts pigment-cell development and migration. |
| A | A, melanin possible | a, albino | The established a/a laboratory phenotype involves tyrosinase (tyr). Melanin is absent; yellow pigment and reflective cells may remain. |
| M | M, typical pigment-cell balance | m, melanoid | Ltk (leukocyte tyrosine kinase) determines the melanoid phenotype. Iridophores are absent, melanophores are increased, and xanthophores may be reduced. |
| Cu | Cu, typical dark pigmentation | cu, copper | A 2024 study identifies Tyrp1 (tyrosinase-related protein 1) as the determinant of the copper mutant. Pigment is lighter and can darken toward brown as animals mature. |
| Ax | Ax, xanthic | ax, axanthic | Axanthic animals have reduced or absent yellow pigment. The laboratory stock-center strain lacks both xanthophores and iridophores. Captive lines described as axanthic may differ. |
| H | H, ordinary melanin levels | h, hypomelanistic | Strohl describes h/h as a recessive reduction in dark pigment; the causal gene is not established by the sources reviewed here. |
| GFP | GFP, fluorescent transgene | gfp, no fluorescent transgene | A green fluorescent protein transgene originally derived from the jellyfish Aequorea victoria. A single copy can produce fluorescence. This is a genetic modification and can coexist with conventional morphs. |

Molecular references: [White and albino molecular genetics (2017)](https://www.nature.com/articles/s41598-017-00059-1), [melanoid Ltk study (2023)](https://www.mdpi.com/2073-4425/14/4/904), [copper Tyrp1 study (2024)](https://pmc.ncbi.nlm.nih.gov/articles/PMC11436669/), and [Axobase laboratory strains](https://www.axobase.org/transgenic_axolotl_lines).

## Morphs and combinations

The formulas below identify only the loci required for the described phenotype. They leave the other loci unspecified. For darker or yellow forms, assume other pigment-altering traits do not change that appearance.

| Morph | Simplified genotype | Appearance and useful distinctions |
| --- | --- | --- |
| Wild type | D/x M/x A/x Cu/x Ax/x H/x | Dark mottling, olive or brown tones, yellow pigment, and reflective highlights. May carry several hidden recessive traits. GFP status is independent. |
| Leucistic (Lucy) | d/d A/x | Pale body and pigmented eyes. A leucistic animal can still produce melanin, including freckles. White results chiefly from altered chromatophore distribution and development. |
| Golden albino | D/x a/a | Yellow or golden coloration from remaining xanthophores. Reflective highlights may be present if iridophores are present. No dark melanin. |
| White albino | d/d a/a | Pale skin, no dark eye or skin melanin. Iridophores may remain. |
| Melanoid | m/m | Dark, more uniform skin and typically no shiny iris ring. Iridophores are missing and the pigment-cell balance shifts toward melanophores. |
| Leucistic melanoid | d/d m/m A/x | Pale body, dark eyes without the reflective iris ring. Combines the white and melanoid traits. |
| Melanoid white albino | d/d m/m a/a | Pale animal without melanin or iridophores. Other pigment traits can be hidden visually. |
| Copper | cu/cu with A/x | Light brown, tan or copper coloration, often with contrasts in pattern. Larvae may have less dark pigmentation than adults. Albinism can conceal the visible copper trait. |
| Axanthic | ax/ax | Loss of yellow coloration. Some juveniles appear gray or purple. Details of pigment cells and health may vary by line. |
| Hypomelanistic | h/h | Lower melanin levels; remaining yellow and reflective cells may be conspicuous. Can appear so pale that visual identification becomes difficult. |
| MAC (melanoid axanthic copper) | m/m ax/ax cu/cu with A/x and usually D/x | Combines three recessive traits. Appearance does not reliably prove the full genotype. |
| GFP morph | GFP/x plus any color genotype | Green fluorescence upon excitation by suitable short-wavelength light, often particularly visible in lighter animals. GFP is independent of the ordinary color designation. |

### Leucistic versus albino

The distinction is biologically important. The white mutation affects the establishment of pigment cells, while albinism changes melanin production. An axolotl with d/d and a functional A allele can retain pigmented eyes. An animal with a/a is albino whatever other morph alleles it carries. A pale animal is therefore not necessarily albino, and more than one genotype can yield a pale albino phenotype.

### Melanoid versus melanistic

Melanoid refers to a specific mutation in axolotls, associated with a shortage of reflective cells and a change in the relative abundance of the other color-cell types. Melanism is a broader descriptive word for unusually dark pigmentation. Ltk research supports the link between this locus and pigment-cell fate. Strohl additionally describes dark eyes without the usual reflective ring and reduced spotting in young melanoids. His claim about very poor vision requires separate validation before publication.

### Copper and changing coloration

The copper mutation is now supported by molecular evidence for Tyrp1. The study reports reduced dark pigmentation early in development and increasing brown coloration with age. Avoid treating the original guide's broader explanation of human red-hair chemistry as an experimentally established description of all copper axolotl pigment chemistry.

### Axanthic and hypomelanistic lines

Strohl discusses potentially distinct axanthic lines, including an older laboratory line associated with shorter survival and bacterial infections and a later captive line recognized around 2013 that he describes as healthier. He also reports green fluorescence in head and joint tissue under short-wavelength light, especially near 400 nm, in some axanthic animals. This observation is separate from an identified GFP transgene.

He dates the appearance of a hypomelanistic trait in domestic stocks approximately to 2015, based on breeder reports. He describes substantial variation in darkness and changes during maturation. Combining hypomelanism with melanoid can remove much of the visual contrast, making an animal resemble a leucistic or albino phenotype.

Keep these line histories, the suggested immune effects of other morph alleles, the fluorescence observation, and the inheritance of hypomelanism attributed to Strohl until additional supporting sources are obtained. Do not universalize health outcomes to all animals sharing a trade morph name.

## Combinations and hidden alleles

- A golden albino carrying two copper alleles still lacks melanin; its copper trait can be visually masked.
- Pale albinos can arise through more than one combination. Strohl discusses d/d a/a, d/d a/a m/m and D/x a/a ax/ax. Reflective eye or skin cells can help distinguish certain combinations, but visual equivalence is possible.
- A melanoid white albino with d/d m/m a/a cu/cu can resemble one with d/d m/m a/a Cu/x. Phenotype alone cannot establish whether both copper alleles are present.
- A D/x m/m a/a ax/ax animal can also appear white because the mutation affecting yellow pigment and albinism together suppress the usual visible coloration.
- A GFP golden albino with many reflective cells can be represented by D/x M/x a/a GFP/x, with remaining loci consistent with that phenotype. The high-iridophore descriptor is not established here as a separate simple Mendelian locus.
- Wild-type animals can carry many recessive alleles simultaneously. A multi-het animal may therefore produce several morphs even if it resembles a conventional wild type.

## Worked inheritance examples

These examples are theoretical, assuming complete dominance, the specified parental genotypes, independent assortment of the loci considered, and equal survival. Actual clutch composition can vary from mathematical expectations. Linkage, variable expression, viability differences, and uncertain parentage can complicate predictions.

### Lucy carrier cross

For D/d × D/d, the four equally probable allele combinations are D/D, D/d, d/D and d/d. The visible expectation is 75% typical pigment distribution and 25% white, when other loci allow those appearances. Half of the whole clutch are expected to be heterozygotes.

For D/d × d/d, expect 50% D/d and 50% d/d. For D/D × d/d, all offspring inherit D/d.

### Multiple recessive traits

For a MAC parent m/m cu/cu ax/ax crossed with a parent M/m Cu/cu Ax/ax, each of these three traits has a 50% chance of being homozygous recessive in an offspring. Under independence, each of the eight combinations has probability 1/8.

| Recessive traits expressed, assuming other loci permit | Probability |
| --- | --- |
| None of the three | 12.5% |
| Melanoid only | 12.5% |
| Copper only | 12.5% |
| Axanthic only | 12.5% |
| Melanoid and copper | 12.5% |
| Melanoid and axanthic | 12.5% |
| Copper and axanthic | 12.5% |
| All three (MAC) | 12.5% |

If exactly one parent also carries one GFP copy and the other lacks it, half of each of these classes is expected to inherit GFP, assuming independent transmission.

Strohl describes a pairing involving a multi-het wild-type animal and a MAC. The example notation labels the albino allele as A/x, which leaves its second allele unknown. A claimed five-locus heterozygote needs explicit confirmation of all five relevant genotypes before calculating those additional crosses. Hypomelanism is another locus to track when known.

### Epistasis and the 9:4:3 phenotype ratio

Cross two A/a Cu/cu animals. At the two independently assorting loci there are sixteen equally probable combinations. The expected distributions are:

| Phenotype, with other loci normal | Fraction | Percentage |
| --- | --- | --- |
| A/x Cu/x, ordinary dark pigmentation | 9/16 | 56.25% |
| a/a regardless of copper genotype, albino | 4/16 | 25% |
| A/x cu/cu, copper | 3/16 | 18.75% |

Because a/a masks copper expression, the four albino genotype combinations are grouped together. The usual two-locus genotype-based 9:3:3:1 phenotype expectation becomes a 9:4:3 ratio in the ordering above. For 160 offspring the expected counts would be 90, 40 and 30 respectively. These are illustrative expectations, not reported breeding results.

## Developmental traits outside color genetics

Strohl also discusses two morphological mutations. These should be described independently of pigment morph names.

- Spastic: the guide describes a recessive trait involving severe curling, impaired swimming and feeding, and vertebral deformities. Early mortality is reported; surviving animals may reach adulthood. Strohl proposes a defect involving cilia as a possible cause, but labels that mechanism as his hypothesis.
- Medusa: the guide describes extra external gill arches, commonly four pairs rather than three. Strohl's preliminary work suggests recessive inheritance with possible modifying effects, and he reports normal feeding and growth in the animals he observed. Inheritance and broader health implications remain unconfirmed in this reference.

Neither developmental trait should be presented as a desirable breeding target without appropriate animal-welfare evidence.

## Editorial notes for Lotl Squad

- Attribute the breeder guide to Strohl and link the original. Use original wording and our own photographs and diagrams.
- Clearly distinguish a color description from a verified genotype. A genotype calculator should represent unknown alleles as unknown rather than silently assuming homozygous wild type.
- Use supporting molecular papers for edn3, tyr, ltk and Tyrp1. Note that evidence for a particular laboratory or captive line does not establish every commercially named line has the same molecular variant.
- Avoid repeating broad oversimplifications from the guide about dominance, gene counts, human hair inheritance or the neural crest generating the brain and spinal cord.
- Keep source-derived observations explicitly attributed when they have not been independently verified. The second and third linked documents are still pending access.
