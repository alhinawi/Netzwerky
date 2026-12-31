'use client'

import { useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import { books, bookById } from '@/data/books'
import CoverSocials from './CoverSocials'
import { tr, type Key } from '@/lib/i18n'
import { useGeoLang } from '@/lib/use-geo-lang'
import './premium-cover.css'

const STORE_KEY = 'nw-book'

// Netzwerk neu identity: level colors sampled from the real covers
const LEVEL: Record<string, { lvl: string; deep: string }> = {
  A1: { lvl: '#d63f59', deep: '#b32c49' },
  A2: { lvl: '#7fb352', deep: '#527f30' },
  B1: { lvl: '#2e6e97', deep: '#245d81' },
}

export default function PremiumCover() {
  const router = useRouter()
  const lang = useGeoLang()
  // no interface word before the language is known (see useGeoLang)
  const tr0 = (k: Key) => (lang ? tr(lang, k) : '')
  // the visible word waits for the language; the name a screen reader needs does not
  const trA = (k: Key) => (lang ? tr(lang, k) : tr('de', k))
  const [bookId, setBookId] = useState('a1-kb')
  const [libOpen, setLibOpen] = useState(false)
  const [loaded, setLoaded] = useState(false)

  useEffect(() => {
    try {
      const saved = localStorage.getItem(STORE_KEY)
      if (saved && bookById(saved)) setBookId(saved)
    } catch {}
  }, [])

  const book = bookById(bookId) ?? books[0]
  const pick = (id: string) => {
    const b = bookById(id)
    if (!b || !b.ready) return
    setBookId(id)
    setLoaded(false)
    try { localStorage.setItem(STORE_KEY, id) } catch {}
    setLibOpen(false)
  }
  const open = () => {
    try { localStorage.setItem(STORE_KEY, book.id) } catch {}
    // the bare book link: it reopens the page last read in this book, and the first
    // page only for a book that has never been opened
    router.push(`/read/${book.id}/`)
  }

  return (
    <div className="coverScreen">
      <section
        className="premiumCover"
        aria-label={`${book.kind} ${book.level} cover`}
        style={{ ['--lvl' as string]: LEVEL[book.level].lvl, ['--lvl-deep' as string]: LEVEL[book.level].deep } as React.CSSProperties}
      >
        <div className="premiumCoverMasthead">
          <button type="button" className="coverLibrary" aria-label={trA('library')} onClick={() => setLibOpen(true)}>☰ {tr0('library')}</button>
          <span className="premiumCoverLevel">{book.level}</span>
        </div>
        <figure className="premiumCoverArt">
          {book.cover ? (
            <img
              className={`coverArtwork${loaded ? ' isLoaded' : ''}`}
              src={book.cover}
              alt={`${book.title} — الغلاف`}
              loading="eager"
              decoding="async"
              fetchPriority="high"
              onLoad={() => setLoaded(true)}
              ref={(img) => { if (img?.complete && img.naturalWidth) setLoaded(true) }}
            />
          ) : (
            <span className="coverArtPlaceholder">{book.level} · {book.kind}</span>
          )}
        </figure>
        <div className="premiumCoverEdition" lang="de"><span>{book.kind}</span></div>
        <div className="coverOwner">
          <div className="coverByline">
            <span className="coverSmall">By</span>
            <h1>Hinawi</h1>
          </div>
          <div className="coverSocials" aria-label="Contact and social links"><CoverSocials /></div>
        </div>
        {book.ready ? (
          <button type="button" className="coverOpen" aria-label={trA('openBook')} onClick={open}>{tr0('openBook')} ←</button>
        ) : (
          <button type="button" className="coverOpen" disabled>{tr0('comingSoon')}</button>
        )}
        <div className="coverCopy">
          نسخة تفاعلية من الكتاب الأصلي © Klett Sprachen Verlag<br />
          كل الحقوق لأصحابها الأصليين.
        </div>
      </section>

      {libOpen && (
        <div className="coverLibOverlay" onClick={() => setLibOpen(false)}>
          <div className="coverLibSheet" onClick={(e) => e.stopPropagation()}>
            <div className="coverLibHead">
              <span className="coverLibTitle">{tr0('library')}</span>
              <button type="button" className="coverLibClose" onClick={() => setLibOpen(false)}>{tr0('close')} ✕</button>
            </div>
            <div className="coverLibGrid">
              {books.map((b) => (
                <button
                  key={b.id}
                  type="button"
                  className={`coverLibCard${b.id === book.id ? ' cur' : ''}`}
                  disabled={!b.ready}
                  onClick={() => pick(b.id)}
                >
                  <span className="coverLibThumb">
                    {b.cover ? <img src={b.cover} alt="" loading="lazy" /> : <span className="coverLibNoArt">{b.level}</span>}
                  </span>
                  <span className="coverLibMeta">
                    <span className="knd" lang="de">{b.kind}</span>
                    <span className="lvl" lang="de">{b.level}</span>
                    <span className="stt" lang={lang ?? 'de'}>{b.ready ? (b.id === book.id ? tr0('currentBook') : tr0('ready')) : tr0('comingSoon')}</span>
                  </span>
                </button>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
