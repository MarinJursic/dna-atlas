# Seeing in dim light

Your eyes take time to adjust when you walk into a dark room. RPE65 helps cells behind the retina recycle material used by the eye’s light sensors. That human gene gives us a reason to compare a particular stretch of chromosome 1. [MedlinePlus Genetics](https://medlineplus.gov/genetics/gene/rpe65/) · [National Eye Institute](https://www.nei.nih.gov/research-and-training/research-labs-and-branches/molecular-mechanisms-section)

## What is measured?

| Evidence | Region or result |
| --- | --- |
| Human gene | NCBI Gene 6121, CHM13 v2.0, NC_060925.1. The source places RPE65 at 68,306,207–68,327,339 inclusive on the minus strand. |
| Human block supplied to the model | TB0003, chromosome 1, [49,826,648, 70,442,549) |
| Published bonobo block | Paternal assembly GCA_028858825.2, chromosome 1, CM054460.2, [156,309,156, 176,923,431), reverse mapping |
| Model choice | TB0003, first of five bonobo regions. The exact-length control also chose it. |
| Projection within that block | 21,047 of 21,133 human bases aligned in 25 pieces, spanning [158,421,390, 158,442,454) on bonobo. |

The NCBI source uses one-based inclusive coordinates. The atlas and projection use zero-based, half-open intervals. The script clips the human annotation to each ungapped link in the published reverse chain and converts its bonobo endpoints back to forward coordinates. The bonobo span includes gaps between aligned pieces. It is an alignment-based projection of the human annotation. An independently annotated bonobo transcript or a measurement of vision would answer different questions.

The model had already been scored when this gene was selected as an illustration. Gene names and functions never enter its features. The two chapter markers show the human annotation and its projected position in the larger matched blocks. The ribbon interpolates the block endpoints and illustrates the published orientation. [NCBI Gene 6121](https://www.ncbi.nlm.nih.gov/gene/6121) · [Pinned annotation fields](../data/sight-annotation.json) · [UCSC alignment release](https://cglgenomics.ucsc.edu/february-2024-t2t-apes/) · [Pinned bonobo chain source](../data/transfer-sources.json)

## Rebuild the projection

Run from the root. The first command uses the pinned gene annotation and verifies the checksum on the published chain. The second also checks the annotation against NCBI’s current Datasets record.

~~~sh
python3 scripts/sight.py
python3 scripts/sight.py --check-source
~~~

## Rebuild the film and illustrated still

The eye portrait and cutaway are original generated illustrations used as teaching aids. The renderer moves light through the schematic eye and builds the chromosome surface from the two interval endpoints. Its twist follows the published strand. It uses no biological sequence. The film has spoken English, a switchable English subtitle track and no burned-in lettering.

The narration uses the Piper LJSpeech high voice. The voice repository lists MIT and the voice card identifies its training dataset as public domain. The model files stay in the local work directory. [Piper voice release](https://huggingface.co/rhasspy/piper-voices/tree/7e394cbe8861b97c4b4bccbae60f2ce57dcd916f/en/en_US/ljspeech/high) · [Voice card](https://huggingface.co/rhasspy/piper-voices/blob/7e394cbe8861b97c4b4bccbae60f2ce57dcd916f/en/en_US/ljspeech/high/MODEL_CARD) · [LJ Speech](https://keithito.com/LJ-Speech-Dataset/)

Use Node 22+, Chrome, FFmpeg with libx264 and AAC, and a Python environment that supports Piper. The committed media plays without these tools. Piper synthesis can vary slightly across runs, so regenerate the timing, film, still and offline edition together.

~~~sh
npm ci
python3 -m venv work/voice-env
work/voice-env/bin/python -m pip install piper-tts==1.3.0
mkdir -p work/sight-voice
voice_revision=7e394cbe8861b97c4b4bccbae60f2ce57dcd916f
voice_base="https://huggingface.co/rhasspy/piper-voices/resolve/$voice_revision/en/en_US/ljspeech/high"
for asset in en_US-ljspeech-high.onnx en_US-ljspeech-high.onnx.json; do
  curl -fLsS "$voice_base/$asset" -o "work/sight-voice/$asset"
done
work/voice-env/bin/python scripts/narrate_sight.py work/sight-voice/en_US-ljspeech-high.onnx
node scripts/film-sight.mjs
npm run export
npm run browser-test
~~~

Set FFMPEG or BROWSER_PATH to select a specific encoder or browser. The spoken script is in src/sight/story.json. The two source illustrations are stored under src/sight. The README still includes labels so it can also be shared on its own.
