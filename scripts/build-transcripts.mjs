#!/usr/bin/env node
// Generates content/transcripts/registry.ts from the transcript JSON files.
//
// Transcripts live in Maha's lane as one JSON file per track
// (content/transcripts/<book>/<track>.json). Nothing here hard-codes a track,
// so new files are picked up automatically and no shared file needs editing.
// The registry is gitignored and regenerated before dev/build/typecheck.
//
// Files are shape-checked: a malformed file is skipped with a warning instead
// of being imported, so bad data can never break the reader's build.
import { readdirSync, writeFileSync, readFileSync, existsSync, mkdirSync } from 'node:fs'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = dirname(dirname(fileURLToPath(import.meta.url)))
const trDir = join(root, 'content', 'transcripts')
const outFile = join(trDir, 'registry.ts')

const problems = []
function check(file, data) {
  if (!data || typeof data !== 'object') return 'not an object'
  if (typeof data.track !== 'string' || !data.track) return 'missing track'
  if (typeof data.book !== 'string' || !data.book) return 'missing book'
  if (typeof data.label !== 'string' || !data.label) return 'missing label'
  if (!Array.isArray(data.segments) || data.segments.length === 0) return 'missing segments'
  for (const [i, g] of data.segments.entries()) {
    if (typeof g?.start !== 'number' || typeof g?.end !== 'number') return `segment ${i}: start/end must be numbers`
    if (typeof g?.de !== 'string' || !g.de) return `segment ${i}: missing de`
    if (typeof g?.ar !== 'string' || !g.ar) return `segment ${i}: missing ar`
    if (g.end < g.start) return `segment ${i}: end before start`
  }
  return null
}

const books = existsSync(trDir)
  ? readdirSync(trDir, { withFileTypes: true }).filter((d) => d.isDirectory()).map((d) => d.name).sort()
  : []

const imports = []
const entries = []

for (const book of books) {
  const dir = join(trDir, book)
  const files = readdirSync(dir).filter((f) => f.endsWith('.json')).sort()
  const prefix = book.replace(/[^a-zA-Z0-9]/g, '_')
  for (const file of files) {
    const rel = `${book}/${file}`
    let data
    try {
      data = JSON.parse(readFileSync(join(dir, file), 'utf8'))
    } catch (e) {
      problems.push(`${rel}: ${e.message}`)
      continue
    }
    const bad = check(file, data)
    if (bad) {
      problems.push(`${rel}: ${bad}`)
      continue
    }
    const name = `${prefix}_${file.replace(/[^a-zA-Z0-9]/g, '_')}`
    imports.push(`import ${name} from './${book}/${file}'`)
    entries.push(`  ${name} as Transcript,`)
  }
}

for (const p of problems) console.warn(`transcripts: skipped ${p}`)

const source = `// GENERATED FILE - do not edit, do not commit. Run: node scripts/build-transcripts.mjs
import type { Transcript } from './types'
${imports.join('\n')}

export const transcripts: Transcript[] = [
${entries.join('\n')}
]
`

mkdirSync(trDir, { recursive: true })
writeFileSync(outFile, source)
console.log(`transcripts: ${entries.length} file(s) -> content/transcripts/registry.ts${problems.length ? `, ${problems.length} skipped` : ''}`)
