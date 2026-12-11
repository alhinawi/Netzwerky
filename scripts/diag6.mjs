import { chromium } from 'playwright'
const [,, book, pg, px, py] = process.argv
const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] })
const ctx = await b.newContext({ viewport: { width: 1400, height: 950 } })
const page = await ctx.newPage()
await page.goto(`https://netzwerky.pages.dev/read/${book}/${pg}/?cb=${Date.now()}`, { waitUntil: 'networkidle' })
await page.waitForSelector('.tap-grow'); await page.waitForTimeout(200)
const r = await page.evaluate(({ x, y }) => {
  const ids = [...document.querySelectorAll('.tap-grow')].map((e) => e.getAttribute('data-word-id'))
  const img = [...document.querySelectorAll('img')].sort((a, b) => b.naturalWidth - a.naturalWidth)[0]
  const q = img.getBoundingClientRect(); const s = q.width / 1241
  window.scrollBy(0, q.top + y * s - window.innerHeight / 2)
  const q2 = img.getBoundingClientRect(); const s2 = q2.width / 1241
  const stack = document.elementsFromPoint(q2.left + x * s2, q2.top + y * s2).slice(0, 4).map((e) => `${e.tagName}.${String(e.className).slice(0, 28)}#${e.getAttribute('data-word-id') || ''}`)
  return { has_ic5: ids.includes('ic5'), has_ic5b: ids.includes('ic5b'), count: ids.length, near_ids: ids.filter((i) => i && /ic|n5|t5/.test(i)), stack }
}, { x: Number(px), y: Number(py) })
console.log(JSON.stringify(r))
await b.close()
