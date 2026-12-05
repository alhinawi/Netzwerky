#!/usr/bin/env node
// Writes the per-lesson offline manifests the download button reads:
//   out/offline/<book>.json
// One lesson = one chapter (or Plattform part) of one book, and its entry lists
// every URL the reader needs for those pages with no network: the page itself,
// the RSC payloads the client router asks for, the scan variants, and the audio
// tracks of the page's listening spots. Sizes are taken from the files in the
// repo (public/pages, public/audio) so the button can show what a download costs.
//
// Runs after `next build` (the page payload names are read from out/), so the
// list can never drift from what was actually exported.
import { readdirSync, readFileSync, writeFileSync, mkdirSync, statSync, existsSync } from 'node:fs'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import ts from 'typescript'

const root = dirname(dirname(fileURLToPath(import.meta.url)))
const outDir = join(root, 'out')
const publicDir = join(root, 'public')
const scanDir = join(root, 'content', 'scan')

/** The page data files are plain data modules: transpile and evaluate them here so the
 *  manifest is built from the same numbers the reader renders, never a copy of them. */
function loadTs(file) {
  const js = ts.transpileModule(readFileSync(file, 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 },
  }).outputText
  const mod = { exports: {} }
  new Function('exports', 'module', 'require', js)(mod.exports, mod, () => {
    throw new Error('unexpected require in ' + file)
  })
  return mod.exports
}

const { scanVer, scanQ, scanHasHi } = loadTs(join(root, 'lib', 'scanVersion.ts'))
const { audioUrl } = loadTs(join(root, 'lib', 'audio.ts'))

const bytesOf = (url) => {
  let path
  try {
    path = decodeURIComponent(new URL(url, 'https://x').pathname)
  } catch {
    return 0
  }
  try {
    return statSync(join(publicDir, path)).size
  } catch {
    return 0
  }
}

const pad = (n) => String(n).padStart(3, '0')

if (!existsSync(outDir)) {
  console.error('build-offline: out/ is missing, run next build first')
  process.exit(1)
}

const books = readdirSync(scanDir, { withFileTypes: true }).filter((d) => d.isDirectory()).map((d) => d.name).sort()
const written = []

for (const book of books) {
  const level = (book.split('-')[0] || 'a1').toLowerCase()
  const audioBase = `/audio/${level}/kb`
  const pageFiles = readdirSync(join(scanDir, book)).filter((f) => /^p\d+\.ts$/.test(f))
  const lessons = new Map()

  for (const file of pageFiles) {
    const mod = loadTs(join(scanDir, book, file))
    const page = mod[Object.keys(mod)[0]]
    if (!page || typeof page.printed !== 'number') continue
    const routeDir = join(outDir, 'read', book, String(page.printed))
    if (!existsSync(routeDir)) continue

    const urls = new Set()
    // the page itself, plus every payload the client router fetches for it
    urls.add(`/read/${book}/${page.printed}/`)
    for (const f of readdirSync(routeDir)) if (f.endsWith('.txt')) urls.add(`/read/${book}/${page.printed}/${f}`)

    // the scan: the same four variants the reader's <img> and the 900w preview ask for
    const base = `/pages/${book}/${pad(page.printed)}`
    const q = scanQ(book, page.printed)
    urls.add(`${base}-900.webp${q}`)
    if (scanHasHi(book, page.printed)) urls.add(`${base}-1400.webp${q}`)
    urls.add(`${base}.webp${q}`)
    urls.add(`${base}.jpg?v=${scanVer(book, page.printed)}`)
    urls.add(`${base}-tiny.webp`)

    // the listening spots of this page (a disabled spot has no deployed track)
    for (const spot of page.audio || []) {
      if (spot.disabled) continue
      for (const src of spot.src || []) urls.add(audioUrl(src, audioBase))
    }

    const key = String(page.part ?? page.chapter)
    const lesson = lessons.get(key) || { n: key, first: page.printed, last: page.printed, files: new Set() }
    for (const u of urls) lesson.files.add(u)
    lesson.first = Math.min(lesson.first, page.printed)
    lesson.last = Math.max(lesson.last, page.printed)
    lessons.set(key, lesson)
  }

  const list = [...lessons.values()]
    .sort((a, b) => a.first - b.first)
    .map((l) => {
      const files = [...l.files]
      const bytes = files.reduce((sum, u) => sum + bytesOf(u), 0)
      return { n: l.n, first: l.first, last: l.last, files, bytes }
    })

  mkdirSync(join(outDir, 'offline'), { recursive: true })
  writeFileSync(join(outDir, 'offline', `${book}.json`), JSON.stringify({ book, lessons: list }))
  written.push(`${book}: ${list.length} lesson(s), ${(list.reduce((s, l) => s + l.files.length, 0))} files`)
}

console.log('build-offline: ' + written.join(' | '))
