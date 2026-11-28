// Scan-overlap validator: fails (exit 1) when a small marker box (digit,
// letter, exercise marker - text of 3 chars or less) has its CENTER covered
// by a box that renders LATER in the same page's words list. The later box
// wins the tap at that point, so the marker shows the neighbour's popup
// (reviewer class "wrong popup": a2-kb/61 '8'->'a', b1-kb/24 'b'->'Sehen').
// Large text-text overlaps are authoring style and stay legal; only small
// markers are gated, because their tap target is tiny and their gloss is
// unambiguous. Fix by shrinking or moving the covering box off the marker.
import fs from 'node:fs'
import path from 'node:path'

const roots = ['content/scan/a1-kb', 'content/scan/a2-kb', 'content/scan/b1-kb']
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
      if (small.text.trim().length > 3) return
      const cx = small.x + small.w / 2
      const cy = small.y + small.h / 2
      for (let j = i + 1; j < boxes.length; j++) {
        const big = boxes[j]
        if (cx >= big.x && cx <= big.x + big.w && cy >= big.y && cy <= big.y + big.h) {
          violations.push({ page: path.join(dir, f), marker: small, coveredBy: big })
        }
      }
    })
  }
}
if (violations.length) {
  console.error(`scan overlap violations: ${violations.length}`)
  for (const v of violations) {
    console.error(`  [marker-center-covered] ${v.page} "${v.marker.text}" (${v.marker.id}) center covered by "${v.coveredBy.text.slice(0, 30)}" (${v.coveredBy.id})`)
  }
  process.exit(1)
}
console.log('scan overlap validator: 0 violations')
