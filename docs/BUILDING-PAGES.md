# Building pages for Netzwerky

Netzwerky is a reader for the **real scanned pages** of the Netzwerk neu books, in
the same shape as menscheny.pages.dev: the scan fills the screen, every printed
line and word has an invisible tap box with its Egyptian Arabic meaning, pages
carry the book's own audio, and the sentence tab shows whole-sentence
translations.

Live: https://netzwerky.pages.dev — repo: https://github.com/alhinawi/Netzwerky

## Ground rules

- **The page is the scan.** Never rebuild a page as HTML text, never crop or
  retouch photos. Overlay boxes only.
- **One page, one file.** `content/scan/<book>/p<printed>.ts`. Nothing else in the
  repo needs to change to add a page — the registry
  (`content/scan/index.ts`) is generated and gitignored.
- **No shared-file edits.** Don't touch `lib/`, `components/`, `content/scan/types.ts`
  or other pages. If a page genuinely needs a new field or component, say so in
  your report instead of editing shared code.
- **Photos are untouchable.** No patch, no seam repair, no filter may cover or
  shift photo pixels. The scanner seam on the A1 pages is a known, parked item.
- **Commits:** author `Mohamed Alhinawi <68702059+alhinawi@users.noreply.github.com>`.
  One branch + one PR per batch (2-5 pages), squash-merged into `main`, branch
  deleted. Never push to `main` directly, never rewrite history.
- UI labels are English, page content is German, meanings are **Egyptian Arabic**
  (عامية مصرية), not MSA.

## What one page needs

| Piece | Where | Notes |
| --- | --- | --- |
| Page data | `content/scan/a1-kb/p<printed>.ts` | exports `export const p<printed>: ScanPage` |
| Scan image | `public/pages/a1-kb/<printed 3 digits>.jpg` | 1241x1753 px |
| Book audio | `public/audio/a1/kb/NWn_A1_KB_Audio_1-0XX.mp3` | already in the repo |
| German pronunciation | `public/audio/de/<slug>.mp3` | generated, see below |

### Page numbering

The printed page number is **not** the PDF page:

| Book | printed page = |
| --- | --- |
| A1 Kursbuch | PDF page − 1 |
| A2 Kursbuch | PDF page − 2 |
| B1 Übungsbuch | PDF page |

Render the scan:

```bash
pdftoppm -f 23 -l 23 -r 150 -jpeg -jpegopt quality=82 "/downloads/NWn A1 KB.pdf" /tmp/pg22
python3 -c "from PIL import Image; Image.open('/tmp/pg22-023.jpg').save('public/pages/a1-kb/022.jpg', quality=82)"
```

## Page data format

Full types in `content/scan/types.ts`. Coordinates are in the **1241x1753 scan
space**, top-left origin, and cover the printed ink (not the whitespace).

```ts
import type { ScanPage } from '../types'

export const p22: ScanPage = {
  book: 'a1-kb',
  printed: 22,
  chapter: 2,
  image: '/pages/a1-kb/022.jpg',
  width: 1241,
  height: 1753,
  words: [
    { id: 't', x: 203, y: 180, w: 385, h: 42, text: 'Mein Beruf', ar: 'شغلي' },
  ],
  audio: [
    { id: 'a20', x: 82, y: 1390, w: 34, h: 34, src: ['NWn_A1_KB_Audio_1-020.mp3'], label: 'Aufgabe 7b (1.20)' },
  ],
  fields: [],
  matchings: [],
  groups: [],
  sentences: [
    { id: 's1', text: 'Mein Beruf', ar: 'شغلي', words: ['t'] },
  ],
  patches: [
    { x: 205, y: 360, w: 86, h: 28 },
  ],
}
```

- `words` — one entry per printed line, phrase, label or heading. `text` is the
  exact German on the page, `ar` the Egyptian Arabic meaning. `id` is any short
  unique string; sentence entries point at these ids.
- `audio` — a speaker button over the book's own speaker icon. `src` lists the
  mp3 file(s); `label` shows in the audio card.
- `sentences` — the جملة tab in the word popup: whole sentences with their Arabic,
  `words` listing the ids that make up the sentence.
- `fields` / `matchings` — only for pages whose exercise is a fill-in or a
  matching task that we render as interactive. Most pages leave them empty.
- `patches` — white rectangles that cover **handwriting only** (see below).

### Measuring boxes

Grid overlay helper (draws 50 px lines and 200 px labels on the scan):

```bash
python3 /tmp/grid.py 022     # -> /tmp/shots/grid-022-top.png, grid-022-bot.png
```

Open both halves, read the box edges off the grid, and write them down. Check the
result in a screenshot with the debug outline on (`#boxes` in the URL), not just
by eye on the numbers.

## Two-option exercises

Some exercises print two tick-box options inside the sentence: `Ich ☐habe ☐bin dich
lange nicht gesehen`, `Was ☐hast ☐bist du ...`, `Du, Emil ☐hat ☐ist nach Hamburg
gezogen`. The student ticks one. Box them like this, every time:

1. **The sentence line gets one box over the whole printed line**, and its `text`
   keeps the blank where the book puts the choice:
   `Hey, wie geht's? (1) Ich ____ dich ja lange nicht gesehen!`
   Its `ar` is a full Egyptian Arabic sentence with the blank kept, never a slash:
   `إزيك؟ (١) أنا ____ مشوفتكش من زمان!`
2. **Each printed option gets its own small box on the option word itself**, so the
   student can tap `habe` and `bin` separately and read or hear each one:
   `habe` → `أملك / عندي` , `bin` → `أكون` , `hast` → `عندك` , `bist` → `تكون` ,
   `hat` → `عنده` , `ist` → `يكون` , `haben` → `عندنا` , `sind` → `نكون` ,
   `habt` → `عندكم` , `seid` → `تكونوا`.

Why: a box that reads `habe / bin` in one string is neither the book's shape nor a
sentence anyone would translate, and the student cannot tell what the two choices
are. The line box answers "what does this sentence say", the option boxes answer
"what does each choice mean". No option word may be left outside a box.

**The gloss on a printed option is the meaning of that verb form, never the
pronoun that goes with it.** The sentence already prints its subject
(`Ich ____ dich ja lange nicht gesehen`), so the option fills the verb slot.
`bin` is أكون, not أنا: أنا is the pronoun, and a student who learns `bin` = أنا
has learned a mistake. Ask "what does this form mean", never "which person is
it", on every choice exercise from here on.

**The option box comes after the line box in the page's `words` array.** A tap
belongs to the box whose printed rect holds the point, and when a point sits in two
printed rects the shorter line wins (an exact tie goes to the later box in the
array). An option box is shorter than the line it sits in, so it takes its own
printed word while the rest of the line gives the sentence. Put the line box first,
its option boxes straight after it.

## Word-search (letter soup) exercises

Some exercises hide verbs inside a grid of letters (`finden Sie elf Verben im
Buchstabensalat`). **Leave the soup unboxed.** Two reasons: the exercise asks the
student to hunt the letters visually, so a popup over the grid covers the very
letters they are searching; and the hidden verbs are printed normally elsewhere on
the page, which is where they can be read.

One exception: if a verb is hidden in a soup and appears **nowhere else on the page
in normal print**, box it once where the book prints it normally (for example in
the answer table), never on the curve. Never place a box that returns a word the
student cannot see there.

List every soup exercise on the page in the batch report so the exception stays
visible.

## Page furniture never gets a box

A track label (`1.1-2` under the speaker icon), the small icon under it, a folio,
a page number, a chip letter, or an exercise number standing on its own are page
furniture, not words. A tap on one returns a nonsense popup, so leave them
unboxed. An exercise number that begins a sentence box (`5 a Aussprache ch.`) stays
inside that sentence box.

## Audio

The book prints a track label next to a speaker icon (e.g. `1.17`). The file is
`NWn_A1_KB_Audio_1-017.mp3` — **the printed label is the file number**. Verify the
track by its content (it must be the exercise it sits next to) before mapping it.
A page usually has 1-3 tracks; not every exercise has one.

## Handwriting patches

Students wrote answers into some scans. Cover handwriting with small white
patches **only** where nothing printed sits underneath, and only in the blank
margin or in the blank line the student wrote on:

- Never let a patch overlap printed text, a photo, or a rule line.
- Keep the patch as small as the handwriting plus ~4 px.
- The book's own printed handwriting-style answers stay — do not cover those.
- Re-check the patched area at 100 % zoom in a screenshot before you ship.

## German pronunciation mp3s

`public/audio/de/` holds one mp3 per unique text, named by slug. The reader builds
the same slug at runtime, so you only have to generate files for new text:

```bash
python3 scripts/gen_audio.py     # idempotent: skips texts that already have a file
```

## The gates, and running them before you ship

Both are scripts, neither runs by itself:

```bash
npm run check:tap-loss   # node --disable-warning=MODULE_TYPELESS_PACKAGE_JSON scripts/validate-tap-loss.mjs
npm run check:glossary   # node scripts/validate-glossary.mjs
npm run check            # every gate
```

**Tap-loss gate.** Asks the reader's own resolver which box owns a tap, then feeds it
every box's own centre on every page of every book, and flags a box only when the
answer is not itself: the student aimed at the middle of a printed word and got a
neighbour's popup. That is the one tap defect a student can feel, so it is the only
thing the gate reports, and it names every flagged box with its page and id instead of
handing back a number to chase. The resolver and the pad geometry live in
`lib/tapWinner.ts`, which `ScanReader` imports, so the check and the reader resolve a
point with the same code; the gate also re-proves that order on synthetic cases, and
fails if `ScanReader` stops importing the module. A tap off-centre can still land in a
neighbour's printed rect and belong to it, and anything drawn over a word box (a play
button, a blank, the open popup) takes the tap before the resolver runs, so the gate
covers neither by design. It imports the page files and the resolver as TypeScript, so
it needs Node 22.18 or newer. Fix a flagged box by putting it back on its own printed
ink band, never by shrinking it off its ink.

**Glossary gate.** Fails on a box whose gloss echoes the printed word back, on a
footer page number or running head carrying a box, and on a gloss that is only
punctuation or an ellipsis.

Neither gate is wired into `prebuild` or a workflow, and both are red today: the
tap-loss gate names 92 boxes (a2-kb 73, b1-kb 16, a1-kb 2, a1-ab 1), the glossary gate
251 (mostly `a1-ab`).
Wiring them in now would fail every deploy, so they stay a step the builder runs.
Run both before you open a PR, and put the two counts in the PR body.

## Verification checklist (before the PR)

1. `node scripts/build-registry.mjs && npm run build` — no errors.
2. Serve the export and shoot both viewports:
   ```bash
   python3 -m http.server 8099 -d out &
   node shotM.mjs 22        # 390x844 phone -> /tmp/shots/m-p22.png
   node shotN.mjs 22        # 900x1200 desktop with boxes -> /tmp/shots/v-p22.png
   pkill -f "http.server 8099"
   ```
3. Phone shot: page edge-to-edge, header band and footer not clipped, toolbar and
   audio card usable, no patch over printed text.
4. Desktop shot with `#boxes`: every tap box sits on its own printed line, none
   overlaps a neighbour, nothing printed is left without a box.
5. Tap a word on the live build (`node shotMLive.mjs 22 tap`): popup opens with the
   Arabic meaning, the جملة tab lists the sentences, the speaker plays.
6. Audio button plays the right track.
7. After merge, wait for the Pages deploy (~2 min), then re-shoot the **live** URL
   with a cache-buster (`shotMLive.mjs`) and confirm the page renders.

## PR

```bash
git checkout -b feat/p22-24
git add -A
git -c user.name="Mohamed Alhinawi" -c user.email="68702059+alhinawi@users.noreply.github.com" commit -m "A1 Kursbuch Seiten 22-24"
git push -u origin feat/p22-24
gh pr create --base main --head feat/p22-24 --title "A1 Kursbuch Seiten 22-24" --body "..."
gh pr merge --squash --delete-branch
```

Report every finished batch with the **exact live deep links** for the first and
last page of the batch, e.g. `https://netzwerky.pages.dev/read/a1-kb/22/`.

If two workers touch neighbouring ranges at the same time, the only file that can
ever collide is a page file itself (different pages never do) — the generated
registry is not committed, so merges stay clean.
