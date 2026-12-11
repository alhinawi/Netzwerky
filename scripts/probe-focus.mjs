// Focus-order probe. Keys every tap target by its own page rect (style left/top), so the
// same box is recognised before and after the paint change. Reports, per width: the DOM
// order of the tap targets, the Tab order a keyboard user gets, and how many inversions
// each has against reading order (top-to-bottom, then left-to-right).
// usage: node scripts/probe-focus.mjs <tag> book:page [book:page ...]
import { chromium } from 'playwright'
const [,, tag, ...pages] = process.argv
const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] })
const inversions = (seq, rank) => {
  let n = 0
  for (let i = 1; i < seq.length; i++) if (rank.get(seq[i]) < rank.get(seq[i - 1])) n++
  return n
}
for (const bp of pages) {
  const [book, pg] = bp.split(':')
  for (const width of [1400, 360]) {
    const ctx = await b.newContext({ viewport: { width, height: width < 600 ? 800 : 950 }, isMobile: width < 600, hasTouch: width < 600 })
    const page = await ctx.newPage()
    await page.goto(`https://netzwerky.pages.dev/read/${book}/${pg}/?cb=${Date.now()}`, { waitUntil: 'networkidle', timeout: 25000 })
    await page.waitForSelector('.tap-grow', { timeout: 15000 })
    await page.waitForTimeout(150)
    const dom = await page.evaluate(() => [...document.querySelectorAll('.tap-grow')].map((e) => {
      const r = e.getBoundingClientRect()
      return { key: `${e.style.left}|${e.style.top}`, y: Math.round(r.top), x: Math.round(r.left) }
    }))
    const keyRank = new Map(dom.map((d, i) => [d.key, i]))
    const reading = [...dom].sort((a, b) => (a.y - b.y) || (a.x - b.x)).map((d) => d.key)
    const readRank = new Map(reading.map((k, i) => [k, i]))
    const domSeq = dom.map((d) => d.key)
    const tab = []
    for (let i = 0; i < 14; i++) {
      await page.keyboard.press('Tab')
      const k = await page.evaluate(() => {
        const a = document.activeElement
        if (!a || !a.classList || !a.classList.contains('tap-grow')) return null
        return `${a.style.left}|${a.style.top}`
      })
      if (!k) continue
      tab.push(k)
    }
    console.log(JSON.stringify({
      tag, book, page: Number(pg), width,
      boxes: dom.length,
      domVsReading: inversions(domSeq, readRank),
      tabVsReading: inversions(tab, readRank),
      tabVsDom: inversions(tab, keyRank),
      tab,
    }))
    await ctx.close()
  }
}
await b.close()
