"""Package the optional, same-origin MagicTouch runtime. No user data or API keys."""
import hashlib
from pathlib import Path
from urllib.request import urlopen
from shutil import copyfile

ROOT = Path(__file__).resolve().parents[1]
MP = 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@1.4.0/'
MODEL = 'https://huggingface.co/litert-community/MediaPipe-InteractiveSegmenter-MagicTouch/resolve/main/interactive_segmentation.task'
FILES = {
    'vision.mjs': (MP + 'vision_bundle.mjs', '17897aaa970254b67480e15e574a07eefff881b837e64e686e0b09ccd1db80e6'),
    'vision_wasm_internal.js': (MP + 'wasm/vision_wasm_internal.js', '6923fb81cd329cc178bf6431810b075a5318ed82d4727ed0c14b99b4657159bb'),
    'vision_wasm_internal.wasm': (MP + 'wasm/vision_wasm_internal.wasm', 'f576c8eb51efd419e700b13c5802cfb9df1d150e1ada442a73eb1194bb2683e3'),
    'magic.task': (MODEL, '38431bc66b883404e8397f74c3579404315b9b52b04a46c6346fe906a7309b03'),
}

def package(public):
    cache = ROOT / 'target' / 'cutout-v1'
    cache.mkdir(parents=True, exist_ok=True)
    out = public / 'cutout-v1'
    out.mkdir(exist_ok=True)
    for name,(url,digest) in FILES.items():
        path = cache / name
        if not path.exists():
            with urlopen(url,timeout=100) as response:
                data = response.read(32 * 1024 * 1024)
            if hashlib.sha256(data).hexdigest() != digest:
                raise ValueError('Unexpected MagicTouch asset: ' + name)
            path.write_bytes(data)
        data = path.read_bytes()
        if hashlib.sha256(data).hexdigest() != digest:
            raise ValueError('Unexpected cached asset: ' + name)
        if name == 'magic.task':
            # Keep both parts well below the Worker static asset size limit.
            mid = len(data) // 2
            (out/'model-1.bin').write_bytes(data[:mid])
            (out/'model-2.bin').write_bytes(data[mid:])
        else:
            (out/name).write_bytes(data)
    copyfile(ROOT/'site/cutout-worker.js',out/'worker.js')
    copyfile(ROOT/'assets/MagicTouch-LICENSE.txt',out/'LICENSE.txt')

if __name__ == '__main__':
    package(ROOT/'dist/public')

