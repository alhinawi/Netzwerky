import { readFileSync } from 'node:fs'
import path from 'node:path'
import ScanReader from '@/components/ScanReader'
import { pageOf, pageNumbers, pagesOf } from '@/content/scan'
import { books, bookById } from '@/data/books'

function library() {
  return books.map((b) => {
    const pages = pagesOf(b.id)
    const meta = bookById(b.id)?.chapters ?? []
    // Plattform pages share their chapter number with the chapter before them but
    // carry a part tag, so group on the part when there is one: they get their own
    // menu row (PT1..PT4) instead of stretching the chapter over them.
    const groups: { n: number | string; first: number; last: number; title: string }[] = []
    for (const p of pages) {
      const key = p.part ?? p.chapter
      const g = groups.find((x) => x.n === key)
      if (g) g.last = p.printed
      else groups.push({ n: key, first: p.printed, last: p.printed, title: '' })
    }
    groups.sort((a, b) => a.first - b.first)
    for (const g of groups) {
      const hit = meta.find((c) => String(c.n) === String(g.n))
      g.title = hit?.title ?? (typeof g.n === 'number' ? `Kapitel ${g.n}` : 'Plattform')
    }
    return {
      id: b.id,
      level: b.level,
      kind: b.kind,
      cover: bookById(b.id)?.cover ?? pages[0]?.image.replace('.jpg', '-cover.webp') ?? null,
      start: b.firstPage,
      chapters: groups,
    }
  })
}

export function generateStaticParams() {
  return books.flatMap((b) =>
    pagesOf(b.id).map((p) => ({ book: b.id, page: String(p.printed) })),
  )
}

/** The 28x40 stand-in of the page, inlined into the HTML so the first paint already
 *  shows the page's shape instead of an empty white frame: no request, no shift. */
function backdropOf(book: string, printed: number): string | null {
  try {
    const f = path.join(process.cwd(), 'public', 'pages', book, `${String(printed).padStart(3, '0')}-tiny.webp`)
    return `data:image/webp;base64,${readFileSync(f).toString('base64')}`
  } catch {
    return null
  }
}

export default async function Page({ params }: { params: Promise<{ book: string; page: string }> }) {
  const { book, page } = await params
  const current = pageOf(book, Number(page))
  if (!current) {
    return <div className="p-10 text-center text-neutral-500">Diese Seite ist noch nicht gebaut.</div>
  }
  const numbers = pageNumbers(book)
  const chapters: { n: number | string; first: number }[] = []
  for (const p of pagesOf(book)) {
    const key = p.part ?? p.chapter
    if (!chapters.some((c) => c.n === key)) chapters.push({ n: key, first: p.printed })
  }
  chapters.sort((a, b) => a.first - b.first)
  const i = numbers.indexOf(current.printed)
  const webBase = current.image.replace(/\.jpg$/, '')
  return (
    <>
      {/* start the page scan downloading with the HTML, not after hydration */}
      <link rel="preload" as="image" href={`${webBase}-900.webp`} fetchPriority="high" />
      <ScanReader
      page={current}
      total={numbers.length}
      pages={numbers}
      chapters={chapters}
      pageChapters={pagesOf(book).map((p) => ({ printed: p.printed, chapter: p.part ?? p.chapter }))}
      prev={numbers[i - 1]}
      next={numbers[i + 1]}
      library={library()}
      backdrop={backdropOf(book, current.printed)}
      />
    </>
  )
}
