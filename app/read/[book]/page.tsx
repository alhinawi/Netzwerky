import { bookById, books } from '@/data/books'

export function generateStaticParams() {
  return books.map((b) => ({ book: b.id }))
}

/** A bare book link (/read/a1-kb/) is a real page, not a redirect: a stored redirect
 *  cannot answer a navigation offline, and this is the address people type and share.
 *  It sends the reader on to the book's first page, and the meta refresh needs no JS
 *  and no chunk, so the page still opens from the cache with the network gone. */
export default async function Page({ params }: { params: Promise<{ book: string }> }) {
  const { book } = await params
  const meta = bookById(book)
  const first = meta?.firstPage ?? 1
  const href = `/read/${book}/${first}/`
  return (
    <main className="mx-auto max-w-md px-6 py-16 text-center">
      <meta httpEquiv="refresh" content={`0;url=${href}`} />
      <p className="text-[13px] text-neutral-500">{meta?.title ?? book}</p>
      <a href={href} className="mt-3 inline-block rounded-lg bg-nw px-4 py-2 text-[14px] font-semibold text-white">
        {first} →
      </a>
    </main>
  )
}
