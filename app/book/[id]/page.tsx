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
  // The bare book link (not a numbered page) is what reopens the page last read in
  // this book; a numbered link would always land on the first page.
  return <GoBook href={book && book.ready ? `/read/${book.id}/` : '/'} />
}
