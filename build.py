#!/usr/bin/env python3
"""Bundle the native-free, offline Lukis editor into one portable HTML file."""
import argparse,base64,gzip,json,subprocess,sys
from pathlib import Path
options=argparse.ArgumentParser(description=__doc__)
options.add_argument('--uncompressed-wasm',action='store_true',
                     help='Support older browsers without gzip DecompressionStream')
args=options.parse_args()
root=Path(__file__).resolve().parent
def encode(path):return base64.b64encode((root/path).read_bytes()).decode()
subprocess.run(['cargo','build','--locked','--release','--lib','--target','wasm32-unknown-unknown'],check=True,cwd=root)
sys.path.insert(0, str(root/'site'))
from branding import portable
page=portable((root/'web/index.html').read_text())
def js(obj):
 return json.dumps(obj,ensure_ascii=False,separators=(',',':')).replace('<','\\u003c')
def read(file):return (root/file).read_text(encoding='utf-8')
photos=json.loads(read('assets/photos/index.json'))
previews=json.loads(read('assets/photos/previews.json'))
# Keep original JPEGs out of executable JS. The catalogue and search list
# draw small square previews and resolve the original only on insertion.
originals=[]
for index,photo in enumerate(photos):
 photo['preview']=previews[photo['id']]
 data=encode('assets/photos/'+photo['file'])
 originals.append(f'<script type="application/octet-stream" id="photo-data-{index}">{data}</script>')
wasm=(root/'target/wasm32-unknown-unknown/release/lukis.wasm').read_bytes()
if not args.uncompressed_wasm:
 wasm=gzip.compress(wasm,compresslevel=9,mtime=0)
from tools.catalogue import catalogue
notices=[*sorted((root/'fonts').glob('*-OFL.txt')),root/'fonts/DejaVu-LICENSE.txt',root/'assets/MagicTouch-LICENSE.txt',root/'assets/Phosphor-LICENSE.txt',root/'assets/Fluent-LICENSE.txt',root/'assets/Tabler-LICENSE.txt',root/'assets/photos/CREDITS.md']
elements={file.stem:json.loads(file.read_text(encoding='utf-8'))
          for file in sorted((root/'assets/elements').glob('*.json'))}
art_notices={key:read(filename) for key,filename in {
 'lukis':'LICENSE','phosphor':'assets/Phosphor-LICENSE.txt','tabler':'assets/Tabler-LICENSE.txt',
 'fluent':'assets/Fluent-LICENSE.txt'}.items()}
assets=dict(ART_NOTICES=art_notices, ELEMENTS=elements, ICON_NAMES=json.loads(read('assets/icon-names.json')), PHOTOS=photos,
 NOTICES='\n\n'.join(p.name+'\n'+p.read_text() for p in notices))
css='\n'.join(read('web/'+name+'.css') for name in ['editor','studio','photo-tools','cutout','layers','layer-hover','inline','shell','review','uploads','exports','production','versions','inspect','studio-tools','connect','invite','hello','activity','themes','palettes','dither','picker','catalogue','precision','components','brand-kit','resize','gallery','studio-ai','panels','dropdowns'])
script='"use strict";\n'+''.join('const '+key+'='+js(obj)+';\n' for key,obj in assets.items())
script+='\n'.join(read('web/'+name+'.js') for name in ['assets-runtime','brand-art','restaurant','prints','templates','editor','fast-edit','space','gesture','library','dropdowns','elements','catalogue','community','cutout','photo-tools','controls','layer-groups','layers','layer-hover','inline','shell','commands','review','launch','vector','uploads','export-render','export-worker','exports','versions','autosave','inspect','studio-tools','recovery','pack','simulate','production','ai-design','ai-create','invite-prompt','hello','activity','presence','invite','connect','palettes','dither','picker','precision','components','brand-kit','resize','directions','ai-proof','studio-ai','studio-tools-api','gallery'])
script+='\n'+read('web/start.js')
for token,value in [
 ('THEMES',read('web/themes.js')),
 ('CSS',css.replace('__FONT__',encode('fonts/DMSans.ttf')).replace('__HELLO_FONT__',encode('fonts/LilitaOne.ttf')).replace('__DEJAVU_SANS__',encode('fonts/DejaVuSans.ttf')).replace('__DEJAVU_SANS_BOLD__',encode('fonts/DejaVuSans-Bold.ttf')).replace('__DEJAVU_SERIF_BOLD__',encode('fonts/DejaVuSerif-Bold.ttf'))),
 ('WAIT_CSS',read('web/wait.css')),
 ('WASM',base64.b64encode(wasm).decode('ascii')),
 ('PHOTO_DATA','\n'.join(originals)+'\n__PACK_BLOCKS__'),
 ('SAMPLE',json.dumps((root/'fixtures/products.csv').read_text()).replace('<','\\u003c')),
 ('SCRIPT',script)]:
 page=page.replace('__'+token+'__',value)
(root/'dist').mkdir(exist_ok=True)
(root/'dist/Lukis-Starter.html').write_text(page.replace('__PACK_BLOCKS__',''),encoding='utf-8')
page=page.replace('__PACK_BLOCKS__',catalogue(args.uncompressed_wasm))
(root/'dist/Lukis.html').write_text(page,encoding='utf-8')
print('dist/Lukis.html',len(page),'characters')
