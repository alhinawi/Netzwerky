#!/usr/bin/env node
// A tap on a printed name or a screen name must not end on the "no entry" line.
//
// The failure this locks down: on a2-kb/103 the three fans over the comments
// (Mike07, Tor3000, LeoB.) opened a card that said the dictionary has no meaning,
// which reads as the dictionary failing rather than as a name. The reader asks the
// glossary first, so a word with an entry never reaches this module: the cases
// below are the tokens the glossary cannot answer.
// Run: node scripts/test-names.mjs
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

const { nameKind, boxIsName, tapName } = loadTs('lib/names.ts')
const page = loadTs('content/scan/a2-kb/p103.ts').p103
const boxText = (id) => page.words.find((w) => w.id === id).text

let bad = 0
const is = (what, got, want) => {
  const ok = got === want
  if (!ok) bad++
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${what}: ${JSON.stringify(got)}${ok ? '' : ` (want ${JSON.stringify(want)})`}`)
}

// the three names QA tapped on a2-kb/103, read from the page itself
is('a2-kb/103 Mike07', nameKind(boxText('mn')), 'handle')
is('a2-kb/103 Tor3000', nameKind(boxText('tn')), 'handle')
is('a2-kb/103 LeoB.', nameKind(boxText('ln').replace(/[^\p{L}\p{N}]+$/u, '')), 'name')

// the books' other screen names
for (const t of ['Vera0815', 'Tobias2030', 'Erikson123', 'ehrlich97', 'eule93', 'janjan02',
  'ka_otin13', 'mia12123', 'Fabi20', 'Malocher04', 'Mimi04', 'Laura94', 'Bernd98',
  'Christian_Schneefan97'])
  is(`screen name ${t}`, nameKind(t), 'handle')

// exercise and level labels are not screen names, and neither is an all-caps code
for (const t of ['R1', 'R2', 'R3', 'K12', 'K7', 'A1', 'A2', 'B1', 'G3', 'P1', 'P2',
  '8b', '3a', '6b-c', '9a-b', '2Std', '1A', '2B', 'KB', 'ÜB', 'DB', 'MVG', 'CSB',
  'ALTOFIX', 'NP00860717601', '15c-d'])
  is(`label ${t}`, nameKind(t), null)

// capitalised compounds and dotted initials are printed names written as one token
for (const t of ['LeoB', 'McDonald', 'M.V.', 'M.V'])
  is(`compound ${t}`, nameKind(t), 'name')

// the people the books print by name: a box that holds only a name is a name, and
// a word that shares a name's spelling inside a sentence is still a word
is('box "Defne Yilmaz"', boxIsName('Defne Yilmaz'), true)
is('box "Niko Berger"', boxIsName('Niko Berger'), true)
is('box "Marie"', boxIsName('Marie'), true)
is('box "Das letzte Spiel war echt super."', boxIsName('Das letzte Spiel war echt super.'), false)
is('box "Stuttgart"', boxIsName('Stuttgart'), false)
for (const [tok, box] of [['Defne', 'Defne Yilmaz'], ['Yilmaz', 'Defne Yilmaz'], ['Marie', 'Marie'],
  ['Angelo', 'Angelo'], ['Gargamel', 'Gargamel']])
  is(`tap ${tok} in "${box}"`, tapName(tok, box), 'name')
is('tap Lamm in a sentence', tapName('Lamm', 'Das Lamm ist noch klein.'), null)
is('tap Spiel in a sentence', tapName('Spiel', 'Das letzte Spiel war echt super.'), null)

// real words are untouched: the glossary answers them before this module is asked
for (const t of ['Spiel', 'deshalb', 'trotzdem', 'gewonnen', 'haben', 'Sie', 'Bällchen'])
  is(`real word ${t}`, nameKind(t), null)

if (bad) {
  console.error(`\n${bad} failed`)
  process.exit(1)
}
console.log('\nall name cases pass')
