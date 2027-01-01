"""Generate private Finnish NPC takes. Never write into public/ or replace F5.

Install the studio client in ~/.config/kaiku and run kaiku.py login first.
Example: python3 tools/kaiku_voices.py --cast F1=ID M1=ID --lines hi coffee buns
Omit --lines for all dialogue. Listen to the staged takes, then repeat with
--activate to enable those cached takes on the local dev server.
"""
import argparse
from concurrent.futures import ThreadPoolExecutor
import array
import hashlib
import json
from pathlib import Path
import re
import subprocess
import sys
import time
import wave

ROOT = Path(__file__).resolve().parents[1]
CACHE = Path.home() / ".cache/meanwhile-in-tampere/kaiku"
DIALOGUE = json.loads((ROOT / "src/dialogue.json").read_text(encoding="utf-8"))
SLOTS = ("F1", "F2", "F3", "F4", "M1", "M2", "M3", "M4", "M5")


def delivery(key):
    group = key.rstrip("0123456789")
    if key in ("car3", "run4", "drone4"):
        return "scared", 0.32
    if group == "car" or key == "late":
        return "angry", 0.38
    if group in ("hi", "bye", "dog", "fan", "vendor") or key in ("drone2", "run5", "buns", "walked"):
        return "happy", 0.35
    if key in ("bikes", "drone", "lost", "tram", "run2"):
        return "confused", 0.30
    if group in ("food", "see"):
        return "neutral", 0.35
    return "conversational", 0.32


def settings(key, voice, mode, seed):
    mood, intensity = delivery(key)
    return dict(text=DIALOGUE[key][0], voice=voice, mode=mode, seed=seed,
                mood=mood, intensity=intensity, guidance=1.5)


def take_dir(options):
    data = json.dumps(options, sort_keys=True).encode()
    return CACHE / "takes" / hashlib.sha256(data).hexdigest()[:24]


def render(client, options, folder):
    folder.mkdir(parents=True, exist_ok=True)
    job = folder / "job.json"
    if not job.exists():
        for attempt in range(10):
            try:
                result = client.call("jobs", options)
                break
            except ValueError as exc:
                if "HTTP 429" not in str(exc) or attempt == 9:
                    raise
                time.sleep(3)
        job.write_text(json.dumps(dict(id=result["id"], settings=options), ensure_ascii=False))
    ident = json.loads(job.read_text())["id"]
    wav = folder / "source.wav"
    if not wav.exists():
        (folder / "pending.wav").unlink(missing_ok=True)
        client.download(ident, folder / "pending.wav", 900)
        (folder / "pending.wav").replace(wav)
    encode(wav, folder)


def encode(wav, folder):
    # Find only the outer edges of the voice. Keep breaths and internal pauses.
    with wave.open(str(wav)) as src:
        rate = src.getframerate()
        if (rate, src.getnchannels(), src.getsampwidth()) != (44100, 1, 2):
            raise ValueError(f"Unexpected audio format in {wav}")
        samples = array.array("h", src.readframes(src.getnframes()))
    step = rate // 100
    peaks = [max(map(abs, samples[i:i+step])) for i in range(0, len(samples), step)]
    threshold = max(100, max(peaks, default=0) * 0.012)
    active = [i for i, peak in enumerate(peaks) if peak >= threshold]
    if len(active) < 24:
        raise ValueError(f"Empty or too short: {wav}")
    start = max(0, active[0] - 8) / 100
    end = min(len(samples) / rate, (active[-1] + 16) / 100)
    if not 0.45 <= end-start <= 10:
        raise ValueError(f"Check duration: {wav}")
    # Match the Supertonic dialogue level while leaving headroom for lossy codecs.
    filters = (f"atrim=start={start}:end={end},asetpts=PTS-STARTPTS,highpass=f=70,"
               f"afade=t=in:d=0.015,afade=t=out:st={end-start-0.04}:d=0.04")
    cmd = ["ffmpeg", "-nostdin", "-hide_banner", "-nostats", "-y", "-i", str(wav)]
    stats = subprocess.run(cmd + ["-af", filters + ",loudnorm=print_format=json",
                                  "-f", "null", "-"], capture_output=True, check=True, text=True).stderr
    level = float(re.search(r'"input_i"\s*:\s*"([^"]+)"', stats)[1])
    if not -55 < level < 0:
        raise ValueError(f"Check loudness: {wav}")
    # A light noise reduction and downward expansion keep the room tone out of pauses.
    filters += (f",volume={-18.5-level:.2f}dB,aresample=48000,afftdn=nr=8:nf=-38:gs=5,"
                "agate=threshold=0.015:ratio=1.55:range=0.32:attack=4:release=110,"
                "alimiter=limit=0.80:level=false:latency=true,apad=pad_dur=0.045")
    cmd += ["-v", "error"]
    for ext, codec in (("ogg", "libvorbis"), ("mp3", "libmp3lame")):
        cmd += ["-af", filters, "-c:a", codec, "-b:a", "80k", str(folder / ("pending." + ext))]
    subprocess.run(cmd, check=True)
    for ext in ("mp3", "ogg"):
        (folder / ("pending." + ext)).replace(folder / ("take." + ext))


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--cast", nargs="+", required=True, help="F1=voiceID M1=voiceID ...")
    parser.add_argument("--lines", nargs="+", choices=list(DIALOGUE), default=list(DIALOGUE))
    parser.add_argument("--seed", type=int, default=73)
    parser.add_argument("--mode", choices=("clip", "embedding"), default="embedding")
    parser.add_argument("--activate", action="store_true", help="Use cached takes only, without contacting Kaiku")
    args = parser.parse_args()
    cast = {}
    for pair in args.cast:
        slot, _, voice = pair.partition("=")
        if slot not in SLOTS or slot in cast or not voice:
            parser.error(f"Invalid or duplicate speaker slot {slot!r}")
        cast[slot] = voice
    if len(set(cast.values())) != len(cast):
        parser.error("Choose distinct voices for each slot")
    if not args.activate:
        sys.path.insert(0, str(Path.home() / ".config/kaiku"))
        from kaiku import Client, DEFAULT
        client = Client(DEFAULT)
        ids = {v["id"] for v in client.call("voices")}
        if not set(cast.values()) <= ids:
            parser.error("Unknown voice ID. Check kaiku.py voices.")
    active = CACHE / "active.json"
    selected = json.loads(active.read_text()) if active.exists() else {}
    tasks = []
    for key in dict.fromkeys(args.lines):
        for slot, voice in cast.items():
            name = slot + "_" + key
            options = settings(key, voice, args.mode, args.seed)
            folder = take_dir(options)
            if not all((folder / f"take.{ext}").is_file() for ext in ("mp3", "ogg")):
                if args.activate:
                    parser.error(f"Render {name} before activating")
                tasks.append((options, folder))
            selected[name] = folder.name
    if tasks:
        # Keep one job on the GPU and at most two waiting, leaving capacity for the studio.
        def process(task):
            options, folder = task
            render(Client(DEFAULT), options, folder)
            print("Ready", folder.name, options["text"], flush=True)
        with ThreadPoolExecutor(max_workers=3) as pool:
            list(pool.map(process, tasks))
    if args.activate:
        tmp = active.with_suffix(".tmp")
        tmp.write_text(json.dumps(selected, indent=2, sort_keys=True))
        tmp.replace(active)


if __name__ == "__main__":
    main()
