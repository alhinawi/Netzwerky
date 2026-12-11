"""Neighbour-aware line assignment for boxes that lose their own centre tap.

For each target box: find the ink runs in its x-span, score each run by how much
of it the box covers (overlap / run height), tie-break by distance of centres,
then refuse the result if the new rect would overlap another box's rect. Refusals
are reported, never written.

usage: python3 scripts/refit-neighbour.py <book> <targets.json> [--apply]
targets.json: {"<page>": ["b7", ...]}
"""
import sys, os, re, json
import numpy as np
from PIL import Image

TH = 150.0
W_RE = re.compile(r"\{ id: '([^']+)', x: (-?\d+), y: (-?\d+), w: (-?\d+), h: (-?\d+)")

def load(book, pg):
    path = f'content/scan/{book}/p{pg}.ts'
    src = open(path).read()
    head = src[:src.index('words:')]
    W = int(re.search(r'width: (\d+)', head).group(1)); H = int(re.search(r'height: (\d+)', head).group(1))
    img = re.search(r"image: '([^']+)'", src).group(1)
    wm = src[src.index('words:'):].split('],')[0]
    boxes = [dict(id=m.group(1), x=int(m.group(2)), y=int(m.group(3)), w=int(m.group(4)), h=int(m.group(5))) for m in W_RE.finditer(wm)]
    return path, src, W, H, img, boxes

def runs_for(im, box, pad=18):
    x1, x2 = max(box['x'], 0), min(box['x'] + box['w'], im.width)
    lo, hi = max(box['y'] - pad, 0), min(box['y'] + box['h'] + pad, im.height)
    a = np.asarray(im.crop((x1, lo, x2, hi))).astype(float)
    paper = float(np.percentile(a, 95)); th = min(205.0, max(TH, 0.75 * paper))
    cnt = (a < th).sum(axis=1); ink = np.where(cnt >= max(2, 0.03 * (x2 - x1)))[0]
    out, st, pv = [], None, None
    for yi in ink:
        if st is None: st = pv = yi
        elif yi - pv <= 2: pv = yi
        else: out.append((lo + st, lo + pv)); st = pv = yi
    if st is not None: out.append((lo + st, lo + pv))
    return out

def overlap(a1, a2, b1, b2):
    return max(0, min(a2, b2) - max(a1, b1))

def main():
    book, tf = sys.argv[1], sys.argv[2]
    apply = '--apply' in sys.argv
    targets = json.load(open(tf))
    changes = {}
    for pg_s, ids in sorted(targets.items(), key=lambda kv: int(kv[0])):
        pg = int(pg_s)
        path, src, W, H, img, boxes = load(book, pg)
        im = Image.open('public' + img).convert('RGB')
        by_id = {b['id']: b for b in boxes}
        for bid in ids:
            b = by_id[bid]
            rs = runs_for(im, b)
            if not rs:
                print(f'p{pg} {bid}: no ink runs'); continue
            scored = []
            for (r1, r2) in rs:
                ov = overlap(b['y'], b['y'] + b['h'], r1, r2 + 1)
                if ov <= 0: continue
                scored.append((ov / max(1, r2 - r1 + 1), -abs((r1 + r2) / 2 - (b['y'] + b['h'] / 2)), r1, r2))
            if not scored:
                print(f'p{pg} {bid}: no run overlaps the box'); continue
            scored.sort(reverse=True)
            _, _, r1, r2 = scored[0]
            ny, nh = int(r1), int(r2) - int(r1) + 1
            if nh < 12:
                print(f'p{pg} {bid}: run {r1}-{r2} is only {nh} rows tall - left alone'); continue
            clash = [o['id'] for o in boxes if o['id'] != bid and overlap(b['x'], b['x'] + b['w'], o['x'], o['x'] + o['w']) > 0
                     and overlap(ny, ny + nh, o['y'], o['y'] + o['h']) > 0]
            if clash:
                print(f'p{pg} {bid}: run {r1}-{r2} overlaps {clash} - left alone'); continue
            if (ny, nh) == (b['y'], b['h']):
                print(f'p{pg} {bid}: already on its line ({ny},{nh})'); continue
            print(f'p{pg} {bid}: {b["y"]}..{b["y"]+b["h"]} -> {ny}..{ny+nh}')
            changes.setdefault(pg, {})[bid] = (ny, nh)
    if apply and changes:
        for pg, m in changes.items():
            path, src, W, H, img, boxes = load(book, pg)
            out = src
            for bid, (ny, nh) in m.items():
                pat = re.compile(r"(\{ id: '%s', x: -?\d+, y: )(-?\d+)(, w: -?\d+, h: )(-?\d+)(,)" % re.escape(bid))
                out2, n = pat.subn(lambda mm: f"{mm.group(1)}{ny}{mm.group(3)}{nh}{mm.group(5)}", out, count=1)
                if n != 1: print(f'p{pg} {bid}: PATCH FAILED')
                out = out2
            open(path, 'w').write(out)
        print(f'applied {sum(len(v) for v in changes.values())} changes on {len(changes)} pages')
main()
