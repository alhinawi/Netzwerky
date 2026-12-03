#!/usr/bin/env node
// Generates content/transcripts/registry.ts from the transcript JSON files.
//
// Transcripts live in Maha's lane as one JSON file per track
// (content/transcripts/<book>/<track>.json). Nothing here hard-codes a track,
// so new files are picked up automatically and no shared file needs editing.
// The registry is gitignored and regenerated before dev/build/typecheck.
import { readdirSync, writeFileSync, existsSync, mkdirSync } from 'node:fs'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = dirname(dirname(fileURLToPath(import.meta.url)))
const trDir = join(root, 'content', 'transcripts')
const outFile = join(trDir, 'registry.ts')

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
    const name = `${prefix}_${file.replace(/[^a-zA-Z0-9]/g, '_')}`
    imports.push(`import ${name} from './${book}/${file}'`)
    entries.push(`  ${name} as Transcript,`)
  }
}

const source = `// GENERATED FILE - do not edit, do not commit. Run: node scripts/build-transcripts.mjs
import type { Transcript } from './types'
${imports.join('\n')}

export const transcripts: Transcript[] = [
${entries.join('\n')}
]
`

mkdirSync(trDir, { recursive: true })
writeFileSync(outFile, source)
console.log(`transcripts: ${entries.length} file(s) -> content/transcripts/registry.ts`)
