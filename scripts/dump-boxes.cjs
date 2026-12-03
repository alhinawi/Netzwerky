// Dumps every scanned page's boxes as JSON for scripts/place-checks.py: node scripts/dump-boxes.cjs > /tmp/boxes.json
const ts = require('typescript'), fs = require('fs'), path = require('path')
const root = path.join(__dirname, '../content/scan')
require.extensions['.ts'] = (m, f) => { m._compile(ts.transpileModule(fs.readFileSync(f, 'utf8'), { compilerOptions: { module: 'commonjs', target: 'es2019' } }).outputText, f) }
const out = []
for (const b of fs.readdirSync(root)) {
  const d = path.join(root, b)
  if (!fs.statSync(d).isDirectory()) continue
  for (const f of fs.readdirSync(d)) {
    if (!/^p\d+\.ts$/.test(f)) continue
    const p = Object.values(require(path.join(d, f)))[0]
    if (!p.fields.length && !p.matchings.length) continue
    out.push({ book: p.book, printed: p.printed, image: p.image, W: p.width, H: p.height,
      words: p.words, audio: p.audio.filter((a) => !a.disabled), fields: p.fields, matchings: p.matchings })
  }
}
process.stdout.write(JSON.stringify(out))
