#!/usr/bin/env node
// Count word-tap boxes per scan page, by parsing each page file directly.
// Reads the top-level `words` array of every content/scan/<book>/pN.ts and
// counts the objects at depth 1 of that array only, so ids inside sentences,
// fields, audio or patches are never counted.
//
// Usage: node scripts/count-words.mjs [book ...]
// Prints per book: page files, pages with words.length > 0, total boxes,
// and the exact list of pages whose words array is empty.
import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'

const ROOT = 'content/scan'

function countWords(src) {
  const m = /\bwords\s*:\s*\[/.exec(src)
  if (!m) return null
  let i = m.index + m[0].length - 1 // points at '['
  let depth = 0
  let quote = null
  let esc = false
  let boxes = 0
  for (; i < src.length; i++) {
    const c = src[i]
    if (quote) {
      if (esc) esc = false
      else if (c === '\\') esc = true
      else if (c === quote) quote = null
      continue
    }
    if (c === "'" || c === '"' || c === '`') quote = c
    else if (c === '[') depth++
    else if (c === ']') {
      depth--
      if (depth === 0) break
    } else if (c === '{' && depth === 1) boxes++
  }
  return boxes
}

const books = process.argv.slice(2)
const all = books.length
  ? books
  : readdirSync(ROOT, { withFileTypes: true }).filter(d => d.isDirectory()).map(d => d.name).sort()

let bad = 0
for (const book of all) {
  const dir = join(ROOT, book)
  let files
  try {
    files = readdirSync(dir).filter(f => /^p\d+\.ts$/.test(f))
  } catch {
    console.error(`count-words: no such book directory ${dir}`)
    bad = 1
    continue
  }
  files.sort((a, b) => Number(a.match(/\d+/)[0]) - Number(b.match(/\d+/)[0]))
  const empty = []
  let total = 0
  let withWords = 0
  for (const f of files) {
    const n = countWords(readFileSync(join(dir, f), 'utf8'))
    if (n === null) {
      console.error(`count-words: ${join(dir, f)} has no top-level words array`)
      bad = 1
      continue
    }
    const pg = Number(f.match(/\d+/)[0])
    total += n
    if (n > 0) withWords++
    else empty.push(pg)
  }
  console.log(`${book}: pages=${files.length} pages_with_words=${withWords} word_boxes=${total} empty_pages=${empty.length}`)
  if (empty.length) console.log(`  empty: ${empty.join(', ')}`)
}
process.exit(bad)
