"""Tilt-aware ink band: measure the box's own ink line in vertical strips across the
box and follow the line's slope, instead of one row profile that a tilt merges into a
single run.  Usage: python3 scripts/tilt-band.py a1-ab 72:b77 72:b78 78:b34"""
import sys, os, re, math
import numpy as np
from PIL import Image

W_RE = re.compile(r"\{ id: '([^']+)', x: (\d+), y: (\d+), w: (\d+), h: (\d+), text: '((?:[^'\\]|\\.)*)'")
TH, MIN_H = 150.0, 12

def load(book, pg):
    path = f'content/scan/{book}/p{pg}.ts'
    src = open(path).read()
    head = src[:src.index('words:')]
    W, H = int(re.search(r'width: (\d+)', head).group(1)), int(re.search(r'height: (\d+)', head).group(1))
    img = re.search(r"image: '([^']+)'", src).group(1)
    wm = src[src.index('words:'):].split('],')[0]
    boxes = [dict(id=m.group(1), x=int(m.group(2)), y=int(m.group(3)), w=int(m.group(4)),
                  h=int(m.group(5)), text=m.group(6)) for m in W_RE.finditer(wm)]
    return img, W, H, boxes

def strip_runs(a, lo, wpx):
    paper = float(np.percentile(a, 95))
    th = min(205.0, max(TH, 0.75 * paper))
    cnt = (a < th).sum(axis=1)
    ink = np.where(cnt >= max(1, 0.10 * wpx))[0]
    runs, st, pv = [], None, None
    for yi in ink:
        if st is None: st = pv = yi
        elif yi - pv <= 2: pv = yi
        else: runs.append((lo + st, lo + pv)); st = pv = yi
    if st is not None: runs.append((lo + st, lo + pv))
    return runs, paper, th

def band(im, box, strips=8):
    lo = max(int(box['y'] - 30), 0); hi = min(int(box['y'] + box['h'] + 30), im.height)
    x1 = int(box['x']); x2 = int(box['x'] + box['w'])
    sw = max(4, (x2 - x1) // strips)
    pts = []
    for i in range(strips):
        sx1 = x1 + i * sw; sx2 = min(sx1 + sw, x2)
        if sx2 - sx1 < 4: continue
        a = np.asarray(im.crop((sx1, lo, sx2, hi))).astype(float)
        runs, paper, th = strip_runs(a, lo, sx2 - sx1)
        if not runs: continue
        y, yb = box['y'], box['y'] + box['h']
        home = [r for r in runs if r[0] - 2 <= y <= r[1] + 2]           # run holding the box's top edge
        if not home:
            home = [r for r in runs if r[0] - 1 <= (y + yb) / 2 <= r[1] + 1]
        if not home: continue
        r = min(home, key=lambda r: abs(r[0] - y))
        pts.append((sx1 + (sx2 - sx1) / 2, r[0], r[1], paper, th))
    if len(pts) < max(3, strips // 2): return None, pts
    xs = np.array([p[0] for p in pts]); tops = np.array([p[1] for p in pts]); bots = np.array([p[2] for p in pts])
    if len(pts) >= 4:
        st = np.polyfit(xs, tops, 1)[0]; sb = np.polyfit(xs, bots, 1)[0]
        if abs(st) > 0.3 or abs(sb) > 0.3: return None, pts      # not a line, do not follow it
    top, bot = float(tops.min()), float(bots.max())
    if bot - top + 1 > 2 * box['h'] + 8: return None, pts
    return (top, bot), pts

def main():
    book, specs = sys.argv[1], sys.argv[2:]
    by_page = {}
    for s in specs:
        pg, bid = s.split(':'); by_page.setdefault(int(pg), []).append(bid)
    for pg, ids in sorted(by_page.items()):
        img, W, H, boxes = load(book, pg)
        im = Image.open('public' + img).convert('RGB')
        for bid in ids:
            b = next(x for x in boxes if x['id'] == bid)
            bnd, pts = band(im, b)
            print(f"p{pg} {bid} {b['text'][:32]!r} rect y={b['y']}..{b['y']+b['h']} h={b['h']}")
            if bnd is None:
                print("   no band (line not measurable across the box)")
            else:
                top, bot = bnd
                y = int(math.floor(top)); h = int(round(bot)) - y + 1
                print(f"   band {top:.0f}..{bot:.0f} -> y={y} h={h}  (was y={b['y']} h={b['h']})")
            print("   strips:", [(int(x), int(t), int(bb)) for x, t, bb, _, _ in pts])
main()
