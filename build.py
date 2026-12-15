#!/usr/bin/env python3
"""Bundle the native-free, offline Lukis editor into one portable HTML file."""
import base64,json,subprocess,sys
from pathlib import Path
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
for photo in photos:
 photo['src']='data:image/jpeg;base64,'+encode('assets/photos/'+photo['file'])
notices=[*sorted((root/'fonts').glob('*-OFL.txt')),root/'assets/Phosphor-LICENSE.txt',root/'assets/photos/CREDITS.md']
assets=dict(SYMBOLS=json.loads(read('assets/icons.json')), ICON_NAMES=json.loads(read('assets/icon-names.json')), PHOTOS=photos,
 NOTICES='\n\n'.join(p.name+'\n'+p.read_text() for p in notices))
css='\n'.join(read('web/'+name+'.css') for name in ['editor','studio','photo-tools','layers','inline','shell','review','uploads','exports','production','versions','inspect','studio-tools','connect'])
script='"use strict";\n'+''.join('const '+key+'='+js(obj)+';\n' for key,obj in assets.items())
script+='\n'.join(read('web/'+name+'.js') for name in ['restaurant','templates','editor','space','gesture','library','photo-tools','controls','layers','inline','shell','commands','review','launch','vector','uploads','export-render','exports','versions','inspect','studio-tools','recovery','pack','simulate','production','ai-design','connect'])
script+='\n'+read('web/start.js')
for token,value in [
 ('CSS',css.replace('__FONT__',encode('fonts/DMSans.ttf'))),
 ('WASM',encode('target/wasm32-unknown-unknown/release/lukis.wasm')),
 ('SAMPLE',json.dumps((root/'fixtures/products.csv').read_text()).replace('<','\\u003c')),
 ('SCRIPT',script)]:
 page=page.replace('__'+token+'__',value)
(root/'dist').mkdir(exist_ok=True)
(root/'dist/Lukis.html').write_text(page,encoding='utf-8')
print('dist/Lukis.html',len(page),'characters')
