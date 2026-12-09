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

Run `npm run browser-test -- --capture` to refresh the screenshots. Run `npm run showcase` with FFmpeg on PATH to capture the 12-second ribbon film, its optional English captions and the animated README preview. Set FFMPEG to choose an alternate FFmpeg executable with libx264 and libwebp_anim. Set BROWSER_PATH to select a Chromium binary for either command.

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

The cached starts are zero-based. For zero-based offset *i*, the displayed human address is *start + i + 1*. The ape address is *start + i + 1* for a forward link and *start + 121 − i* for a reverse link. These are positions in a published alignment. Helix shapes are schematic and the source files contain no base letters.

Run `npm run export` to build the full atlas and the standalone strand viewer. Both open on TB0010. The selector contains the same 293 held-out windows in both editions. To inspect the window for a region already selected in **Matches**, choose **Strands**. From the strand picker, **Chromosome atlas** returns to the region matches.

The default Spiral view uses continuously shaded ribbons and beveled rungs. Atoms shows the heavy atoms and bonds in each repeated motif. Both turn automatically at approximately one revolution every 22 seconds while the document is visible. Reduced motion keeps either view stationary. Drag vertically to browse or horizontally to rotate. Arrow keys, the slider and view-angle buttons also work. Switching representations preserves the camera, selected position and pinned pair.

To rebuild the display geometry, run `python scripts/strand_model.py` in the research environment, followed by `npm run export`. The script retrieves the CC0 PDB 1BNA coordinate file, verifies its SHA-256, fits a screw transform to interior backbone atom coordinates, then places four local base-pair motifs in a shared frame. The fitted rise is 3.385 Å and the twist is 35.19 degrees. Each motif has 41 heavy atoms. Repetition and links between motifs are schematic. Spiral uses the average sugar positions for its cross-section. Chromosome coordinates still come from the separate UCSC catalogs.

Run `node scripts/record-strands.mjs` with FFmpeg on PATH to capture the seven-second rotation and drag, its animated preview and the desktop, atomic, inspect and mobile screenshots. The public website serves the repository root from GitHub Pages. Use `npm start` for the same entry point locally.

The public entry and full offline atlas count eight parsed catalogs plus the first rendered view. The compact offline viewer embeds its catalog in its script and completes the dial on its first draw. The percentage measures completed tasks. To reproduce the loading screenshot, run `npm run browser-test -- --capture-loader`. The test holds one catalog response, captures the dial, then releases that response and checks the reveal. It also checks a failed request, retry, keyboard focus and reduced motion.
