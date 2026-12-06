'use client'

/** The per-lesson offline control: one small button beside every lesson in the
 *  contents list. It downloads that lesson's pages, scans and audio into its own
 *  cache, shows the state in place, and removes it again on a second tap.
 *  A download is all or nothing, so the icon never says "offline" for a lesson
 *  that is only half on the device. */

import { useCallback, useEffect, useState } from 'react'
import { tr, type Lang } from '@/lib/i18n'
import { useStoredLang } from '@/lib/use-lang'
import {
  announceChange,
  bookDownloads,
  downloadLesson,
  lessonMeta,
  loadManifest,
  mb,
  offlineChanged,
  removeLesson,
  swSupported,
} from '@/lib/pwa'

type State =
  | { kind: 'off' }
  | { kind: 'idle' }
  | { kind: 'busy'; pct: number }
  | { kind: 'done'; bytes: number }
  | { kind: 'error' }

const ring = (pct: number) =>
  `conic-gradient(currentColor ${Math.max(4, Math.round(pct * 3.6))}deg, rgba(0,0,0,0.12) 0deg)`

export default function OfflineLessonButton({ book, n, lang }: { book: string; n: string; lang?: Lang }) {
  const stored = useStoredLang()
  const active = lang ?? stored
  const [state, setState] = useState<State>({ kind: 'idle' })
  const [armed, setArmed] = useState(false)

  const refresh = useCallback(async () => {
    if (!swSupported()) {
      setState({ kind: 'off' })
      return
    }
    const meta = await lessonMeta(book, n)
    setState(meta ? { kind: 'done', bytes: meta.bytes } : { kind: 'idle' })
  }, [book, n])

  useEffect(() => {
    void refresh()
  }, [refresh])

  useEffect(() => {
    const onChange = () => {
      void refresh()
    }
    window.addEventListener(offlineChanged, onChange)
    return () => window.removeEventListener(offlineChanged, onChange)
  }, [refresh])

  useEffect(() => {
    if (!armed) return
    const timer = setTimeout(() => setArmed(false), 4000)
    return () => clearTimeout(timer)
  }, [armed])

  const start = async () => {
    if (state.kind === 'busy') return
    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      setState({ kind: 'error' })
      return
    }
    setState({ kind: 'busy', pct: 0 })
    try {
      const manifest = await loadManifest(book)
      const lesson = manifest?.lessons.find((l) => l.n === n)
      if (!lesson) throw new Error('lesson missing from the offline manifest')
      const meta = await downloadLesson(book, n, lesson.files, ({ done, total }) => {
        setState({ kind: 'busy', pct: total ? Math.round((done / total) * 100) : 0 })
      })
      setState({ kind: 'done', bytes: meta.bytes })
      announceChange()
    } catch {
      setState({ kind: 'error' })
    }
  }

  const onClick = async () => {
    if (state.kind === 'off') return
    if (state.kind === 'done') {
      if (!armed) {
        setArmed(true)
        return
      }
      setArmed(false)
      setState({ kind: 'busy', pct: 0 })
      await removeLesson(book, n)
      setState({ kind: 'idle' })
      announceChange()
      return
    }
    await start()
  }

  const label =
    state.kind === 'off'
      ? tr(active, 'offlineNeedSw')
      : state.kind === 'busy'
        ? `${tr(active, 'offlineSaving')} ${state.pct}%`
        : state.kind === 'done'
          ? armed
            ? tr(active, 'offlineDeleteAsk')
            : `${tr(active, 'offlineSaved')} · ${mb(state.bytes)} ${tr(active, 'offlineMb')}`
          : state.kind === 'error'
            ? tr(active, 'offlineFailed')
            : tr(active, 'offlineSave')

  const tone =
    state.kind === 'done'
      ? armed
        ? 'border-red-300 bg-red-50 text-red-600'
        : 'border-nw bg-nw text-white'
      : state.kind === 'error'
        ? 'border-red-300 bg-red-50 text-red-600'
        : 'border-neutral-300 bg-white text-neutral-500'

  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={label}
      title={label}
      disabled={state.kind === 'off'}
      className={`grid h-7 w-7 shrink-0 place-items-center rounded-full border ${tone} disabled:opacity-40`}
    >
      {state.kind === 'busy' ? (
        <span className="grid h-4 w-4 place-items-center rounded-full text-[8px] font-bold" style={{ background: ring(state.pct) }}>
          <span className="grid h-3 w-3 place-items-center rounded-full bg-white text-[7px] leading-none text-neutral-600">{state.pct}</span>
        </span>
      ) : state.kind === 'done' ? (
        <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2.4">
          <path d="M5 12.5l4.5 4.5L19 7" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      ) : state.kind === 'error' ? (
        <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2.2">
          <path d="M12 7v6M12 16.5v.5" strokeLinecap="round" />
        </svg>
      ) : (
        <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2">
          <path d="M12 4v10m0 0l-3.5-3.5M12 14l3.5-3.5" strokeLinecap="round" strokeLinejoin="round" />
          <path d="M5 17.5v1A1.5 1.5 0 006.5 20h11a1.5 1.5 0 001.5-1.5v-1" strokeLinecap="round" />
        </svg>
      )}
    </button>
  )
}

/** What this book already holds on the device, with the one tap that frees it. */
export function OfflineBookSummary({ book, lang, className = '' }: { book: string; lang?: Lang; className?: string }) {
  const stored = useStoredLang()
  const active = lang ?? stored
  const [state, setState] = useState<{ count: number; bytes: number } | null>(null)
  const [armed, setArmed] = useState(false)

  const read = useCallback(async () => {
    if (!swSupported()) {
      setState(null)
      return
    }
    const all = await bookDownloads(book)
    const list = Object.values(all)
    setState(list.length ? { count: list.length, bytes: list.reduce((sum, m) => sum + (m.bytes || 0), 0) } : null)
  }, [book])

  useEffect(() => {
    void read()
  }, [read])

  useEffect(() => {
    const onChange = () => {
      void read()
    }
    window.addEventListener(offlineChanged, onChange)
    return () => window.removeEventListener(offlineChanged, onChange)
  }, [read])

  useEffect(() => {
    if (!armed) return
    const timer = setTimeout(() => setArmed(false), 4000)
    return () => clearTimeout(timer)
  }, [armed])

  if (!state) return null

  const clear = async () => {
    if (!armed) {
      setArmed(true)
      return
    }
    setArmed(false)
    const all = await bookDownloads(book)
    await Promise.all(Object.keys(all).map((n) => removeLesson(book, n)))
    announceChange()
  }

  return (
    <div className={`flex items-center justify-between gap-2 rounded-lg bg-nw/5 px-2 py-1.5 text-[11px] text-neutral-600 ${className}`}>
      <span className="min-w-0 truncate">
        {state.count === 1 ? tr(active, 'offlineHeldOne') : tr(active, 'offlineHeld', { n: state.count })} · {mb(state.bytes)} {tr(active, 'offlineMb')}
      </span>
      <button
        type="button"
        onClick={clear}
        className={`shrink-0 rounded-md border px-1.5 py-0.5 text-[11px] ${armed ? 'border-red-300 bg-red-50 text-red-600' : 'border-neutral-300 bg-white text-neutral-600'}`}
      >
        {armed ? tr(active, 'offlineDeleteAsk') : tr(active, 'offlineFree')}
      </button>
    </div>
  )
}
