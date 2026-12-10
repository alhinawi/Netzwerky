'use client'

/** Registers the service worker and keeps the device on the current build without
 *  ever asking: a deploy's worker installs and then waits, the page takes it at the
 *  next moment that is safe and reloads onto the same URL with its hash. No bar, no
 *  button, nothing to dismiss.
 *
 *  The waiting half is what makes the reader safe. The worker drops the old shell when
 *  it activates, so a page left running on the old build would ask for JS chunks this
 *  deploy no longer has; activating mid-lesson would therefore force exactly the reload
 *  this component may not make. So the worker waits, the old build keeps its shell, and
 *  the page only asks for the switch where a reload costs nothing: an open app, a
 *  foreground return, or a page that is not a lesson.
 *
 *  A lesson page holds an open exercise, typed answers and a playing track, so the
 *  deploy waits there and is taken the first time the app is opened, or left, at a page
 *  that is not a lesson. */

import { useEffect, useState } from 'react'
import { tr } from '@/lib/i18n'
import { useStoredLang } from '@/lib/use-lang'

const RELOAD_KEY = 'nw-sw-reload'
const RELOAD_GUARD_MS = 5000
/** The lesson view (/read/<book>/<page>/): an open exercise, typed answers, a track
 *  that is playing. A reload here costs the reader his place, so it never happens. */
const LESSON = /^\/read\/[^/]+\/[^/]+\/?$/
/** How often an already installed deploy gets another chance to be taken. Local only:
 *  it reads the registration, it does not ask the network. */
const TICK_MS = 4000

export default function PwaManager() {
  useEffect(() => {
    if (process.env.NODE_ENV !== 'production') return
    if (!('serviceWorker' in navigator)) return

    let registration: ServiceWorkerRegistration | null = null
    let checkTimer: ReturnType<typeof setInterval> | null = null
    let tickTimer: ReturnType<typeof setInterval> | null = null
    let reloading = false
    let taking = false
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

    /** The reader is somewhere a reload is free. A lesson page is not. */
    const safeNow = () => !LESSON.test(window.location.pathname)

    /** Take the waiting deploy if this page can afford the reload. Asking the worker to
     *  skip waiting is the only thing that moves it; the reload follows on
     *  controllerchange, so a worker that never activates never reloads the page. */
    const take = () => {
      if (reloading || taking || !registration || !safeNow()) return
      const waiting = registration.waiting
      if (!waiting) return
      taking = true
      waiting.postMessage({ type: 'SKIP_WAITING' })
      // A waiting worker that has been started once already can ignore skipWaiting, and
      // then nothing would ever move it. Force the switch the other way instead: with the
      // registration gone the page is uncontrolled, so a reload fetches this build from
      // the host and the fresh registration installs on top of it. Only ever at a point
      // where a reload costs nothing.
      window.setTimeout(() => {
        void force()
      }, 1500)
    }

    const force = async () => {
      // he may have opened a lesson in the second since take() was called
      if (reloading || !safeNow()) {
        taking = false
        return
      }
      try {
        const reg = await navigator.serviceWorker.getRegistration()
        // it took the message after all, or there is nothing left to take
        if (!reg || !reg.waiting) return
        await reg.unregister()
      } catch (e) {
        // nothing was changed: the next launch tries again
        taking = false
        return
      }
      reload()
    }

    /** A worker that reaches 'installed' while another one still answers this page is
     *  this deploy, waiting on us. */
    const watch = (worker: ServiceWorker | null) => {
      if (!worker) return
      worker.addEventListener('statechange', () => {
        if (worker.state === 'installed' && navigator.serviceWorker.controller) take()
      })
    }

    /** Ask the host whether there is a newer build, then take it if it is here and the
     *  page is somewhere a reload costs nothing. update() is a real check, not the
     *  browser's throttled navigation-time one, which is why an app opened after a
     *  deploy does not have to wait for the next launch. */
    const check = () => {
      if (!registration) return
      void registration
        .update()
        .then(() => take())
        .catch(() => {})
    }

    navigator.serviceWorker
      .register('/sw.js', { scope: '/' })
      .then((reg) => {
        registration = reg
        watch(reg.installing || reg.waiting)
        reg.addEventListener('updatefound', () => watch(reg.installing))
        // a deploy that installed before this page opened is already waiting
        take()
        check()
        // a phone that stays open for days still gets the new build
        checkTimer = setInterval(check, 30 * 60 * 1000)
        // the reader left the lesson: the deploy he could not be given there
        tickTimer = setInterval(take, TICK_MS)
      })
      .catch(() => {})

    const onVisible = () => {
      if (document.visibilityState !== 'visible') return
      take()
      check()
    }

    document.addEventListener('visibilitychange', onVisible)

    return () => {
      navigator.serviceWorker.removeEventListener('controllerchange', onControllerChange)
      document.removeEventListener('visibilitychange', onVisible)
      if (checkTimer) clearInterval(checkTimer)
      if (tickTimer) clearInterval(tickTimer)
    }
  }, [])

  return null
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
