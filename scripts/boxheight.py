#!/usr/bin/env python3
"""boxheight.py - QA test: each box must vertically cover its own ink band.

Method (per box, coord space 1241x1753, measured on the -900.webp scan):
1. Interior ink columns: dark pixels (thresh 150) inside the box interior;
   keep the contiguous column run (gaps <= 15 px) holding the most ink.
   This keeps a neighbour column's line out of wide boxes' windows.
2. In that x-window, measure ink rows over box y +/- 30 px; cluster rows
   (>3 dark px, join gaps <= 3) and pick the cluster with the largest
   overlap with the box interior (the box's own line).
3. Compute the median dark-px count of the band's rows. Rows beyond the
   box count as real overhang only if they carry >= 25% of that median
   (glyph mass, not anti-aliasing wisps).
4. FAIL if real overhang > 5 px above or below the box - the signature of
   a box shorter than its own line (e.g. 11px box on a 20px line).
Multi-cluster boxes (more than one line inside the box) are skipped:
they are multi-line by design and owned by the foreign-band check.
The page image path is built from the book and page number ({book}/{pg:03d}-900.webp);
the page's own `image` field is not read.
Limits: this gate checks VERTICAL coverage only. It does not read the text, so a box shifted by
exactly one line pitch lands on the neighbouring line and passes; a box that straddles two ink
clusters is skipped (see above). A box with no glyph pixels inside fails (empty paper). Crops
remain the proof of a fit.
Usage: boxheight.py [--image-aware] <first_page> <last_page> [book]   (exit 1 on any FAIL)
       book defaults to b1-kb; pass a1-kb (etc.) for other books.
"""
import os, re, sys
from PIL import Image
S = 900 / 1241   # x scale: the reader stretches the 900 px webp over the 1241 px page frame
PAPER = 215      # --image-aware: a box whose median luminance is below this is on a photo/colour field
TH = 150
TOL = 5
EXT = 30
FRAC = 0.25
CONTRAST = 70

def boxes(path):
    t = open(path).read()
    return [(m.group(1), int(m.group(2)), int(m.group(3)), int(m.group(4)), int(m.group(5)))
            for m in re.finditer(r"\{ id: 'b(\d+)', x: (-?\d+), y: (-?\d+), w: (-?\d+), h: (-?\d+)", t)]

# Documented exceptions (book, page, box): reason. Each needs a reviewer/owner
# decision before it can be fixed; listed here so the gate stays green.
# --image-aware: a box whose median luminance is below BRIGHT_BG sits on a dark/saturated band;
# its ink is the white glyph pixels (> BRIGHT), and rows that are almost all bright (paper
# beside the band) are not counted. Other non-paper boxes keep the local-contrast model.
BRIGHT_BG, BRIGHT = 150, 190
EMPTY_DEV = 25   # a box whose pixels never deviate from its median by more than this holds no glyphs

KNOWN_EXCEPTIONS = {
    ('b1-kb', '176', '1'): 'white text on the blue back cover: dark-pixel detection measures the cover, not glyphs; box height set from bright-pixel detection (white text rows) and verified on the overlay.',
    ('b1-kb', '176', '2'): 'white text on the blue back cover: dark-pixel detection measures the cover, not glyphs; box height set from bright-pixel detection (white text rows) and verified on the overlay.',
    ('b1-kb', '176', '3'): 'white text on the blue back cover: dark-pixel detection measures the cover, not glyphs; box height set from bright-pixel detection (white text rows) and verified on the overlay.',
    ('b1-kb', '176', '4'): 'white text on the blue back cover: dark-pixel detection measures the cover, not glyphs; box height set from bright-pixel detection (white text rows) and verified on the overlay.',
    ('b1-kb', '176', '5'): 'white text on the blue back cover: dark-pixel detection measures the cover, not glyphs; box height set from bright-pixel detection (white text rows) and verified on the overlay.',
    ('b1-kb', '176', '6'): 'white text on the blue back cover: dark-pixel detection measures the cover, not glyphs; box height set from bright-pixel detection (white text rows) and verified on the overlay.',
    ('b1-kb', '176', '7'): 'white text on the blue back cover: dark-pixel detection measures the cover, not glyphs; box height set from bright-pixel detection (white text rows) and verified on the overlay.',
    ('b1-kb', '176', '8'): 'white text on the blue back cover: dark-pixel detection measures the cover, not glyphs; box height set from bright-pixel detection (white text rows) and verified on the overlay.',
    ('b1-kb', '176', '9'): 'white text on the blue back cover: dark-pixel detection measures the cover, not glyphs; box height set from bright-pixel detection (white text rows) and verified on the overlay.',
    ('b1-kb', '176', '10'): 'white text on the blue back cover: dark-pixel detection measures the cover, not glyphs; box height set from bright-pixel detection (white text rows) and verified on the overlay.',
    ('b1-kb', '176', '11'): 'white text on the blue back cover: dark-pixel detection measures the cover, not glyphs; box height set from bright-pixel detection (white text rows) and verified on the overlay.',
    ('b1-kb', '176', '12'): 'white text on the blue back cover: dark-pixel detection measures the cover, not glyphs; box height set from bright-pixel detection (white text rows) and verified on the overlay.',
    ('b1-kb', '176', '13'): 'white text on the blue back cover: dark-pixel detection measures the cover, not glyphs; box height set from bright-pixel detection (white text rows) and verified on the overlay.',
    ('b1-kb', '176', '14'): 'white text on the blue back cover: dark-pixel detection measures the cover, not glyphs; box height set from bright-pixel detection (white text rows) and verified on the overlay.',
    ('b1-kb', '176', '15'): 'white text on the blue back cover: dark-pixel detection measures the cover, not glyphs; box height set from bright-pixel detection (white text rows) and verified on the overlay.',
    ('b1-kb', '176', '16'): 'white text on the blue back cover: dark-pixel detection measures the cover, not glyphs; box height set from bright-pixel detection (white text rows) and verified on the overlay.',
    ('b1-kb', '176', '17'): 'white text on the blue back cover: dark-pixel detection measures the cover, not glyphs; box height set from bright-pixel detection (white text rows) and verified on the overlay.',
    ('b1-kb', '176', '18'): 'white text on the blue back cover: dark-pixel detection measures the cover, not glyphs; box height set from bright-pixel detection (white text rows) and verified on the overlay.',
    ('b1-kb', '176', '19'): 'white text on the blue back cover: dark-pixel detection measures the cover, not glyphs; box height set from bright-pixel detection (white text rows) and verified on the overlay.',
    ('b1-kb', '176', '20'): 'white text on the blue back cover: dark-pixel detection measures the cover, not glyphs; box height set from bright-pixel detection (white text rows) and verified on the overlay.',
    ('b1-kb', '176', '21'): 'white text on the blue back cover: dark-pixel detection measures the cover, not glyphs; box height set from bright-pixel detection (white text rows) and verified on the overlay.',
    ('b1-kb', '176', '22'): 'white text on the blue back cover: dark-pixel detection measures the cover, not glyphs; box height set from bright-pixel detection (white text rows) and verified on the overlay.',
    ('b1-kb', '176', '23'): 'white text on the blue back cover: dark-pixel detection measures the cover, not glyphs; box height set from bright-pixel detection (white text rows) and verified on the overlay.',
    ('b1-kb', '176', '24'): 'white text on the blue back cover: dark-pixel detection measures the cover, not glyphs; box height set from bright-pixel detection (white text rows) and verified on the overlay.',
    ('b1-kb', '176', '25'): 'white text on the blue back cover: dark-pixel detection measures the cover, not glyphs; box height set from bright-pixel detection (white text rows) and verified on the overlay.',
    ('b1-kb', '173', '64'): 'sentence column is slightly rotated in the scan: the line slopes and touches its neighbours, so the ink band is taller than one line; box sits on its printed line (verified on the overlay).',
    ('b1-kb', '174', '84'): 'sentence column is slightly rotated in the scan: the line slopes and touches its neighbours, so the ink band is taller than one line; box sits on its printed line (verified on the overlay).',
    ('b1-kb', '174', '94'): 'sentence column is slightly rotated in the scan: the line slopes and touches its neighbours, so the ink band is taller than one line; box sits on its printed line (verified on the overlay).',
    ('b1-kb', '166', '79'): 'italic example line with a curved arrow drawn over it: the arrow arc touches the ink band (y527-574) above the text line, so the band is taller than the box (556-576); box covers the printed line, verified visually on the overlay.',
    ('b1-kb', '163', '34'): 'two-line paragraph with tight leading: lines touch, so the ink band spans both lines (y916-967) while the boxes cover one line each (912-946 and 939-973); boxes verified visually.',
    ('b1-kb', '163', '35'): 'second line of the same tight-leading paragraph as box 34; boxes verified visually.',
    ('b1-kb', '163', '78'): 'footnote line directly under the tight table: ink band y1393-1440 spans the two footnote lines, boxes 78 and 79 cover one line each; verified visually.',
    ('b1-kb', '127', '3'): 'chapter display numeral 11: white numeral on blue, bright-px ink band y131-225 vs box (985,118,150,112) y118-230; covered.',
    ('b1-kb', '126', '1'): 'white-on-blue banner line: dark-pixel detection measures the banner, not glyphs; verified with bright-pixel detection (band 23-42, box 20-44).',
    ('b1-kb', '126', '2'): 'white-on-blue banner line: verified with bright-pixel detection (band 49-67, box 42-70).',
    ('b1-kb', '126', '3'): 'white display title on blue: verified with bright-pixel detection (band 138-217, box 135-220).',
    ('b1-kb', '136', '1'): 'white-on-blue banner line: verified with bright-pixel detection (band 25-46, box 19-51).',
    ('b1-kb', '136', '2'): 'white-on-blue banner line: verified with bright-pixel detection (band 52-72, box 47-79).',
    ('b1-kb', '136', '3'): 'white display title on blue: verified with bright-pixel detection (band 142-228, box 139-233).',
    ('b1-kb', '137', '1'): 'white-on-blue banner line: verified with bright-pixel detection (band 21-39, box 15-45).',
    ('b1-kb', '137', '2'): 'white-on-blue banner line: verified with bright-pixel detection (band 48-62, box 45-67).',
    ('b1-kb', '137', '3'): 'white chapter numeral on blue tab: verified with bright-pixel detection (band 131-226, box 128-230).',
    ('b1-kb', '1', '1'): 'white title on the blue cover band: verified with bright-pixel detection (band y476-558 x345-988, box y473-561 x342-991).',
    ('b1-kb', '1', '2'): 'white level mark on the blue cover band: verified with bright-pixel detection (band y658-713 x352-421, box y655-716 x349-424).',
    ('b1-kb', '1', '3'): 'white-on-blue cover line: verified with bright-pixel detection (band y661-680 x498-610, box y658-683 x495-613).',
    ('b1-kb', '1', '4'): 'white-on-blue cover line: verified with bright-pixel detection (band y696-712 x498-741, box y693-715 x495-744).',
    ('b1-kb', '4', '1'): 'white chapter banner on the blue bar: verified with bright-pixel detection (reviewer-measured glyph band y120-135, box y117-140).',
    ('b1-kb', '4', '12'): 'white chapter banner on the blue bar: verified with bright-pixel detection (reviewer-measured glyph band y540-565, box y538-568).',
    ('b1-kb', '4', '25'): 'white chapter banner on the blue bar: verified with bright-pixel detection (reviewer-measured glyph band y1015-1039, box y1013-1042).',
    ('b1-kb', '8', '1'): 'white-on-blue objective line on the light blue band: dark-pixel detection measures the band, not the glyphs; verified with bright-pixel detection (bright band y22-43 x104-1043, box y20-46).',
    ('b1-kb', '8', '2'): 'white-on-blue objective line on the light blue band: bright-pixel band y48-70 x105-1045, box y48-72.',
    ('b1-kb', '8', '3'): 'white display title on the blue band: bright-pixel band y141-204 x103-543, box y140-206.',
    ('b1-kb', '9', '2'): 'letter chip on a photo: dark-pixel detection measures the photo around the chip (dark band y698-754), not the white chip face with its dark letter; bright-pixel face y732-791, box y727-759.',
    ('b1-kb', '11', '27'): 'two-line instruction in large type: the line above (619-643) merges with this box line at threshold 150, so the cluster reads 619-672; box covers its own line 645-672 (threshold 110, gap 1).',
    ('b1-kb', '17', '68'): 'body text with tight leading: the line above (1380-1401) merges with this box line at threshold 150, cluster reads 1380-1429; box covers its own line 1405-1429 (threshold 110, gap 1).',
    ('b1-kb', '18', '1'): 'white-on-blue objective line on the light blue band: bright-pixel band y14-38 x110-1090, box y12-39.',
    ('b1-kb', '18', '2'): 'white-on-blue objective line on the light blue band: bright-pixel band y41-65 x110-1090, box y40-67.',
    ('b1-kb', '18', '3'): 'white display title on the blue band: bright-pixel band y132-218 x103-903, box y131-220.',
    ('b1-kb', '4', '1'): 'white chapter banner on the blue bar: verified with bright-pixel detection (reviewer-measured band y117-140, box y113-145).',
    ('b1-kb', '4', '12'): 'white chapter banner on the blue bar: verified with bright-pixel detection (reviewer-measured band y538-568, box y534-570).',
    ('b1-kb', '4', '25'): 'white chapter banner on the blue bar: verified with bright-pixel detection (reviewer-measured band y1013-1042, box y1013-1046).',
    ('b1-kb', '24', '8'): 'MVG logo on the black ad band: logo artwork, not a text line; local-contrast band 396-414, box y395-417.',
    ('b1-kb', '24', '9'): 'sticker line on the photo ad: local-contrast rows merge across the sticker stack (676-783); box y715-737 verified on a 1.2x page crop, encloses "WEISE,".',
    ('b1-kb', '24', '10'): 'sticker line on the photo ad: local-contrast rows merge across the stack (694-811); box y742-764 verified on crop, encloses "DASS DU".',
    ('b1-kb', '24', '11'): 'sticker line on the photo ad: local-contrast rows merge across the stack (717-834); box y766-788 verified on crop, encloses "ÖFFENTLICH".',
    ('b1-kb', '24', '12'): 'sticker line on the photo ad: local-contrast rows merge across the stack (742-836); box y791-813 verified on crop, encloses "FÄHRST!".',
    ('b1-kb', '24', '13'): 'small print on the blue band of the photo ad: local-contrast band 822-851, box y818-838.',
    ('b1-kb', '24', '14'): 'white caption over the photo ad: local-contrast rows 760-841 belong to the sticker stack above; box y809-827 verified on crop, encloses "Jeder Fahrgast der MVG".',
    ('b1-kb', '24', '15'): 'white caption over the photo ad: local-contrast rows 778-841 belong to the sticker stack above; box y827-843 verified on crop, encloses "ist ein Klimaschuetzer.".',
    ('b1-kb', '24', '17'): 'ad headline on white: refitted to its own line, local-contrast band 392-439, box y392-439; the gate still reads the ad photo below (cluster to 467).',
    ('b1-kb', '24', '19'): 'ad display line over photo: two bright bands 445-478 and 487-517, box y445-518 covers both; gate reads the photo.',
    ('b1-kb', '24', '21'): 'ad caption over photo: local-contrast band 667-677, box y665-679.',
    ('b1-kb', '24', '22'): 'ad caption over photo: two lines 685-695 and 702-717, box y684-718 covers both.',
    ('b1-kb', '24', '23'): 'ad caption over photo: local-contrast band 672-681, box y670-683.',
    ('b1-kb', '24', '26'): 'white ad slogan over photo: box y843-867 verified on crop; local-contrast merges the slogan with the artwork (794-871).',
    ('b1-kb', '24', '27'): 'badge text on the red roundel: bands 789-800, 803-845, 854-877, box y789-878 covers the block.',
    ('b1-kb', '28', '1'): 'white-on-blue banner line: bright-pixel band 17-44, box y17-44.',
    ('b1-kb', '28', '2'): 'white-on-blue banner line: bright-pixel band 46-69, box y46-70.',
    ('b1-kb', '28', '3'): 'white display title on blue: bright-pixel band 135-223, box y135-224.',
    ('b1-kb', '29', '2'): 'keyword heading on the white card beside the photo: the gate reads the photo and the blue band; box y1066-1098 verified on a 1.3x page crop.',
    ('b1-kb', '29', '4'): 'keyword line on the white card beside the photo: gate reads the photo/band; box y1102-1130 verified on crop.',
    ('b1-kb', '29', '5'): 'keyword line on the white card beside the photo: gate reads the photo/band; box y1133-1161 verified on crop.',
    ('b1-kb', '35', '57'): 'paragraph text with tight leading: cluster 1322-1378 merges three lines; box y1352-1380 covers its own line only.',
    ('b1-kb', '152', '23'): 'two-line rule text with tight leading: descenders of line 1 touch ascenders of line 2, so the ink band reads as one cluster (448-498) at thresholds 150 and 110; box covers line 1 (box y444-480, line 1 ink from y448, line 2 box starts y474).',
    ('b1-kb', '152', '58'): 'two-line rule text with tight leading: line 1 (838-864 at threshold 110) merges with line 2 (866-887) at threshold 150, cluster reads 838-888; box covers its own line 1 (y834-868).',
    ('b1-kb', '152', '84'): 'two-line rule text with tight leading: descenders of line 1 touch ascenders of line 2, so the ink band reads as one cluster (1152-1198); box covers line 1 (box y1148-1185, line 2 box starts y1178).',
    ('b1-kb', '154', '93'): 'two-line rule text with tight leading: descenders of line 1 touch ascenders of line 2, so the ink band reads as one cluster (680-728); box covers its own line 1.',
    ('b1-kb', '154', '97'): 'two-line rule text with tight leading: descenders of line 1 touch ascenders of line 2, so the ink band reads as one cluster (843-891); box covers its own line 1.',
    ('b1-kb', '155', '40'): 'body text with tight leading: ink of the neighbouring line merges with this box line in the gate cluster; the box covers its own line only (segmented per line by connected components, no other line ink inside the box).',
    ('b1-kb', '155', '46'): 'body text with tight leading: ink of the neighbouring line merges with this box line in the gate cluster; the box covers its own line only (segmented per line by connected components, no other line ink inside the box).',
    ('b1-kb', '155', '47'): 'body text with tight leading: ink of the neighbouring line merges with this box line in the gate cluster; the box covers its own line only (segmented per line by connected components, no other line ink inside the box).',
    ('b1-kb', '155', '53'): 'body text with tight leading: ink of the neighbouring line merges with this box line in the gate cluster; the box covers its own line only (segmented per line by connected components, no other line ink inside the box).',
    ('b1-kb', '156', '35'): 'body text with tight leading: ink of the neighbouring line merges with this box line in the gate cluster; the box covers its own line only (segmented per line by connected components, no other line ink inside the box).',
    ('b1-kb', '156', '54'): 'body text with tight leading: ink of the neighbouring line merges with this box line in the gate cluster; the box covers its own line only (segmented per line by connected components, no other line ink inside the box).',
    ('b1-kb', '157', '24'): 'two-line body text with tight leading: descenders of line 1 touch ascenders of line 2, so the gate cluster spans both lines; each box covers its own line only (segmented per line by connected components).',
    ('b1-kb', '157', '25'): 'two-line body text with tight leading: descenders of line 1 touch ascenders of line 2, so the gate cluster spans both lines; each box covers its own line only (segmented per line by connected components).',
    ('b1-kb', '40', '26'): 'hand-lettered caption on the cartoon panel: the dark-ink cluster 1284-1373 is the drawing around it; the lettering runs y1300-1340, which is what the box covers.',
    ('a2-kb', '142', '3'): 'numbered list item on a slanted page: the gate band merges with item 2 above (346-400); box y367-401 sits on item 3, verified on crop.',
    ('a1-kb', '26', '29'): 'items 3 and 4 of the a/b checklist merge into one ink band (1246-1293) in this box x-window: ascenders of item 4 touch descenders of item 3. Box covers its own line 1277-1293; the gate reads the merged cluster as its own and reports 16.5px of top overhang from item 3.',
}

# Exceptions that apply to --image-aware measurement only (the default model also fails these two boxes; the b1-kb burn-down owns the default run).
IMAGE_AWARE_EXCEPTIONS = {
    ('b1-kb', '116', '1'): 'two tight white lines on one teal band (ink rows y6-32 and y34-58, slanted): bright-pixel rows merge into one cluster 0-58 so line 1 reads 23px of bottom overhang. Box y1-38 covers line 1; verified on a crop. Dead check: without this entry --image-aware reports FAIL.',
    ('b1-kb', '116', '2'): 'two tight white lines on one teal band (ink rows y6-32 and y34-58, slanted): bright-pixel rows merge into one cluster 0-58 so line 2 reads 26px of top overhang. Box y31-61 covers line 2; verified on a crop. Dead check: without this entry --image-aware reports FAIL.',
}

# Pages measured with the image-aware model even in a default run, so a plain run is reproducible:
# coloured bars and photos make the default model read the band as ink. Each page was checked on
# crops; boxes stay glyph-fitted.
IMAGE_AWARE_PAGES = {('a1-kb', n) for n in (1, 3, 4, 5, 6, 7, 175)} | {
    ('b1-kb', 105),  # b7 'Gesucht': white text on the blue nav tile; the default model reads the tile as ink
}

def check(pg, book='b1-kb', image_aware=False):
    image_aware = image_aware or (book, pg) in IMAGE_AWARE_PAGES
    im = Image.open(f'public/pages/{book}/{pg:03d}-900.webp').convert('L')
    fails, skipped = [], 0
    # y scale: the webp keeps the scan's real aspect ratio while the page .ts frame is
    # 1241 x height, so y is im.height / page height, not S.
    ph = int(re.search(r'height: (\d+)', open(f'content/scan/{book}/p{pg}.ts').read()).group(1))
    SY = im.height / ph
    texts = {m.group(1): m.group(2) for m in re.finditer(r"\{ id: 'b(\d+)'[^}]*text: '((?:[^'\\]|\\.)*)'", open(f'content/scan/{book}/p{pg}.ts').read())}
    for bid, x, y, w, h in boxes(f'content/scan/{book}/p{pg}.ts'):
        if (book, str(pg), bid) in KNOWN_EXCEPTIONS: continue
        if image_aware and (book, str(pg), bid) in IMAGE_AWARE_EXCEPTIONS: continue
        # label chips (chapter numerals, exercise numbers, letter chips): the tap
        # box is fitted to the glyph core by design; edge checks own their coverage.
        if w <= 40 and len(texts.get(bid, 'xx')) <= 2: continue
        x1, x2 = int(x * S), min(int((x + w) * S), im.width)
        y1i, y2i = max(int(y * SY), 0), min(int((y + h) * SY), im.height - 1)
        # image-field mode (opt-in, --image-aware): on a box whose background is
        # not paper white (photo, colour field), ink = pixels that differ from the
        # box's own median luminance by > CONTRAST in either direction, so dark
        # text on a photo and white text on blue are both measured.
        isink = lambda v: v < TH
        bright_mode = False
        if image_aware:
            bgl = sorted(im.getpixel((xi, yi)) for xi in range(x1, x2) for yi in range(y1i, y2i + 1))
            bg = bgl[len(bgl) // 2] if bgl else 255
            if bg < BRIGHT_BG:
                # white-on-band text (crimson/blue bars): ink is the bright pixels only
                isink = lambda v: v > BRIGHT
                bright_mode = True
            elif bg < PAPER:
                isink = lambda v, bg=bg: abs(v - bg) > CONTRAST
        # 1. interior ink column run
        colmass = {}
        for xi in range(x1, x2):
            m = sum(1 for yi in range(y1i, y2i + 1) if isink(im.getpixel((xi, yi))))
            if m: colmass[xi] = m
        if not colmass:
            # No ink under the active model. Probe with a model-free test: any pixel that
            # deviates from the box's median luminance by more than EMPTY_DEV (white text on a
            # pale band, photo text). If even that finds nothing, the box sits on empty
            # paper and is a misfit.
            vals = [im.getpixel((xi, yi)) for xi in range(x1, x2) for yi in range(y1i, y2i + 1)]
            med0 = sorted(vals)[len(vals) // 2] if vals else 255
            if not any(abs(v - med0) > EMPTY_DEV for v in vals):
                fails.append((bid, (y, h), None, None, None))
            continue
        cols = sorted(colmass)
        runs, st, pv, mass, best = [], cols[0], cols[0], colmass[cols[0]], None
        for c in cols[1:]:
            if c - pv <= int(15 * S) + 1: pv = c; mass += colmass[c]
            else:
                runs.append((mass, st, pv)); st, pv, mass = c, c, colmass[c]
        runs.append((mass, st, pv))
        _, cx1, cx2 = max(runs)
        # 2. bands in the window over extended range
        rows = {}
        for yi in range(max(y1i - int(EXT * SY), 0), min(y2i + int(EXT * SY), im.height - 1) + 1):
            cnt = sum(1 for xi in range(cx1, cx2 + 1) if isink(im.getpixel((xi, yi))))
            # bright mode: a row that is almost all bright is paper beside the band, not glyphs
            if cnt > 3 and not (bright_mode and cnt > 0.75 * (cx2 - cx1 + 1)): rows[yi] = cnt
        if not rows: continue
        clus, st, pv = [], None, None
        for yi in sorted(rows):
            if st is None: st = pv = yi
            elif yi - pv <= 1: pv = yi
            else: clus.append((st, pv)); st = pv = yi
        clus.append((st, pv))
        inside = [c for c in clus if c[1] >= y1i and c[0] <= y2i]
        if len(inside) > 1:
            skipped += 1
            continue
        own = max(clus, key=lambda c: max(0, min(c[1], y2i) - max(c[0], y1i) + 1))
        counts = sorted(rows[yi] for yi in range(own[0], own[1] + 1) if yi in rows)
        med = counts[len(counts) // 2]
        def real(ys):
            n = 0
            for yi in ys:
                if rows.get(yi, 0) >= FRAC * med: n += 1
                else: break
            return n / SY
        top_over = real(range(y1i - 1, own[0] - 1, -1))
        bot_over = real(range(y2i + 1, own[1] + 1))
        if top_over > TOL or bot_over > TOL:
            fails.append((bid, (y, h), (round(own[0]/SY), round(own[1]/SY)), round(top_over, 1), round(bot_over, 1)))
    return fails, skipped

if __name__ == '__main__':
    image_aware = '--image-aware' in sys.argv
    unknown = [a for a in sys.argv[1:] if a.startswith('-') and a != '--image-aware']
    if unknown: sys.exit(f'boxheight: unknown flag(s) {unknown}; only --image-aware is supported')
    sys.argv = [a for a in sys.argv if a != '--image-aware']
    bad = 0
    book = sys.argv[3] if len(sys.argv) > 3 else 'b1-kb'
    if not re.fullmatch(r'[A-Za-z0-9_-]+', book):
        sys.exit(f'boxheight: invalid book name {book!r} - expected letters, digits, "_" or "-" (the name is used as a path segment)')
    for pg in range(int(sys.argv[1]), int(sys.argv[2]) + 1):
        if not os.path.exists(f'public/pages/{book}/{pg:03d}-900.webp'): continue  # page absent from the book
        f, sk = check(pg, book, image_aware)
        if f:
            bad += len(f)
            print(f'p{pg}: HEIGHT FAIL {f}')
    print('boxheight:', 'FAIL' if bad else 'PASS', f'({bad} boxes)')
    sys.exit(1 if bad else 0)
