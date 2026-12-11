import { chromium } from 'playwright'
import fs from 'node:fs'
const [,, book, pg, specFile] = process.argv
const spec = JSON.parse(fs.readFileSync(specFile, 'utf8')) // {targets:[{name,x,y,w,h}], points:[{name,x,y}]}
const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] })
for (const width of [1400, 360]) {
  const ctx = await b.newContext({ viewport: { width, height: width < 600 ? 800 : 950 }, isMobile: width < 600, hasTouch: width < 600 })
  const page = await ctx.newPage()
  await page.goto(`https://netzwerky.pages.dev/read/${book}/${pg}/?cb=${Date.now()}`, { waitUntil: 'networkidle' })
  await page.waitForSelector('.tap-grow'); await page.waitForTimeout(300)
  const g = await page.evaluate(({ BOOK, spec }) => {
    const imgs = [...document.querySelectorAll('img')].filter((i) => (i.currentSrc || i.src).includes('/pages/' + BOOK + '/'))
    const img = imgs.sort((a, b) => b.naturalWidth - a.naturalWidth)[0]
    if (!img) return { s: 0, src: 'none', rects: [] }
    const q = img.getBoundingClientRect(); const s = q.width / spec.pageWidth
    const els = [...document.querySelectorAll('.tap-grow')]
    return { s, src: (img.currentSrc || img.src).slice(-24), rects: els.map((e) => { const r = e.getBoundingClientRect(); return { x: (r.left - q.left) / s, y: (r.top - q.top) / s, w: r.width / s, h: r.height / s } }) }
  }, { BOOK: book, spec })
  for (const t of (spec.targets || [])) {
    const m = g.rects.filter((r) => Math.abs(r.x - t.x) <= 3 && Math.abs(r.y - t.y) <= 3 && Math.abs(r.w - t.w) <= 4)
    console.log(JSON.stringify({ width, target: t.name, scale: +g.s.toFixed(3), found: m.length, rect: m[0] ? [Math.round(m[0].x), Math.round(m[0].y), Math.round(m[0].w), Math.round(m[0].h)] : null }))
  }
  for (const p of (spec.points || [])) {
    const m = g.rects.filter((r) => p.x >= r.x && p.x <= r.x + r.w && p.y >= r.y && p.y <= r.y + r.h)
    console.log(JSON.stringify({ width, point: p.name, under: m.map((r) => [Math.round(r.x), Math.round(r.y), Math.round(r.w), Math.round(r.h)]) }))
  }
  await ctx.close()
}
await b.close()
