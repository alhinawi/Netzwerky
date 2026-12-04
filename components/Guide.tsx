'use client'

import Link from 'next/link'
import { useEffect, useState } from 'react'
import { LANG_KEY, isLang, type Lang } from '@/lib/i18n'
import { detectLang } from '@/lib/lang-default'
import { GUIDE } from '@/lib/guide'

export default function Guide() {
  const [lang, setLang] = useState<Lang>('de')
  const [book, setBook] = useState('/')
  useEffect(() => {
    setLang(detectLang())
    try { const v = localStorage.getItem('nw-last'); if (v && /^\/read\/[a-z0-9-]+\/\d+\/$/.test(v)) setBook(v) } catch {}
  }, [])
  useEffect(() => { document.documentElement.lang = lang }, [lang])
  const g = GUIDE[lang]
  const ar = lang === 'ar'
  return (
    <main dir={ar ? 'rtl' : 'ltr'} lang={lang} className={`mx-auto max-w-[560px] px-5 py-8 ${ar ? 'ar' : ''}`}>
      <Link href={book} className="mb-5 inline-block text-sm text-neutral-500 hover:text-nw">{ar ? '→' : '←'} {g.back}</Link>
      <h1 className="mb-5 text-2xl font-extrabold tracking-tight text-neutral-900">{g.title}</h1>
      <ol className="space-y-4">
        {g.items.map((it, i) => (
          <li key={i} className="flex gap-3">
            <span className="mt-0.5 grid h-7 w-7 shrink-0 place-items-center rounded-full bg-nw text-[13px] font-bold text-white">{i + 1}</span>
            <div>
              <div className="text-[16px] font-bold text-neutral-900">{it.h}</div>
              <p className="mt-0.5 text-[14.5px] leading-relaxed text-neutral-600">{it.p}</p>
            </div>
          </li>
        ))}
      </ol>
      <p className="mt-6 border-t border-neutral-200 pt-3 text-[13px] text-neutral-500">{g.note}</p>
    </main>
  )
}
