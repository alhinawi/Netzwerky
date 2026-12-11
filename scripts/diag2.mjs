import { chromium } from 'playwright'
const [,, book, pg, px, py] = process.argv
const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] })
const ctx = await b.newContext({ viewport: { width: 1400, height: 950 } })
const page = await ctx.newPage()
await page.goto(`http://localhost:8812/read/${book}/${pg}/?cb=${Date.now()}`, { waitUntil: 'networkidle' })
await page.waitForSelector('.tap-grow'); await page.waitForTimeout(150)
const out = await page.evaluate(({ x, y }) => {
  const img = [...document.querySelectorAll('img')].sort((a, b) => b.naturalWidth - a.naturalWidth)[0]
  const q = img.getBoundingClientRect(); const s = q.width / 1241
  window.scrollBy(0, q.top + y * s - window.innerHeight / 2)
  const q2 = img.getBoundingClientRect(); const s2 = q2.width / 1241
  const cx = q2.left + x * s2, cy = q2.top + y * s2
  const stack = document.elementsFromPoint(cx, cy).slice(0, 8).map((e) => {
    const cs = getComputedStyle(e)
    return `${e.tagName}.${String(e.className).slice(0, 34)} z=${cs.zIndex} pos=${cs.position} id=${e.getAttribute('data-word-id') || ''}`
  })
  const words = [...document.querySelectorAll('.tap-grow')].filter((e) => {
    const r = e.getBoundingClientRect()
    return cx >= r.left && cx <= r.right && cy >= r.top && cy <= r.bottom
  }).map((e) => {
    const r = e.getBoundingClientRect()
    return { id: e.getAttribute('data-word-id'), rect: [Math.round((r.left - q2.left) / s2), Math.round((r.top - q2.top) / s2), Math.round(r.width / s2), Math.round(r.height / s2)] }
  })
  return { cx, cy, stack, wordsUnderPoint: words }
}, { x: Number(px), y: Number(py) })
console.log(JSON.stringify(out, null, 1))
await b.close()
