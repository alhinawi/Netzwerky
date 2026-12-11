#!/usr/bin/env node
// A word tap must resolve against the page element's own rect, so that a page wrapper
// that scrolls cannot shift the point off the word. No browser: the conversion is a
// function of the rect it is given, so the test feeds it the rects a scrolled wrapper
// produces and asks which printed box the resulting point lands in.
//
// The failure this locks down: measuring against an ancestor whose rect does not move
// with the wrapper's scroll shifts the point up by the scroll offset, so a small word
// box lands one line up. Run: node scripts/test-tap-point.mjs
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import ts from 'typescript'

const root = dirname(dirname(fileURLToPath(import.meta.url)))
const loadTs = (file) => {
  const js = ts.transpileModule(readFileSync(join(root, file), 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 },
  }).outputText
  const mod = { exports: {} }
  new Function('exports', 'module', 'require', js)(mod.exports, mod, () => { throw new Error('unexpected require in ' + file) })
  return mod.exports
}

const { pagePoint, tapRect } = loadTs('lib/tapPoint.ts')
const page = loadTs('content/scan/a2-kb/p103.ts').p103
const W = page.width, H = page.height

// the page rendered at a laptop width, inside a wrapper that scrolls by N
const renderW = 1180
const renderH = (renderW / W) * H
const wrapTop = 71
const scrolledRect = (scrollTop, scrollLeft = 0) => ({ left: 12 - scrollLeft, top: wrapTop - scrollTop, width: renderW, height: renderH })
// the rect an ancestor that does not move with the wrapper's scroll reports
const staleAncestorRect = (scrollLeft = 0) => ({ left: 12 - scrollLeft, top: wrapTop, width: renderW, height: renderH })

const boxes = page.words
const inside = (px, py) => boxes.filter((b) => px >= b.x && px <= b.x + b.w && py >= b.y && py <= b.y + b.h)
const clientOf = (box, rect) => ({
  clientX: rect.left + ((box.x + box.w / 2) / W) * rect.width,
  clientY: rect.top + ((box.y + box.h / 2) / H) * rect.height,
})

// a small printed box whose centre is covered by no other box, low enough that a 60 px
// scroll still leaves it inside the wrapper
const target = boxes.find((b) => b.h <= 32 && b.y > 300 && inside(b.x + b.w / 2, b.y + b.h / 2).length === 1)
if (!target) throw new Error('no unambiguous small box on a2-kb p103 to test with')

let failed = 0
const check = (name, ok, detail) => {
  console.log(`${ok ? 'ok  ' : 'FAIL'}  ${name}${detail ? '  (' + detail + ')' : ''}`)
  if (!ok) failed++
}

const SCROLL = 60
for (const [label, scrollTop, scrollLeft] of [['scrollTop 0', 0, 0], ['scrollTop 60', SCROLL, 0], ['scrollTop 60, scrollLeft 30', SCROLL, 30]]) {
  const rect = scrolledRect(scrollTop, scrollLeft)
  const { clientX, clientY } = clientOf(target, rect)
  const { px, py } = pagePoint(clientX, clientY, rect, W, H)
  const hits = inside(px, py).map((b) => b.id)
  check(`${label}: the tapped point lands on the box under the finger`, hits.length === 1 && hits[0] === target.id,
    `page ${px.toFixed(1)},${py.toFixed(1)} -> ${hits.join(',') || 'nothing'} (want ${target.id})`)
}

{
  // the old behaviour: the same tap measured against a rect that ignores the wrapper's scroll
  const rect = scrolledRect(SCROLL)
  const { clientX, clientY } = clientOf(target, rect)
  const { py: goodPy } = pagePoint(clientX, clientY, rect, W, H)
  const { py: stalePy } = pagePoint(clientX, clientY, staleAncestorRect(), W, H)
  const staleHits = inside((target.x + target.w / 2), stalePy).map((b) => b.id)
  check('the scroll-blind rect misses the box under the finger', !staleHits.includes(target.id),
    `py ${stalePy.toFixed(1)} instead of ${goodPy.toFixed(1)}, lands on ${staleHits.join(',') || 'nothing'}`)
  check('the miss is the wrapper scroll in page units', Math.abs((goodPy - stalePy) - (SCROLL * H) / renderH) < 0.01,
    `${(goodPy - stalePy).toFixed(1)} printed units for ${SCROLL} rendered px`)
}

// Regression: a container with internal scroll has a stale top, while its base
// scan image's rect follows the scroll. A tap just inside a target's top edge must
// still map into the target; the old container rect maps it to the line above.
const a1 = loadTs('content/scan/a1-kb/p72.ts').p72
const a2 = page
const edgeCase = (pg, id, width, height, scrollTop) => {
  const targetBox = pg.words.find((b) => b.id === id)
  const prev = pg.words.find((b) => b.y + b.h === targetBox.y && b.x < targetBox.x + targetBox.w && b.x + b.w > targetBox.x)
  const renderW = width
  const renderH = renderW * pg.height / pg.width
  const container = { left: 0, top: 100, width: renderW, height: renderH }
  const scan = { ...container, top: container.top - scrollTop }
  const clientX = scan.left + ((targetBox.x + targetBox.w / 2) / pg.width) * scan.width
  const clientY = scan.top + (targetBox.y / pg.height) * scan.height + 1
  const rect = tapRect(container, scan)
  const { px, py } = pagePoint(clientX, clientY, rect, pg.width, pg.height)
  const hits = pg.words.filter((b) => px >= b.x && px <= b.x + b.w && py >= b.y && py <= b.y + b.h)
  const old = pagePoint(clientX, clientY, container, pg.width, pg.height)
  const oldHits = pg.words.filter((b) => old.px >= b.x && old.px <= b.x + b.w && old.py >= b.y && old.py <= b.y + b.h)
  check(`${pg.book} ${pg.printed} at ${width}px scroll ${scrollTop}: edge tap hits ${id}`, hits.some((b) => b.id === id),
    `image rect -> ${hits.map((b) => b.id).join(',') || 'nothing'}`)
  check(`${pg.book} ${pg.printed} at ${width}px scroll ${scrollTop}: container rect reproduces miss`, !oldHits.some((b) => b.id === id),
    `container rect -> ${oldHits.map((b) => b.id).join(',') || 'nothing'}${prev ? ` (previous box ${prev.id})` : ''}`)
}
for (const [w, h, scroll] of [[360, 640, 10], [320, 568, 9]]) {
  edgeCase(a1, 'v2', w, h, scroll)
  edgeCase(a2, 'n5b', w, h, scroll)
}
const fallbackContainer = { left: 0, top: 0, width: 100, height: 200 }
check('missing image falls back to a valid container rect', tapRect(fallbackContainer, null) === fallbackContainer, 'fallback')
check('zero-width image falls back to a valid container rect', tapRect(fallbackContainer, { left: 0, top: 0, width: 0, height: 100 }) === fallbackContainer, 'fallback')
check('zero-height image falls back to a valid container rect', tapRect(fallbackContainer, { left: 0, top: 0, width: 100, height: 0 }) === fallbackContainer, 'fallback')
const rest = { left: 0, top: 0, width: 100, height: 200 }
const atRest = tapRect(rest, { ...rest })
const restPoint = pagePoint(25, 40, rest, 100, 200)
const scanPoint = pagePoint(25, 40, atRest, 100, 200)
check('base scan rect identical at rest is a no-op', restPoint.px === scanPoint.px && restPoint.py === scanPoint.py, 'same rendered coordinates')

console.log(failed ? `\n${failed} check(s) failed` : '\nall tap-point checks passed')
process.exit(failed ? 1 : 0)
