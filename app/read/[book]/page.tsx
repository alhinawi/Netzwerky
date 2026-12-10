import { bookById, books } from '@/data/books'
import { pageNumbers } from '@/content/scan'
import { lastPageKey } from '@/lib/lastPage'

export function generateStaticParams() {
  return books.map((b) => ({ book: b.id }))
}

/** A bare book link (/read/a1-kb/) is a real page, not a redirect: a stored redirect
 *  cannot answer a navigation offline, and this is the address people type and share.
 *  It opens the page the reader last had open in this book (the reader stores it per
 *  book), and the book's first page only for a book never opened. The inline script
 *  needs no JS chunk, so the page still opens from the cache with the network gone;
 *  without scripting the <noscript> meta refresh sends the reader to the first page.
 *  A stored page this build no longer has is ignored rather than left as a dead link. */
export default async function Page({ params }: { params: Promise<{ book: string }> }) {
  const { book } = await params
  const meta = bookById(book)
  const first = meta?.firstPage ?? 1
  const href = `/read/${book}/${first}/`
  const resume =
    `(function(){var f=${JSON.stringify(href)};` +
    `try{var s=localStorage.getItem(${JSON.stringify(lastPageKey(book))});var n=s?Number(s):NaN;` +
    `if(n>0&&${JSON.stringify(pageNumbers(book))}.indexOf(n)>=0){location.replace('/read/${book}/'+n+'/');return}}catch(e){}` +
    `location.replace(f)})()`
  return (
    <main className="mx-auto max-w-md px-6 py-16 text-center">
      <script dangerouslySetInnerHTML={{ __html: resume }} />
      <noscript>
        <meta httpEquiv="refresh" content={`0;url=${href}`} />
      </noscript>
      <p className="text-[13px] text-neutral-500">{meta?.title ?? book}</p>
      <a href={href} className="mt-3 inline-block rounded-lg bg-nw px-4 py-2 text-[14px] font-semibold text-white">
        {first} →
      </a>
    </main>
  )
}
