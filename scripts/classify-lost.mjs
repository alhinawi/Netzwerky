// For each point that stopped resolving to a word box: what does the tap hit now?
import { chromium } from 'playwright'
import fs from 'node:fs'
const lost = JSON.parse(fs.readFileSync('/tmp/lost-points.json', 'utf8'))
const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] })
for (const it of lost) {
  const ctx = await b.newContext({ viewport: { width: it.width, height: it.width < 600 ? 800 : 950 }, isMobile: it.width < 600, hasTouch: it.width < 600 })
  const page = await ctx.newPage()
  try {
    await page.goto(`https://netzwerky.pages.dev/read/${it.book}/${it.page}/?cb=${Date.now()}`, { waitUntil: 'networkidle', timeout: 25000 })
    await page.waitForSelector('.tap-grow', { timeout: 15000 }); await page.waitForTimeout(120)
    const at = await page.evaluate(({ x, y, PW }) => {
      const img = [...document.querySelectorAll('img')].sort((a, b) => b.naturalWidth - a.naturalWidth)[0]
      const q = img.getBoundingClientRect(); const s = q.width / PW
      window.scrollBy(0, q.top + y * s - window.innerHeight / 2)
      const q2 = img.getBoundingClientRect(); const s2 = q2.width / PW
      return { cx: q2.left + x * s2, cy: q2.top + y * s2 }
    }, { x: it.x, y: it.y, PW: 1241 })
    const stack = await page.evaluate(({ cx, cy }) => document.elementsFromPoint(cx, cy).slice(0, 4).map((e) => `${e.tagName}.${String(e.className).slice(0, 26)}${e.getAttribute('data-word-id') ? '#' + e.getAttribute('data-word-id') : ''}`), at)
    if (it.width < 600) await page.touchscreen.tap(at.cx, at.cy); else await page.mouse.click(at.cx, at.cy)
    await page.waitForTimeout(150)
    const r = await page.evaluate(() => {
      const ringed = [...document.querySelectorAll('.tap-grow')].filter((e) => e.className.includes('ring-2')).map((e) => e.getAttribute('data-word-id'))
      const ae = document.activeElement
      return { ringed, active: ae ? ae.tagName + '.' + String(ae.className).slice(0, 26) : null, popup: !!document.querySelector('.word-pop,[role="dialog"]') }
    })
    console.log(JSON.stringify({ ...it, stack, ...r }))
  } catch (e) { console.log(JSON.stringify({ ...it, error: String(e).slice(0, 60) })) }
  await ctx.close()
}
await b.close()
