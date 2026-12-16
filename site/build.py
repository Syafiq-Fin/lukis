"""Compile the landing page from bundled templates. No external requests at runtime."""
import base64
from copy import deepcopy
import json
import os
from pathlib import Path
import subprocess
from xml.etree import ElementTree as ET
from tempfile import TemporaryDirectory
from PIL import Image
from branding import portable

ROOT = Path(__file__).resolve().parents[1]
os.chdir(ROOT)
OUT = ROOT / 'dist'
OUT.mkdir(exist_ok=True)
EDITOR = 'Lukis-0.4.html'
SOURCE = 'Lukis-0.4-source.zip'
REPO = os.getenv('LUKIS_GITHUB', '')
def data(path, mime):
    return 'data:' + mime + ';base64,' + base64.b64encode(Path(path).read_bytes()).decode()

def hero_art(posters):
    """Keep the editor's SVG geometry and group only the layers used for motion."""
    def art(name):
        svg = ET.fromstring(posters[name])
        for node in svg.iter():
            node.tag = node.tag.removeprefix('{http://www.w3.org/2000/svg}')
        svg.attrib = {'viewBox': svg.get('viewBox'), 'class': 'art', 'aria-hidden': 'true'}
        return svg

    stereo, market = art('stereo'), art('market')
    sun = stereo.find('g/ellipse/..')
    stripes = list(stereo)[list(stereo).index(sun) + 1:][:8]
    assert all(layer.find('rect') is not None for layer in stripes)
    group = ET.Element('g', {'class': 'sun'})
    stereo.insert(list(stereo).index(sun), group)
    for layer in [sun, *stripes]:
        stereo.remove(layer)
        group.append(layer)
    beats = art('beats').find('g')
    stereo.find(f'g[@data-layer="{beats.get("data-layer")}"]').set('class', 'nights')
    beats.set('class', 'beats')
    stereo.append(beats)

    petals = market.find('g[@fill="#EF4C2F"]/g/..')
    assert petals is not None
    violet = deepcopy(petals)
    violet.attrib.update({'fill': '#7844D9', 'class': 'violet-petals'})
    flower = ET.Element('g', {'class': 'bloom'})
    market.insert(list(market).index(petals), flower)
    market.remove(petals)
    flower.extend([petals, violet])
    return {name: ET.tostring(svg, encoding='unicode') for name,svg in [('stereo',stereo), ('market',market)]}

def render():
    graph = json.loads(subprocess.check_output(['node', 'site/render.cjs']))
    images = {}
    with TemporaryDirectory() as tmp:
        work = Path(tmp)
        for key, scene in graph['scenes'].items():
            (work/'scene.json').write_text(json.dumps(scene))
            subprocess.run(['target/release/lukis', 'render', work/'scene.json', work/'art.png'], check=True, stdout=subprocess.DEVNULL)
            with Image.open(work/'art.png') as im:
                im.thumbnail((700, 880) if key[0].isalpha() else (410, 520), Image.Resampling.LANCZOS)
                im.save(work/'art.webp', 'WEBP', quality=92, method=4)
            images[key] = data(work/'art.webp','image/webp')
    images.update(graph['clipped'])
    return {'brandSets':graph['brandSets'], 'lettering':graph['lettering'], 'marks':graph['marks'], 'images':images, 'templates':graph['manifest'], 'posters':hero_art(graph['posters'])}

def main():
    global OUT
    import argparse
    parser = argparse.ArgumentParser()
    parser.add_argument('--reuse-previews', action='store_true', help='Local CSS iteration only')
    parser.add_argument('--source-archive',type=Path,help='Original Lukis source ZIP for a checkout without .git')
    parser.add_argument('--output',type=Path,default=OUT,help='Directory containing the built Lukis.html')
    parser.add_argument('--hosted-samples', action='store_true',
                        help='Serve fixture downloads from a web origin instead of embedding them')
    args = parser.parse_args()
    OUT = args.output
    if args.source_archive:
        from zipfile import ZipFile
        with ZipFile(args.source_archive) as archive:
            if not any(n.endswith('/Cargo.toml') for n in archive.namelist()):
                raise SystemExit('Choose the Lukis source archive')
        (OUT/SOURCE).write_bytes(args.source_archive.read_bytes())
    elif (ROOT/'.git').exists():
        subprocess.run(['git','archive','--format=zip','--prefix=lukis/','-o',str(OUT/SOURCE),'HEAD'],check=True)
    else:
        raise SystemExit('Pass --source-archive /path/to/Lukis-0.4-source.zip for an extracted build')
    cache = OUT/'site-previews.json'
    previews = json.loads(cache.read_text()) if args.reuse_previews and cache.exists() else {}
    if 'lettering' not in previews or 'brandSets' not in previews or 'posters' not in previews or 'clipped' not in previews.get('images',{}):
        previews = render()
        cache.write_text(json.dumps(previews,separators=(',',':')))
    if not (OUT/'Lukis.html').exists():
        raise SystemExit('Run python3 build.py first')
    (OUT/EDITOR).write_bytes((OUT/'Lukis.html').read_bytes())
    if REPO:
        import re
        if not re.fullmatch(r'https://github[.]com/[A-Za-z0-9_.-]+/[A-Za-z0-9_.-]+',REPO):
            raise SystemExit('Use a GitHub repository URL')
    notices = [Path('fonts/DMSans-OFL.txt'),Path('fonts/PlayfairDisplay-OFL.txt'),Path('assets/Octicons-LICENSE.txt')]
    css = Path('site/page.css').read_text().replace('__SANS__',data('fonts/DMSans.ttf','font/ttf')).replace('__ITALIC__',data('fonts/PlayfairDisplay-Italic.ttf','font/ttf'))
    from zipfile import ZipFile
    with ZipFile(ROOT/'fixtures'/'Lukis-Reactions-Pack.zip') as icons:
        previews['icons'] = []
        entries = json.loads(icons.read('manifest.json'))
        for index in [0, 11, 22, 33, 44, 35, 46, 7, 18, 29, 13, 24, 31, 42, 5]:
            item = entries[index]
            src = 'data:image/svg+xml;base64,' + base64.b64encode(icons.read(item['svg'])).decode()
            previews['icons'].append({'name':item['id'][5:].replace('-',' '), 'src':src})
    css += '\n' + Path('site/tour.css').read_text()
    notices.append(Path('fonts/LilitaOne-OFL.txt'))
    notices.append(Path('assets/assistants/LICENSE.txt'))
    css = css.replace('__LILITA__',data('fonts/LilitaOne.ttf','font/ttf'))
    page = portable(Path('site/index.html').read_text()).replace('__STYLE__', css)
    page = page.replace('__STUDIO__',Path('site/tour.html').read_text())
    for name in ('chatgpt', 'claude', 'deepseek'):
        page = page.replace(f'__{name.upper()}__', data(f'assets/assistants/{name}.svg', 'image/svg+xml'))
    # Local file links can open the raw history instead of saving it. Keep the
    # offline example self-contained and the public page light.
    if not args.hosted_samples:
        for filename in ['Campaign-review.lukis-history', 'Lukis-Reactions-Pack.zip', 'Lukis-exports.zip']:
            mime = 'application/zip' if filename.endswith('.zip') else 'application/octet-stream'
            sample = data(ROOT / 'fixtures' / filename, mime)
            page = page.replace(f'href="{filename}" download', f'href="{sample}" download="{filename}"')
    for name,svg in previews.pop('posters').items():
        page = page.replace('__' + name.upper() + '__', svg)
    page = page.replace('__RESTAURANT__',Path('web/restaurant.js').read_text())
    page = page.replace('__JAVASCRIPT__',Path('web/invite-prompt.js').read_text()+'\n'+Path('site/site.js').read_text()+'\n'+Path('site/tour.js').read_text()).replace('__MOTION__',Path('web/prints.js').read_text()+'\n'+Path('site/motion.js').read_text())
    page = page.replace('__PREVIEWS__',json.dumps(previews,separators=(',',':')))
    page = page.replace('__CSV__',data('fixtures/products.csv','text/csv'))
    page = page.replace('__NOTICES__','\n'.join(p.read_text() for p in notices).replace('--','- -'))
    page = page.replace('__EDITOR__', EDITOR).replace('__SOURCE__',SOURCE)
    page = page.replace('__HIDE_STAR__','' if REPO else 'hidden')
    page = page.replace('__REPO__',REPO or SOURCE).replace('__GITHUB__','GitHub' if REPO else 'Source code')
    page = page.replace('__CODELINK__','View on GitHub' if REPO else 'Download source')
    (OUT/'index.html').write_text(page)
    print('dist/index.html',len(page),'characters')

if __name__ == '__main__':
    main()
