import fs from 'node:fs'
import path from 'node:path'
import { pathToFileURL } from 'node:url'
import { tapPadFor, tapTargetsFor, tapWinner, isLiveWord } from './lib/tapWinner.ts'
const out = []
for (const book of fs.readdirSync('content/scan', { withFileTypes: true }).filter(d => d.isDirectory()).map(d => d.name).sort()) {
  const dir = path.join('content/scan', book)
  const files = fs.readdirSync(dir).map(f => /^p(\d+)\.ts$/.exec(f)).filter(Boolean).map(m => ({ f: m[0], n: +m[1] })).sort((a,b)=>a.n-b.n)
  if (!files.length) continue
  for (const { f, n } of files) {
    const page = Object.values(await import(pathToFileURL(path.resolve(dir, f)).href)).find(v => v && Array.isArray(v.words))
    const words = page.words
    const targets = tapTargetsFor(words, tapPadFor(words))
    const byId = new Map(words.map(w => [w.id, w]))
    for (const w of words) {
      if (!isLiveWord(w.text, w.ar)) continue
      const win = tapWinner(targets, w.x + w.w / 2, w.y + w.h / 2)
      if (win === w.id) continue
      const v = byId.get(win)
      const encloses = v.x <= w.x && v.y <= w.y && v.x + v.w >= w.x + w.w && v.y + v.h >= w.y + w.h
      const inside = w.x <= v.x && w.y <= v.y && w.x + w.w >= v.x + v.w && w.y + w.h >= v.y + v.h
      out.push({ book, printed: n, W: page.width, H: page.height, shape: encloses ? 'winner-inside-loser' : inside ? 'loser-inside-winner' : 'partial',
        loser: { id: w.id, x: w.x, y: w.y, w: w.w, h: w.h, text: w.text }, winner: { id: v.id, x: v.x, y: v.y, w: v.w, h: v.h, text: v.text },
        neighbours: words.filter(o => o.id !== w.id && o.id !== v.id && o.y < w.y + w.h + 30 && o.y + o.h > w.y - 30).map(o => ({ id: o.id, x: o.x, y: o.y, w: o.w, h: o.h, text: o.text.slice(0, 30) })) })
    }
  }
}
fs.writeFileSync('/tmp/lost92.json', JSON.stringify(out, null, 1))
console.log('cases', out.length)
const byShape = {}
for (const c of out) byShape[c.shape] = (byShape[c.shape] || 0) + 1
console.log(byShape)
