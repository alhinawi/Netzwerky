'use client'

/** Registers the service worker and offers a new build without ever taking it itself.
 *
 *  The installed app used to find a new build only through the browser's throttled
 *  navigation check, and the worker used to take over the moment its shell was in place,
 *  reloading whatever page the reader was on. Both are gone. This component asks the host
 *  for a new build when the app opens, when it comes back to the foreground and on a poll
 *  (every few seconds for the first minute, then once a minute), and when one is waiting
 *  it says so in a small bar. Nothing reloads until the reader taps the bar.
 *
 *  The bar is never shown inside a lesson (/read/<book>/<page>/): that page holds an open
 *  exercise, typed answers and a playing track, and a bar at its bottom edge would sit on
 *  the reader's own controls. It waits and appears the first time he is on any other page.
 *
 *  Tapping posts SKIP_WAITING, and the reload follows on controllerchange, exactly once.
 *  If the worker does not take over within 10 s the bar says so instead of forcing
 *  anything: the old worker and its shell stay where they are, the app keeps working
 *  exactly as it was, and the same build is offered again on the next launch. Nothing is
 *  unregistered, so there is no window without a worker and no lost offline shell.
 *  Dismissing the bar hides it for this launch only: the next launch offers it again. */

import { useEffect, useRef, useState } from 'react'
import { usePathname } from 'next/navigation'
import { tr } from '@/lib/i18n'
import { useStoredLang } from '@/lib/use-lang'

const RELOAD_KEY = 'nw-sw-reload'
const RELOAD_GUARD_MS = 5000
/** First minute after launch: every few seconds. After that: once a minute. */
const FAST_MS = 4000
const FAST_ROUNDS = 15
const SLOW_MS = 60000
/** How long a waiting worker gets to take SKIP_WAITING before the bar says it did not. */
const TAKEOVER_MS = 10000
/** The lesson view: the reader's own bottom bar and an open exercise live there, so the
 *  bar waits until he is somewhere else. */
const LESSON = /^\/read\/[^/]+\/[^/]+/

export default function PwaManager() {
  const [waiting, setWaiting] = useState(false)
  const [dismissed, setDismissed] = useState(false)
  const [updating, setUpdating] = useState(false)
  const [failed, setFailed] = useState(false)
  const take = useRef<() => void>(() => {})
  const lang = useStoredLang()
  const path = usePathname() || '/'

  useEffect(() => {
    if (process.env.NODE_ENV !== 'production') return
    if (!('serviceWorker' in navigator)) return

    let registration: ServiceWorkerRegistration | null = null
    let pollTimer: ReturnType<typeof setTimeout> | null = null
    let takeoverTimer: ReturnType<typeof setTimeout> | null = null
    let rounds = 0
    let reloading = false
    let offered = false
    // the worker that answered this load is not a build to move away from
    let controlled = !!navigator.serviceWorker.controller

    const reload = () => {
      if (reloading) return
      reloading = true
      try {
        sessionStorage.setItem(RELOAD_KEY, String(Date.now()))
      } catch (e) {
        /* a blocked sessionStorage only costs the loop guard */
      }
      // reload, not a navigation to the same address: a replace() onto the URL the page
      // already sits on is a same-document no-op and leaves the old build running.
      // reload() keeps the hash, so the reader lands back on the same page and line.
      window.location.reload()
    }

    const onControllerChange = () => {
      if (!controlled) {
        controlled = true
        return
      }
      // a reload of ours has just landed: the worker it brought is the one in charge
      let at = 0
      try {
        at = Number(sessionStorage.getItem(RELOAD_KEY) || 0)
      } catch (e) {
        at = 0
      }
      if (at && Date.now() - at < RELOAD_GUARD_MS) return
      reload()
    }

    navigator.serviceWorker.addEventListener('controllerchange', onControllerChange)

    /** A build is waiting: say so, once, and stop asking the host. */
    const offer = () => {
      if (offered) return
      offered = true
      if (pollTimer) {
        clearTimeout(pollTimer)
        pollTimer = null
      }
      setWaiting(true)
    }

    /** A worker that reaches 'installed' while another one still answers this page is
     *  this deploy, waiting on the reader. */
    const watch = (worker: ServiceWorker | null) => {
      if (!worker) return
      worker.addEventListener('statechange', () => {
        if (worker.state === 'installed' && navigator.serviceWorker.controller) offer()
      })
    }

    /** Ask the host whether there is a newer build. This does nothing else: no reload,
     *  no takeover, only the bar. update() is a real check, not the browser's throttled
     *  navigation-time one, which is why an app opened after a deploy does not have to
     *  wait for the next launch. */
    const check = () => {
      if (!registration || offered) return
      void registration
        .update()
        .then(() => {
          if (registration?.waiting) offer()
        })
        .catch(() => {})
    }

    const poll = () => {
      if (offered) return
      const delay = rounds < FAST_ROUNDS ? FAST_MS : SLOW_MS
      rounds++
      pollTimer = setTimeout(() => {
        check()
        poll()
      }, delay)
    }

    take.current = () => {
      if (reloading || takeoverTimer) return
      const worker = registration?.waiting
      if (!worker) {
        reload()
        return
      }
      setUpdating(true)
      worker.postMessage({ type: 'SKIP_WAITING' })
      // A waiting worker that has been started once already can ignore skipWaiting. If it
      // does, nothing is forced: the page keeps the old worker and its shell, and says so.
      takeoverTimer = setTimeout(() => {
        console.warn('[pwa] the waiting worker did not take SKIP_WAITING; the old build stays and the update is offered again next launch')
        setUpdating(false)
        setFailed(true)
      }, TAKEOVER_MS)
    }

    navigator.serviceWorker
      .register('/sw.js', { scope: '/' })
      .then((reg) => {
        registration = reg
        watch(reg.installing || reg.waiting)
        reg.addEventListener('updatefound', () => watch(reg.installing))
        // a build that installed before this launch is already waiting
        if (reg.waiting) offer()
        check()
        poll()
      })
      .catch(() => {})

    const onVisible = () => {
      if (document.visibilityState !== 'visible') return
      if (registration?.waiting) offer()
      else check()
    }

    document.addEventListener('visibilitychange', onVisible)

    return () => {
      navigator.serviceWorker.removeEventListener('controllerchange', onControllerChange)
      document.removeEventListener('visibilitychange', onVisible)
      if (pollTimer) clearTimeout(pollTimer)
      if (takeoverTimer) clearTimeout(takeoverTimer)
    }
  }, [])

  // a lesson keeps its own bottom bar: the offer waits for the next page
  if (!waiting || dismissed || LESSON.test(path)) return null

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed inset-x-0 bottom-0 z-[96] border-t border-neutral-200 bg-white/95 px-3 pb-[calc(0.5rem+env(safe-area-inset-bottom))] pt-2 backdrop-blur"
    >
      <div className="mx-auto flex max-w-3xl items-center gap-2">
        <span className="min-w-0 flex-1 text-[12.5px] leading-snug text-neutral-700">
          {tr(lang, failed ? 'updateFailed' : updating ? 'updateWorking' : 'updateReady')}
        </span>
        {!failed && (
          <button
            type="button"
            onClick={() => take.current()}
            disabled={updating}
            className="shrink-0 rounded-md bg-nw px-3 py-1.5 text-[12.5px] font-semibold text-white disabled:opacity-60"
          >
            {tr(lang, 'updateNow')}
          </button>
        )}
        <button
          type="button"
          onClick={() => setDismissed(true)}
          aria-label={tr(lang, 'updateLater')}
          className="shrink-0 rounded-md px-1.5 py-1.5 text-[15px] leading-none text-neutral-400 hover:text-neutral-700"
        >
          ✕
        </button>
      </div>
    </div>
  )
}

type PromptEvent = Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: string }> }

/** The install affordance: Chrome's own prompt where it exists, the Share-sheet
 *  hint on iOS. Hidden once the app runs from the home screen. */
export function InstallApp({ className = '' }: { className?: string }) {
  const [prompt, setPrompt] = useState<PromptEvent | null>(null)
  const [ios, setIos] = useState(false)
  const [installed, setInstalled] = useState(true)
  const lang = useStoredLang()

  useEffect(() => {
    const standalone =
      window.matchMedia('(display-mode: standalone)').matches ||
      (navigator as Navigator & { standalone?: boolean }).standalone === true
    setInstalled(standalone)
    const ua = navigator.userAgent
    setIos(/iPad|iPhone|iPod/.test(ua) && !standalone)

    const onPrompt = (event: Event) => {
      event.preventDefault()
      setPrompt(event as PromptEvent)
    }
    const onInstalled = () => {
      setInstalled(true)
      setPrompt(null)
    }
    window.addEventListener('beforeinstallprompt', onPrompt)
    window.addEventListener('appinstalled', onInstalled)
    return () => {
      window.removeEventListener('beforeinstallprompt', onPrompt)
      window.removeEventListener('appinstalled', onInstalled)
    }
  }, [])

  if (installed) return null
  if (!prompt && !ios) return null

  const install = async () => {
    if (!prompt) return
    await prompt.prompt()
    const choice = await prompt.userChoice
    if (choice.outcome === 'accepted') setInstalled(true)
    setPrompt(null)
  }

  return (
    <button
      type="button"
      onClick={install}
      className={`flex items-center gap-2 rounded-lg border border-nw/30 bg-nw/5 px-3 py-2 text-left text-[12.5px] text-neutral-700 ${className}`}
    >
      <svg viewBox="0 0 24 24" className="h-4 w-4 shrink-0 text-nw" fill="none" stroke="currentColor" strokeWidth="2">
        <path d="M12 4v10m0 0l-3.5-3.5M12 14l3.5-3.5" strokeLinecap="round" strokeLinejoin="round" />
        <path d="M5 17.5v1A1.5 1.5 0 006.5 20h11a1.5 1.5 0 001.5-1.5v-1" strokeLinecap="round" />
      </svg>
      <span className="min-w-0">
        <span className="block font-semibold">{prompt ? tr(lang, 'installApp') : tr(lang, 'installIos')}</span>
        <span className="block text-[11px] text-neutral-500">{tr(lang, 'installHint')}</span>
      </span>
    </button>
  )
}
