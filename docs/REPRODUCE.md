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
python scripts/evaluate.py
python scripts/study.py
npm run export
~~~

## Screenshots and film

Run `npm run browser-test -- --capture` to refresh the screenshots. Run `npm run showcase` with FFmpeg on PATH to capture the 12-second silent film and the animated WebP used in the README. Set FFMPEG to choose an alternate FFmpeg executable with libx264 and libwebp_anim. Set BROWSER_PATH to select a Chromium binary for either command.

The recording script opens the working viewer, enters its text-free focus view, and operates the same controls as the interactive app. It shows a reverse interval on chromosome 4 and the two swapped bonobo partners on chromosome 10. Frames advance at 24 fps. The preview uses the same frames at 12 fps.

## Where the measurements live

- [Scoring and metrics](../scripts/study.py) · [Learned costs and assignment](../scripts/matching.py)
- [Weights, fold losses and counts](../data/study.json) · [Held-out predictions](../data/predictions.json)
- [Original source metadata](../data/sources.json) · [Bonobo source metadata](../data/transfer-sources.json)

The [Sight story](SIGHT.md) documents how to reproduce the gene projection, narrated film, captions and illustrated still. The offline exporter embeds the completed film.
