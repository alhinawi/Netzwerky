import { chromium } from 'playwright'
const [,, base, book, pg, px, py] = process.argv
const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] })
const ctx = await b.newContext({ viewport: { width: 1400, height: 950 } })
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
await page.mouse.click(at.cx, at.cy)
await page.waitForTimeout(150)
const res = await page.evaluate(() => {
  const ringed = [...document.querySelectorAll('.tap-grow')].filter((e) => e.className.includes('ring-2'))
  const ae = document.activeElement
  const popup = document.querySelector('.word-pop, [role="dialog"], [data-word-hit]')
  return {
    ringed: ringed.map((e) => { const r = e.getBoundingClientRect(); return { id: e.getAttribute('data-word-id'), text: e.textContent && e.textContent.slice(0, 20) } }),
    activeTag: ae && ae.tagName, activeCls: ae && String(ae.className).slice(0, 40),
    popup: popup ? String(popup.className).slice(0, 30) : null,
    popupText: popup ? popup.innerText.slice(0, 60).replace(/\n/g, ' ') : null,
  }
})
console.log(base.includes('8811') ? 'OLD' : 'NEW', JSON.stringify(res))
await b.close()
