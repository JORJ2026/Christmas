"""Builds public/previews/<game>-<2d|3d>.gif from the JPEG frames recorded by tests/previews.mjs."""
import glob, os, sys
from PIL import Image
SRC = os.environ.get('FRAMES', '/tmp/preview-frames'); OUT = os.path.join(os.path.dirname(__file__), '..', 'public', 'previews')
W, H = 360, 200
os.makedirs(OUT, exist_ok=True)
for d in sorted(glob.glob(os.path.join(SRC, '*'))):
    name = os.path.basename(d); files = sorted(glob.glob(os.path.join(d, '*.jpg')))
    if not files: continue
    frames = []
    for f in files:
        im = Image.open(f).convert('RGB'); s = max(W / im.width, H / im.height); im = im.resize((round(im.width * s), round(im.height * s)), Image.LANCZOS)
        l, t = (im.width - W) // 2, (im.height - H) // 2; frames.append(im.crop((l, t, l + W, t + H)).quantize(colors=40, dither=Image.Dither.NONE))
    path = os.path.join(OUT, name + '.gif'); frames[0].save(path, save_all=True, append_images=frames[1:], duration=110, loop=0, optimize=True, disposal=1)
    print(name, len(frames), 'frames', os.path.getsize(path) // 1024, 'KB')
