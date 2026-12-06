// Scan-overlap validator: fails (exit 1) on two tap-shadowing defects:
//  1. ANY box whose CENTER is covered by a box that renders LATER in the same
//     page's words list. The later box wins the tap at that point, so the
//     covered box shows the neighbour's popup (reviewer class "wrong popup":
//     a2-kb/61 '8'->'a', b1-kb/24 'b'->'Sehen', a2-kb/10 'Julia'->'habe').
//  2. Any pair of OVERLAPPING boxes where the earlier box's center clears the
//     later box by less than 4 page-px: at phone scale a page-px is ~0.3 CSS
//     px, so subpixel rounding lands the center tap inside the neighbour
//     (a2-kb/54 'der Pass'->'Beamtin'). Fix by separating the boxes onto
//     their printed lines.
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
    boxes.forEach((small, i) => {
      const cx = small.x + small.w / 2
      const cy = small.y + small.h / 2
      for (let j = i + 1; j < boxes.length; j++) {
        const big = boxes[j]
        if (cx >= big.x && cx <= big.x + big.w && cy >= big.y && cy <= big.y + big.h) {
          violations.push({ page: path.join(dir, f), marker: small, coveredBy: big, kind: 'center-covered' })
          continue
        }
        const overlap = small.x < big.x + big.w && big.x < small.x + small.w && small.y < big.y + big.h && big.y < small.y + small.h
        if (overlap) {
          const dx = Math.max(big.x - cx, 0, cx - (big.x + big.w))
          const dy = Math.max(big.y - cy, 0, cy - (big.y + big.h))
          if (Math.hypot(dx, dy) < 4) violations.push({ page: path.join(dir, f), marker: small, coveredBy: big, kind: 'near-touch' })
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
