"""From the repository root, uv run --python 3.12 --with supertonic==1.3.1 tools/moment_voices.py"""
from pathlib import Path
import hashlib
import json
import subprocess as sp
import numpy as np
from supertonic import TTS

root = Path('public/photo')
inventory = root / 'dialogue' / 'credits.json'
published = {e['file']: e for e in json.loads(inventory.read_text()) if 'Kaiku' in e.get('changes', '')} if inventory.exists() else {}
tts = TTS(model='supertonic-3', auto_download=False, intra_op_num_threads=4, inter_op_num_threads=1)


def render(folder, name, text, voice):
    path = root / folder / 'sound'
    path.mkdir(exist_ok=True, parents=True)
    if all((path/(name+"."+ext)).exists() for ext in ("mp3","ogg")): return
    if any('sound/'+name+'.'+ext in published for ext in ('mp3', 'ogg')):
        raise RuntimeError(f'Restore the published Kaiku pair for {name} before generating new voices')
    np.random.seed(int(hashlib.sha256((voice+text).encode()).hexdigest()[:8],16))
    audio, _ = tts.synthesize(text=text, voice_style=tts.get_voice_style(voice_name=voice), lang='fi', total_steps=7, speed=1.02)
    a = audio.flatten()
    assert np.isfinite(a).all() and np.max(np.abs(a))>.01 and len(a)>tts.sample_rate*.4
    a = np.pad(a*(.115/np.sqrt(np.mean(a*a))), (1500,4400))
    cmd=['ffmpeg','-v','error','-y','-f','f32le','-ar',str(tts.sample_rate),'-ac','1','-i','pipe:0']
    for ext, codec in [('ogg','libvorbis'),('mp3','libmp3lame')]:
        cmd += ['-af','alimiter=limit=0.82:level=false:latency=true','-ar','48000','-c:a',codec,'-b:a','80k',str(path/(name+'.'+ext))]
    sp.run(cmd,input=a.astype('<f4').tobytes(),check=True)
    print(voice,name,round(len(a)/tts.sample_rate,2),text,flush=True)

lines = json.loads(sp.check_output(['node','tools/moment-voices.js']))
for row in lines:
    render('dialogue', row['name'], row['fi'], row['name'][:2])

credits = [published.get('sound/'+f.name) or dict(file='sound/'+f.name,title='Finnish minigame dialogue',author='Meanwhile in Tampere project',
                licence='own work',licence_url='',source_url='',changes='Original text synthesised locally with Supertonic 3 presets')
           for f in sorted((root/'dialogue'/'sound').glob('*.*')) if f.suffix in ('.mp3','.ogg')]
inventory.write_text(json.dumps(credits,indent=1,ensure_ascii=False)+'\n')
