import { chromium } from 'playwright'
const [,, base, book, pg, px, py, vw] = process.argv
const W=Number(vw)
const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] })
const ctx = await b.newContext({ viewport: { width: W, height: W < 600 ? 800 : 950 }, isMobile: W < 600, hasTouch: W < 600 })
const page = await ctx.newPage()
await page.goto(`${base}/read/${book}/${pg}/?cb=${Date.now()}`, { waitUntil: 'networkidle' })
await page.waitForSelector('.tap-grow'); await page.waitForTimeout(200)
const at = await page.evaluate(({ x, y }) => {
  const img = [...document.querySelectorAll('img')].sort((a, b) => b.naturalWidth - a.naturalWidth)[0]
  const q = img.getBoundingClientRect(); const s = q.width / 1241
  window.scrollBy(0, q.top + y * s - window.innerHeight / 2)
  const q2 = img.getBoundingClientRect(); const s2 = q2.width / 1241
  return { cx: q2.left + x * s2, cy: q2.top + y * s2 }
}, { x: Number(px), y: Number(py) })
const stack = await page.evaluate(({ cx, cy }) => document.elementsFromPoint(cx, cy).slice(0, 5).map((e) => `${e.tagName}.${String(e.className).slice(0, 30)}#${e.getAttribute('data-word-id') || ''}`), at)
const near = await page.evaluate(({ cx, cy }) => [...document.querySelectorAll('.tap-grow')].filter((e) => { const r = e.getBoundingClientRect(); return cx >= r.left - 2 && cx <= r.right + 2 && cy >= r.top - 2 && cy <= r.bottom + 2 }).map((e) => { const r = e.getBoundingClientRect(); return `${e.getAttribute('data-word-id')} ${Math.round(r.left)},${Math.round(r.top)} ${Math.round(r.width)}x${Math.round(r.height)}` }), at)
if (W < 600) await page.touchscreen.tap(at.cx, at.cy); else await page.mouse.click(at.cx, at.cy)
await page.waitForTimeout(150)
const r = await page.evaluate(() => {
  const ringed = [...document.querySelectorAll('.tap-grow')].filter((e) => e.className.includes('ring-2')).map((e) => e.getAttribute('data-word-id'))
  const ae = document.activeElement
  return { ringed, active: ae ? ae.tagName + '.' + String(ae.className).slice(0, 30) : null }
})
console.log(JSON.stringify({ stack, near, ...r }, null, 1))
await b.close()
