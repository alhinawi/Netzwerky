import GoBook from '@/components/GoBook'
import { books } from '@/data/books'

export function generateStaticParams() {
  return books.map((b) => ({ id: b.id }))
}

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const book = books.find((b) => b.id === id)
  // a book link must open that book: the library card, the reader's title button
  // and its back arrow all come here, and landing on the home screen showed the
  // wrong book (A1 Kursbuch) instead of the one that was clicked.
  return <GoBook href={book && book.ready ? `/read/${book.id}/${book.firstPage ?? 1}/` : '/'} />
}
