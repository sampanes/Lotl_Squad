# Lab

Experimental prototypes maintained separately from the shop and care pages.

## Squad Up lounge loop

[Listen to the lounge arrangement of *Squad Up*](../static/audio/squad-up-lounge-loop.flac). The 72-second instrumental features soft piano, upright bass and brushes. Enable repeat in your player for continuous playback.

The embryo viewer plays `squad-up-lounge-loop.mp3`, a smaller copy with half a second of wrapped audio at each end so that it loops without a gap. Its sound button is off by default and the file is fetched only after a click. The music softens while the film is paused and stops in a hidden tab. It needs the site or a static server at the repository root; a page opened straight from disk stays silent.

### Idea: the pigment cells are the band

Not built yet. Split the loop into separate instrument tracks and let each kind of pigment cell bring one in:

| Cells | Instrument | Comes in |
| --- | --- | --- |
| Dark (melanophores) | Upright bass | First, as the dark cells leave the crest |
| Yellow (xanthophores) | Soft piano | As the yellow cells gather into groups |
| Shiny (iridophores) | Brushes | Last, as the shiny cells appear |

- Each morph gets its own arrangement: a wild type ends with the full trio, while an animal missing a pigment is missing that player. An albino's dark cells are there without pigment, so its bass could play muted rather than drop out.
- Set each track's volume from the visible pigment in the cell plan at the current time. Scrubbing then moves through the arrangement, and the Dark, Yellow and Shiny chips double as a mixer.
- Start all tracks together, at the same length and tempo, and change only their volumes so they never drift apart.
- Keep a quiet pad or the melody under everything so a morph with little pigment is not silent.
- Needed first: separate bass, piano and brushes recordings of the 72-second loop. The current file is a finished stereo mix.
- The instrument pairing is decoration, not biology, and the page should say so.

## Embryo color viewer

`embryo/` plays how pigment cells spread over a late axolotl embryo for any genotype.

- `genetics/morph-rules.mjs` (the rules engine) says what each cell type can do for a genotype.
- `embryo/plan.mjs` turns that into a storyboard of example cells: where each starts, where it stops and when.
- `embryo/shape.mjs` is the body, drawn by code. It is a stand-in shape, not an anatomical model.
- `embryo/main.mjs` and `embryo/index.html` draw and control it with three.js.

### Open it

Build one file that opens straight from disk:

    node lab/build-single.mjs <output.html>

Or serve this repository folder with any static server and visit `/lab/embryo/`.

Both load three.js 0.170 from jsDelivr, so they need an internet connection.

To enable the public route in a local checkout or release, build the same standalone
page at the app's expected location before starting Waitress:

    node lab/build-single.mjs lab/embryo-built.html

The experimental viewer is served at /lab/embryo/ by default. Set
LOTL_EMBRYO_PATH to a new path ending in a slash before restarting the origin
to move it. The default address then redirects to the new location, preserving
query parameters. The app hashes the two inline scripts and allows the pinned
three.js CDN path only for the viewer. The other site pages retain their
existing content-security policy. Until the standalone file is built, the
route returns 404.

Links can set the starting state, for example `?preset=dirty-lucy&t=0.6&pause=1&view=top`.
Presets: `wild`, `lucy`, `dirty-lucy`, `golden`, `white-albino`, `melanoid`, `copper`, `axanthic`, `mac`, `gfp-lucy`.
Views: `side`, `top`, `close`, `gills`. `still=1` stops the slow camera sway and the caption animation. `freckles=0..1`, `seed=<n>` and `blue=1` are also read.

### The story

`plan.mjs` writes one caption per stage for the chosen animal, and `storyBeats` cuts them into single sentences, each with its own slice of the timeline. The page shows one sentence at a time and plays a stage more slowly when it has more to read, so the film runs about 35 seconds. The space bar plays and pauses.

The colored chips over the timeline are the key to the cell colors and also switch each kind of cell on and off. A cell with no pigment is clear in life. So that it can be seen it is drawn like a glass bead on the skin, with a bright edge toward the light and a soft shadow edge away from it, and it fills in as the pigment arrives. Cells are drawn small and faint while they sit crowded on the crest and open out as they travel, so the crowd at the start, and the cells a Lucy never spreads, read as a line of frost and not as a band of color. A cell that never makes pigment (a dark cell in an albino, a yellow cell in an axanthic) stays drawn while the story is about it, then dims so the finished animal is not veiled by cells nobody could see.

The skin takes on a soft color under the moving dark and yellow cells. Pigment stays inside cells; the color stands for the many more cells a real embryo has than are drawn one by one. A Lucy's freckle is one cell on its own, so it tints only the skin right under it.

### Art

`embryo/assets/` holds the two pieces of art, each stored as a module so the single-file build can carry them.

- **Gills** (`gills.mjs`): the feathery filaments of the three left gills of the rigged model in `assets/axolotl/`, lifted out by `tools/extract_gills.py`. The model's stalks are square beams of a few dozen polygons, so the tool rebuilds each one as a smooth round stalk with the same length and taper and moves the filaments onto it. The viewer mirrors the gills for the other side, sweeps them back and makes them sway.
- **Pigment cells** (`cells.png`, `cells.mjs`): a sheet of 16 cell shapes drawn by `tools/make_cells.py`. The top of that script describes the layout and what each color channel means. A shiny cell is a faint cell body carrying dozens of tiny crystal plates, each leaning its own way, so it glitters as the view turns.

To use hand-made cell art, replace `cells.png` with a picture in the same layout, then run `python lab/embryo/tools/make_cells.py --encode-only`.

The tools need Python with numpy, scipy and Pillow. Run either one again after changing the model or the cell drawing:

    python lab/embryo/tools/extract_gills.py
    python lab/embryo/tools/make_cells.py

### Test it

    node --test lab/embryo/plan.test.mjs

### What is evidence and what is an example

The order of events follows Epperlein and Löfberg (1984, 1990) and Frost and colleagues (1984): dark cells leave the neural crest first and spread evenly, yellow cells gather in groups and then fade the dark cells around them into transverse bars, and shiny cells appear well into the larval stage. The white (Lucy) behavior follows Woodcock and colleagues (2017).

Everything else is an example and is labeled as one on the page:

- Where each cell lands comes from a seed, never from the genes.
- The Lucy freckles dial is illustrative. No modeled locus sets freckle count, and putting the freckles along the spine and on top of the head follows what keepers see, not a cited source.
- Colors are uncalibrated. Copper, hypomelanistic and axanthic shades need reference photos.
- An axanthic is drawn without bars because whether bars form without yellow pigment is not established here.
- Pigment cells on the gill stalks follow the same genotype rules as the skin beside them. How many settle there and when is an example; the cited papers do not describe it. The same goes for skin pigment dulling the red of the filaments.
- The gills are the adult model's gills on an embryo-shaped body, and the blood vessels, heartbeat and light effects are decoration.
