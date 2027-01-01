"""Builds public/credits.json, the list behind "Credits" in the game, from every public/photo/<folder>/credits.json.

    npm run credits              writes public/credits.json

The run stops when anything has no licence or no source."""
import datetime, json, os, re, sys
ROOT = os.path.normpath(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')); PUB = ROOT + '/public'; PHOTO = PUB + '/photo'
NEVER = set()
def rd(p): return json.load(open(p, encoding='utf8'))
def text(p): return open(p, encoding='utf8').read()
def stop(m): sys.exit('build_credits: ' + m)

# ---------------------------------------------------------------- one spelling for names, licences and change notes
LICENCE = [('by-sa/4.0', 'CC BY-SA 4.0'), ('by-sa/3.0', 'CC BY-SA 3.0'), ('by/4.0', 'CC BY 4.0'), ('by/3.0', 'CC BY 3.0'), ('by/2.5', 'CC BY 2.5'), ('by/2.0', 'CC BY 2.0'), ('zero/1.0', 'CC0 1.0'), ('opendata-licence-cc40', 'CC BY 4.0'), ('odbl/1-0', 'ODbL 1.0')]
OWN = 'Own work'
def licence(e):
    u = re.sub(r'/deed\.\w+$', '/', (e.get('licence_url') or '').strip()).replace('http://creativecommons', 'https://creativecommons')
    if u.startswith('https://creativecommons') and not u.endswith('/'): u += '/'
    return next((n for k, n in LICENCE if k in u), e['licence']), u
MAPS = r' \((?:[^()]*\bmaps?|ambientCG|Poly Haven|3D model)\)$'  # "(normal map)", "(Poly Haven)"
def title(t):
    while re.search(MAPS, t): t = re.sub(MAPS, '', t)
    t = re.sub(r'\s*\.(jpe?g|png|svg|webm|ogv|ogg)$', '', t, flags=re.I).strip(); return t if ' ' in t else t.replace('_', ' ')
def change(c):
    c = re.sub(r'^Cut [\d.]+-[\d.]+ s', 'Cut', c or ''); c = re.sub(r'; converted to \w+$', ', converted', c); c = re.sub(r' from seconds [\d.-]+', '', c).replace('LODs', 'levels of detail').replace('webp', 'WebP')
    return (c[:1].upper() + c[1:]).rstrip('. ')
def author(a):
    a = re.sub(r'^((?:video recorder|sound recorder|photographer)[,:] )+', '', re.sub(r' \(Poly Haven\)$', '', a), flags=re.I)
    a = re.sub(r'^(Sounds of Changes / Työväenmuseo Werstas) / [^:]+: (.+?)\.?$', r'\2 (\1)', a)
    return {'ambientCG.com': 'ambientCG', 'City of Tampere / Tampereen kaupunki': 'City of Tampere (Tampereen kaupunki)', 'made for this project': 'Made for this project'}.get(a, a)

# ---------------------------------------------------------------- map data: each publisher is named once, with every use
DATA = [  # key, part of the source link, what was done with it
    ('osm', 'openstreetmap.org/copyright', 'Streets, buildings, water, rail and names selected, simplified and turned into 3D shapes, masks and lists'),
    ('nls', 'maanmittauslaitos.fi', 'Laser points filtered and turned into ground, roof shapes, bridge decks, water levels and single trees'),
    ('cop', 'COP-DEM', 'Smoothed and thinned for the distant landscape; also the height of a few buildings'),
    ('reg', 'tampereen-rakennukset', 'Joined to the map outlines; only year and wall material kept, no ids or addresses'),
    ('ir', 'tampereen-infrapunailmakuva', 'Reduced to a mask that tells conifers from broadleaved trees'),
    ('lay', '47c5c754', 'Reduced to a list of mapped buildings that no longer stand')]
USES = {'woods': 'the woodland density tiles', 'aerial': 'the aerial images', 'facades': 'the building fronts', 'citymodel': 'the landmark models'}
WORDS = [('osm', 'OpenStreetMap'), ('nls', 'National Land Survey'), ('reg', 'Building register'), ('lay', 'rakennusten_osat')]
def provider(u): return next((k for k, s, _ in DATA if s in (u or '')), None)
def expand(e, folder, sources):
    """Splits an entry that names several sources: (single sources, keys of map data publishers)."""
    if ' + ' in e['title'] and sources:
        cols = {k: e[k].split(' + ') for k in ('title', 'author', 'licence_url', 'source_url')}; n = len(cols['title'])
        even = [dict({k: v[i] for k, v in cols.items()}, licence='') for i in range(n)] if all(len(v) == n for v in cols.values()) else [None] * n
        parts = [sources.get(t) or even[i] or stop(f'{folder}/sources.json does not describe "{t}"') for i, t in enumerate(cols['title'])]
        return [p for p in parts if not provider(p['source_url'])], {provider(p['source_url']) for p in parts} - {None}
    if ';' in e['author']:
        keys = {k for k, w in WORDS if w in e['title'] + e['author']}
        if not keys: return [e], set()  # several people behind one work
        return ([dict(e, author='made for this project', licence=OWN, licence_url='', source_url='')] if 'this project' in e['author'] else []), keys
    k = provider(e.get('source_url')); return ([], {k}) if k else ([e], set())

# ---------------------------------------------------------------- sections of the page
SECTIONS = {'aerial': 'Aerial images', 'facades': 'Building fronts', 'landmarks': 'Landmark buildings', 'models': 'People, vehicles and street objects', 'surfaces': 'Surfaces, plants and sky', 'sounds': 'Sounds and moving water'}
def section(folder, file, own):
    if folder == 'citymodel': return 'landmarks' if own else 'surfaces'
    if folder == 'models' and not file.startswith('trees/'): return 'models'
    return {'aerial': 'aerial', 'facades': 'facades', 'reference': 'sounds'}.get(folder, 'surfaces')
FUSED = 'Fused from several surveys; shadows, vehicles, people and tree crowns removed, gaps filled, colours evened, moved to the game grid'
FRONT = 'Cropped, straightened, retouched and evened in light; people, vehicles, trees and signs painted out where possible; some turned into repeating tiles with hand-drawn window masks'
FREE = 'Resized, cropped, recoloured, joined in atlases or simplified, partly combined with generated detail'

def collect(folders, world):
    prov, uses, works = {}, {}, {}
    for e in world:
        k = provider(e['source_url']) or stop('unknown world data source ' + e['title']); prov.setdefault(k, e); uses.setdefault(k, [])
    for f in folders:
        p = f'{PHOTO}/{f}/sources.json'; sources = {s['title']: s for s in rd(p)['sources']} if os.path.exists(p) else {}
        for e in rd(f'{PHOTO}/{f}/credits.json'):
            if e['file'].startswith('(shared)'): continue  # credited by the folder that holds the file
            if (e.get('licence') or '').startswith('own work'): e = dict(e, licence=OWN, licence_url='', source_url='')
            if not e.get('licence') or 'NOT STATED' in e['licence']: stop(f'{f}: no licence for {e["file"]}')
            singles, keys = expand(e, f, sources)
            for k in keys:
                if k not in prov: stop(f'{f}: map data source "{k}" is missing from the world credits')
                if f in USES and USES[f] not in uses[k]: uses[k].append(USES[f])
            for s in singles:
                own = s['licence'].startswith(OWN); name, url = licence(s); t = title(s['title'])
                if own and not e['file'].endswith('.glb'): continue  # tables and generated textures of this project
                if not own and not (s.get('source_url') or '').startswith('http'): stop(f'{f}: no source link for {e["file"]}')
                w = works.setdefault((s['source_url'], re.sub(r'\W', '', t).lower()), {'sec': section(f, e['file'], own), 'by': author(s['author']), 'lic': (OWN if own else name, url), 'title': t, 'url': s['source_url'], 'ch': []})
                if w['lic'] != (OWN if own else name, url): stop(f'{f}: "{t}" has two licences, {w["lic"]} and {(name, url)}')
                w['title'] = max(w['title'], t, key=lambda x: x.count(' '))
                c = change(e['changes'])
                if c and c not in w['ch']: w['ch'].append(c)
                if 'b89f7ffb' in s['source_url']: w['note'] = 'The record of the city also says: Copyright © 2018 BLOM.'
                elif s['source_url'].endswith('tampere.fi/geoserver/wms') or 'service level' in s['licence']: w['note'] = 'Licence stated for the map service of the city as a whole.'
    return prov, uses, works

def map_section(prov, uses):
    gs = []
    for k, _, what in DATA:
        if k not in prov: continue
        e = prov[k]; n, u = licence(e); w = {'title': e['title'], 'url': e['source_url']}
        if e.get('licence_note'): w['note'] = 'Licence stated for the data service of the city as a whole, not for each layer.'
        gs.append({'author': e['author'], 'licence': {'name': n, 'url': u}, 'changed': what + '.' + (' Also used for ' + ' and '.join(', '.join(uses[k]).rsplit(', ', 1)) + '.' if uses[k] else ''), 'works': [w]})
    return {'id': 'map', 'title': 'Map, terrain and city data', 'groups': gs}

def photo_section(sid, works):
    by = {}
    for w in works: by.setdefault((w['by'], w['lic']), []).append(w)
    gs = []
    for (a, (name, url)), ws in by.items():
        every = list(dict.fromkeys(c for w in ws for c in w['ch'])); g = {'author': a, 'licence': {'name': name, 'url': url}, 'works': []}
        one = None if name == OWN else {'aerial': FUSED, 'facades': FRONT}.get(sid) or (FREE if sid == 'surfaces' and name == 'CC0 1.0' else None) or ( '. '.join(every) if len(every) <= 4 else None)
        if one: g['changed'] = one + '.'
        urls = {}
        for w in ws: urls.setdefault(w['url'], []).append(w)
        for u, l in urls.items():
            names = [w['title'] for w in l]; pre = os.path.commonprefix(names); pre = pre[:pre.rfind(' ') + 1]
            if u and len(l) > 4 and pre: l = [dict(l[0], title=pre.strip() + ': ' + ', '.join(sorted(n[len(pre):].replace('avatar ', '').replace('_', ' ') for n in names)))]  # parts of one collection
            for w in sorted(l, key=lambda w: w['title'].lower()):
                q = {'title': w['title']}
                if u: q['url'] = u
                if w.get('note'): q['note'] = w['note']
                if not one and name != OWN and w['ch']: q['changed'] = '. '.join(w['ch']) + '.'
                g['works'].append(q)
        g['works'].sort(key=lambda q: q['title'].lower()); gs.append(g)
    rank = lambda g: (g['licence']['name'] == OWN, g['licence']['name'] == 'CC0 1.0', g['licence']['name'].startswith('Public'), -len(g['works']), g['author'].lower())
    out = {'id': sid, 'title': SECTIONS[sid], 'groups': sorted(gs, key=rank)}
    notes = [g.get('changed') for g in gs if g['licence']['name'] != OWN]; top = max(notes, key=notes.count, default=None)  # a note that most groups share is said once, at the top
    if top and (notes.count(top) >= 3 or len(notes) == notes.count(top)):
        out['changed'] = top; out['all'] = notes.count(top) == len(notes)
        for g in gs:
            if g.get('changed') == top: del g['changed']
    return out

# ---------------------------------------------------------------- program libraries and full licence texts
def software():
    M = ROOT + '/node_modules/'; mit = text(M + 'three/LICENSE'); c = lambda s: next(l.strip(' /*') for l in s.splitlines() if 'Copyright' in l)
    body = mit[mit.index('Permission is hereby'):].strip(); libs = [('three.js', c(mit), 'MIT', 'https://threejs.org/')]
    src = ''.join(text(f'{ROOT}/src/{f}') for f in os.listdir(ROOT + '/src') if f.endswith('.js'))
    if 'meshopt_decoder' in src: libs.append(('meshoptimizer decoder', c(text(M + 'three/examples/jsm/libs/meshopt_decoder.module.js')), 'MIT', 'https://github.com/zeux/meshoptimizer'))
    zl = text(M + 'postprocessing/LICENSE.md').strip()
    libs += [('postprocessing', c(zl), 'Zlib', 'https://github.com/pmndrs/postprocessing'), ('N8AO', 'N8python', 'CC0 1.0', 'https://github.com/N8python/n8ao')]
    urls = {'MIT': 'https://opensource.org/license/mit', 'Zlib': 'https://opensource.org/license/zlib', 'CC0 1.0': 'https://creativecommons.org/publicdomain/zero/1.0/'}
    sec = {'id': 'software', 'title': 'Software', 'groups': [{'author': a, 'licence': {'name': l, 'url': urls[l]}, 'works': [{'title': n, 'url': u}]} for n, a, l, u in libs]}
    return sec, [(n, a) for n, a, l, _ in libs if l == 'MIT'], body, zl

ODBL = [('woods', 'woodland density and tree exclusions'), ('citymodel', 'outlines of the landmarks'), ('landmarks2', 'landmarks of the districts'), ('facades', 'which front belongs to which house; the images have their own licences'), ('aerial', 'canopy.webp, the tree mask'), ('lakes', 'marinas and sea marks'), ('nature', 'fields, woods and pitches'), ('signs', 'names'), ('yards', 'gardens'), ('trams', 'tracks and stops'), ('g4', 'bus lines'), ('g5', 'street lamps')]
def texts(folders, secs, mits, body, zl):
    out = []; used = {g['licence']['name'] for s in secs for g in s['groups']}
    files = ['data/ (the centre)', 'outer/ (the tiles round it)', 'map/ (the map)'] + [f'photo/{f}/ ({n})' for f, n in ODBL]
    out.append({'title': 'Data made from OpenStreetMap (ODbL 1.0)', 'text': 'This game contains information from OpenStreetMap, which is made available here under the Open Database License (ODbL) 1.0. Map data © OpenStreetMap contributors.\n\nThe data files that were made from it are offered to you under the same licence. They are the files the game loads from this site:\n' + '\n'.join('• ' + f for f in files), 'links': [{'title': 'ODbL 1.0', 'url': 'https://opendatacommons.org/licenses/odbl/1-0/'}, {'title': 'OpenStreetMap copyright', 'url': 'https://www.openstreetmap.org/copyright'}]})
    sa = sorted(n for n in used if n.startswith('CC BY-SA'))
    if sa: out.append({'title': 'Edited photographs under share-alike licences', 'text': 'The images of building fronts are adaptations: the source photographs were cropped, straightened and retouched. Each edited image is offered to you under the same licence and version as its source photograph (' + ' or '.join(sa) + ').\n\nThe images are in photo/facades/. The list there names the source photograph, author and licence of every image.', 'links': [{'title': 'List of images', 'url': 'photo/facades/credits.json'}] + [{'title': n, 'url': next(g['licence']['url'] for s in secs for g in s['groups'] if g['licence']['name'] == n)} for n in sa]})
    if 'MIT' in used: mits = ([('Microsoft Rocketbox (people in the game)', 'Copyright (c) 2020 Microsoft')] if 'models' in folders else []) + mits
    out.append({'title': 'MIT License', 'text': 'Applies to:\n' + '\n'.join(f'• {n}: {a}' for n, a in mits) + '\n\n' + re.sub(r'(?<!\n)\n(?!\n)', ' ', body)})
    out.append({'title': 'Zlib licence of postprocessing', 'text': re.sub(r'(?<!\n)\n(?!\n)', ' ', zl)})
    return out

# ---------------------------------------------------------------- commands
def main(a):
    if a: sys.exit(__doc__)
    folders = sorted(f for f in os.listdir(PHOTO) if os.path.isdir(f'{PHOTO}/{f}'))
    for f in folders:
        if not os.path.exists(f'{PHOTO}/{f}/credits.json'): stop(f'{f} has no credits.json')
    world = PUB + '/data/credits.json'
    prov, uses, works = collect(folders, rd(world)); soft, mits, body, zl = software()
    secs = [map_section(prov, uses)] + [photo_section(s, [w for w in works.values() if w['sec'] == s]) for s in SECTIONS]; secs = [s for s in secs if s['groups']]
    d = {'version': 1, 'built': datetime.date.today().isoformat(), 'folders': folders, 'sections': secs + [soft], 'texts': texts(folders, secs, mits, body, zl)}
    out = PUB + '/credits.json'
    with open(out, 'w', encoding='utf8') as f: json.dump(d, f, ensure_ascii=False, indent=1)
    print(out, '| folders:', ', '.join(folders) or 'none', '|', ', '.join(f"{s['id']} {sum(len(g['works']) for g in s['groups'])}" for s in d['sections']), '| texts', len(d['texts']), '|', os.path.getsize(out), 'bytes')
main(sys.argv[1:])
