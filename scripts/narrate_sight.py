"""Generate film narration and caption timings with a local Piper voice."""
import argparse
import json
import wave
from pathlib import Path
from piper import PiperVoice, SynthesisConfig

root = Path(__file__).resolve().parents[1]
parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument("voice", type=Path, help="path to en_US-ljspeech-high.onnx")
parser.add_argument("--walkthrough", action="store_true", help="narrate the README walkthrough")
args = parser.parse_args()
out = root / "work" / ("walkthrough-voice" if args.walkthrough else "sight-voice")
out.mkdir(parents=True, exist_ok=True)
voice = PiperVoice.load(args.voice)
script = "scripts/walkthrough.json" if args.walkthrough else "src/sight/story.json"
story = json.loads((root / script).read_text())
audio = bytearray()
rate = voice.config.sample_rate
timestamps = []
for cue in story:
    start = len(audio) / (rate * 2)
    audio.extend(bytes(2 * round(0.38 * rate)))
    for chunk in voice.synthesize(cue.get("spoken", cue["text"]), SynthesisConfig(length_scale=1.0)):
        audio.extend(chunk.audio_int16_bytes)
    audio.extend(bytes(2 * round(0.58 * rate)))
    timestamps.append(dict(start=start, end=len(audio)/(rate * 2), scene=cue["scene"], text=cue["text"]))
with wave.open(str(out / "narration.wav"), "wb") as file:
    file.setparams((1, 2, rate, 0, "NONE", ""))
    file.writeframes(audio)
(out / "timeline.json").write_text(json.dumps(timestamps, indent=2) + "\n")
print("Narration seconds", round(timestamps[-1]["end"], 2))
