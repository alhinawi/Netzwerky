#!/usr/bin/env python3
"""refit-bands.py - put scan boxes on their own printed ink band.

For each box named by the tap-loss gate (scripts/validate-tap-loss.mjs) on a page,
measure the box's own ink band on the 900 px webp and propose
    y = floor(band top), h = max(16, ceil(band bottom) - floor(band top) + 1)
so the box covers its printed line, its centre sits on that line, and the gap the
reader's tap pad needs opens up. x and w never change. The gate is the authority on
what a tap defect is; this tool keeps its own centre-vs-grown-rect pairing to group
boxes for repair.

Usage:
  refit-bands.py report <book> [pages...]      # gate pairs + measured bands + proposal
  refit-bands.py apply  <book> [pages...]      # rewrite y/h in content/scan/<book>/pN.ts
  refit-bands.py check  <book> [pages...]      # every box must cover its own band, min 16
"""
import json, math, os, re, sys
from PIL import Image

S = 900 / 1241.0
TH = 150
EXT = 30
FRAC = 0.25
MIN_H = 16
MARGIN = 10
MAX_GAP = 26

W_RE = re.compile(r"\{ id: '([^']+)', x: (-?\d+), y: (-?\d+), w: (-?\d+), h: (-?\d+), text: '((?:[^'\\]|\\.)*)'")


def load(book, pg):
    path = f'content/scan/{book}/p{pg}.ts'
    src = open(path).read()
    head = src[:src.index('words:')]
    height = int(re.search(r'height: (\d+)', head).group(1))
    width = int(re.search(r'width: (\d+)', head).group(1))
    wi = src.index('words:')
    wm = src[wi:].split('],')[0]
    boxes = [dict(id=m.group(1), x=int(m.group(2)), y=int(m.group(3)), w=int(m.group(4)),
                  h=int(m.group(5)), text=m.group(6)) for m in W_RE.finditer(wm)]
    return path, src, width, height, boxes


def pads(boxes, r):
    up = down = left = right = MAX_GAP
    for o in boxes:
        if o is r:
            continue
        vOverlap = min(r['x'] + r['w'], o['x'] + o['w']) - max(r['x'], o['x'])
        hOverlap = min(r['y'] + r['h'], o['y'] + o['h']) - max(r['y'], o['y'])
        if vOverlap > 0:
            if o['y'] + o['h'] <= r['y'] + 0.5:
                up = min(up, r['y'] - (o['y'] + o['h']))
            elif o['y'] >= r['y'] + r['h'] - 0.5:
                down = min(down, o['y'] - (r['y'] + r['h']))
        if hOverlap > 0:
            if o['x'] + o['w'] <= r['x'] + 0.5:
                left = min(left, r['x'] - (o['x'] + o['w']))
            elif o['x'] >= r['x'] + r['w'] - 0.5:
                right = min(right, o['x'] - (r['x'] + r['w']))
    return dict(t=max(0, up) / 2, b=max(0, down) / 2, l=max(0, left) / 2, r=max(0, right) / 2)


def grown(boxes, r):
    p = pads(boxes, r)
    return dict(x=r['x'] - p['l'], y=r['y'] - p['t'], w=r['w'] + p['l'] + p['r'], h=r['h'] + p['t'] + p['b'])


def violations(boxes):
    out = []
    gr = [grown(boxes, b) for b in boxes]
    for i, small in enumerate(boxes):
        cx = small['x'] + small['w'] / 2
        cy = small['y'] + small['h'] / 2
        for j in range(i + 1, len(boxes)):
            big = boxes[j]
            def inside(r):
                return (cx >= r['x'] - MARGIN and cx <= r['x'] + r['w'] + MARGIN and
                        cy >= r['y'] - MARGIN and cy <= r['y'] + r['h'] + MARGIN)
            if inside(big):
                out.append((i, j, 'center-covered'))
            elif inside(gr[j]):
                out.append((i, j, 'center-in-pad'))
    return out


def band(im, SY, box):
    """own ink band of a box, in page units, or None when the box's own line is not
    measurable.

    Colour-aware: ink is a pixel well darker than the local paper, so a coloured
    heading (orange on white, luminance ~178) counts as ink; a plain <150 threshold
    cannot see one and made a box jump to the black line below it (a1-ab p78 b39).

    The box's own line is the ink run holding the ORIGINAL vertical centre. If no
    run holds it, the box is left alone: a silent fall back to the nearest run is
    how a box lands on its neighbour's line. Further runs join only when their
    centre sits inside the original rect, so a tilted neighbour that merely clips
    the box cannot stretch it over three lines.
    """
    import numpy as np
    x1, x2 = max(int(box['x']), 0), min(int(box['x'] + box['w']), im.width)
    if x2 - x1 < 2:
        return None
    wpx = x2 - x1
    lo = max(int(box['y'] - 30), 0)
    hi = min(int(box['y'] + box['h'] + 30), im.height)
    if hi - lo < 3:
        return None
    a = np.asarray(im.crop((x1, lo, x2, hi))).astype(float)
    paper = float(np.percentile(a, 95))
    thresh = min(205.0, max(float(TH), 0.75 * paper))
    cnt = (a < thresh).sum(axis=1)
    ink = np.where(cnt >= max(2, 0.03 * wpx))[0]
    if len(ink) == 0:
        return None
    runs, st, pv = [], None, None
    for yi in ink:
        if st is None:
            st = pv = yi
        elif yi - pv <= 2:
            pv = yi
        else:
            runs.append((st, pv)); st = pv = yi
    runs.append((st, pv))
    y1, y2 = box['y'] - lo, box['y'] + box['h'] - lo
    cy = (y1 + y2) / 2
    home = [r for r in runs if r[0] - 1 <= cy <= r[1] + 1]
    if not home:
        return None
    keep = list(home)
    reach = 1.5 * max(1, box['h'])
    for r in runs:
        if r in keep:
            continue
        c = (r[0] + r[1]) / 2
        if y1 <= c <= y2 and abs(c - cy) <= reach:
            keep.append(r)
    if (home[0][1] - home[0][0] + 1) > 2 * max(1, box['h']):
        return None
    top = float(lo + min(r[0] for r in keep))
    bot = float(lo + max(r[1] for r in keep))
    # a box may at most double: a band that swallows three more lines is not this
    # box's line, it is a tilted column the row profile cannot separate
    if bot - top + 1 > max(MIN_H, 2 * box['h']):
        return float(lo + home[0][0]), float(lo + home[0][1])
    return top, bot


def proposal(box, bnd):
    top, bot = bnd
    y = int(math.floor(top))
    h = max(MIN_H, int(math.ceil(bot)) - y + 1)
    return y, h


def pages_of(book, args):
    d = f'content/scan/{book}'
    have = sorted(int(m.group(1)) for f in os.listdir(d) if (m := re.fullmatch(r'p(\d+)\.ts', f)))
    if not args:
        return have
    want = set(int(a) for a in args)
    return [p for p in have if p in want]


def main():
    mode = sys.argv[1]
    book = sys.argv[2]
    pages = pages_of(book, sys.argv[3:])
    report = []
    dump = []
    for pg in pages:
        path, src, W, H, boxes = load(book, pg)
        dump.append(dict(book=book, page=pg, boxes=[dict(id=b['id'], dom=i, text=b['text'], x=b['x'], y=b['y'], w=b['w'], h=b['h']) for i, b in enumerate(boxes)]))
        if mode == 'dump':
            continue
        vs = violations(boxes)
        if not vs and mode == 'report':
            continue
        im = None
        if os.path.exists(f'public/pages/{book}/{pg:03d}.jpg'):
            im = Image.open(f'public/pages/{book}/{pg:03d}.jpg').convert('RGB')
        SY = (im.height / H) if im else None
        fixset = None
        if os.environ.get('FIX_TARGETS'):
            tg = json.load(open(os.environ['FIX_TARGETS']))
            fixset = set(tg.get(str(pg), []))
        ids = []
        for i, j, kind in vs:
            for k in (i, j):
                if fixset is not None and boxes[k]['id'] not in fixset:
                    continue
                if boxes[k]['id'] not in ids:
                    ids.append(boxes[k]['id'])
        if mode == 'check':
            ids = [b['id'] for b in boxes]
        bands = {}
        for bid in ids:
            b = next(x for x in boxes if x['id'] == bid)
            bnd = band(im, SY, b) if im else None
            bands[bid] = bnd
        if mode == 'report':
            page_pairs = []
            for i, j, kind in vs:
                a, b = boxes[i], boxes[j]
                page_pairs.append(dict(kind=kind, a=a['id'], b=b['id'], a_text=a['text'][:40],
                                       b_text=b['text'][:40],
                                       a_rect=[a['x'], a['y'], a['w'], a['h']],
                                       b_rect=[b['x'], b['y'], b['w'], b['h']],
                                       a_band=bands[a['id']], b_band=bands[b['id']]))
            report.append(dict(page=pg, pairs=page_pairs))
        elif mode == 'apply':
            new = {}
            for bid in ids:
                b = next(x for x in boxes if x['id'] == bid)
                bnd = bands[bid]
                if bnd is None:
                    print(f'p{pg} {bid}: NO INK - left alone')
                    continue
                y, h = proposal(b, bnd)
                if (y, h) != (b['y'], b['h']):
                    new[bid] = (b['y'], b['h'], y, h)
            if not new:
                continue
            out = src
            for bid, (oy, oh, ny, nh) in new.items():
                pat = re.compile(r"(\{ id: '%s', x: (-?\d+), y: )(-?\d+)(, w: (-?\d+), h: )(-?\d+)(,)" % re.escape(bid))
                def rep(m):
                    return f"{m.group(1)}{ny}{m.group(4)}{nh}{m.group(7)}"
                out2 = pat.sub(rep, out, count=1)
                if out2 == out:
                    print(f'p{pg} {bid}: PATCH FAILED')
                out = out2
            open(path, 'w').write(out)
            print(f'p{pg}: {len(new)} boxes refitted')
        elif mode == 'check':
            bad = []
            for b in boxes:
                bnd = bands[b['id']]
                if bnd is None:
                    bad.append((b['id'], 'no-ink'))
                    continue
                top, bot = bnd
                if b['y'] > math.floor(top) or b['y'] + b['h'] < math.ceil(bot) + 1:
                    bad.append((b['id'], f"box {b['y']}..{b['y']+b['h']} band {top:.0f}..{bot:.0f}"))
                if b['h'] < MIN_H:
                    bad.append((b['id'], f'h={b["h"]} under {MIN_H}'))
            if bad:
                print(f'p{pg}: {bad}')
    if mode == 'report':
        print(json.dumps(report))
    if mode == 'dump':
        print(json.dumps(dump))


main()
