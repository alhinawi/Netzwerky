'use client'

import { useEffect } from 'react'

/** A book link (/book/<id>/) opens that book, not the home screen. The site is a
 *  static export, so this is a client redirect: the reader's first page for the
 *  book, or / for an id we do not have. */
export default function GoBook({ href }: { href: string }) {
  useEffect(() => { window.location.replace(href) }, [href])
  return (
    <main style={{ minHeight: '100dvh', display: 'grid', placeItems: 'center', background: '#f3f5ef', color: '#3f4438', fontFamily: 'Arial, sans-serif' }}>
      <meta httpEquiv="refresh" content={`0; url=${href}`} />
      <a href={href} style={{ color: '#3f4438' }}>افتح الكتاب ←</a>
    </main>
  )
}
