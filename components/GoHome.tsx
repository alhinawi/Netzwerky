'use client'

import { useEffect } from 'react'

export default function GoHome() {
  useEffect(() => { window.location.replace('/') }, [])
  return (
    <main style={{ minHeight: '100dvh', display: 'grid', placeItems: 'center', background: '#f3f5ef', color: '#3f4438', fontFamily: 'Arial, sans-serif' }}>
      <meta httpEquiv="refresh" content="0; url=/" />
      <a href="/" style={{ color: '#3f4438' }}>المكتبة ←</a>
    </main>
  )
}
