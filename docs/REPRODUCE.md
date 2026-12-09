# Reproduce the atlas

The viewer runs offline. Rebuilding the study uses Python 3.9–3.12, curl and Node 22+. Browser checks use Chrome or Chromium. The GitHub workflow runs on Ubuntu 24.04 with Python 3.11.

~~~sh
python3 -m venv work/venv
. work/venv/bin/activate
python -m pip install -r requirements-research.txt
npm ci
npm test
python scripts/evaluate.py
python scripts/verify_study.py
npm run export
npm run browser-test
~~~

The verification script refits the models from the committed catalogs and compares every scored query. To recreate the catalogs too, run the commands below. Raw alignment metadata stays in the ignored work directory. The scripts verify the recorded source digests.

~~~sh
python scripts/prepare.py
python scripts/transfer.py
python scripts/strand_windows.py
python scripts/evaluate.py
python scripts/study.py
npm run export
~~~

## Screenshots and film

Run `node scripts/share-assets.mjs` to rebuild the favicon, Apple touch icon, and link-preview image. The preview captures the live Spiral rendering with the controls hidden.

Run `npm run export` followed by `node scripts/record-readme.mjs` to rebuild the README thumbnail, eight-second MP4 and inline loop. The recording uses the human, zebrafish, chicken and common frog comparison in the SOX2 vertebrate window. It rotates Atoms, switches to Spiral at the same position, drags the strands together and lands on a verified mismatch. The footage is silent and contains no visible text. The same FFMPEG and BROWSER_PATH options apply.

Run `npm run browser-test -- --capture` to refresh the screenshots. Run `npm run showcase` with FFmpeg on PATH to capture the 12-second ribbon film, its optional English captions and the animated README preview. Set FFMPEG to choose an alternate FFmpeg executable with libx264 and libwebp_anim. Set BROWSER_PATH to select a Chromium binary for either command.

Run `npm run browser-test -- --capture-alignment` for the desktop alignment strip and mobile gap example. The test checks keyboard selection, movement in both directions between the strip and viewer, link restoration and opening the gap example offline.

The recording script opens the text-free focus view on region TB0010, human chromosome 4 and bonobo chromosome 3. It traces the selected ribbon, holds the other catalog lines still, then slows the viewer’s switch to the published orientation. It checks that both endpoint spans stay fixed while the strand reverses. The MP4 uses 30 frames per second and the preview uses 15. The visual interpolation represents block orientation.

## Where the measurements live

- [Scoring and metrics](../scripts/study.py) · [Learned costs and assignment](../scripts/matching.py)
- [Weights, fold losses and counts](../data/study.json) · [Held-out predictions](../data/predictions.json)
- [Original source metadata](../data/sources.json) · [Bonobo source metadata](../data/transfer-sources.json)

The [Sight story](SIGHT.md) documents how to reproduce the gene projection, narrated film, captions and illustrated still. The offline exporter embeds the completed film.


## Earlier narrated walkthrough

The 30-second tutorial records the actual RPE65 example. The cursor opens its bonobo match, clicks **Model**, switches to **Published** and opens **Details**. The recording checks the selected query, published orientation, rank and equal target coordinates. The narration uses the same [Piper voice and setup as the sight film](SIGHT.md). Rebuild it with the commands below.

~~~sh
work/voice-env/bin/python scripts/narrate_sight.py --walkthrough work/sight-voice/en_US-ljspeech-high.onnx
node scripts/record-walkthrough.mjs
~~~

The outputs are an H.264 MP4 with narration and switchable English subtitles, a silent animated WebP and a WebVTT caption file. Set FFMPEG or BROWSER_PATH to select a local encoder or Chromium executable.

## Linked DNA strands

Run `python3 scripts/strand_windows.py` to rebuild one 121-position window for each of the 293 held-out queries. The script reuses the checksummed UCSC chain files listed above. Within each query block it picks the window nearest the human midpoint that fits inside a single ungapped chain link. Ties go to the lower human start. Only start coordinates are retained. The model and its inputs are unchanged.

The cached starts are zero-based. For zero-based offset *i*, the displayed human address is *start + i + 1*. The ape address is *start + i + 1* for a forward link and *start + 121 − i* for a reverse link. These are positions in a published alignment. The chains supply the coordinates. A separate display catalog supplies the letters.

Run `npm run export` to build the offline research atlas and the standalone strand viewer. The research atlas opens on **Matches**. Choose **Strands** in its navigation to inspect the selected region. The live site and standalone viewer open the TB0010 strand comparison. The species pickers contain the same 293 held-out windows.

The default Spiral view draws a narrow backbone, pentagonal sugars and low-profile base rings. A depth map casts shadows from the model onto its own surfaces. During inspection, the picked feature and its aligned counterpart keep their colors. The surrounding structure turns gray. The card sits beside the pointer or pinned point. In Atoms, a shared landmark marks the corresponding nucleotide if that base lacks the same atom or bond. Atoms shows the heavy atoms and covalent bonds of the local base-specific motifs. Hovering identifies a base, sugar or phosphate and the atom name when the pointer hits a sphere. Both turn automatically at approximately one revolution every 22 seconds while the document is visible. Reduced motion keeps either view stationary. Drag vertically to browse or horizontally to rotate. Arrow keys and the position slider also work. The difference button jumps between mismatches and the picker shows their locations within the window. Switching representations preserves the camera, selected position and pinned pair.

To rebuild the display geometry, run `python scripts/strand_model.py` in the research environment, followed by `npm run export`. The script retrieves the CC0 PDB 1BNA coordinate file, verifies its SHA-256, fits a screw transform to interior backbone atom coordinates, then places four local base-pair motifs in a shared frame. The fitted rise is 3.385 Å and the twist is 35.19 degrees. Each motif has 41 heavy atoms. Repetition and links between motifs are schematic. Spiral fits a continuous backbone through the average sugar positions. The sugar and base plates follow named ring atoms in each motif. Their thickness, bevels and recesses are illustrative. Dashed segments show the motif’s Watson–Crick contacts. Chromosome coordinates still come from the separate UCSC catalogs.

Run `node scripts/record-strands.mjs` with FFmpeg on PATH to capture the seven-second rotation, linked drag and mismatch jump, its animated preview and the desktop, atomic, focus and mobile screenshots. The script opens a 1280 × 720 viewport at 3× density and checks that WebGL actually draws 3840 × 2160 pixels before recording. The MP4 keeps that resolution at 24 fps. The smaller README preview is 720 pixels wide.

Spiral converts its sRGB swatches to linear light before shading, then converts the result back to sRGB for display. Two reflected studio lights distinguish the satin backbone from the colored bases. A deterministic, mip-filtered surface texture softens the highlights as the model recedes. The real-time drawing buffer is limited to 8,294,400 pixels and the device’s reported limits. The software fallback uses simpler reflections. [Filament material model](https://google.github.io/filament/main/materials.html) · [WebGL rendering practices](https://developer.mozilla.org/en-US/docs/Web/API/WebGL_API/WebGL_best_practices)

The public Vercel site opens directly in the strand viewer. Use `npm start` for the same entry point locally.

The live and standalone strand viewers count five parsed catalogs plus their first render. The offline research atlas counts eleven parsed catalogs plus its first render. To reproduce the loading screenshot, run `npm run browser-test -- --capture-loader`. The test holds one catalog response, captures the dial, then releases that response and checks the reveal. It also checks a failed request, retry, keyboard focus and reduced motion.


### Reference letters in the viewer

Run `python3 scripts/reference_letters.py` to rebuild the display catalog. Its inputs are the frozen 293 windows. For each end of a window the script asks UCSC for the 121 bases in the zero-based, half-open interval. It checks the returned assembly, chromosome or accession, endpoints, alphabet and length. It stores original replies in ignored `work/reference-letters/`, uppercases the letters and verifies the published catalog digest before writing the file. The four assembly identifiers and the SHA-256 of the window coordinates are in the catalog. Both offline editions embed it. [UCSC sequence API](https://genome.ucsc.edu/goldenpath/help/api.html)

The 9 December 2026 snapshot contains 582 distinct intervals and 35,453 aligned position comparisons. All calls were A, C, G or T. Of the comparisons, 624 had different bases, spread over 232 windows. These counts describe the selected atlas windows. Chromosome positions can overlap across species comparisons. The ranker never reads this catalog.

The two physical helices run in their own assembly-forward order. Each rung shows that base and its complement. The letter rows, circular markers and difference count use the reading direction of the left reference, so a minus-strand partner uses the reverse complement. A non-ACGT call would be marked unresolved and excluded from the count. The base plates distinguish one-ring and two-ring bases. Model shapes are schematic.

Run `python3 scripts/reference_letters.py --verify-samples` for an independent check against four versioned GenBank chromosome records. This uses one-based inclusive coordinates and compares all 121 calls at both ends of TB0010, at the chimpanzee end of TC0001 and at the gorilla end of TG0001. [NCBI EFetch conventions](https://www.ncbi.nlm.nih.gov/sites/books/NBK25499/) · [Human chromosome aliases](https://hgdownload.soe.ucsc.edu/goldenPath/hs1/bigZips/hs1.chromAlias.txt)

Rebuild the six-mammal catalog with `python3 scripts/species_windows.py`. The nine-species catalog uses `python3 scripts/vertebrate_windows.py` after installing the range reader. [Acquisition commands, interval sources and assemblies](SPECIES.md)
