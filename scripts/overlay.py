#!/usr/bin/env python3
"""overlay.py - draw the page's boxes (and an optional proposal) on a crop.

Usage: overlay.py <book> <page> <out.png> [y0 y1] [--proposal <json>]
  json: {"b12": [y,h], ...} proposed rects drawn in blue on top of the current red ones
"""
import json, sys
from PIL import Image, ImageDraw
import re

book, pg, out = sys.argv[1], int(sys.argv[2]), sys.argv[3]
args = sys.argv[4:]
prop = None
if '--proposal' in args:
    i = args.index('--proposal')
    prop = json.load(open(args[i + 1]))
    args = args[:i] + args[i + 2:]
src = open(f'content/scan/{book}/p{pg}.ts').read()
H = int(re.search(r'height: (\d+)', src).group(1))
im = Image.open(f'public/pages/{book}/{pg:03d}.jpg').convert('RGB')
S = im.width / 1241.0
d = ImageDraw.Draw(im)
for m in re.finditer(r"\{ id: '([^']+)', x: (-?\d+), y: (-?\d+), w: (-?\d+), h: (-?\d+)", src):
    bid, x, y, w, h = m.group(1), *map(int, m.groups()[1:])
    d.rectangle([x * S, y * S, (x + w) * S, (y + h) * S], outline=(255, 0, 0), width=2)
    d.text((x * S + 3, y * S - 9), bid, fill=(200, 0, 0))
if prop:
    for bid, (y, h) in prop.items():
        m = re.search(r"\{ id: '%s', x: (-?\d+), y: (-?\d+), w: (-?\d+)" % re.escape(bid), src)
        x, w = int(m.group(1)), int(m.group(3))
        d.rectangle([x * S, y * S, (x + w) * S, (y + h) * S], outline=(0, 90, 255), width=2)
if args:
    y0, y1 = int(args[0]), int(args[1])
    im = im.crop((0, max(0, int(y0 * S)), im.width, min(im.height, int(y1 * S))))
im.save(out)
print(out, im.size)
