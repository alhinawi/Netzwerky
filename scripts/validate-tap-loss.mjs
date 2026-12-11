#!/usr/bin/env node
// Tap-loss gate: for every printed word box on every page of every book, ask the
// reader's own resolver whether a tap on that box's centre opens that box.
//
// The gate this replaces measured geometry: a box whose centre fell inside a
// neighbour's grown (padded) tap rect, plus a 10-unit margin. It reported 1148 boxes
// across the eight books (a2-kb 695, b1-kb 314). Taps on the served build showed none
// of them were defects: a grown rect is a hit area, not an owner, and the reader gives
// a box's own printed rect priority over every padded candidate. A gate that flags
// near-misses turns the per-book counts in every page-data PR into noise.
//
// What a student can actually lose is narrower: aiming at the middle of a printed word
// and getting another word's popup. That happens only when the reader's resolver,
// handed that box's centre, answers with a different box. So that is the whole test.
//
// The resolver is not copied here. components/ScanReader.tsx and this script both
// import lib/tapWinner.ts, so there is one implementation of the order (printed rect
// first, then the padded candidate, then the smallest area, ties to the later box) and
// the check cannot drift from the reader. The self-test below re-proves that order on
// every run, and the import check below fails the gate if ScanReader stops using the
// shared module and re-inlines a copy.
//
// Where a static centre tap still stops short of a real finger, so a zero is read for
// exactly what it is:
//  - Only the centre point is tested. A tap nearer a box's edge can land inside a
//    neighbour's printed rect, and the neighbour wins there by design. That overlap
//    band is what the pads are for; it is not a defect and this gate does not flag it.
//  - Only word boxes are simulated. Anything painted over a word box (an audio play
//    button, a text input, the ✓ check button, the open popup) takes the tap in the DOM
//    before tapWinner runs. Those overlays come from audio/fields/matchings data and are
//    outside this gate.
//  - A programmatic click (detail === 0) skips the resolver in the reader; a finger
//    never sends one, so the check follows the finger.
//  - The reader converts a client point through the loaded base scan image's rect; the
//    check works directly in page units, which is where that conversion lands when the
//    scan is loaded and aligned.
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)))

// Page data and the resolver are TypeScript. Node strips the types on import (22.18+),
// which keeps this check reading the same files the app ships instead of a regex copy.
let tap
try {
  tap = await import(pathToFileURL(path.join(root, 'lib', 'tapWinner.ts')).href)
} catch (e) {
  console.error(`tap-loss gate: cannot import lib/tapWinner.ts (${e.message}).`)
  console.error(`This check needs Node 22.18 or newer for TypeScript type stripping; this is Node ${process.version}.`)
  process.exit(1)
}
const { tapPadFor, tapTargetsFor, tapWinner, isLiveWord } = tap

// ---------------------------------------------------------------- resolver self-test
// The gate is only as honest as its assumption that lib/tapWinner still resolves in the
// documented order. These cases pin that order; if one fails, the resolver changed and
// the gate has to be re-derived before its counts mean anything.
const failures = []
const expect = (name, got, want) => {
  if (got !== want) failures.push(`${name}: got ${JSON.stringify(got)}, expected ${JSON.stringify(want)}`)
}
{
  // 1. A point inside one printed rect wins it, even when a neighbour's pad reaches it.
  const w = [
    { id: 'a', x: 0, y: 0, w: 100, h: 20, text: 'eins' },
    { id: 'b', x: 200, y: 0, w: 100, h: 20, text: 'zwei' },
  ]
  const t = tapTargetsFor(w, tapPadFor(w))
  expect('printed rect beats a neighbour pad', tapWinner(t, 50, 10), 'a')
  expect('padded band resolves when no printed rect holds the point', tapWinner(t, 105, 10), 'a')
  // 2. Inside two printed rects the shorter line wins.
  const s = [
    { id: 'a', x: 0, y: 0, w: 200, h: 40, text: 'line' },
    { id: 'b', x: 100, y: 0, w: 100, h: 20, text: 'word' },
  ]
  expect('shorter line wins inside two printed rects', tapWinner(tapTargetsFor(s, tapPadFor(s)), 150, 10), 'b')
  // 3. No printed rect holds the point: the smaller grown area wins.
  const g = [
    { id: 'a', x: 0, y: 0, w: 100, h: 20, text: 'eins' },
    { id: 'b', x: 120, y: 0, w: 100, h: 60, text: 'zwei' },
  ]
  expect('smaller grown area wins between pads', tapWinner(tapTargetsFor(g, tapPadFor(g)), 110, 10), 'a')
  // 4. Equal areas keep the later box, as paint order used to.
  const e = [
    { id: 'a', x: 0, y: 0, w: 100, h: 20, text: 'eins' },
    { id: 'b', x: 120, y: 0, w: 100, h: 20, text: 'zwei' },
  ]
  expect('a tie keeps the later box', tapWinner(tapTargetsFor(e, tapPadFor(e)), 110, 10), 'b')
  // 5. A box with no word in it opens nothing and never takes the point.
  const i = [{ id: 'a', x: 0, y: 0, w: 100, h: 20, text: '-' }]
  expect('an inert box opens nothing', tapWinner(tapTargetsFor(i, tapPadFor(i)), 50, 10), null)
  // 6. A separator box that carries its own gloss still opens.
  const gi = [{ id: 'a', x: 0, y: 0, w: 100, h: 20, text: '-', ar: 'شرطة' }]
  expect('a separator box with its own gloss is live', tapWinner(tapTargetsFor(gi, tapPadFor(gi)), 50, 10), 'a')
  // 7. Nothing at all under the point.
  expect('an empty page resolves nothing', tapWinner([], 10, 10), null)
}
// The reader must resolve with this module, not a second copy of it.
{
  const reader = fs.readFileSync(path.join(root, 'components', 'ScanReader.tsx'), 'utf8')
  const imported = /import\s*\{([^}]*)\}\s*from\s*'@\/lib\/tapWinner'/.exec(reader)
  const names = imported ? imported[1].split(',').map((s) => s.trim()).filter(Boolean) : []
  for (const need of ['tapPadFor', 'tapTargetsFor', 'tapWinner']) {
    if (!names.includes(need)) failures.push(`ScanReader.tsx no longer imports ${need} from '@/lib/tapWinner'`)
  }
  if (/\bconst\s+tapWinner\s*=/.test(reader)) failures.push('ScanReader.tsx defines its own tapWinner again')
}
if (failures.length) {
  console.error('tap-loss gate: the resolver no longer behaves as this gate assumes.')
  for (const f of failures) console.error(`  ${f}`)
  console.error('Re-derive the gate from components/ScanReader.tsx before trusting any count it prints.')
  process.exit(1)
}

// ------------------------------------------------------------------ every book, page, box
const scanDir = path.join(root, 'content', 'scan')
const books = fs
  .readdirSync(scanDir, { withFileTypes: true })
  .filter((d) => d.isDirectory())
  .map((d) => d.name)
  .sort()

const perBook = []
const lost = []
const loaderErrors = []
const duplicateIds = []
let allBoxes = 0
let allInert = 0
let allPages = 0

for (const book of books) {
  const dir = path.join(scanDir, book)
  const files = fs
    .readdirSync(dir)
    .map((f) => /^p(\d+)\.ts$/.exec(f))
    .filter(Boolean)
    .map((m) => ({ file: m[0], printed: Number(m[1]) }))
    .sort((a, b) => a.printed - b.printed)
  if (!files.length) continue

  const row = { book, pages: 0, boxes: 0, inert: 0, lost: 0 }
  for (const { file, printed } of files) {
    const full = path.join(dir, file)
    const mod = await import(pathToFileURL(full).href)
    const page = Object.values(mod).find((v) => v && typeof v === 'object' && Array.isArray(v.words))
    if (!page) {
      loaderErrors.push(`${book}/${file}: no exported page object with a words array`)
      continue
    }
    // The data on disk must be the page the file name claims, or the counts below are
    // filed under the wrong page.
    if (page.book !== book || page.printed !== printed) {
      loaderErrors.push(`${book}/${file}: page says book=${page.book} printed=${page.printed}`)
      continue
    }
    row.pages++
    const words = page.words
    const seen = new Set()
    for (const w of words) {
      if (seen.has(w.id)) duplicateIds.push(`${book} p${printed} ${w.id}`)
      seen.add(w.id)
    }
    const targets = tapTargetsFor(words, tapPadFor(words))
    const byId = new Map(words.map((w) => [w.id, w]))
    for (const w of words) {
      row.boxes++
      // A box that opens nothing has no tap to lose.
      if (!isLiveWord(w.text, w.ar)) {
        row.inert++
        continue
      }
      const winner = tapWinner(targets, w.x + w.w / 2, w.y + w.h / 2)
      if (winner !== w.id) {
        row.lost++
        const win = byId.get(winner) ?? null
        lost.push({ book, printed, box: w, winner: win, why: win ? whyLost(w, win) : 'resolved to nothing' })
      }
    }
  }
  perBook.push(row)
  allPages += row.pages
  allBoxes += row.boxes
  allInert += row.inert
}

// A loader that silently finds nothing would print a clean zero for every book. Refuse
// to report a pass on a number this small: the eight books hold 37493 boxes today, so a
// load that comes back far under that is a broken import, not a clean build.
const FLOOR = 30000
if (allBoxes < FLOOR) {
  console.error(`tap-loss gate: only ${allBoxes} boxes read from ${allPages} pages; the page loader is broken (expected more than ${FLOOR}).`)
  for (const e of loaderErrors) console.error(`  ${e}`)
  process.exit(1)
}

// Why a box's own centre resolves to a neighbour. The resolver never reaches the pads
// for a live box's centre (its own printed rect always holds it), so the answer is the
// shorter of the printed rects holding that point, or the later box on a tie.
function whyLost(box, win) {
  const encloses = win.x <= box.x && win.y <= box.y && win.x + win.w >= box.x + box.w && win.y + win.h >= box.y + box.h
  const inside = box.x <= win.x && box.y <= win.y && box.x + box.w >= win.x + win.w && box.y + box.h >= win.y + win.h
  const shape = encloses ? 'winner encloses it' : inside ? 'it encloses the winner' : 'the two overlap'
  const rule = win.h < box.h ? 'shorter line wins' : 'equal height, later box wins'
  return `${rule}, ${shape}`
}

const describe = (w) => (w ? `"${String(w.text).slice(0, 40)}" (${w.id})` : 'nothing')
const bookOf = (page) => `${page.book} p${page.printed}`

if (lost.length || loaderErrors.length) {
  console.error(`tap-loss gate: ${lost.length} boxes lose their own centre tap in ${perBook.length} books`)
  for (const row of perBook) {
    console.error(`  ${row.book}: ${row.lost} lost of ${row.boxes} boxes (${row.pages} pages, ${row.inert} inert)`)
  }
  for (const v of lost) {
    console.error(`  ${bookOf(v)} ${describe(v.box)} -> ${describe(v.winner)} [${v.why}]`)
  }
  for (const e of loaderErrors) console.error(`  loader: ${e}`)
  if (duplicateIds.length) {
    console.error(`  duplicate box ids (the resolver keys pads by id): ${duplicateIds.join(', ')}`)
  }
  process.exit(1)
}

console.log(`tap-loss gate: 0 boxes lose their own centre tap (${perBook.length} books, ${allPages} pages, ${allBoxes} boxes, ${allInert} inert)`)
for (const row of perBook) {
  console.log(`  ${row.book}: 0 lost of ${row.boxes} boxes (${row.pages} pages, ${row.inert} inert)`)
}
if (duplicateIds.length) {
  console.log(`  note: duplicate box ids (the resolver keys pads by id): ${duplicateIds.join(', ')}`)
}
