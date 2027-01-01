"""Run from project root with uv run --python 3.12 --with supertonic==1.3.1 tools/voices.py"""
from pathlib import Path
import subprocess as sp, json, hashlib, sys
import numpy as np
from supertonic import TTS

root = Path('public/photo')
credits = root / 'tramride' / 'credits.json'
entries = json.loads(credits.read_text())
published = {Path(e['file']).stem for e in entries if 'Kaiku' in e.get('changes', '')}
tts = TTS(model='supertonic-3', auto_download=False, intra_op_num_threads=4, inter_op_num_threads=1)
def render(folder, name, text, voice='F5'):
    if name in published: return
    path = root / folder / 'sound'
    path.mkdir(exist_ok=True, parents=True)
    if len(sys.argv)>1 and name not in sys.argv[1:]: return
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

stops = json.loads(sp.check_output(['node','--input-type=module','-e',"import {STOPS} from './src/tramnet.js';console.log(JSON.stringify(Object.values(STOPS).flatMap(l=>l.stops)))"]))
for n in sorted(set(stops)):
    key='n_'+n.lower().replace('ä','a').replace('ö','o').replace(' ','')
    render('tramride',key,'Seuraava pysäkki, '+('Tays' if n=='TAYS' else n)+'.')
for k,t in dict(l_1w='Linja yksi, Lentävänniemi.',l_1e='Linja yksi, Tays.',l_3w='Linja kolme, Sorin aukio.',l_3e='Linja kolme, Hervantajärvi.',last='Päätepysäkki. Kiitos matkasta.',station='Huomio. Juna saapuu raiteelle. Pysykää turvaviivan takana.').items():
    render('tramride',k,t)
for key,(fi,en) in json.loads(Path('src/dialogue.json').read_text()).items():
    for voice in ['F1','F2','F3','F4','M1','M2','M3','M4','M5']:
        render('tramride',voice+'_'+key,fi,voice)

# Keep the asset inventory in sync even for selective re-renders.
example = dict(next(e for e in entries if e['file'] == 'sound/F1_hi.mp3'),
               changes='Original text synthesised locally with Supertonic 3 presets F1–F4 and M1–M5')
known = {e['file'] for e in entries}
for clip in sorted((credits.parent / 'sound').glob('[FM][1-5]_*.*')):
    key = 'sound/' + clip.name
    if key not in known and clip.suffix in ('.mp3', '.ogg'):
        entries.append(dict(example, file=key))
credits.write_text(json.dumps(entries, indent=1, ensure_ascii=False)+'\n')
