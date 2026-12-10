// Scan-overlap validator: fails (exit 1) on two tap-shadowing defects:
//  1. ANY box whose CENTER is covered by a box that renders LATER in the same
//     page's words list. The later box wins the tap at that point, so the
//     covered box shows the neighbour's popup (reviewer class "wrong popup":
//     a2-kb/61 '8'->'a', b1-kb/24 'b'->'Sehen', a2-kb/10 'Julia'->'habe').
//  2. Any pair where the earlier box's center falls inside the LATER box's GROWN
//     rect, grown by the reader's own rule (half the gap to the neighbour, capped
//     at MAX_GAP/2 = 13, full 13 whenever two boxes overlap), plus a MARGIN of 10
//     content units. The drawn rects are the wrong object: ScanReader pads the hit
//     area, so a box whose center clears its neighbour's drawn rect can still lose
//     the tap. The old 4 page-px test passed the whole 4-to-13 band, which is how
//     five a1-ab pairs and all 28 on glossar-a2 p11 read as clean while failing.
import fs from 'node:fs'
import path from 'node:path'

// every book under content/scan is a root: a book that is not listed here is not
// checked, and a page nobody checks is a page that ships its wrong popups
const rootDir = 'content/scan'
const roots = fs.existsSync(rootDir)
  ? fs
      .readdirSync(rootDir, { withFileTypes: true })
      .filter((entry) => entry.isDirectory())
      .map((entry) => path.join(rootDir, entry.name))
      .filter((dir) => fs.readdirSync(dir).some((f) => /^p\d+\.ts$/.test(f)))
      .sort()
  : []
const violations = []
for (const dir of roots) {
  if (!fs.existsSync(dir)) continue
  for (const f of fs.readdirSync(dir)) {
    if (!/^p\d+\.ts$/.test(f)) continue
    const src = fs.readFileSync(path.join(dir, f), 'utf8')
    const wi = src.indexOf('words:')
    if (wi < 0) continue
    const wm = src.slice(wi).split('],')[0]
    const re = /\{ id: ["']([^"']+)["'], x: (\d+), y: (\d+), w: (\d+), h: (\d+), text: ["']((?:[^"'\\]|\\.)*)["']/g
    const boxes = []
    let m
    while ((m = re.exec(wm))) boxes.push({ id: m[1], x: +m[2], y: +m[3], w: +m[4], h: +m[5], text: m[6] })
    // The reader grows every box's hit area toward its neighbours by half the gap
    // to that neighbour, capped at MAX_GAP/2, and falls back to the full MAX_GAP/2
    // on every side whenever two boxes overlap at all. A box's centre is therefore
    // lost to a LATER box whenever that later box's GROWN rect reaches the centre,
    // which is a much wider set than the drawn rects suggest. Measure the grown
    // rect, not the drawn one: that is the object a finger meets.
    // Known over-flag of the model above, measured on the live build at 1400 and 390:
    // a2-kb p132 b56/b58/b60/b62/b67/b70/b71 and a2-kb p56 b67 really do lose their
    // centre (the later box's hit area crosses the centre by about 7 image units), but
    // a1-ab p55 b12, b13 and b14 do not. There the drawn rects already overlap, the
    // neighbour's drawn rect stops about 10 CSS px above the centre at 1400, and its
    // real pad covers only half that gap, so it never reaches the centre. The full
    // MAX_GAP/2 overlap fallback is what flags those three: a band-0 flag on
    // overlapping rects is a lead to check, not a defect to repair, and it must never
    // be "fixed" by shrinking a box's height.
    const MAX_GAP = 26
    // repair target: a box's centre must clear a neighbour's grown rect by this much
    const MARGIN = 10
    const pads = (r) => {
      let up = MAX_GAP, down = MAX_GAP, left = MAX_GAP, right = MAX_GAP
      for (const o of boxes) {
        if (o === r) continue
        const vOverlap = Math.min(r.x + r.w, o.x + o.w) - Math.max(r.x, o.x)
        const hOverlap = Math.min(r.y + r.h, o.y + o.h) - Math.max(r.y, o.y)
        if (vOverlap > 0) {
          if (o.y + o.h <= r.y + 0.5) up = Math.min(up, r.y - (o.y + o.h))
          else if (o.y >= r.y + r.h - 0.5) down = Math.min(down, o.y - (r.y + r.h))
          else if (o.y + o.h <= r.y + r.h / 2) up = 0
          else if (o.y >= r.y + r.h / 2) down = 0
        }
        if (hOverlap > 0) {
          if (o.x + o.w <= r.x + 0.5) left = Math.min(left, r.x - (o.x + o.w))
          else if (o.x >= r.x + r.w - 0.5) right = Math.min(right, o.x - (r.x + r.w))
          else if (o.x + o.w <= r.x + r.w / 2) left = 0
          else if (o.x >= r.x + r.w / 2) right = 0
        }
      }
      return { t: Math.max(0, up) / 2, b: Math.max(0, down) / 2, l: Math.max(0, left) / 2, r: Math.max(0, right) / 2 }
    }
    const grownRects = boxes.map((r) => {
      const p = pads(r)
      return { x: r.x - p.l, y: r.y - p.t, w: r.w + p.l + p.r, h: r.h + p.t + p.b }
    })
    boxes.forEach((small, i) => {
      const cx = small.x + small.w / 2
      const cy = small.y + small.h / 2
      for (let j = i + 1; j < boxes.length; j++) {
        const big = boxes[j]
        const inside = (r) => cx >= r.x - MARGIN && cx <= r.x + r.w + MARGIN && cy >= r.y - MARGIN && cy <= r.y + r.h + MARGIN
        if (inside(big)) {
          violations.push({ page: path.join(dir, f), marker: small, coveredBy: big, kind: 'center-covered' })
          continue
        }
        if (inside(grownRects[j])) {
          violations.push({ page: path.join(dir, f), marker: small, coveredBy: big, kind: 'center-in-pad' })
        }
      }
    })
  }
}
const perRoot = new Map(roots.map((dir) => [dir, 0]))
for (const v of violations) {
  const dir = roots.find((root) => v.page.startsWith(root + path.sep)) || '?'
  perRoot.set(dir, (perRoot.get(dir) || 0) + 1)
}
if (violations.length) {
  console.error(`scan overlap violations: ${violations.length} in ${roots.length} roots`)
  for (const dir of roots) console.error(`  ${dir}: ${perRoot.get(dir) || 0}`)
  for (const v of violations) {
    console.error(`  [${v.kind}] ${v.page} "${v.marker.text}" (${v.marker.id}) vs later "${v.coveredBy.text.slice(0, 30)}" (${v.coveredBy.id})`)
  }
  process.exit(1)
}
console.log(`scan overlap validator: 0 violations in ${roots.length} roots`)
for (const dir of roots) console.log(`  ${dir}: 0`)
