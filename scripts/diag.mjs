import { chromium } from 'playwright'
const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] })
const ctx = await b.newContext({ viewport: { width: 1400, height: 950 } })
const page = await ctx.newPage()
await page.goto('https://netzwerky.pages.dev/read/a1-kb/12/?cb=' + Date.now(), { waitUntil: 'networkidle' })
await page.waitForSelector('.tap-grow'); await page.waitForTimeout(150)
const info = await page.evaluate(() => {
  const img = [...document.querySelectorAll('img')].sort((a, b) => b.naturalWidth - a.naturalWidth)[0]
  const q = img.getBoundingClientRect(); const s = q.width / 1241
  window.scrollBy(0, q.top + 561 * s - window.innerHeight / 2)
  const q2 = img.getBoundingClientRect(); const s2 = q2.width / 1241
  const cx = q2.left + 620 * s2, cy = q2.top + 561 * s2
  const el = document.elementFromPoint(cx, cy)
  const btn = el && el.closest ? el.closest('.tap-grow') : null
  const host = btn ? btn.offsetParent : null
  return { cx, cy, tag: el && el.tagName, cls: el && el.className && String(el.className).slice(0, 40), btnId: btn && btn.getAttribute('data-word-id'), hostCls: host && String(host.className).slice(0, 40), hostRect: host && [host.getBoundingClientRect().width, host.getBoundingClientRect().height] }
})
console.log(JSON.stringify(info))
await page.mouse.click(info.cx, info.cy)
await page.waitForTimeout(120)
const after = await page.evaluate(() => {
  const act = [...document.querySelectorAll('.tap-grow')].find((e) => e.className.includes('ring-2'))
  const pop = document.querySelector('[data-word-hit], .word-pop, [role="dialog"]')
  return { active: act ? act.getAttribute('data-word-id') : null, popup: pop ? String(pop.className).slice(0, 40) : null, text: document.body.innerText.slice(0, 0) }
})
console.log(JSON.stringify(after))
await b.close()
