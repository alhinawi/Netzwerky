#!/usr/bin/env node
// Fills public/sw.js with a build id and the list of files the service worker
// keeps for offline use, and writes the result to out/sw.js.
//
// The precache is the app shell only: the library, the six book pages, the guide,
// the icons, the covers, the glossary and every /_next/static chunk (the reader's
// JS, transcripts included). Book scans and audio are never precached: those come
// per lesson from the download button, or as the reader uses them.
//
// The build id is a hash of the shell list, so every deploy that changes any of
// those files ships a byte-different sw.js and the open app shows "update".
import { readdirSync, readFileSync, writeFileSync, statSync, existsSync } from 'node:fs'
import { join, dirname, relative, sep } from 'node:path'
import { fileURLToPath } from 'node:url'
import { createHash } from 'node:crypto'

const root = dirname(dirname(fileURLToPath(import.meta.url)))
const outDir = join(root, 'out')

const walk = (dir, base = dir) => {
  const found = []
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = join(dir, entry.name)
    if (entry.isDirectory()) found.push(...walk(full, base))
    else found.push('/' + relative(base, full).split(sep).join('/'))
  }
  return found
}

const exists = (rel) => existsSync(join(outDir, rel))

const shell = new Set()
const add = (url) => {
  if (exists(url.replace(/^\//, '').replace(/\/$/, '/index.html'))) shell.add(url)
}

// entry points: every exported page except the reader (800+ pages, downloaded per lesson)
for (const entry of readdirSync(outDir, { withFileTypes: true })) {
  if (!entry.isDirectory()) continue
  if (['read', 'pages', 'audio', 'offline', '_next'].includes(entry.name)) continue
  if (entry.name.startsWith('_')) continue
  if (exists(join(entry.name, 'index.html'))) shell.add('/' + entry.name + '/')
}
if (exists('index.html')) shell.add('/')
// A bare book link (/read/a1-kb/) is its own page, not a redirect: a stored redirect
// cannot answer a navigation offline, so each one is precached (a few KB) and sends the
// reader on to the first page from the cache. The reader pages themselves stay out.
if (exists('read')) {
  for (const entry of readdirSync(join(outDir, 'read'), { withFileTypes: true })) {
    if (entry.isDirectory() && exists(join('read', entry.name, 'index.html'))) shell.add('/read/' + entry.name + '/')
  }
}
// A page is precached under the URL the worker asks for, not the file name. Pages answers
// /offline.html and /404.html with a 308 to /offline and /404, and a stored redirect cannot
// answer a navigation (Chrome refuses it and shows its own error page), so those two go in
// as the address the redirect points at, which answers 200 on its own.
const ROUTES = { '/offline': 'offline.html', '/404': '404.html' }
for (const [url, file] of Object.entries(ROUTES)) if (exists(file)) shell.add(url)
for (const f of ['manifest.webmanifest', 'glossary.json', 'icon-192.png', 'icon-512.png', 'favicon.ico', 'favicon.svg', 'favicon-32.png', 'apple-touch-icon.png', 'og.png']) {
  if (exists(f)) shell.add('/' + f)
}
for (const dir of ['covers', '_next/static']) {
  if (!exists(dir)) continue
  for (const f of walk(join(outDir, dir))) shell.add('/' + dir + f)
}

const list = [...shell].sort()
const hash = createHash('sha1')
let bytes = 0
// the file a precached URL comes from: a route whose address differs from its file name
// (see ROUTES) is read from that file, everything else from the path itself
const fileFor = (url) => join(outDir, ROUTES[url] ?? url.replace(/^\//, '').replace(/\/$/, '/index.html'))
for (const url of list) {
  const file = fileFor(url)
  const size = statSync(file).size
  bytes += size
  hash.update(url + ':' + size + '\n')
}
const build = hash.digest('hex').slice(0, 12)

const template = readFileSync(join(root, 'public', 'sw.js'), 'utf8')
if (!template.includes('__NW_BUILD__') || !template.includes('__NW_PRECACHE__')) {
  console.error('build-sw: public/sw.js lost its placeholders, refusing to write a worker without a build id')
  process.exit(1)
}
const worker = template.replace('__NW_BUILD__', build).replace('__NW_PRECACHE__', JSON.stringify(list))
writeFileSync(join(outDir, 'sw.js'), worker)

console.log(`build-sw: ${build} · ${list.length} shell files · ${(bytes / 1048576).toFixed(1)} MB precached`)
