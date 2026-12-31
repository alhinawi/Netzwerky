'use client'
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'

// useLayoutEffect on the client, useEffect on the server render (where it would warn)
const useIsoLayoutEffect = typeof window !== 'undefined' ? useLayoutEffect : useEffect
import { useRouter } from 'next/navigation'
import type { ScanPage } from '@/content/scan/types'
import { celebrate } from '@/lib/celebrate'
import { tr, LANG_KEY, LANGS, isLang, type Lang, type Key } from '@/lib/i18n'
import { applyGeoDefault, cachedLang, detectLang, firstPaintLang, rememberLang } from '@/lib/lang-default'
import { machineTranslate, cachedTranslation, readMeaningLang, MEANING_KEY, type MeaningLang } from '@/lib/meaning/machine'
import { audioUrl, seekableSrc } from '@/lib/audio'
import { scanVer, scanQ, scanSrcSet } from '@/lib/scanVersion'
import { playCorrect, playWrong, playTap, soundState, setSound, setFeedback, setAutoplay } from '@/lib/sound'
import ProfileAccount from '@/components/ProfileAccount'
import { getToken, consumeGoogleAuthCallback } from '@/lib/auth/api'
import { startProgressSync } from '@/lib/auth/progress-sync'
import { pronounceUrl } from '@/lib/pronounce'
import { ttsUrl } from '@/lib/tts'
import { stripLabel, stripLabelForSpeech, stripSentenceLabels } from '@/lib/scanLabel'
import ALS_OVERRIDES from '@/content/scan/als-gloss.json'
import { noteFor, trackIdOf, transcriptFor } from '@/content/transcripts'
import OfflineLessonButton, { OfflineBookSummary } from '@/components/OfflineLesson'
import { CHECK_POS } from '@/lib/checkpos'
import { pagePoint, tapRect } from '@/lib/tapPoint'
import { tapPadFor, tapTargetsFor, tapWinner } from '@/lib/tapWinner'
import { tapName, type NameKind } from '@/lib/names'
import { rememberLastPage } from '@/lib/lastPage'

type LibBook = {
  id: string
  level: string
  kind: string
  cover: string | null
  start?: number
  chapters: { n: number | string; first: number; last: number; title: string }[]
}

const norm = (s: string) =>
  s.normalize('NFC').toLowerCase().trim().replace(/[.!?]+$/, '').replace(/\s+/g, ' ')

const pct = (v: number, total: number) => `${(v / total) * 100}%`

type Answers = Record<string, string>
type Results = Record<string, boolean>

// the transcript panel stays open across pages once opened; remembered per device (collapsed on a first visit)
let trWantedMem = false

export default function ScanReader({
  page, total, prev, next, pages, chapters, pageChapters, library, backdrop,
}: {
  page: ScanPage
  total: number
  prev?: number
  next?: number
  pages: number[]
  chapters: { n: number | string; first: number }[]
  pageChapters: { printed: number; chapter: number | string }[]
  library: LibBook[]
  /** inlined 28x40 stand-in of this page, painted before any request returns */
  backdrop?: string | null
}) {
  const router = useRouter()
  const [answers, setAnswers] = useState<Answers>({})
  const [results, setResults] = useState<Results>({})
  /** one line of plain feedback under the page */
  const [msg, setMsg] = useState<{ k: 'noneYet' | 'score' | 'entered' | 'ungraded'; ok: boolean; right?: number; n?: number; u?: number; ex?: number } | null>(null)
  /** per exercise: how many answers were right, shown next to its check button; ungraded
      counts the item's boxes the book leaves open, which never enter ok/answered */
  const [scores, setScores] = useState<Record<string, { ok: number; answered: number; open: number; ungraded?: number; gradable?: number }>>({})
  const [activeWord, setActiveWord] = useState<string | null>(null)
  const [tab, setTab] = useState<'word' | 'sentence'>('word')
  const [zoom, setZoom] = useState(1)
  const [layout, setLayout] = useState<1 | 2 | 4>(1)
  const [flip, setFlip] = useState<'none' | 'next' | 'prev'>(() => {
    if (typeof window === 'undefined') return 'none'
    try {
      const d = sessionStorage.getItem('nw-flip')
      if (d === 'next' || d === 'prev') { sessionStorage.removeItem('nw-flip'); return d }
    } catch {}
    return 'none'
  })
  const [under, setUnder] = useState<{ image: string; printed: number } | null>(() => {
    if (typeof window === 'undefined') return null
    try {
      const d = sessionStorage.getItem('nw-under')
      if (d) { sessionStorage.removeItem('nw-under'); const [img, pr] = d.split('|'); return { image: img, printed: Number(pr) } }
    } catch {}
    return null
  })
  const [shake, setShake] = useState(false)
  // the entrance fade runs once per page: re-adding the class after a shake restarts it
  // and the page flashes white, so the class is dropped once the fade has played.
  // A page reached by a turn has its own animation, so it starts already entered:
  // the turn class is what the sheet shows, and the fade never replays after it.
  const [entered, setEntered] = useState(flip !== 'none')
  // the scan fades in over the inlined stand-in instead of painting in row by row
  const pageImg = useRef<HTMLImageElement | null>(null)
  const [imgReady, setImgReady] = useState(false)
  useEffect(() => {
    setImgReady(false)
    const el = pageImg.current
    if (el && el.complete && el.naturalWidth > 0) setImgReady(true)
  }, [page.book, page.printed, zoom])
  const [playing, setPlaying] = useState<string | null>(null)
  const [progress, setProgress] = useState(0)
  const [duration, setDuration] = useState(0)
  const [spoken, setSpoken] = useState<string | null>(null)
  const [askClear, setAskClear] = useState(false)
  const [debug, setDebug] = useState(false)
  const [showWords, setShowWords] = useState(true)
  const [paused, setPaused] = useState(false)
  const [audioLabel, setAudioLabel] = useState<string | null>(null)
  /** a spot can list several recordings: the name each one goes by while it plays */
  const clipLabels = useRef<Map<string, string>>(new Map())
  // interface language of the chrome: the visitor's own choice, else the country the
  // time zone points at, else the device language, else English. Applied to every
  // label and aria-label without a reload.
  // resolved once per page load and remembered for the rest of it, so a page turn never
  // paints the default language for a frame before the stored choice arrives
  // the server HTML is always German, so the first client render must be German too:
  // reading the stored language in the initializer made React throw a hydration text
  // mismatch (#418) for every ar/en visitor. The stored choice is applied in a layout
  // effect, before the first paint, so there is no German flash and no mismatch.
  // No language until the client knows it, so the static HTML carries no chrome words at
  // all. That is the fix for the flash: the page used to ship German labels and swap them
  // for Arabic when the bundle landed, which on a slow phone is seconds of German. Now the
  // words are simply absent until the first client render knows the language, and then they
  // appear in it. Server and client agree on "no language", so nothing mismatches, and the
  // layout effect below runs before the first paint.
  const [lang, setLangState] = useState<Lang | null>(null)
  // the language a tapped word or sentence is explained in: curated Arabic, or a
  // machine translation into English/German, cached on the device
  const [meaningLang, setMeaningLangState] = useState<MeaningLang>('ar')
  useIsoLayoutEffect(() => {
    const first = cachedLang() ?? detectLang()
    rememberLang(first)
    setLangState(first)
    // the meaning starts in the book's own language, Egyptian Arabic: the machine
    // translation into English or German is only used when the reader picks it
    setMeaningLangState(readMeaningLang() ?? 'ar')
    void applyGeoDefault((l) => { rememberLang(l); setLangState(l); setMeaningLangState(readMeaningLang() ?? 'ar') })
  }, [])
  useEffect(() => { if (lang) document.documentElement.lang = lang }, [lang])
  const setLang = (l: Lang) => {
    rememberLang(l)
    setLangState(l)
    try { localStorage.setItem(LANG_KEY, l) } catch {}
    // the cookie is what a first paint without JavaScript can read
    try { document.cookie = `${LANG_KEY}=${l}; path=/; max-age=31536000; samesite=lax` } catch {}
  }
  const t = (k: Key, params?: Record<string, string | number>) => (lang ? tr(lang, k, params) : '')
  // Accessible names do not wait for the language: an unhydrated button with no name is
  // announced as just "button", which is worse than the wrong language. These carry the
  // German wording until the client knows the visitor's, and are never painted.
  const ta = (k: Key, params?: Record<string, string | number>) => (lang ? tr(lang, k, params) : tr('de', k, params))
  const setMeaningLang = (l: MeaningLang) => {
    setMeaningLangState(l)
    try { localStorage.setItem(MEANING_KEY, l) } catch {}
  }
  // two memories: the last page read anywhere (the guide's back link), and the last
  // page of this book (what a bare /read/<book>/ link reopens). Written on every page
  // change, before anything can navigate away.
  useEffect(() => {
    try { localStorage.setItem('nw-last', `/read/${page.book}/${page.printed}/`) } catch {}
    rememberLastPage(page.book, page.printed)
  }, [page.book, page.printed])
  const lc = lang === 'ar' ? 'ar' : '' // Arabic text gets the Arabic font; the layout stays left-to-right
  // listening transcript: follows the track that was last played, collapsed by default
  // the panel belongs to the page it was opened on: the key below closes it on any page change
  const [trWanted, setTrWanted] = useState<boolean>(trWantedMem)
  useEffect(() => {
    try { if (localStorage.getItem('nw-transcript') === '1') { trWantedMem = true; setTrWanted(true) } } catch {}
  }, [])
  const [trTrack, setTrTrack] = useState<string | null>(null)
  // the player the reader last tapped: 11b and 11c queue the same two stories, so the
  // transcript pills take their names from the card in hand, not from the first one
  const [activeSpotId, setActiveSpotId] = useState<string | null>(null)
  const trActiveRef = useRef<HTMLLIElement | null>(null)
  // a tap on a segment's time jumps there: when the clip still has to load, the seek waits for its metadata
  const trSeek = useRef<number | null>(null)
  // every clip load bumps the token: a slow fetch that finishes after a newer tap resolves into nothing
  const loadTok = useRef(0)
  // the clip whose bytes are still coming in, so the bar shows a spinner instead of a dead 0:00
  const [loading, setLoading] = useState<string | null>(null)
  const pausedRef = useRef(false)
  // playback speed: only 0.75 and 1, remembered per device; a new src resets the element's rate, so it is applied on every load
  const [rate, setRate] = useState<1 | 0.75>(1)
  const rateRef = useRef<1 | 0.75>(1)
  const applyRate = (el: HTMLAudioElement) => {
    el.defaultPlaybackRate = rateRef.current
    el.playbackRate = rateRef.current
    el.preservesPitch = true
  }
  const toggleRate = () => {
    const next = rateRef.current === 1 ? 0.75 : 1
    rateRef.current = next
    setRate(next)
    try { localStorage.setItem('nw-rate', String(next)) } catch {}
    if (audio.current) applyRate(audio.current)
  }
  // the loaded clip can repeat from its start; a sentence loop wins over it
  const [trackLoop, setTrackLoop] = useState(false)
  const trackLoopRef = useRef(false)
  const toggleTrackLoop = () => {
    const next = !trackLoopRef.current
    trackLoopRef.current = next
    setTrackLoop(next)
    try { localStorage.setItem('nw-trackloop', next ? '1' : '0') } catch {}
  }
  useEffect(() => {
    try {
      const r = localStorage.getItem('nw-rate') === '0.75' ? 0.75 : 1
      rateRef.current = r
      setRate(r)
      const t = localStorage.getItem('nw-trackloop') === '1'
      trackLoopRef.current = t
      setTrackLoop(t)
    } catch {}
  }, [])
  // one sentence can repeat until it is turned off: the clip, and the segment's start and end in seconds
  const [loop, setLoop] = useState<{ track: string; start: number; end: number } | null>(null)
  const loopRef = useRef<{ track: string; start: number; end: number } | null>(null)
  const clearLoop = () => { loopRef.current = null; setLoop(null) }
  const [sheetW, setSheetW] = useState(0)
  const [navOpen, setNavOpen] = useState(false)
  const [pagesOpen, setPagesOpen] = useState(false)
  const [chapterMenu, setChapterMenu] = useState(false)
  const [gloss, setGloss] = useState<Record<string, string> | null>(null)
  // name: the tap landed on a printed name or a screen name, not on a word the
  // glossary could carry (a2-kb/103, Mike07 / Tor3000 / LeoB.)
  const [wordHit, setWordHit] = useState<{ text: string; ar: string; name?: NameKind } | null>(null)
  // the single sentence under the finger, when the box holds several
  const [sentenceHit, setSentenceHit] = useState<{ text: string; ar: string } | null>(null)
  // per-popup sentence fallback: shows the box's sentence view without flipping
  // the user's global كلمة/جملة mode (setTab would poison every later tap)
  const [forceSent, setForceSent] = useState(false)
  const [profileOpen, setProfileOpen] = useState(false)
  const [sound, setSoundOn] = useState(true)
  const [fb, setFb] = useState(true)
  const [ap, setAp] = useState(true) // auto-play on tap (settings toggle)
  const currentPageRef = useRef<HTMLButtonElement | null>(null)
  const touch = useRef<{ x: number; y: number } | null>(null)
  const wrap = useRef<HTMLDivElement | null>(null)
  const sheetRef = useRef<HTMLDivElement | null>(null)
  const barRef = useRef<HTMLDivElement | null>(null)
  const popupRef = useRef<HTMLDivElement | null>(null)
  const [popupH, setPopupH] = useState(0)
  const [, setPopupTick] = useState(0)

  useEffect(() => {
    if (pagesOpen && currentPageRef.current) currentPageRef.current.scrollIntoView({ block: 'center' })
  }, [pagesOpen])

  useEffect(() => {
    const on = () => setDebug(window.location.hash === '#boxes')
    on()
    window.addEventListener('hashchange', on)
    return () => window.removeEventListener('hashchange', on)
  }, [])

  useEffect(() => {
    const measure = () => setSheetW(wrap.current?.clientWidth ?? 0)
    measure()
    window.addEventListener('resize', measure)
    return () => window.removeEventListener('resize', measure)
  }, [zoom, layout])

  // pinch-to-zoom applies to the book page only: the header and the bottom bar keep their size
  const zoomRef = useRef(1)
  const pinchFocus = useRef<{ fx: number; fy: number; cx: number; cy: number } | null>(null)
  useEffect(() => { zoomRef.current = zoom }, [zoom])
  useEffect(() => {
    const el = wrap.current
    if (!el) return
    let start: { d: number; z: number } | null = null
    const dist = (t: TouchList) => Math.hypot(t[0].clientX - t[1].clientX, t[0].clientY - t[1].clientY)
    const onStart = (e: TouchEvent) => {
      if (e.touches.length === 2) start = { d: dist(e.touches), z: zoomRef.current }
    }
    const onMove = (e: TouchEvent) => {
      if (!start || e.touches.length !== 2) return
      e.preventDefault()
      const next = Math.min(4, Math.max(1, Math.round(start.z * (dist(e.touches) / start.d) * 100) / 100))
      if (next === zoomRef.current) return
      const sheet = el.firstElementChild as HTMLElement | null
      const r = sheet?.getBoundingClientRect()
      const cx = (e.touches[0].clientX + e.touches[1].clientX) / 2
      const cy = (e.touches[0].clientY + e.touches[1].clientY) / 2
      if (r) pinchFocus.current = { fx: (cx - r.left) / r.width, fy: (cy - r.top) / r.height, cx, cy }
      zoomRef.current = next
      setZoom(next)
    }
    const onEnd = (e: TouchEvent) => { if (e.touches.length < 2) start = null }
    el.addEventListener('touchstart', onStart, { passive: true })
    el.addEventListener('touchmove', onMove, { passive: false })
    el.addEventListener('touchend', onEnd, { passive: true })
    el.addEventListener('touchcancel', onEnd, { passive: true })
    return () => {
      el.removeEventListener('touchstart', onStart)
      el.removeEventListener('touchmove', onMove)
      el.removeEventListener('touchend', onEnd)
      el.removeEventListener('touchcancel', onEnd)
    }
  }, [layout])
  // keep the point between the fingers under the fingers while the page grows or shrinks
  useLayoutEffect(() => {
    const f = pinchFocus.current
    const el = wrap.current
    const sheet = el?.firstElementChild as HTMLElement | null
    if (!f || !el || !sheet) return
    const r = sheet.getBoundingClientRect()
    el.scrollLeft += r.left + f.fx * r.width - f.cx
    window.scrollBy(0, r.top + f.fy * r.height - f.cy)
  }, [zoom])

  const audio = useRef<HTMLAudioElement | null>(null)
  /** the track path last handed to the player, for the plain-URL retry on error */
  const lastTrack = useRef<string | null>(null)
  const pron = useRef<HTMLAudioElement | null>(null)
  /** the pronunciation chain in flight: the book's clip, then the ElevenLabs Worker, then the
   *  device voice. A step that fails advances it once: the play() rejection and the element's
   *  error event report the same failure, so the step is compared by its URL. */
  const chain = useRef<{ urls: string[]; i: number; text: string; tok: number; last?: () => void } | null>(null)
  const fellBack = useRef(false)
  const unlocked = useRef(false)
  const speakTok = useRef(0) // bumped by every new clip request; a stale word-clip retry stops when it changes
  /** iOS only lets an <audio> element play from code after it has been started by a tap.
   *  The first word tap (a real gesture) primes the pronunciation element with a silent clip. */
  const unlockPron = () => {
    const el = pron.current
    if (!el || unlocked.current) return
    el.src = 'data:audio/wav;base64,UklGRiQAAABXQVZFZm10IBAAAAABAAEAQB8AAEAfAAABAAgAZGF0YQAAAAA='
    void el.play().then(() => { unlocked.current = true }).catch(() => {})
  }
  const queue = useRef<string[]>([])
  const storageKey = `netzwerky-${page.book}-${page.printed}`
  // open only on the page that opened it: a page change closes the panel at render time, with no flash
  const trOpen = trWanted

  useEffect(() => {
    try {
      const raw = localStorage.getItem(storageKey)
      setAnswers(raw ? JSON.parse(raw) : {})
    } catch {
      setAnswers({})
    }
    setResults({})
    setMsg(null)
    setScores({})
    setActiveWord(null)
    setAskClear(false)
    setTrTrack(null) // the panel must never carry the previous page's track
    trSeek.current = null // a seek still waiting for a clip must not jump the next page's audio
    clearLoop() // a loop never follows the reader onto another page
  }, [storageKey])

  useEffect(() => {
    try {
      localStorage.setItem(storageKey, JSON.stringify(answers))
    } catch {}
  }, [answers, storageKey])

  // Signed in: pull the account's answers for this page once, so a new device
  // opens with what was already done. Writes after that push themselves (see
  // lib/auth/progress-sync). Signed out this is a no-op.
  useEffect(() => {
    // a Google sign-in lands back on this page as #auth-callback?token=…: take it and
    // open the panel so the reader sees who they are signed in as
    try {
      if (consumeGoogleAuthCallback()) setProfileOpen(true)
    } catch {}
    if (!getToken()) return
    let live = true
    void startProgressSync().then(() => {
      if (!live) return
      try {
        const raw = localStorage.getItem(storageKey)
        if (raw) setAnswers(JSON.parse(raw) as Answers)
      } catch {
        // unreadable row: keep what the reader already has
      }
    })
    return () => {
      live = false
    }
  }, [storageKey])

  const save = (id: string, v: string) => setAnswers((a) => ({ ...a, [id]: v }))

  // the Arabic line under each sentence can be hidden; shown by default, remembered per device
  const [trAr, setTrAr] = useState(true)
  useEffect(() => {
    try { setTrAr(localStorage.getItem('nw-transcript-ar') !== '0') } catch {}
  }, [])
  const toggleTrAr = () => setTrAr((v) => {
    const next = !v
    try { localStorage.setItem('nw-transcript-ar', next ? '1' : '0') } catch {}
    return next
  })
  const toggleTr = () => {
    const next = !trWanted
    if (!next) clearLoop() // closing the panel ends the loop
    trWantedMem = next
    try { localStorage.setItem('nw-transcript', next ? '1' : '0') } catch {}
    setTrWanted(next)
  }

  const play = (src: string[], label?: string, srcLabels?: string[]) => {
    clipLabels.current = new Map(src.map((s, i) => [s, srcLabels?.[i] ?? label ?? '']))
    queue.current = [...src]
    const first = queue.current.shift()
    if (!first) return
    lastTrack.current = first
    if (loopRef.current && trackIdOf(first) !== loopRef.current.track) clearLoop() // another track ends the loop
    setAudioLabel(clipLabels.current.get(first) || label || null)
    setPaused(false)
    pausedRef.current = false
    setPlaying(first)
    setTrTrack(first)
    setLoading(first) // bytes start coming in now: the bar says so until the first sound
    const tok = ++loadTok.current
    requestAnimationFrame(() => {
      const el = audio.current
      if (!el) return
      void seekableSrc(audioUrl(first, audioBase)).then(
        (src) => {
          if (tok !== loadTok.current || audio.current !== el) return // a newer tap owns the player
          setLoading(null)
          el.src = src
          applyRate(el)
          if (pausedRef.current) return // he tapped pause while the clip downloaded
          void el.play().catch(() => { trSeek.current = null; clearLoop(); setPlaying(null); setPaused(true); pausedRef.current = true })
        },
        () => {
          if (tok !== loadTok.current) return
          trSeek.current = null; clearLoop(); setLoading(null); setPlaying(null); setPaused(true); pausedRef.current = true
        },
      )
    })
  }

  const onEnded = () => {
    const lp = loopRef.current
    if (lp && audio.current && playing && trackIdOf(playing) === lp.track) {
      // the looping segment reached the end of its clip: go back to its start instead of rolling on
      queue.current = []
      const el = audio.current
      el.currentTime = lp.start
      void el.play().catch(() => clearLoop())
      return
    }
    if (trackLoopRef.current && audio.current && playing) {
      // no sentence loop: the whole clip starts over at the chosen speed and does not roll on to the next one
      queue.current = []
      const el = audio.current
      el.currentTime = 0
      applyRate(el)
      void el.play().catch(() => { setPlaying(null); setPaused(true); pausedRef.current = true })
      return
    }
    const nxt = queue.current.shift()
    if (nxt && audio.current) {
      // remember which clip is loaded now, so an onError retry reloads this clip and not the first one
      lastTrack.current = nxt
      setPlaying(nxt)
      setTrTrack(nxt) // a spot can list several clips: the panel follows the clip that is playing
      const nxtLabel = clipLabels.current.get(nxt)
      if (nxtLabel) setAudioLabel(nxtLabel) // and says which of them is playing
      setLoading(nxt)
      const tok = ++loadTok.current
      const el = audio.current
      void seekableSrc(audioUrl(nxt, audioBase)).then((src) => {
        if (tok !== loadTok.current || audio.current !== el) return
        setLoading(null)
        el.src = src
        applyRate(el)
        if (pausedRef.current) return
        void el.play().catch(() => { clearLoop(); setPlaying(null); setPaused(true); pausedRef.current = true })
      })
    } else {
      setPlaying(null)
      setProgress(0)
    }
  }

  /** jump the audio to a segment: same clip seeks straight away, another clip loads and seeks on metadata */
  const seekTo = (t: number) => {
    const tr = transcript
    if (!tr) return
    const spot = audioSpots.find((a) => a.src.some((s) => trackIdOf(s) === tr.track))
    if (!spot) return
    // a spot can list several clips: start the queue at the clip this segment belongs to,
    // so playback still rolls on into the next clip instead of stopping at its end
    const at = Math.max(0, spot.src.findIndex((s) => trackIdOf(s) === tr.track))
    const src = spot.src[at] ?? spot.src[0]
    const el = audio.current
    if (el && playing === src && el.readyState >= 1) {
      el.currentTime = Math.max(0, Math.min(t, Number.isFinite(el.duration) ? el.duration : t))
      setProgress(el.duration ? el.currentTime / el.duration : 0)
      void el.play().catch(() => {})
      return
    }
    trSeek.current = t
    play(spot.src.slice(at), spot.label, spot.srcLabels?.slice(at))
  }

  /** repeat one sentence: starting another moves the loop, tapping the same one turns it off */
  const toggleLoop = (g: { start: number; end: number }) => {
    const tr = transcript
    if (!tr) return
    if (loopRef.current && loopRef.current.track === tr.track && loopRef.current.start === g.start && loopRef.current.end === g.end) { clearLoop(); return }
    const next = { track: tr.track, start: g.start, end: g.end }
    loopRef.current = next
    setLoop(next)
    seekTo(g.start)
  }

  // timeupdate fires only a few times a second, so while a loop runs the end is checked on a short timer
  useEffect(() => {
    if (!loop) return
    const id = window.setInterval(() => {
      const lp = loopRef.current
      const el = audio.current
      if (!lp || !el || el.paused || el.seeking || el.readyState < 2) return
      if (trSeek.current != null) return // still waiting for the clip to load
      if (!playing || trackIdOf(playing) !== lp.track) return
      if (el.currentTime >= lp.end) {
        el.currentTime = lp.start
        setProgress(el.duration ? lp.start / el.duration : 0)
      }
    }, 40)
    return () => window.clearInterval(id)
  }, [loop, playing])

  /** device German voice, used only when no pre-generated clip exists or it fails to play */
  const speakFallback = (text: string) => {
    if (fellBack.current) return // the play() rejection and the audio error event both land here
    fellBack.current = true
    // the device voice never reads a printed label ("A", "1.", "3 a"): the book keeps it
    // a gap in the sentence ("(2) ________") is not spoken: reading it out is noise,
    // and on some phone voices it never reports an end
    const clean = stripLabelForSpeech(text).replace(/\(\d+\)/g, ' ').replace(/[_\u2026]+/g, ' ').replace(/\s{2,}/g, ' ').trim()
    if (!clean) return
    try {
      const u = new SpeechSynthesisUtterance(clean.replace(/\s*\|\s*/g, ', ').replace(/\s+/g, ' ').trim())
      u.lang = 'de-DE'
      u.rate = 0.9
      u.onend = () => setSpoken((cur) => (cur === text ? null : cur))
      u.onerror = u.onend
      window.speechSynthesis.cancel()
      window.speechSynthesis.speak(u)
    } catch {
      setSpoken(null)
    }
  }

  /** advance the pronunciation chain past the step that just failed */
  const advancePron = (failedUrl?: string) => {
    const el = pron.current
    const c = chain.current
    if (!el || !c) return
    if (c.tok !== speakTok.current) { chain.current = null; return } // superseded by a newer tap
    if (failedUrl && c.urls[c.i] !== failedUrl) return // this failure was already handled
    const next = c.i + 1
    if (next >= c.urls.length) {
      chain.current = null
      if (c.last) c.last()
      else speakFallback(c.text)
      return
    }
    c.i = next
    const url = c.urls[next]
    el.src = url
    el.currentTime = 0
    void el.play().catch(() => advancePron(url))
  }

  /** start the chain on the shared pronunciation element; `last` replaces the device voice */
  const startPron = (urls: string[], text: string, last?: () => void) => {
    const el = pron.current
    if (!el || !urls.length) {
      if (last) last()
      else speakFallback(text)
      return
    }
    chain.current = { urls, i: 0, text, tok: speakTok.current, last }
    el.src = urls[0]
    el.currentTime = 0
    void el.play().catch(() => advancePron(urls[0]))
  }

  /** clips that answered 404: a sentence with a gap has no clip of its own, and asking
   *  for it again on every tap only repeats the failed request */
  const deadClips = useRef<Set<string>>(new Set())
  /** German pronunciation for a word or a whole sentence: the pre-generated mp3, else the
   *  ElevenLabs Worker, else the device voice.
   *  `clipKey` is the text the clip is filed under. A sentence popup speaks the stripped text and
   *  looks the clip up under that same text: the clip filed under the printed text reads the label
   *  aloud ("A Meine Hochzeit ..."), so it is never used. */
  const speak = (text: string, clipKey: string = text) => {
    if (!text) return
    if (!pron.current) return
    setSpoken(text)
    try { window.speechSynthesis.cancel() } catch {}
    speakTok.current++ // cancels any clip still trying its urls
    fellBack.current = false
    const urls: string[] = []
    const clip = pronounceUrl(clipKey)
    if (!deadClips.current.has(clip)) urls.push(clip)
    const tts = ttsUrl(text) // ElevenLabs, between the recording and the device voice
    if (tts) urls.push(tts)
    startPron(urls, text)
  }

  const graded = useMemo(() => {
    const ids: string[] = []
    for (const f of page.fields) ids.push(f.id)
    for (const m of page.matchings) m.left.forEach((_, i) => ids.push(`${m.id}-${i}`))
    return ids
  }, [page])

  /** grade one set of fields and matchings: the same rules for the whole page and for a single exercise */
  const grade = (fields: typeof page.fields, matchings: typeof page.matchings) => {
    const res: Results = {}
    let ok = 0
    let answered = 0
    let open = 0
    // richtig/falsch toggles come in pairs and the key marks the box that has to
    // be ticked, so the pair is graded as one answer, not each box on its own
    const pairs = new Map<string, typeof page.fields>()
    // an item the book leaves open carries ungraded on its boxes: it is counted apart and
    // never graded, and a keyless box that is not marked stays exactly as it was
    let ungraded = 0
    // a worked example printed on the page is answered by the book: it is never graded and
    // never counted, so a student clicking the printed option is not marked wrong for it
    let gradable = 0
    const exampleItems = new Set<string>()
    const ungradedItems = new Set<string>()
    for (const f of fields) {
      if (f.kind !== 'check') continue
      // one printed item can span several boxes (two columns, two options): count by the
      // item number so the footer says how many items, not how many boxes
      const itemKey = ((f.label || f.id).match(/(\d+)(?!.*\d)/) || [f.label || f.id])[0]
      if (f.example) { exampleItems.add(itemKey); continue }
      if (f.ungraded) { ungradedItems.add(itemKey); continue }
      gradable++
      const key = (f.label || f.id).replace(/\s*(richtig|falsch)\s*$/i, '')
      pairs.set(key, [...(pairs.get(key) ?? []), f])
    }
    for (const members of pairs.values()) {
      const keyed = members.find((m) => m.answer === 'x')
      const ticked = members.filter((m) => (answers[m.id] || '') === 'x')
      if (ticked.length === 0) { open++; continue }
      if (keyed && ticked.length === 1 && ticked[0].id === keyed.id) {
        res[keyed.id] = true
        ok++
        answered++
      } else {
        for (const t of ticked) res[t.id] = false
        answered++
      }
    }
    for (const f of fields) {
      if (f.kind === 'check') continue
      if (!f.answer) continue
      const given = answers[f.id] || ''
      if (!given) { open++; continue }
      // a key like "2, 7, 9, 11" is a set: order, spacing and separators do not matter
      const asSet = (v: string) => v.split(/[,;/\s-]+/).filter(Boolean).map((x) => x.toLowerCase()).sort().join(',')
      const good = f.answer.split('|').some((a) => (a.includes(',') ? asSet(a) === asSet(given) : norm(a) === norm(given)))
      res[f.id] = good
      answered++
      if (good) ok++
    }
    for (const m of matchings) {
      m.left.forEach((_, i) => {
        const given = answers[`${m.id}-${i}`] || ''
        if (!given) { open++; return }
        const good = given === m.answers[i]
        res[`${m.id}-${i}`] = good
        answered++
        if (good) ok++
      })
    }
    return { res, ok, answered, open, ungraded, gradable, examples: exampleItems.size, ungradedItems: ungradedItems.size }
  }

  /** 3 -> ٣, so the Arabic half of a message reads naturally */
  const arNum = (n: number) => String(n).replace(/[0-9]/g, (d) => '٠١٢٣٤٥٦٧٨٩'[Number(d)])

  const shakeTimer = useRef<number | undefined>(undefined)
  const doShake = () => {
    if (typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
    window.clearTimeout(shakeTimer.current)
    setShake(false)
    // A shake replaces the entrance fade on the same element, so the fade's animationend
    // never fires and `entered` would stay false: once the shake ended the fade class came
    // back and the page blanked and faded in again under the press. Mark the page entered
    // first, so a press can never restart the entrance fade.
    setEntered(true)
    // restart the animation when a previous shake is still running
    window.requestAnimationFrame(() => {
      setShake(true)
      shakeTimer.current = window.setTimeout(() => setShake(false), 420)
    })
  }
  useEffect(() => () => window.clearTimeout(shakeTimer.current), [])

  const checkGroup = (key: string, fields: typeof page.fields, matchings: typeof page.matchings) => {
    const { res, ok, answered, open, ungraded, gradable, examples, ungradedItems } = grade(fields, matchings)
    setResults((prev) => ({ ...prev, ...res }))
    setScores((prev) => ({ ...prev, [key]: { ok, answered, open, ungraded, gradable } }))
    if (answered === 0) {
      // nothing gradable answered yet: ask for a selection first, even where the exercise
      // also holds an item the book leaves open
      if (gradable > 0) { setMsg({ k: 'noneYet', ok: false }); doShake(); return }
      // the item is open in the book itself: say so, no right/wrong and no shake
      if (ungradedItems > 0) { setMsg({ k: 'ungraded', ok: false, n: ungradedItems, u: ungradedItems, ex: examples }); return }
      // free-writing blanks have no answer key, so nothing is graded: say how many were filled, no right/wrong
      const typed = fields.filter((f) => f.kind !== 'check' && !f.answer && (answers[f.id] || '').trim()).length
      if (typed > 0) { setMsg({ k: 'entered', ok: false, n: typed }); return }
      setMsg({ k: 'noneYet', ok: false })
      doShake()
      return
    }
    const good = ok === answered
    setMsg({ k: 'score', ok: good, right: ok, n: answered, u: ungradedItems, ex: examples })
    if (good) { playCorrect(); celebrate() }
    else { playWrong(); doShake() }
  }

  const reset = () => {
    // current page only: answers (and their saved copy), marks, scores and the result line
    setAnswers({})
    setResults({})
    setScores({})
    setMsg(null)
    setActiveWord(null)
    setAskClear(false)
    playTap()
  }

  // the small German-Arabic glossary built from the books, loaded on first word tap
  const glossReq = useRef<Promise<Record<string, string>> | null>(null)
  const ensureGloss = () => {
    if (gloss) return Promise.resolve(gloss)
    try {
      const cached = localStorage.getItem('nw-gloss-v37')
      if (cached) { const g = JSON.parse(cached); setGloss(g); return Promise.resolve(g) }
    } catch {}
    if (!glossReq.current) {
      glossReq.current = fetch('/glossary.json').then((r) => r.json()).then((g) => {
        setGloss(g)
        try { localStorage.setItem('nw-gloss-v37', JSON.stringify(g)) } catch {}
        return g as Record<string, string>
      }).catch(() => ({}))
    }
    return glossReq.current
  }

  const bareKey = (tok: string) => tok.toLowerCase().replace(/[^a-zäöüß0-9-]/g, '')
  /** exact glossary entry for a tapped token, tolerating a leading article */
  const glossExact = (g: Record<string, string> | null, tok: string) => {
    if (!g) return null
    // exact-case first: a capitalized noun can carry its own entry
    // ("Waren" = goods) distinct from the lowercase word ("waren" = were)
    const exact = tok.replace(/[^a-zäöüßA-ZÄÖÜ0-9-]/g, '')
    const bare = bareKey(tok)
    const noArt = bare.replace(/^(der|die|das)/, '')
    for (const k of [exact, bare, noArt]) if (k && g[k]) return g[k]
    return null
  }
  /** last resort: the token minus a plural/verb ending */
  const glossStem = (g: Record<string, string> | null, tok: string) => {
    if (!g) return null
    const bare = bareKey(tok)
    const noArt = bare.replace(/^(der|die|das)/, '')
    for (const k of [bare, noArt].map((k) => k.replace(/(en|er|es|e|s|n)$/, ''))) if (k && g[k]) return g[k]
    return null
  }

  /** pronounce a tapped word: the book's own word audio first, then the ElevenLabs Worker, then the device voice */
  const speakWord = (text: string, boxText: string) => {
    if (!sound || !ap) return
    // the clip filed under the printed box text reads the label aloud ("A Meine Hochzeit ..."),
    // so the box clip is looked up under the clean text only
    const clipText = stripLabel(boxText)
    const urls = [pronounceUrl(text)]
    if (clipText !== text) urls.push(pronounceUrl(clipText))
    const tts = ttsUrl(text)
    if (tts) urls.push(tts)
    const say = () => {
      try {
        const u = new SpeechSynthesisUtterance(text.replace(/[^A-Za-zÄÖÜäöüßß -]/g, ''))
        u.lang = 'de-DE'; u.rate = 0.9
        window.speechSynthesis.cancel()
        window.speechSynthesis.speak(u)
      } catch {}
    }
    // play on the shared pronunciation element, so any later speak() or word tap cancels this clip
    speakTok.current++
    try { window.speechSynthesis.cancel() } catch {}
    startPron(urls, text, say)
  }

  /** one printed line of this page, in book px: the smallest height the page's own word boxes
   *  repeatedly have. A fixed pitch is wrong wherever a scan is not 28 to the line, and it is
   *  wrong by a whole line in the upper half of a tall box: on a2-kb/80 the 68 box is two
   *  lines and not three, the 95 box is three and not four. */
  const linePitch = (() => {
    const counts = new Map<number, number>()
    for (const w of page.words ?? []) {
      const h = Math.round(w.h ?? 0)
      if (h < 10 || h > 60) continue
      counts.set(h, (counts.get(h) ?? 0) + 1)
    }
    // the smallest height that several boxes share: a page where most boxes wrap to two lines
    // would otherwise report the two-line height and every box would count as one line. A band
    // of heights below half the most common one is a smaller font on the page (a caption, an
    // exercise number), never a line of the text, so it cannot be the pitch.
    let mode = 0
    let most = 0
    for (const [h, n] of counts) if (n > most) { mode = h; most = n }
    const floor = mode / 2
    for (const h of [...counts.keys()].sort((a, b) => a - b)) if (h >= floor && (counts.get(h) ?? 0) >= 3) return h
    return 28
  })()

  /** which sentence of a multi-sentence box a tap belongs to.
   *  Both axes: a chunk wraps over several printed lines, and a left-edge tap on the
   *  last line was returning the first sentence (reviewer, a2-kb/80). The tap's place
   *  in the box is measured down the box and across the line, then read against each
   *  sentence's share of the text. */
  const partAt = (w: { text: string; h?: number; parts?: { text: string; ar: string }[] }, xFrac: number, yFrac: number) => {
    const parts = w.parts
    if (!parts || parts.length < 2) return null
    const lines = Math.max(1, Math.round((w.h ?? linePitch) / linePitch))
    const line = Math.min(lines - 1, Math.floor(Math.min(0.999, Math.max(0, yFrac)) * lines))
    const at = (line + Math.min(0.999, Math.max(0, xFrac))) / lines
    const lens = parts.map((p) => p.text.length)
    const total = lens.reduce((a, b) => a + b, 0) || 1
    let acc = 0
    for (let i = 0; i < parts.length; i++) {
      acc += lens[i] / total
      if (at < acc - 1e-9) return parts[i]
    }
    return parts[parts.length - 1]
  }

  /** which word of a line box a tap landed on, proportional to character count */
  const tokenAt = (text: string, frac: number) => {
    const tokens = text.split(/\s+/).filter(Boolean)
    if (tokens.length < 2) return null
    const weights = tokens.map((t) => t.length + 1)
    const total = weights.reduce((a, b) => a + b, 0)
    let acc = 0
    for (let i = 0; i < tokens.length; i++) {
      acc += weights[i]
      if (frac <= acc / total) return { tok: tokens[i], idx: i, tokens }
    }
    const last = tokens.length - 1
    return { tok: tokens[last], idx: last, tokens }
  }

  useEffect(() => {
    const st = soundState()
    setSoundOn(st.master)
    setFb(st.feedback)
    setAp(st.autoplay)
  }, [])

  // a new page gets its entrance fade again, unless it arrived on a turn: clearing the
  // turn class would hand the sheet to the fade and the page would blink white
  useEffect(() => { if (flip === 'none') setEntered(false) }, [page.book, page.printed])

  // Clear the turn class once the animation has played. The page underneath leaves
  // separately, and only once the new scan has replaced it.
  useEffect(() => {
    if (flip === 'none') return
    const t = window.setTimeout(() => setFlip('none'), 700)
    return () => window.clearTimeout(t)
  }, [flip])

  // A turn on a phone outlasts the 580ms animation: the scan is still decoding, and the
  // blurred stand-in under it read as the page flashing. So the old page stays on top
  // until the sharp one has painted, then dissolves. The 5s cap is the floor for a scan
  // that never loads: better the old page than a blank one.
  const [underGone, setUnderGone] = useState(false)
  const [underReady, setUnderReady] = useState(false)
  const underImg = useRef<HTMLImageElement | null>(null)
  useEffect(() => { setUnderGone(false); setUnderReady(false) }, [page.book, page.printed])
  useEffect(() => {
    const el = underImg.current
    if (el && el.complete && el.naturalWidth > 0) setUnderReady(true)
  }, [under])
  useEffect(() => {
    if (!under || underGone) return
    const t = window.setTimeout(() => setUnderGone(true), imgReady && underReady ? 120 : 5000)
    return () => window.clearTimeout(t)
  }, [under, underGone, imgReady, underReady])
  useEffect(() => {
    if (!under || !underGone) return
    const t = window.setTimeout(() => setUnder(null), 400)
    return () => window.clearTimeout(t)
  }, [under, underGone])

  const go = (target?: number) => {
    if (!target) return
    const dir = target > page.printed ? 'next' : 'prev'
    // The page that is on screen right now, by the exact URL the browser has already
    // painted. A fresh .jpg would have to be downloaded first, and while it arrived the
    // sheet showed its white background through the layer meant to cover the turn.
    const shown = pageImg.current?.currentSrc || `${page.image}?v=${scanVer(page.book, page.printed)}`
    setUnder({ image: shown, printed: page.printed })
    try { sessionStorage.setItem('nw-under', `${shown}|${page.printed}`) } catch {}
    try { sessionStorage.setItem('nw-flip', dir) } catch {}
    router.push(`/read/${page.book}/${target}/`)
  }

  // Warm the next and previous page images once the current one is on screen,
  // so flipping a page does not wait for the download.
  useEffect(() => {
    const nbrs = [next, next ? next + 1 : null, prev].filter((n) => n && n !== page.printed)
    if (nbrs.length === 0) return
    const idle = (cb: () => void) =>
      'requestIdleCallback' in window ? (window as any).requestIdleCallback(cb, { timeout: 2500 }) : setTimeout(cb, 1200)
    idle(() => {
      for (const n of nbrs) {
        const small = new Image()
        small.src = `/pages/${page.book}/${String(n).padStart(3, '0')}-900.webp${scanQ(page.book, n)}`
        small.decode?.().then(() => {
          const full = new Image()
          full.src = `/pages/${page.book}/${String(n).padStart(3, '0')}.webp${scanQ(page.book, n)}`
        }).catch(() => {})
      }
    })
  }, [page.printed, page.book, next, prev])

  // book audio lives under /audio/<level>/kb/ for every Kursbuch (a1-kb -> a1)
  // the cover screen at / opens the last-read book
  useEffect(() => { try { localStorage.setItem('nw-book', page.book) } catch {} }, [page.book])

  // the book's own level from the library entry (a1-kb and glossar-a1 both read A1); the id is the fallback
  const level = (library.find((b) => b.id === page.book)?.level ?? page.book.split('-')[0] ?? 'a1').toUpperCase()
  const kindLabel = (k?: string) => (k === 'Arbeitsbuch' ? t('kindArbeitsbuch') : k === 'Übungsbuch' ? t('kindUebungsbuch') : k === 'Glossar' ? t('kindGlossar') : t('kindKursbuch'))
  // Plattform pages carry a half chapter (6.5 = Plattform 2, 9.5 = Plattform 3)
  const chapterLabel = (n: number | string) => {
    if (typeof n === 'string' && /^P\d$/.test(n)) return `PT${n.slice(1)}`
    const pf = (x: number) => `${t('platform')} ${x}`
    const plat: Record<string, string> = { 'a2-kb:6.5': pf(2), 'a2-kb:9.5': pf(3), 'a2-kb:12.5': pf(4), 'a2-kb:13': t('chAppendix'), 'a1-kb:0': t('chCoverContents'), 'a1-kb:13': t('chAppendix'), 'a2-kb:3.5': pf(1), 'a2-ab:0': t('chTitleContents') }
    return plat[`${page.book}:${n}`] ?? `K${n}`
  }
  const audioBase = `/audio/${level.toLowerCase()}/kb`
  // spots whose track file is not deployed yet stay in the data but render no button
  const audioSpots = page.audio.filter((a) => !a.disabled)

  // transcript for the track that was last played; before anything is played, the page's first track
  // only (never a later track's script). Once a track has played the panel never falls back to another track, so a held track
  // (no transcript yet) shows none instead of a different track's script. A track that is not on
  // this page is ignored too, so the panel can never show another page's script.
  const pageTracks = audioSpots.flatMap((a) => a.src)
  const trSrc = trTrack && pageTracks.includes(trTrack) ? trTrack : trTrack ? null : (pageTracks[0] ?? null)
  const transcript = trSrc ? transcriptFor(page.book, trSrc) : null
  // a track with no transcript still opens the panel with one line saying why, so a student
  // never reads a blank box as a broken app
  const trNote = transcript || !trSrc ? null : noteFor(page.book, trSrc)
  // the record's own length, so the bar can say how long the clip is before the audio loads
  const trEnd = transcript && transcript.segments.length ? transcript.segments[transcript.segments.length - 1].end : 0
  // every clip on the page, named the way the book names it: a page can carry two
  // exercises (a2-kb/84) or one exercise with two stories (a2-kb/87), and the panel
  // must reach each of them without the reader first hunting for its player
  // the card the reader is on names the clips: 11b and 11c queue the same two stories,
  // so the pills must follow the player that was tapped, never always the first one
  const activeSpot = audioSpots.find((a) => a.id === activeSpotId) ?? audioSpots.find((a) => (playing && a.src.includes(playing)) || (trSrc && a.src.includes(trSrc))) ?? audioSpots[0]
  const trackChoices: { src: string; label: string; spotId: string }[] = []
  // the pills name the card in hand, nothing else: a page whose two cards queue the same two
  // recordings (a2-kb/87) would otherwise offer four names for two stories. The other card's
  // stories are one tap away, because tapping that card is what names its audio.
  if (activeSpot) {
    activeSpot.src.forEach((s, i) => {
      if (!trackIdOf(s) || trackChoices.some((c) => c.src === s)) return
      trackChoices.push({ src: s, label: activeSpot.srcLabels?.[i] ?? activeSpot.label ?? trackIdOf(s) ?? s, spotId: activeSpot.id })
    })
  }
  // the segment being heard: segments carry start/end in seconds
  const trNow = duration > 0 ? progress * duration : 0
  // a line whose times were interpolated is never the line being heard: no highlight for it
  const trActive = transcript
    ? transcript.segments.findIndex((g) => g.timing !== 'interpolated' && g.start <= trNow && trNow < g.end)
    : -1
  const looping = (g: { start: number; end: number }) =>
    !!loop && !!transcript && loop.track === transcript.track && loop.start === g.start && loop.end === g.end
  // follow the audio inside the panel without moving the page
  useEffect(() => {
    if (trOpen && trActive >= 0) trActiveRef.current?.scrollIntoView({ block: 'nearest', inline: 'nearest' })
  }, [trActive, trOpen])

  /** one check button per exercise, positioned at that exercise's first field */
  const exerciseGroups = useMemo(() => {
    const map = new Map<string, { key: string; fields: typeof page.fields; matchings: typeof page.matchings; x: number; y: number }>()
    const touch = (key: string, box: { x: number; y: number }) => {
      const g = map.get(key)
      if (!g) map.set(key, { key, fields: [], matchings: [], x: box.x, y: box.y })
      else { g.x = Math.min(g.x, box.x); g.y = Math.min(g.y, box.y) }
      return map.get(key)!
    }
    for (const f of page.fields) touch(f.group || f.id, f).fields.push(f)
    for (const m of page.matchings) touch(m.group || m.id, m.left[0] ?? { x: 0, y: 0 }).matchings.push(m)
    return [...map.values()]
  }, [page])

  const W = page.width
  const H = page.height
  // phone-sized webp variant (900px wide) next to the full-size scan
  const webBase = page.image.replace(/\.jpg$/, '')
  const ver = scanQ(page.book, page.printed)
  // Printed word and sentence boxes are only a few rendered px tall on a phone. Each one
  // grows an invisible tap area to the midpoint of the gap to its nearest neighbour on
  // every side, so neighbours meet exactly and never overlap. A side with no neighbour
  // grows by a small fixed amount. The pad geometry and the resolution of a tap point to
  // its box live in lib/tapWinner, so the pre-deploy check
  // (scripts/validate-scan-overlaps.mjs) resolves every box's centre with this same code.
  const tapPad = useMemo(() => tapPadFor(page.words ?? []), [page.words])

  // Tap resolution, independent of DOM order. A point can sit inside more than one
  // grown tap area. If a box's own printed rect contains the point, that box is what
  // the finger is on, and among those the shorter line wins; only when no rect
  // contains it do the grown areas decide, smallest first. Ties keep the later box in
  // document order, which is what paint order used to give.
  const tapTargets = useMemo(() => tapTargetsFor(page.words ?? [], tapPad), [page.words, tapPad])

  const boxStyle = (b: { x: number; y: number; w: number; h: number }) => ({
    left: pct(b.x, W), top: pct(b.y, H), width: pct(b.w, W), height: pct(b.h, H),
  })
  // A printed play mark is small, and on a phone its scan-space rect can work out to
  // 9-13px: smaller than the 14px play triangle inside it, so the triangle spilled out
  // of the circle and the button read as broken rather than small. Below 16px the
  // button grows to 16px and takes the tap area to 30px. It grows upward and sideways
  // from a fixed bottom edge, because the track number the book prints under the mark
  // ("1.54", "1.26") sits just below it: growing about the centre covered that number,
  // and printed text is not ours to cover. The printed speaker glyph is always inside
  // the grown circle, since the new box contains the old one. Above 16px nothing
  // changes, so desktop is untouched.
  const spotStyle = (a: { x: number; y: number; w: number; h: number }) => {
    const sc = sheetW / W
    if (!sc) return boxStyle(a)
    const w = a.w * sc
    const h = a.h * sc
    const MIN = 16
    if (w >= MIN && h >= MIN) return boxStyle(a)
    const w2 = Math.max(w, MIN)
    const h2 = Math.max(h, MIN)
    const cx = (a.x + a.w / 2) * sc
    const bottom = (a.y + a.h) * sc
    return { left: `${cx - w2 / 2}px`, top: `${bottom - h2}px`, width: `${w2}px`, height: `${h2}px` }
  }
  // Text inputs get a 22px floor for tap-ability, but on dense stacked rows
  // (a1-kb/130 f-an*, p118 f2..f7b, p140 7c, a2-kb/13/16/108/117/128/133/134)
  // the pitch between blanks is only ~10-14 rendered px, so any floor taller
  // than the pitch makes one input cover its neighbour. Stacked blanks instead
  // get a 12-16px box centred on the printed blank, spread apart just enough
  // that no two boxes overlap, with a font size that fits the box. Isolated
  // blanks keep the 22px floor; selects follow the same rule (only shrinking
  // when a same-column neighbour is actually close).
  const fieldBoxes = useMemo(() => {
    const map = new Map<string, { dy: number; h: number; font: number }>()
    const sc = sheetW / W
    if (!sc) return map
    type F = (typeof page.fields)[number]
    const fs = page.fields.filter((f) => f.kind !== 'check')
    const cy = (f: F) => (f.y + f.h / 2) * sc
    const xHit = (a: F, b: F) => a.x < b.x + b.w && b.x < a.x + a.w
    const info = new Map<string, { f: F; c: number; h: number }>(fs.map((f) => {
      let pitch = Infinity
      for (const o of fs) {
        if (o === f || !xHit(f, o)) continue
        const d = Math.abs(cy(o) - cy(f))
        if (d < 22) pitch = Math.min(pitch, d)
      }
      const sh = f.h * sc
      const h = sh >= 22 ? sh : pitch === Infinity ? 22 : Math.min(16, Math.max(12, pitch - 1))
      return [f.id, { f, c: cy(f), h }]
    }))
    // spread any still-overlapping stacked boxes apart, nudging each pair
    // symmetrically so the stack stays centred on the printed blanks
    for (let pass = 0; pass < 8; pass++) {
      let moved = false
      const arr = [...info.values()].sort((a, b) => a.c - b.c)
      for (let i = 0; i < arr.length; i++) {
        for (let j = i + 1; j < arr.length; j++) {
          const a = arr[i], b = arr[j]
          if (!xHit(a.f, b.f)) continue
          const overlap = a.c + a.h / 2 - (b.c - b.h / 2)
          if (overlap > 0) { a.c -= overlap / 2; b.c += overlap / 2; moved = true }
        }
      }
      if (!moved) break
    }
    for (const { f, c, h } of info.values()) {
      map.set(f.id, {
        dy: c - cy(f) + (f.h * sc - h) / 2,
        h,
        font: h < 16 ? Math.max(9, Math.floor(h) - 2) : 0,
      })
    }
    return map
  }, [page.fields, sheetW, W])
  const fieldStyle = (f: { id: string; x: number; y: number; w: number; h: number }) => {
    const fb = fieldBoxes.get(f.id)
    if (!fb) return { ...boxStyle(f), minHeight: 22 }
    return {
      left: pct(f.x, W),
      width: pct(f.w, W),
      top: `calc(${pct(f.y, H)} + ${fb.dy.toFixed(1)}px)`,
      height: `${fb.h}px`,
      ...(fb.font ? { fontSize: `${fb.font}px`, lineHeight: 1, paddingTop: 0, paddingBottom: 0 } : {}),
    }
  }

  const word = page.words.find((w) => w.id === activeWord)
  const boxWordCount = word ? word.text.trim().split(/\s+/).length : 0
  const sentence = word
    ? (page.sentences ?? []).find((s) => (s.words ?? []).includes(word.id)) ??
      (page.sentences ?? []).find((s) => s.text.includes(word.text)) ??
      // a line box whose ar is a sentence translation is itself the sentence view:
      // the tap falls back here, never into the word popup (reviewer rule).
      // That is any box longer than two words with a real ar, whatever its length,
      // and any box whose ar runs past ~25 chars (K4 reviewer: short sentence
      // translations like "متآسف" must not surface as word glosses either)
      (word.ar && !/^[ـ\-—–\s]+$/.test(word.ar.trim()) && word.ar.trim().toLowerCase() !== word.text.trim().toLowerCase() && (word.ar.trim().length > 25 || boxWordCount > 2)
        ? { id: `box-${word.id}`, text: word.text, ar: word.ar, words: [word.id] }
        : undefined)
    : undefined
  const shownSentence = sentenceHit ?? sentence
  const showSentence = Boolean(shownSentence)
  /** a box whose text is a whole sentence (Redemittel block) is a sentence, not a word */
  const boxIsSentence = Boolean(shownSentence && word && norm(shownSentence.text) === norm(word.text))
  const effectiveTab: 'word' | 'sentence' =
    forceSent && shownSentence ? 'sentence' : tab === 'sentence' && !shownSentence ? 'word' : tab === 'word' && !wordHit && shownSentence ? 'sentence' : tab
  // the popup shows and speaks the sentence itself: a printed label or item number
  // ("A", "1.", "8a") stays in the book, never in the popup text or the TTS input
  const sentenceView = effectiveTab === 'sentence' && shownSentence ? stripSentenceLabels(shownSentence.text, shownSentence.ar) : null
  const popupText = sentenceView
    ? sentenceView.text
    : (wordHit?.text ?? word?.text ?? '')
  // the word tab shows word-level glosses only; a sentence-length box ar is
  // never a word gloss (it belongs to the sentence tab)
  // in the Glossar books the printed line is the authority: the box's own Arabic wins
  // over the tap glossary. Every other book keeps glossary-first precedence.
  const glossarBook = page.book === 'glossar-a1' || page.book === 'glossar-a2'
  /** a box's own printed Arabic, unless the box carries only separators or just repeats its German */
  const printedAr = (w: { text: string; ar: string }) =>
    w.ar.trim() && !/^[ـ\-—–\s]+$/.test(w.ar.trim()) && w.ar.trim().toLowerCase() !== w.text.trim().toLowerCase() ? w.ar.trim() : ''
  const boxGloss = glossarBook ? (word ? printedAr(word) : '') : word && word.ar.trim().length <= 25 && boxWordCount <= 2 ? word.ar.trim() : ''
  const popupAr = sentenceView
    ? sentenceView.ar
    : glossarBook
      ? (boxGloss || wordHit?.ar || '')
      : (wordHit?.ar ?? boxGloss ?? '')
  // the explanation under a tapped word or sentence: the curated Arabic gloss, or a
  // machine translation of the German into English / of the Arabic gloss into German
  // The explanation is keyed to the popup it belongs to, so a translation can never
  // flash on top of a different word, and a translation already on the device shows on
  // the first frame: nothing appears, disappears and comes back.
  // a name card is answered by its own line, never by a translation of the name
  const meaningSource = wordHit?.name ? '' : meaningLang === 'en' ? popupText : popupAr
  const meaningFrom = meaningLang === 'en' ? 'de' : 'ar'
  const meaningKey = `${meaningLang}|${meaningSource}`
  const [meaning, setMeaning] = useState<{ key: string; text: string; fallback?: boolean }>({ key: '', text: '' })
  useEffect(() => {
    if (meaningLang === 'ar' || !meaningSource) return
    let live = true
    machineTranslate(meaningSource, meaningFrom, meaningLang)
      .then((text) => { if (live) setMeaning({ key: meaningKey, text }) })
      // both services failed: show the curated Arabic gloss (or a dash), never a spinner
      .catch(() => { if (live) setMeaning({ key: meaningKey, text: popupAr || '—', fallback: true }) })
    return () => { live = false }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [meaningKey])
  // what is shown is the Arabic gloss, not a machine translation: no source text to
  // translate, or both translation services failed
  const meaningIsFallback = meaningLang !== 'ar' && (!meaningSource || (meaning.key === meaningKey && !!meaning.fallback))
  const shownMeaning =
    meaningLang === 'ar'
      ? popupAr || '—'
      : !meaningSource
        ? popupAr || '—'
        : meaning.key === meaningKey && meaning.text
          ? meaning.text
          : cachedTranslation(meaningSource, meaningFrom, meaningLang) ?? ''

  // the sentence clip is looked up under the stripped text only: the clip filed under the
  // printed text reads the label aloud, so it is never played
  const clipText = sentenceView ? sentenceView.text : popupText
  // what the speaker actually says: a printed label is never spoken, and a box that is
  // only a label says nothing at all (the clip filed under it would read the label aloud)
  const speechText = sentenceView ? stripLabelForSpeech(sentenceView.text) : popupText

  // auto-play: a sentence popup that opens (or changes to another sentence) plays its clip,
  // same path as the speaker button, so the clip-or-device-voice fallback is shared.
  // Word taps are played by speakWord in the tap handler. The popup itself is never gated.
  useEffect(() => {
    if (!ap || !sound || !activeWord || effectiveTab !== 'sentence' || !speechText) return
    speak(speechText, speechText)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeWord, effectiveTab, speechText])

  /** keep the popup inside the page: shift it left when the word sits near an edge */
  const popupStyle = (w: { x: number; y: number; w: number; h: number }): React.CSSProperties => {
    const sheetPx = sheetRef.current?.clientWidth || sheetW || 300
    // when the page is zoomed the sheet is wider than the screen: keep the card inside the
    // part of the sheet that is on screen (the wrapper's horizontal scroll window)
    const viewW = wrap.current?.clientWidth || sheetPx
    const visL = Math.min(wrap.current?.scrollLeft ?? 0, Math.max(0, sheetPx - viewW))
    const cardW = Math.min(300, viewW - 8, sheetPx - 8)
    const centre = ((w.x + w.w / 2) / W) * sheetPx
    const left = Math.max(visL + 4, Math.min(centre - cardW / 2, visL + viewW - cardW - 4))
    const sc = sheetPx / W
    const style: React.CSSProperties = { left: `${left}px`, top: `${Math.max(w.y - 6, 30) * sc}px`, width: `${cardW}px` }
    // until the popup's height is measured, keep it hidden (measured in a layout effect below)
    if (!popupH || !sheetRef.current || !wrap.current) { style.visibility = 'hidden'; return style }
    const sheetRect = sheetRef.current.getBoundingClientRect()
    const wrapRect = wrap.current.getBoundingClientRect()
    const barH = barRef.current?.offsetHeight ?? 0
    const wordVpTop = sheetRect.top + w.y * sc
    const wordVpBot = sheetRect.top + (w.y + w.h) * sc
    // lowest visible point: the scroll container's bottom, never under the fixed bottom bar,
    // and never past the sheet's own bottom edge (the sheet clips overflow)
    const visibleBot = Math.min(wrapRect.bottom, window.innerHeight - barH, sheetRect.bottom)
    const visibleTop = Math.max(wrapRect.top, sheetRect.top)
    const spaceBelow = visibleBot - wordVpBot - 8
    const spaceAbove = wordVpTop - visibleTop - 8
    if (popupH <= spaceBelow) return style // default: opens over the word, downward
    if (popupH <= spaceAbove) {
      // flip: popup bottom sits just above the tapped word
      style.top = `${Math.max(w.y * sc - popupH - 6, 4)}px`
      return style
    }
    // neither side fits: take the whole visible band, from the top of the scroll window to the
    // bottom bar, and only then scroll inside. Clamping to one side gave a 215px card on a long
    // paragraph, so the meaning sat under the fold (K7 reviewer, a2-kb/85).
    style.top = `${Math.max(visibleTop - sheetRect.top + 4, 4)}px`
    style.maxHeight = `${Math.max(visibleBot - visibleTop - 8, 96)}px`
    style.overflowY = 'auto'
    return style
  }

  // measure the popup once it renders so popupStyle can flip/clamp it
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useLayoutEffect(() => { setPopupH(0) }, [activeWord])
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useLayoutEffect(() => {
    if (!word || !popupRef.current) return
    const h = popupRef.current.offsetHeight
    if (h && h !== popupH) setPopupH(h)
  })
  // re-evaluate the fit while the sheet scrolls or the window resizes
  useEffect(() => {
    if (!activeWord) return
    const el = wrap.current
    const on = () => setPopupTick((t) => t + 1)
    el?.addEventListener('scroll', on, { passive: true })
    window.addEventListener('resize', on)
    return () => { el?.removeEventListener('scroll', on); window.removeEventListener('resize', on) }
  }, [activeWord])

  const pageSrc = (n: number) => `/pages/${page.book}/${String(n).padStart(3, '0')}.jpg?v=${scanVer(page.book, n)}`
  const gridPages = useMemo(() => {
    if (layout === 1) return []
    const start = pages.indexOf(page.printed)
    return pages.slice(Math.max(0, start), Math.max(0, start) + layout)
  }, [layout, pages, page.printed])

  return (
    <div className="overflow-x-hidden pb-44">
      <div className="sticky top-0 z-30 border-b border-neutral-200 bg-white/95 backdrop-blur">
        <div className="mx-auto flex max-w-[1180px] items-center gap-2 px-3 py-2">
          <div className="flex shrink-0 items-center gap-2">
          <button onClick={() => setNavOpen(true)} aria-label={ta('library')} className="grid h-8 w-8 shrink-0 place-items-center rounded-md border border-neutral-300 text-neutral-600">
            <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="1.8"><path d="M4 6h16M4 12h16M4 18h16" strokeLinecap="round" /></svg>
          </button>
          <button onClick={() => router.push(`/book/${page.book}/`)} className="flex shrink-0 items-baseline gap-1 text-[15px] font-extrabold tracking-tight text-neutral-900">
            Netzwerk<span aria-hidden className="inline-block h-[6px] w-[6px] shrink-0 rounded-full bg-nw" />
          </button>
          </div>
          <div className="relative min-w-0 flex-1">
            <button
              onClick={() => setChapterMenu((v) => !v)}
              aria-label={ta('chapterPick')}
              aria-expanded={chapterMenu}
              className="flex w-full items-center justify-between gap-1.5 rounded-md border border-neutral-300 bg-[#f7f3e8] px-2.5 py-1.5 text-[12px] font-medium text-neutral-700"
            >
              <span className="truncate">{kindLabel(library.find((b) => b.id === page.book)?.kind)} · {chapterLabel(page.part ?? page.chapter)}</span>
              <span className={`shrink-0 text-[9px] text-neutral-400 transition-transform ${chapterMenu ? 'rotate-180' : ''}`}>▾</span>
            </button>
            {chapterMenu && (
              <div className="absolute left-0 top-full z-40 mt-1 max-h-[60vh] w-44 overflow-y-auto rounded-xl border border-neutral-200 bg-white p-1 shadow-xl">
                {chapters.map((c) => (
                  <button
                    key={c.n}
                    onClick={() => { setChapterMenu(false); go(c.first) }}
                    className={`flex w-full items-center justify-between rounded-lg px-2 py-1.5 text-left text-[12px] ${String(c.n) === String(page.part ?? page.chapter) ? 'bg-nw/10 font-semibold text-nw' : 'text-neutral-700'}`}
                  >
                    <span>{chapterLabel(c.n)}</span>
                    <span className="text-[11px] text-neutral-400">{c.first}</span>
                  </button>
                ))}
              </div>
            )}
          </div>
          <div className="flex shrink-0 items-center">
            <a href={`${page.image}${ver}`} target="_blank" rel="noreferrer" aria-label={ta('original')} className={`whitespace-nowrap rounded-md border border-neutral-300 px-2 py-1.5 text-[12px] text-neutral-600 ${lc}`}>
              {t('original')} ↗
            </a>
          </div>
        </div>
        <div className="mx-auto hidden max-w-[1180px] items-center gap-1 px-2 pb-1 sm:flex">
          <span className={`text-[11px] text-neutral-400 ${lc}`}>{t('view')}</span>
          {([1, 2, 4] as const).map((n) => (
            <button
              key={n}
              onClick={() => { setLayout(n); setZoom(1) }}
              aria-label={n === 1 ? ta('layout1') : n === 2 ? ta('layout2') : ta('layout4')}
              className={`rounded px-2 py-0.5 ${layout === n ? 'bg-nw text-white' : 'text-neutral-600 hover:bg-neutral-100'}`}
            >
              <svg viewBox="0 0 20 16" className="h-3.5 w-4" fill="none" stroke="currentColor" strokeWidth="1.6">
                {n === 1 && <rect x="4" y="1" width="12" height="14" rx="1" />}
                {n === 2 && (<><rect x="1" y="2" width="8" height="12" rx="1" /><rect x="11" y="2" width="8" height="12" rx="1" /></>)}
                {n === 4 && (<><rect x="1" y="1" width="8" height="6" rx="1" /><rect x="11" y="1" width="8" height="6" rx="1" /><rect x="1" y="9" width="8" height="6" rx="1" /><rect x="11" y="9" width="8" height="6" rx="1" /></>)}
              </svg>
            </button>
          ))}
        </div>
      </div>

      {layout > 1 ? (
        <div className={`grid gap-2 ${layout === 2 ? 'grid-cols-1 sm:grid-cols-2' : 'grid-cols-2'}`}>
          {gridPages.map((n) => (
            <button
              key={n}
              onClick={() => { setLayout(1); if (n !== page.printed) go(n) }}
              className="relative overflow-hidden rounded-lg border border-neutral-200 bg-white"
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={pageSrc(n)} alt={t('pageN', { n })} className="w-full" loading="lazy" decoding="async" />
              <span className="absolute bottom-1 left-1 rounded bg-white/90 px-1.5 text-xs text-neutral-600">{n}</span>
            </button>
          ))}
        </div>
      ) : (
      <div className="overflow-x-auto bg-[#f0eeec] paper" style={{ touchAction: 'pan-x pan-y' }} ref={wrap}>
        <div
          ref={sheetRef}
          className={`relative mx-auto select-none overflow-hidden bg-white ${shake ? 'shake' : flip === 'next' ? 'turn-next' : flip === 'prev' ? 'turn-prev' : entered ? '' : 'fade-in'}`}
          onAnimationEnd={(e) => { if (e.animationName === 'fade') setEntered(true) }}
          style={{ width: `${zoom * 100}%`, aspectRatio: `${W} / ${H}` }}
          onClick={() => setActiveWord(null)}
          onPointerDownCapture={(e) => {
            // A blank owns only taps inside its own printed rect. Its rendered box is
            // floored in px for touch, so it can be taller than the printed blank and
            // sit over the line above or below (a2-kb/103: f6 over t61's centre). A tap
            // outside the printed blank belongs to the printed page, so hand it to the
            // word box under the point instead of letting the input take focus.
            const t = e.target as HTMLElement | null
            if (!t || !t.closest('input,select,textarea')) return
            const host = sheetRef.current
            if (!host) return
            const containerRect = host.getBoundingClientRect()
            const scan = pageImg.current
            const scanRect = scan?.complete && scan.naturalWidth > 0 ? scan.getBoundingClientRect() : null
            const hr = tapRect(containerRect, scanRect)
            if (!(hr.width > 0 && hr.height > 0)) return
            const { px, py } = pagePoint(e.clientX, e.clientY, hr, W, H)
            const inBlank = (page.fields ?? []).some((f) => px >= f.x && px <= f.x + f.w && py >= f.y && py <= f.y + f.h)
            if (inBlank) return
            const win = tapWinner(tapTargets, px, py)
            const w = win ? page.words.find((x) => x.id === win) : null
            if (!w || px < w.x || px > w.x + w.w || py < w.y || py > w.y + w.h) return
            e.preventDefault()
            e.stopPropagation()
            const el = host.querySelector(`[data-word-id="${CSS.escape(w.id)}"]`) as HTMLElement | null
            if (el) el.dispatchEvent(new MouseEvent('click', { bubbles: true, clientX: e.clientX, clientY: e.clientY, detail: 1 }))
          }}
          onTouchStart={(e) => { const t = e.touches[0]; touch.current = { x: t.clientX, y: t.clientY } }}
          onTouchEnd={(e) => {
            const start = touch.current
            touch.current = null
            if (!start || zoom !== 1) return
            const t = e.changedTouches[0]
            const dx = t.clientX - start.x
            const dy = t.clientY - start.y
            if (Math.abs(dx) < 70 || Math.abs(dy) > 60) return
            if (dx < 0) go(next)
            else go(prev)
          }}
        >
          {under && under.printed !== page.printed && (
            /* eslint-disable-next-line @next/next/no-img-element */
            <img ref={underImg} src={under.image} alt="" aria-hidden onLoad={() => setUnderReady(true)} className="pointer-events-none absolute inset-0 z-[2] h-full w-full transition-opacity duration-300 ease-out" style={{ opacity: underGone ? 0 : 1 }} draggable={false} />
          )}
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
              ref={pageImg}
              src={zoom > 1 ? `${webBase}.webp${ver}` : `${webBase}-900.webp${ver}`}
              srcSet={zoom > 1 ? undefined : scanSrcSet(page.book, page.printed, W)}
              sizes={zoom > 1 ? undefined : '(max-width: 760px) 100vw, 760px'}
              alt={t('pageAlt', { lvl: page.book.split('-')[0].toUpperCase(), p: page.printed })}
              className="pointer-events-none absolute inset-0 z-0 h-full w-full"
              onLoad={() => setImgReady(true)}
              width={page.width}
              height={page.height}
              decoding="async"
              fetchPriority="high"
              draggable={false}
            />
          {/* The stand-in sits on top of the scan and fades away when the scan has
              decoded: the scan paints underneath from its first row, so nothing
              pops in, and the blurred frame covers the row-by-row decode. */}
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={backdrop ?? `${webBase}-tiny.webp${ver}`}
            alt=""
            aria-hidden
            className={`pointer-events-none absolute inset-0 z-[1] h-full w-full object-cover blur-[12px] scale-[1.04] transition-opacity duration-200 ${imgReady || (under && underReady && !underGone) ? 'opacity-0' : 'opacity-100'}`}
            draggable={false}
          />

          {/* one check per exercise, in the right margin beside its first field */}
          {exerciseGroups.map((g) => {
            const sc = scores[g.key]
            const done = sc && sc.answered > 0
            const good = done && sc.ok === sc.answered
            // round check button, placed by scripts/place-checks.py on a spot that covers no
            // word, audio button, field or printed ink; fallback: right margin at the group top
            const D = W * 0.0572 // a touch bigger than before: the circle read small on a phone, and its tap area grows with it
            const pos = CHECK_POS[`${page.book}/${page.printed}/${g.key}`]
            const bx = pos ? pos[0] : W - D * 1.1
            const by = pos ? pos[1] : g.y - 6
            const reach = pos ? pos[2] : 0 // invisible tap area past the circle, fraction of its size (0.6 = 44px in all on a phone; the percentage is of the padding box, which is 2px smaller than the circle on each side)
            return (
              <button
                key={'chk-' + g.key}
                onClick={(e) => { e.stopPropagation(); checkGroup(g.key, g.fields, g.matchings) }}
                aria-label={ta('checkTask', { k: g.key })}
                className={`absolute z-20 grid place-items-center rounded-full border-2 ${done ? (good ? 'border-emerald-600 bg-emerald-600 text-white' : 'border-nw bg-nw text-white') : sc && (sc.ungraded ?? 0) > 0 ? 'border-slate-400 bg-slate-200 text-slate-600' : 'border-nw bg-white/95 text-nw'}`}
                style={{ left: pct(bx, W), top: pct(by, H), width: pct(D, W), aspectRatio: '1 / 1' }}
              >
                <span aria-hidden className="absolute" style={{ inset: `-${reach ? reach * 125 + 12.5 : 0}%` }} />
                {!done && sc && (sc.ungraded ?? 0) > 0 ? (
                  <svg viewBox="0 0 24 24" className="h-[52%] w-[52%]" fill="none" stroke="currentColor" strokeWidth="3.4" aria-hidden><path d="M6 12h12" strokeLinecap="round" /></svg>
                ) : (
                  <svg viewBox="0 0 24 24" className="h-[64%] w-[64%]" fill="none" stroke="currentColor" strokeWidth="3.4"><path d="M4.5 12.5l5 5 10-11" strokeLinecap="round" strokeLinejoin="round" /></svg>
                )}
              </button>
            )
          })}

          {(page.patches ?? []).map((b, i) => (
            <div key={`patch-${i}`} className="pointer-events-none absolute bg-white" style={boxStyle(b)} />
          ))}

          {debug && (
            <>
              {page.words.map((w) => (<div key={'dw'+w.id} className="absolute border border-rose-500" style={boxStyle(w)} />))}
              {page.audio.map((a) => (<div key={'da'+a.id} className="absolute border border-sky-500" style={boxStyle(a)} />))}
              {page.fields.map((f) => (<div key={'df'+f.id} className="absolute border border-emerald-500" style={boxStyle(f)} />))}
              {page.matchings.flatMap((m) => m.left.map((it,i)=>(<div key={'dl'+m.id+i} className="absolute border border-violet-500" style={boxStyle(it)} />)))}
              {page.matchings.flatMap((m) => [...m.left, ...m.right].map((it,i)=>(it.control ? <div key={'dc'+m.id+i} className="absolute border-2 border-orange-500" style={boxStyle(it.control)} /> : null)))}
            </>
          )}
          {page.fields.map((f) => {
            const status = results[f.id]
            if (f.kind === 'check') {
              const on = (answers[f.id] || '') === 'x'
              return (
                <button
                  key={f.id}
                  onClick={(e) => { e.stopPropagation(); save(f.id, on ? '' : 'x') }}
                  aria-label={f.example ? `${f.label || f.id} (${ta('example')})` : (f.label || f.id)}
                  aria-describedby={f.example ? `exd-${f.id}` : undefined}
                  aria-pressed={on}
                  data-ungraded={f.ungraded ? '1' : undefined}
                  data-example={f.example ? '1' : undefined}
                  className={`absolute z-10 grid place-items-center rounded-sm border-2 ${
                    // a printed example: a dashed edge as well as its own colour, so it reads
                    // as "the book did this one" without relying on colour, and never looks
                    // like the solid slate of an item the book leaves open
                    f.example
                      ? on
                        ? 'border-solid border-amber-700 bg-amber-200 text-amber-900'
                        : 'border-solid border-amber-600 bg-amber-50/70'
                      : f.ungraded
                      ? on
                        ? 'border-slate-400 bg-slate-200 text-slate-600'
                        : 'border-neutral-400 bg-white/70'
                      : status === undefined
                        ? 'border-neutral-400 bg-white/70'
                        : status
                          ? 'border-emerald-600 bg-emerald-100 text-emerald-700'
                          : 'border-rose-600 bg-rose-100 text-rose-700'
                  }`}
                  style={boxStyle(f)}
                >
                  {on && <svg viewBox="0 0 24 24" className="h-full w-full" fill="none" stroke="currentColor" strokeWidth="3"><path d="M5 13l4 4L19 7" strokeLinecap="round" strokeLinejoin="round" /></svg>}
                  {/* an unticked example shows a solid centre, which still reads when the box is
                      only a few pixels across; colour alone would not */}
                  {f.example && !on && <span aria-hidden className="block h-full w-full rounded-full bg-amber-700" />}
                  {f.example && <span id={`exd-${f.id}`} className="sr-only">{t('example')}</span>}
                </button>
              )
            }
            if (f.kind === 'select' && f.options?.length) {
              return (
                <select
                  key={f.id}
                  value={answers[f.id] || ''}
                  onChange={(e) => save(f.id, e.target.value)}
                  onClick={(e) => e.stopPropagation()}
                  aria-label={f.label || f.id}
                  className={`absolute z-10 rounded-sm bg-white/90 px-0.5 text-center text-[clamp(9px,1.35vw,17px)] outline-none focus:z-20 ${
                    status === undefined
                      ? 'border-b-2 border-dashed border-nw/60'
                      : status
                        ? 'border-b-2 border-emerald-600 bg-emerald-50 text-emerald-800'
                        : 'border-b-2 border-rose-600 bg-rose-50 text-rose-800'
                  }`}
                  style={fieldStyle(f) as React.CSSProperties}
                >
                  <option value="">—</option>
                  {f.options.map((o) => (<option key={o} value={o}>{o}</option>))}
                </select>
              )
            }
            return (
              <input
                key={f.id}
                value={answers[f.id] || ''}
                onChange={(e) => save(f.id, e.target.value)}
                onClick={(e) => e.stopPropagation()}
                aria-label={f.label || f.id}
                autoComplete="off"
                spellCheck={false}
                dir="ltr"
                className={`absolute z-10 rounded-sm bg-white/85 px-1 text-left text-[clamp(9px,1.35vw,17px)] outline-none transition focus:z-20 focus:min-w-[7.5rem] focus:bg-white ${
                  status === undefined
                    ? 'border-b-2 border-dashed border-nw/60 focus:border-nw focus:bg-white'
                    : status
                      ? 'border-b-2 border-emerald-600 bg-emerald-50 text-emerald-800'
                      : 'border-b-2 border-rose-600 bg-rose-50 text-rose-800'
                }`}
                style={fieldStyle(f) as React.CSSProperties}
              />
            )
          })}

          {/* Document order: the tap targets stay in the page's own order so Tab and a
              screen reader follow the text. Hit priority is resolved per tap below, not
              by paint order. */}
          {showWords && page.words.map((w) => (
            <button
              key={w.id}
              onClick={(e) => {
                e.stopPropagation()
                // the tap belongs to the box under the finger, not to whichever element
                // happened to receive the event: resolve the point and hand it over.
                // The base scan image moves with the container's internal scroll, so
                // its rect keeps the printed point aligned with the word. If the scan
                // has not loaded (or failed), use the container rect as a safe fallback.
                const host = sheetRef.current
                if (e.detail !== 0 && host) {
                  const containerRect = host.getBoundingClientRect()
                  const scan = pageImg.current
                  const scanRect = scan?.complete && scan.naturalWidth > 0
                    ? scan.getBoundingClientRect()
                    : null
                  const hr = tapRect(containerRect, scanRect)
                  if (hr.width > 0 && hr.height > 0) {
                    const { px, py } = pagePoint(e.clientX, e.clientY, hr, W, H)
                    const win = tapWinner(tapTargets, px, py)
                    if (win && win !== w.id) {
                      const el = host.querySelector(`[data-word-id="${CSS.escape(win)}"]`) as HTMLElement | null
                      if (el) { el.click(); return }
                    }
                  }
                }
                if (ap && sound) unlockPron()
                // one popup at a time: a tap on another box closes the open one and
                // opens the new one in its place, never two at once
                // boxes holding only separators (a bare hyphen, pipe, dashes) open
                // nothing — unless the box itself carries a real gloss to show
                if (!/[a-zäöüßA-ZÄÖÜ0-9]/.test(w.text)) {
                  setWordHit(null)
                  const bareAr = w.ar && w.ar.trim().toLowerCase() !== w.text.trim().toLowerCase() ? w.ar.trim() : ''
                  if (bareAr) { setForceSent(true); setActiveWord(activeWord === w.id ? null : w.id); playTap() }
                  return
                }
                if (tab !== 'word') {
                  setWordHit(null)
                  if (activeWord === w.id) setForceSent(false)
                  setActiveWord(activeWord === w.id ? null : w.id)
                  playTap()
                  return
                }
                const rect = e.currentTarget.getBoundingClientRect()
                const frac = rect.width ? (e.clientX - rect.left) / rect.width : 0.5
                const yfrac = rect.height ? (e.clientY - rect.top) / rect.height : 0.5
                const res = tokenAt(w.text, frac)
                // an article in front of a noun is not a tap target: use the noun after it
                let tok = res?.tok ?? w.text
                // taps on separator tokens (|, /, dashes, bullets) open nothing —
                // but a box with a real gloss still shows its meaning
                if (res && !/[a-zäöüßA-ZÄÖÜ0-9]/.test(res.tok)) {
                  setWordHit(null)
                  if (w.ar && w.ar.trim().toLowerCase() !== w.text.trim().toLowerCase()) { setForceSent(true); setActiveWord(activeWord === w.id ? null : w.id); playTap() }
                  return
                }
                // a suffix token of a noun entry ("Festspiel, das, -e") opens no popup at all
                if (res && /^[-–—]/.test(res.tok)) { setWordHit(null); return }
                if (res && /^(der|die|das)$/i.test(res.tok) && res.idx < res.tokens.length - 1) tok = res.tokens[res.idx + 1]
                // the Word tab prints the word itself, never the punctuation the
                // sentence wrapped around it ("Büro." reads "Büro", a2-kb/85)
                tok = tok.replace(/^[^\p{L}\p{N}]+/u, '').replace(/[^\p{L}\p{N}]+$/u, '') || tok
                // a name is never spoken: reading a screen name out in German is nonsense,
                // and every TTS request spends the owner's ElevenLabs characters. The card
                // has no speaker for a name either, so nothing asks for a clip.
                const named: NameKind | null = tapName(tok, w.text)
                if (!named) speakWord(tok, w.text)
                const hasSentence = (page.sentences ?? []).some((s) => (s.words ?? []).includes(w.id) || s.text.includes(w.text))
                const open = (gg: Record<string, string> | null) => {
                  // a box that carries sentence parts opens on the sentence that was tapped
                  setSentenceHit(partAt(w, frac, yfrac))
                  // the clicked word's own entry first, then the box meaning, then a stemmed guess
                  const boxAr = w.ar && !/^[ـ\-—–\s]+$/.test(w.ar.trim()) && w.ar.trim().toLowerCase() !== w.text.trim().toLowerCase() ? w.ar.trim() : ''
                  // in the Glossar books the printed cell is the authority: a tap shows that box's
                  // own headword and printed Arabic, in full, and the tap glossary never replaces
                  // it (a reader who taps unbestimmt must get the book's gloss, not a word entry)
                  const printed = glossarBook && !hasSentence ? printedAr(w) : ''
                  if (printed) { setWordHit({ text: w.text, ar: printed }); setForceSent(false); return true }
                  // the box meaning counts as a word gloss only when it is short
                  // (about 25 chars or less); longer ones are sentence translations
                  // ...and only from a short box (one or two words); a longer
                  // box's ar is a sentence translation, never a word gloss
                  const shortBox = boxAr && boxAr.length <= 25 && w.text.trim().split(/\s+/).length <= 2 ? boxAr : ''
                  // a list marker like "6." maps to the number itself, never to a word gloss.
                  // Track numbers ("1.33") and phone fragments ("0551-893") are not list
                  // markers: inside a box with a composite number they open nothing
                  // (reviewer: numbers show as written or not at all).
                  // Parenthesized optional words like "(Es)" are no word tap target either.
                  const bareTok = bareKey(tok)
                  const compositeNum = /[0-9][.,–—-][0-9]/.test(w.text)
                  // suffix tokens of noun entries ("Festspiel, das, -e") open nothing
                  const suffixTok = /^[-–—]/.test(tok)
                  // a separable prefix sitting alone at the end of a box
                  // ("ein|laden ... ein") is part of the verb, no word gloss
                  const sepPrefix = !!res && res.tokens.length > 1 && res.idx === res.tokens.length - 1 && /^(ein|an|auf|aus|mit|zu|vor|zurück|weg|daher|her)$/i.test(bareTok)
                  // "ist" as a perfect-tense auxiliary ("ist gefahren") is not هو / ده
                  const istAux = bareTok === 'ist' && !!res && !!res.tokens[res.idx + 1] && /^ge/i.test(bareKey(res.tokens[res.idx + 1]))
                  // sentence-audited glosses (reviewer): every lowercase "als" on all
                  // 481 pages is classified from its full sentence — comparison = من,
                  // role = كـ, "anders als" = من / عن, temporal stays لما (glossary
                  // default); "über" + topic = عن (b1-kb/58). Keyed page/box/token.
                  const auditOv = (ALS_OVERRIDES as Record<string, string>)[`${page.book}/${page.printed}:${w.id}:${res ? res.idx : 0}`]
                  const isPrefix = /^(ein|an|auf|aus|mit|zu|vor|zurück|weg|daher|her)$/i.test(bareTok)
                  // a separable prefix inside a conjugation list ("ein|laden, er lädt ein, hat eingeladen")
                  // gets the verb's gloss from the piped headword, else no word gloss
                  const listVerb = isPrefix && /[|｜]/.test(w.text) ? (w.text.split(/\s+/).find((t) => /[|｜]/.test(t)) || '').replace(/[^a-zäöüßA-ZÄÖÜ]/g, '') : ''
                  const skipWord = /^[([][^)\]]*[)\]]$/.test(tok) || suffixTok || sepPrefix || istAux || (/[0-9]/.test(tok) && (!/^[0-9]+[.,]?$/.test(tok) || compositeNum))
                  const arRaw = skipWord
                    ? ''
                    : /^[0-9]+[.,]?$/.test(tok)
                    ? arNum(Number(tok.replace(/[^0-9]/g, '')))
                    : listVerb
                    ? glossExact(gg, listVerb) || glossStem(gg, listVerb) || ''
                    // a number box whose own ar is the digit form wins over the
                    // global glossary ("(ein)hundert" -> ١٠٠ here, مية in the Wortliste)
                    : auditOv
                    ? auditOv
                    : (shortBox && /^[0-9٠-٩.,]+$/.test(boxAr) ? shortBox : '') || glossExact(gg, tok) || glossStem(gg, tok) || shortBox || ''
                  // "es" alone is هو / ده; only "es gibt" means فيه
                  const arCtx = !skipWord && bareTok === 'es' ? (/es gibt|gibt es/i.test(w.text) ? 'فيه' : 'هو / ده') : arRaw
                  // stray list separators from the scan never leak into a gloss
                  const ar = arCtx.replace(/^[\s|｜]+/, '').replace(/[\s|｜]+$/, '')
                  if (!ar) {
                    // a parenthesized number like "(4)" shows its own number
                    // gloss, never a surrounding sentence that happens to
                    // contain the same "(4)" gap marker (a2-kb/132 reviewer)
                    const parenNum = /^[([]\s*[0-9]+\s*[)\]]$/.test(tok)
                    if (parenNum && boxAr) { setWordHit({ text: tok, ar: boxAr }); setForceSent(false); return true }
                    // a printed name or a screen name is not a dictionary miss: the books
                    // print fans as Mike07, Tor3000 and LeoB. (a2-kb/103) and name people
                    // all through their pages, and "no entry" on those reads as the
                    // dictionary failing on a word. The card says what it is instead.
                    // no dictionary entry for this token: the box opens as its sentence, but the
                    // Word tab stays, saying there is no entry. A popup with one pill made a
                    // reader hunt for a tab that was never there (K7 reviewer, a2-kb/85).
                    setWordHit({ text: tok, ar: '', name: named ?? undefined })
                    if (boxAr || hasSentence) { setForceSent(true); return true } // labeled sentence view, global mode untouched
                    // a box that holds a real word still answers the tap: the card shows the
                    // word and says there is no entry, instead of the tap dying on a name
                    // whose gloss is the name itself ("LeoB." / "Mike07", a2-kb/103)
                    if (/[\p{L}\p{N}]/u.test(tok)) return true
                    setWordHit(null)
                    return false // no word, no gloss and no sentence: show nothing
                  }
                  setWordHit({ text: tok, ar })
                  // a word tapped inside a sentence box opens on the sentence itself:
                  // the box's meaning is the sentence, and the Word tab stays one tap
                  // away for the single word under the finger
                  setForceSent(hasSentence && (w.text.trim().split(/\s+/).length > 2 || (!!boxAr && boxAr.length > 25)))
                  return true
                }
                const toggle = () => setActiveWord((prev) => (prev === w.id ? null : w.id))
                if (activeWord === w.id) setForceSent(false) // this tap closes the popup
                if (gloss) { if (open(gloss)) toggle() }
                else ensureGloss().then((gg) => { if (open(gg)) toggle() })
                playTap()
              }}
              data-word-id={w.id}
              className={`tap-grow absolute rounded-sm transition ${activeWord === w.id ? 'bg-amber-200/60 ring-2 ring-amber-400' : 'hover:bg-amber-100/50'}`}
              style={{ ...boxStyle(w), '--tap-t': `${(tapPad.get(w.id)?.t ?? 0) * 100}%`, '--tap-b': `${(tapPad.get(w.id)?.b ?? 0) * 100}%`, '--tap-l': `${(tapPad.get(w.id)?.l ?? 0) * 100}%`, '--tap-r': `${(tapPad.get(w.id)?.r ?? 0) * 100}%` } as React.CSSProperties}
              aria-label={ta('meaning', { w: w.text })}
            />
          ))}

          {word && (
            <div
              ref={popupRef}
              className="absolute z-30 rounded-lg bg-neutral-900 px-3 py-2 text-white shadow-xl ring-1 ring-white/10"
              style={popupStyle(word)}
              onClick={(e) => e.stopPropagation()}
            >
              <div className="mb-1 flex items-center gap-1 text-[12px]">
                {(wordHit || showSentence) && (
                  <button
                    onClick={() => { setForceSent(false); setTab('word') }}
                    className={`rounded px-2 py-0.5 ${effectiveTab === 'word' ? 'bg-white/20 font-semibold' : 'text-white/60'}`}
                  >
                    {t(wordHit?.name ? 'modeName' : 'modeWord')}
                  </button>
                )}
                {showSentence && (
                  <button
                    onClick={() => setTab('sentence')}
                    className={`rounded px-2 py-0.5 ${effectiveTab === 'sentence' ? 'bg-white/20 font-semibold' : 'text-white/60'}`}
                  >
                    {t('modeSentence')}
                  </button>
                )}
                <button onClick={() => { setActiveWord(null); setForceSent(false) }} aria-label={ta('close')} className="ml-auto rounded px-1.5 text-white/60 hover:text-white">×</button>
              </div>
              {sentenceView ? (
                <>
                  {/* the meaning leads: on a long paragraph the German would fill the card and
                      the Arabic would sit under the fold, which is the thing he opened it for */}
                  <div className={`text-[13px] font-semibold leading-snug text-amber-200 ${meaningLang === 'ar' || meaningIsFallback ? 'ar' : ''}`}>
                    {shownMeaning || <span className="opacity-60">…</span>}
                  </div>
                  <div className="mt-1 text-[13px] leading-snug text-white/70">{popupText}</div>
                </>
              ) : (
                <>
                  <div className="text-[13px] font-semibold leading-snug">{popupText}</div>
                  <div className={`mt-1 text-[13px] leading-snug text-amber-200 ${meaningLang === 'ar' || meaningIsFallback ? 'ar' : ''}`}>
                    {wordHit?.name ? (
                      <span className="opacity-70">{t(wordHit.name === 'handle' ? 'handleGloss' : 'nameGloss')}</span>
                    ) : wordHit && !wordHit.ar ? (
                      <span className="opacity-70">{t('noGloss')}</span>
                    ) : (
                      shownMeaning || <span className="opacity-60">…</span>
                    )}
                  </div>
                </>
              )}
              {/* the English and German glosses come from machine translation, not the book */}
              {meaningLang !== 'ar' && !meaningIsFallback && !wordHit?.name && (
                <div className={`mt-0.5 text-[11px] leading-snug text-white/55 ${lc}`}>{t('machineTranslation')}</div>
              )}
              {/* a name card plays nothing: a speaker on it would be a dead button */}
              {!wordHit?.name && (
                <button
                  onClick={() => speak(speechText, speechText)}
                  aria-label={ta('listen')}
                  title={t('listen')}
                  className={`mt-2 grid h-9 w-9 place-items-center rounded-full ${spoken === speechText ? 'bg-emerald-600 text-white' : 'bg-white/15 text-white hover:bg-white/25'}`}
                >
                  <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="1.7">
                    <path d="M4 9.5h3l4.5-3.5v12L7 14.5H4z" strokeLinejoin="round" />
                    <path d="M15.5 9a4 4 0 0 1 0 6" strokeLinecap="round" />
                    <path d="M18 6.5a7.5 7.5 0 0 1 0 11" strokeLinecap="round" />
                  </svg>
                </button>
              )}
            </div>
          )}

          {audioSpots.map((a) => (
            <button
              key={a.id}
              onClick={(e) => { e.stopPropagation(); setActiveSpotId(a.id); play(a.src, a.label, a.srcLabels) }}
              className={`absolute flex items-center justify-center font-bold text-white transition ${a.pill ? 'h-[22px] min-w-[46px] rounded-full px-2 text-[11px] tabular-nums' : 'rounded-full text-[11px]'} ${playing ? 'bg-emerald-600' : 'bg-nw hover:bg-nw-dark'}`}
              style={a.pill ? { left: pct(a.x, W), top: pct(a.y, H) } : spotStyle(a)}
              title={a.label}
              aria-label={a.label}
            >
              {a.pill ? a.label : (
                <>
                  {/* the mark on the scan is small; the tap area reaches past it so a thumb hits it */}
                  <span aria-hidden className="absolute" style={{ inset: '-45%' }} />
                  <svg viewBox="0 0 24 24" className="h-3.5 w-3.5" fill="currentColor" aria-hidden><path d="M8 5.5v13l11-6.5z" /></svg>
                </>
              )}
            </button>
          ))}


          {page.matchings.map((m) => (
            <MatchLayer
              key={m.id}
              matching={m}
              W={W}
              H={H}
              answers={answers}
              results={results}
              onPair={(i, value) => save(`${m.id}-${i}`, value)}
              t={t}
            />
          ))}
        </div>
      </div>
      )}

      <audio
        ref={audio}
        preload="none"
        onEnded={onEnded}
        onError={(e) => {
          // A blob made from a fetched track can still be refused by some phone
          // browsers (iOS Safari reports MEDIA_ERR_SRC_NOT_SUPPORTED and the player
          // sits at 0:00). Fall back once to the plain URL before giving up.
          const el = e.currentTarget
          const path = lastTrack.current
          if (path && /^blob:/.test(el.currentSrc || el.src)) {
            lastTrack.current = null
            el.src = audioUrl(path, audioBase)
            void el.play().catch(() => {})
            return
          }
          trSeek.current = null; clearLoop(); setLoading(null)
        }}
        onLoadedMetadata={(e) => {
          const el = e.currentTarget
          setDuration(Number.isFinite(el.duration) ? el.duration : 0) // the length shows the moment it is known, not at the first tick
          if (trSeek.current == null) return
          el.currentTime = Math.max(0, Math.min(trSeek.current, Number.isFinite(el.duration) ? el.duration : trSeek.current))
          trSeek.current = null
          void el.play().catch(() => { clearLoop(); setPlaying(null); setPaused(true); pausedRef.current = true })
        }}
        onTimeUpdate={(e) => {
          const el = e.currentTarget
          setProgress(el.duration ? el.currentTime / el.duration : 0)
          setDuration(Number.isFinite(el.duration) ? el.duration : 0)
        }}
        className="hidden"
      />
      <audio
        ref={pron}
        preload="none"
        onEnded={() => setSpoken(null)}
        onError={(e) => {
          const el = e.currentTarget
          // only a real not-found marks a clip dead: a dropped connection must retry next time
          const url = el.src
          if (url && el.error?.code === MediaError.MEDIA_ERR_SRC_NOT_SUPPORTED) {
            fetch(url, { method: 'HEAD' }).then((r) => { if (r.status === 404) deadClips.current.add(url) }).catch(() => {})
          }
          if (chain.current) advancePron(el.src)
        }}
        className="hidden"
      />

      <div ref={barRef} className="fixed inset-x-0 bottom-0 z-30 border-t border-neutral-200 bg-white">
        {(transcript || trNote) && trOpen && (
          <div className="max-h-[42vh] overflow-y-auto border-b border-neutral-200 bg-[#faf9f7]">
            <div className="mx-auto max-w-[1180px] px-3 py-2">
              <div className="mb-1.5 flex items-center justify-between gap-2">
                <span className="flex items-center gap-1">
                  <span className={`text-[12px] font-semibold text-neutral-700 ${lc}`}>
                    {t('transcript')}
                  </span>
                  {transcript && (
                  <button
                    type="button"
                    onClick={toggleTrAr}
                    aria-pressed={trAr}
                    aria-label={ta('translation')}
                    className="-my-2 grid min-h-11 min-w-11 place-items-center"
                  >
                    {/* 44px hit box; on = filled, off = outlined with a struck-through label */}
                    <span className={`rounded-md px-2 py-0.5 text-[12px] leading-5 ${lc} ${trAr ? 'bg-nw text-white' : 'border border-neutral-300 text-neutral-400 line-through'}`}>{t('translation')}</span>
                  </button>
                  )}
                </span>
                {trackChoices.length > 1 ? (
                  <span className="flex min-w-0 flex-wrap items-center justify-end gap-1">
                    {trackChoices.map((c) => (
                      <button
                        key={`${c.spotId}:${c.src}`}
                        type="button"
                        onClick={() => {
                          // switching the panel also starts that clip, so the story the reader
                          // picked is the one they hear: a page can queue two clips (2-006,
                          // 2-007) and the player must not stay on the first one
                          setTrTrack(c.src)
                          // the pill names the card it belongs to: the player then says that
                          // card, never the first card that happens to queue the same recording
                          setActiveSpotId(c.spotId)
                          const spot = audioSpots.find((a) => a.id === c.spotId)
                          if (!spot) return
                          const at = Math.max(0, spot.src.findIndex((s) => s === c.src))
                          play(spot.src.slice(at), spot.label, spot.srcLabels?.slice(at))
                        }}
                        aria-pressed={trSrc === c.src && c.spotId === activeSpot?.id}
                        className={`max-w-full shrink truncate rounded border px-1.5 py-0.5 text-[11px] font-semibold ${lc} ${trSrc === c.src && c.spotId === activeSpot?.id ? 'border-nw bg-nw text-white' : 'border-neutral-300 text-neutral-600'}`}
                      >
                        {c.label}
                      </button>
                    ))}
                  </span>
                ) : transcript ? (
                  <span className="truncate text-[11px] text-neutral-400">{transcript.label}</span>
                ) : null}
                <button onClick={toggleTr} aria-label={ta('transcriptClose')} className="grid h-7 w-7 shrink-0 place-items-center rounded-full text-neutral-400 hover:bg-neutral-200">
                  <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2"><path d="M6 6l12 12M18 6L6 18" strokeLinecap="round" /></svg>
                </button>
              </div>
              {transcript ? (
              <ol className="space-y-2">
                {transcript.segments.map((g, i) => (
                  <li key={`${g.start}-${i}`} ref={i === trActive ? trActiveRef : undefined} className={`flex items-stretch rounded ${i === trActive ? 'bg-nw-soft' : ''} ${looping(g) ? 'ring-2 ring-nw' : ''}`}>
                    {/* the whole row is the tap target: German, Arabic and the time all jump to the sentence */}
                    <button
                      type="button"
                      onClick={() => { if (!looping(g)) clearLoop(); seekTo(g.start) }}
                      className="block min-w-0 flex-1 rounded px-1.5 py-1 text-left"
                    >
                      <span dir="ltr" className="mb-0.5 flex items-center gap-1 tabular-nums text-[10px] leading-none text-neutral-500">
                        {/* start floors, so two lines inside the same second would print the same
                            time: only the first of them carries it, one time per moment */}
                        {i === 0 || fmt(g.start) !== fmt(transcript.segments[i - 1].start) ? fmt(g.start) : '\u00A0'}
                        {loading !== null && trSeek.current === g.start && (i === 0 || fmt(g.start) !== fmt(transcript.segments[i - 1].start)) && (
                          <span className="block h-2.5 w-2.5 animate-spin rounded-full border border-neutral-300 border-t-nw" aria-label={ta('rowLoading')} />
                        )}
                      </span>
                      <span className={`block text-[14px] leading-snug ${i === trActive ? 'font-semibold text-nw-dark' : 'text-neutral-800'}`}>{g.de}</span>
                      {trAr && <span className="ar mt-0.5 block text-[15px] leading-snug text-neutral-600">{g.ar}</span>}
                    </button>
                    {/* a sibling of the row button, never inside it: the row's accessible name stays the sentence */}
                    <button
                      type="button"
                      onClick={() => toggleLoop(g)}
                      aria-pressed={looping(g)}
                      aria-label={looping(g) ? ta('loopSentenceOff') : ta('loopSentence')}
                      className="grid min-h-11 w-11 shrink-0 place-items-center self-center"
                    >
                      {/* 44px hit box, ~30px visible control */}
                      <span className={`grid h-[30px] w-[30px] place-items-center rounded-lg ${looping(g) ? 'bg-nw text-white' : 'text-neutral-400'}`}>
                        <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M17 2l4 4-4 4" /><path d="M3 11V9a3 3 0 013-3h15" /><path d="M7 22l-4-4 4-4" /><path d="M21 13v2a3 3 0 01-3 3H3" /></svg>
                      </span>
                    </button>
                  </li>
                ))}
              </ol>
              ) : (
                <p className={`px-1.5 py-1.5 text-[13px] leading-snug text-neutral-600 ${lc}`}>
                  {t(trNote === 'sound-scene' ? 'noteSoundScene' : 'noteNoPrint')}
                </p>
              )}
            </div>
          </div>
        )}
        {msg && (
          <div dir={lang === 'ar' ? 'rtl' : 'ltr'} className={`flex items-center justify-center gap-1.5 border-b px-3 py-1.5 text-[12px] font-semibold ${msg.k === 'ungraded' ? 'border-slate-300 bg-slate-50 text-slate-700' : msg.ok ? 'border-emerald-200 bg-emerald-50 text-emerald-800' : 'border-nw/20 bg-nw-soft text-nw-dark'}`}>
            {msg.k === 'ungraded' ? (
              <svg viewBox="0 0 24 24" className="h-3.5 w-3.5 shrink-0" fill="none" stroke="currentColor" strokeWidth="2.6"><circle cx="12" cy="12" r="9" /><path d="M8 12h8" strokeLinecap="round" /></svg>
            ) : msg.ok ? (
              <svg viewBox="0 0 24 24" className="h-3.5 w-3.5 shrink-0" fill="none" stroke="currentColor" strokeWidth="3"><path d="M4.5 12.5l5 5 10-11" strokeLinecap="round" strokeLinejoin="round" /></svg>
            ) : (
              <svg viewBox="0 0 24 24" className="h-3.5 w-3.5 shrink-0" fill="none" stroke="currentColor" strokeWidth="2.6"><circle cx="12" cy="12" r="9" /><path d="M12 7.5v6" strokeLinecap="round" /><path d="M12 16.5h.01" strokeLinecap="round" /></svg>
            )}
            <span dir="auto" className={lc}>{msg.k === 'score' ? t('score', { ok: msg.right ?? 0, n: msg.n ?? 0 }) : msg.k === 'entered' ? t('entered', { n: msg.n ?? 0 }) : msg.k === 'ungraded' ? t('ungraded') : t('noneYet')}</span>
            {msg.k === 'score' && ((msg.u ?? 0) > 0 || (msg.ex ?? 0) > 0) && (
              <span dir="auto" className="text-[11px] font-medium opacity-80">
                {[(msg.u ?? 0) > 0 ? `${msg.u} ${t('ungraded')}` : null, (msg.ex ?? 0) > 0 ? `${msg.ex} ${t('example')}` : null].filter(Boolean).join(' · ')}
              </span>
            )}
          </div>
        )}
        <div className={`mx-auto max-w-[1180px] px-3 pt-2 ${audioSpots.length ? '' : 'hidden'}`}>
          <div className="flex items-center justify-between text-[12px] text-neutral-600">
            <span className="flex min-w-0 items-center gap-1.5">
              <span className="truncate">{audioLabel ?? audioSpots[0]?.label ?? 'CD1 · Track —'}</span>
              {(transcript || trNote) && (
                <button
                  onClick={toggleTr}
                  aria-pressed={trOpen}
                  aria-label={ta('transcriptOpen')}
                  className={`shrink-0 rounded border px-1.5 py-0.5 text-[11px] font-semibold ${lc} ${trOpen ? 'border-nw bg-nw text-white' : 'border-neutral-300 text-neutral-600'}`}
                >
                  {t('transcript')}
                </button>
              )}
            </span>
            <span className="flex shrink-0 items-center gap-1.5 tabular-nums text-neutral-400">
              {loading && <span className="block h-3 w-3 animate-spin rounded-full border-2 border-neutral-300 border-t-neutral-500" aria-hidden="true" />}
              {loading ? '–:–' : fmt(audio.current?.currentTime ?? 0)} / {duration ? fmt(duration) : loading ? '–:–' : audio.current?.src ? '0:00' : fmt(trEnd)}
            </span>
          </div>
          <div className="flex items-center gap-2 pb-2 pt-1">
            <button
              onClick={() => {
                const el = audio.current
                if (loading) { // a tap while the clip downloads cancels the wait
                  loadTok.current++
                  queue.current = []
                  trSeek.current = null
                  setLoading(null)
                  setPlaying(null)
                  setPaused(true)
                  pausedRef.current = true
                  return
                }
                if (!el || !playing) { const first = audioSpots[0]; if (first) play(first.src, first.label, first.srcLabels); return }
                if (el.paused) { void el.play().catch(() => {}); setPaused(false); pausedRef.current = false } else { el.pause(); setPaused(true); pausedRef.current = true }
              }}
              aria-label={loading ? ta('loadingCancel') : paused ? ta('play') : ta('pause')}
              className="grid h-11 w-11 shrink-0 place-items-center rounded-full border-2 border-neutral-300 text-neutral-500"
            >
              {loading ? <span className="block h-4 w-4 animate-spin rounded-full border-2 border-neutral-300 border-t-neutral-500" /> : paused || !playing ? <span className="ml-0.5 block h-0 w-0 border-y-[7px] border-l-[11px] border-y-transparent border-l-neutral-500" /> : <span className="block h-3 w-3 bg-neutral-500" />}
            </button>
            <button
              type="button"
              onClick={toggleRate}
              aria-label={rate === 1 ? ta('speed1') : ta('speedSlow')}
              className="grid h-11 min-w-11 shrink-0 place-items-center"
            >
              <span className={`grid h-[30px] min-w-[38px] place-items-center rounded-lg px-1.5 text-[12px] font-semibold tabular-nums ${rate === 1 ? 'border border-neutral-300 text-neutral-500' : 'bg-nw text-white'}`}>{rate === 1 ? '1×' : '0.75×'}</span>
            </button>
            <button
              type="button"
              onClick={toggleTrackLoop}
              aria-pressed={trackLoop}
              aria-label={trackLoop ? ta('loopTrackOff') : ta('loopTrack')}
              className="grid h-11 w-11 shrink-0 place-items-center"
            >
              <span className={`grid h-[30px] w-[30px] place-items-center rounded-lg ${trackLoop ? 'bg-nw text-white' : 'text-neutral-400'}`}>
                <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M17 2l4 4-4 4" /><path d="M3 11V9a3 3 0 013-3h15" /><path d="M7 22l-4-4 4-4" /><path d="M21 13v2a3 3 0 01-3 3H3" /></svg>
              </span>
            </button>
            <input
              type="range" min={0} max={1000} value={Math.round(progress * 1000)} aria-label={ta('progress')}
              onChange={(e) => { const el = audio.current; if (!el || !el.duration) return; el.currentTime = (Number(e.target.value) / 1000) * el.duration }}
              className="h-1.5 min-w-[80px] flex-1 accent-nw"
            />
          </div>
        </div>
        <div className="border-t border-neutral-200">
          <div className="mx-auto grid max-w-[1180px] grid-cols-[1fr_auto_1fr] items-center gap-1 px-1 py-1.5 min-[360px]:px-1.5 sm:px-2">
            <div className="flex min-w-0 items-center justify-start gap-1">
            <button onClick={() => setProfileOpen(true)} aria-label={ta('profile')} className="grid h-9 w-9 shrink-0 place-items-center rounded-full border border-neutral-300 text-neutral-500 sm:h-10 sm:w-10">
              <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="1.7"><circle cx="12" cy="8.5" r="3.2" /><path d="M5.5 19c1.2-3.2 3.6-4.6 6.5-4.6s5.3 1.4 6.5 4.6" strokeLinecap="round" /></svg>
            </button>
            <button
              onClick={() => { const on = !sound; setSound(on); setSoundOn(on) }}
              aria-label={sound ? ta('soundOff') : ta('soundOn')}
              aria-pressed={sound}
              className={`grid h-9 w-9 shrink-0 place-items-center rounded-md border ${sound ? 'border-nw text-nw' : 'border-neutral-300 text-neutral-400'}`}
            >
              <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="1.7">
                <path d="M4 9.5h3l4.5-3.5v12L7 14.5H4z" strokeLinejoin="round" />
                {sound ? <><path d="M15.5 9a4 4 0 0 1 0 6" strokeLinecap="round" /><path d="M18 6.5a7.5 7.5 0 0 1 0 11" strokeLinecap="round" /></> : <path d="M16 9l5 6M21 9l-5 6" strokeLinecap="round" />}
              </svg>
            </button>
            </div>
            <div className="flex items-center justify-center gap-1">
            <button onClick={() => go(prev)} disabled={!prev} aria-label={ta('prevPage')} className="grid h-9 w-9 shrink-0 place-items-center rounded-md border border-neutral-300 text-neutral-500 disabled:opacity-30">
              <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="1.8"><path d="M14 5l-7 7 7 7" strokeLinecap="round" strokeLinejoin="round" /></svg>
            </button>
            <button
              onClick={() => setPagesOpen((v) => !v)}
              aria-label={ta('pagePick')}
              aria-expanded={pagesOpen}
              className="flex w-[3.25rem] shrink-0 items-center justify-center gap-0.5 rounded-md border border-neutral-300 py-1.5 text-[12.5px] text-neutral-700 sm:w-[3.75rem] sm:text-[13px]"
            >
              {page.printed}
              <span className={`text-[9px] text-neutral-400 transition-transform ${pagesOpen ? 'rotate-180' : ''}`}>▴</span>
            </button>
            <button onClick={() => go(next)} disabled={!next} aria-label={ta('nextPage')} className="grid h-9 w-9 shrink-0 place-items-center rounded-md border border-neutral-300 text-neutral-500 disabled:opacity-30 sm:h-10 sm:w-10">
              <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="1.8"><path d="M10 5l7 7-7 7" strokeLinecap="round" strokeLinejoin="round" /></svg>
            </button>
            </div>
            <div className="flex min-w-0 items-center justify-end gap-1">
            <button onClick={() => { setShowWords(true); setTab(tab === 'word' ? 'sentence' : 'word'); setActiveWord(null) }}
              aria-pressed={tab === 'sentence'} aria-label={tab === 'word' ? t('modeWordAria') : t('modeSentenceAria')}
              className={`h-9 min-w-11 shrink-0 rounded-md border px-1.5 text-[12.5px] min-[360px]:min-w-12 font-semibold sm:min-w-14 sm:text-[13px] ${lc} ${tab === 'word' ? 'border-nw bg-nw text-white' : 'border-neutral-300 bg-white text-neutral-700'}`}>{tab === 'word' ? t('modeWord') : t('modeSentence')}</button>
            <button onClick={reset} aria-label={ta('reset')} className="grid h-9 w-9 shrink-0 place-items-center rounded-md border border-neutral-300 text-neutral-500">
              <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="1.7"><path d="M4 10a8 8 0 1 1 2.3 6.3" strokeLinecap="round" /><path d="M4 5v5h5" strokeLinecap="round" strokeLinejoin="round" /></svg>
            </button>
            </div>
          </div>
        </div>
      </div>
      {navOpen && (
        <div className="fixed inset-0 z-40" role="dialog" aria-label={ta('library')}>
          <div className="absolute inset-0 bg-black/30" onClick={() => setNavOpen(false)} />
          <div className="absolute left-0 top-0 flex h-full w-[86%] max-w-[320px] flex-col bg-white shadow-2xl">
            <div className="flex items-center justify-between border-b border-neutral-200 px-4 py-3">
              <span dir="ltr" className="text-[19px] font-black tracking-tight text-neutral-900">Netzwerk<span className="text-nw">.</span></span>
              <button onClick={() => setNavOpen(false)} aria-label={ta('close')} className="grid h-9 w-9 place-items-center rounded-full border border-neutral-300 text-lg text-neutral-600">×</button>
            </div>
            <div className="flex-1 overflow-y-auto px-4 py-3">
              <div className={`mb-2 text-[12px] font-semibold text-neutral-400 ${lc}`}>{t('chooseYourBook')}</div>
              <div className="grid grid-cols-2 gap-2">
                {library.map((b) => {
                  const active = b.id === page.book
                  return (
                    <button
                      key={b.id}
                      // the bare book link, so switching books also returns to the page last read in that one
                      onClick={() => { const first = b.start ?? b.chapters[0]?.first; if (first && !active) { setNavOpen(false); router.push(`/read/${b.id}/`) } }}
                      className={`flex items-center gap-2 rounded-xl border px-2 py-2 text-left ${active ? 'border-nw bg-nw/5' : b.chapters.length ? 'border-neutral-200' : 'border-neutral-200 opacity-50'}`}
                    >
                      {b.cover ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img src={b.cover} alt="" width={160} height={226} loading="lazy" decoding="async" className="h-9 w-7 rounded border border-neutral-200 object-cover" />
                      ) : (
                        <span className="h-9 w-7 rounded border border-dashed border-neutral-300" />
                      )}
                      <span className="min-w-0">
                        <span className="block truncate text-[12px] font-semibold text-neutral-800">{kindLabel(b.kind)}</span>
                        <span className="block text-[11px] text-neutral-500">{b.level}</span>
                      </span>
                    </button>
                  )
                })}
              </div>

              <div className={`my-3 border-t border-neutral-200 pt-3 text-[12px] font-semibold text-neutral-400 ${lc}`}>{t('contents')}</div>
              <div className="mb-1 text-[11px] font-semibold uppercase tracking-wide text-neutral-500">
                {kindLabel(library.find((b) => b.id === page.book)?.kind)} · {level}
              </div>
              <OfflineBookSummary book={page.book} lang={lang ?? 'de'} className="mb-2" />
              <div className="space-y-1">
                {chapters.map((c) => {
                  const list = pageChapters.filter((x) => x.chapter === c.n).map((x) => x.printed)
                  if (list.length === 0) return null
                  const meta = library.find((b) => b.id === page.book)?.chapters.find((x) => x.n === c.n)
                  const current = (page.part ?? page.chapter) === c.n
                  return (
                    <div key={c.n} className={`flex items-center gap-1 rounded-lg pr-1.5 ${current ? 'bg-nw/10' : ''}`}>
                      <button
                        onClick={() => { setNavOpen(false); if (c.first !== page.printed) go(c.first) }}
                        className="flex min-w-0 flex-1 items-center gap-3 px-2 py-2 text-left"
                      >
                        <span className={`grid h-7 w-7 shrink-0 place-items-center rounded-full border text-[12px] font-bold ${current ? 'border-nw bg-nw text-white' : 'border-neutral-300 text-neutral-600'}`}>
                          {c.n === 0 ? '–' : Number.isInteger(c.n) ? c.n : '★'}
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-[13px] text-neutral-800">
                            {c.n === 0 ? (meta?.title ?? '') : Number.isInteger(c.n) ? t('lesson', { n: c.n }) : t('platform')} {c.n !== 0 && meta?.title ? `· ${meta.title}` : ''}
                          </span>
                        </span>
                        <span className="shrink-0 text-[11px] text-neutral-500">{list[0]}–{list[list.length - 1]}</span>
                      </button>
                      <OfflineLessonButton book={page.book} n={String(c.n)} lang={lang ?? 'de'} />
                    </div>
                  )
                })}
              </div>

              {/* The user guide used to sit in the profile panel; it lives here
                  now that the panel is the account. */}
              <div className="mt-3 border-t border-neutral-200 pt-2">
                <button onClick={() => { setNavOpen(false); router.push('/hilfe/') }} className="flex w-full items-center justify-between rounded-lg px-2 py-2 text-left text-[13px] text-neutral-700">
                  <span className={lc}>{t('guide')}</span><span className="text-neutral-400">›</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {profileOpen && (
        <div className="fixed inset-0 z-40" role="dialog" aria-label={ta('profile')}>
          <div className="absolute inset-0 bg-black/30" onClick={() => setProfileOpen(false)} />
          <div className="absolute bottom-[92px] left-1/2 max-h-[72vh] w-[94vw] max-w-[520px] -translate-x-1/2 overflow-y-auto rounded-2xl border border-neutral-200 bg-white p-4 shadow-2xl">
            <div className="mb-3 flex items-center justify-between">
              <span className={`text-[15px] font-semibold text-neutral-800 ${lc}`}>{t('profile')}</span>
              <button onClick={() => setProfileOpen(false)} aria-label={ta('close')} className="text-lg text-neutral-500">×</button>
            </div>
            <ProfileAccount lang={lang ?? 'de'} />
            <div className="mb-3 border-t border-neutral-200 pt-2">
              <div className={`mb-1 text-[12px] font-semibold text-neutral-400 ${lc}`}>{t('settings')}</div>
              <div className="flex items-center justify-between py-2">
                <span className={`text-[13px] text-neutral-700 ${lc}`}>{t('soundRow')}</span>
                <button
                  onClick={() => { const on = !sound; setSound(on); setSoundOn(on) }}
                  aria-label={ta('soundAria')}
                  aria-pressed={sound}
                  className={`relative h-6 w-11 rounded-full transition-colors ${sound ? 'bg-nw' : 'bg-neutral-300'}`}
                >
                  <span className={`absolute top-0.5 h-5 w-5 rounded-full bg-white transition-all ${sound ? 'left-[22px]' : 'left-0.5'}`} />
                </button>
              </div>
              <div className="flex items-center justify-between py-2">
                <span className={`text-[13px] text-neutral-700 ${lc}`}>{t('autoplayRow')}</span>
                <button
                  onClick={() => { const on = !ap; setAutoplay(on); setAp(on); if (!on) { speakTok.current++; try { pron.current?.pause(); window.speechSynthesis.cancel() } catch {} } }}
                  aria-label={ta('autoplayAria')}
                  aria-pressed={ap}
                  className={`relative h-6 w-11 rounded-full transition-colors ${ap ? 'bg-nw' : 'bg-neutral-300'}`}
                >
                  <span className={`absolute top-0.5 h-5 w-5 rounded-full bg-white transition-all ${ap ? 'left-[22px]' : 'left-0.5'}`} />
                </button>
              </div>
              <div className="flex items-center justify-between py-2">
                <span className={`text-[13px] text-neutral-700 ${lc}`}>{t('feedbackRow')}</span>
                <button
                  onClick={() => { const on = !fb; setFeedback(on); setFb(on) }}
                  aria-label={ta('feedbackAria')}
                  aria-pressed={fb}
                  className={`relative h-6 w-11 rounded-full transition-colors ${fb ? 'bg-nw' : 'bg-neutral-300'}`}
                >
                  <span className={`absolute top-0.5 h-5 w-5 rounded-full bg-white transition-all ${fb ? 'left-[22px]' : 'left-0.5'}`} />
                </button>
              </div>
              <div className="py-2">
                <div className={`mb-1 text-[12px] font-semibold text-neutral-400 ${lc}`}>{t('language')}</div>
                <div className="flex gap-2" role="group" aria-label={ta('language')}>
                  {LANGS.map((l) => (
                    <button
                      key={l}
                      type="button"
                      onClick={() => setLang(l)}
                      aria-pressed={lang === l}
                      lang={l}
                      className={`h-11 flex-1 rounded-lg border text-center text-[13px] ${l === 'ar' ? 'ar' : ''} ${lang === l ? 'border-nw bg-nw/5 font-semibold text-nw' : 'border-neutral-300 text-neutral-600'}`}
                    >
                      {l === 'de' ? 'Deutsch' : l === 'en' ? 'English' : 'العربية'}
                    </button>
                  ))}
                </div>
                {/* the language a tapped word is explained in, independent of the
                    interface: Arabic is the curated gloss that ships with the pages,
                    English and German come from the machine translation */}
                <div className={`mb-1 mt-3 text-[12px] font-semibold text-neutral-400 ${lc}`}>{t('meaningLang')}</div>
                <div className="flex gap-2" role="group" aria-label={ta('meaningLang')}>
                  {(['ar', 'en', 'de'] as MeaningLang[]).map((l) => (
                    <button
                      key={l}
                      type="button"
                      onClick={() => setMeaningLang(l)}
                      aria-pressed={meaningLang === l}
                      lang={l}
                      className={`h-11 flex-1 rounded-lg border text-center text-[13px] ${l === 'ar' ? 'ar' : ''} ${meaningLang === l ? 'border-nw bg-nw/5 font-semibold text-nw' : 'border-neutral-300 text-neutral-600'}`}
                    >
                      {l === 'de' ? 'Deutsch' : l === 'en' ? 'English' : 'العربية'}
                    </button>
                  ))}
                </div>
              </div>
            </div>

          </div>
        </div>
      )}

      {pagesOpen && (
        <div className="fixed inset-0 z-40" role="dialog" aria-label={ta('pagePick')}>
          <div className="absolute inset-0 bg-black/20" onClick={() => setPagesOpen(false)} />
          <div className="absolute bottom-[120px] left-1/2 max-h-[55vh] w-[94vw] max-w-[560px] -translate-x-1/2 overflow-y-auto rounded-2xl border border-neutral-200 bg-white p-3 shadow-2xl">
            <div className="mb-2 flex items-center justify-between">
              <span className={`text-[13px] font-semibold text-neutral-700 ${lc}`}>{t('pagePick')}</span>
              <button onClick={() => setPagesOpen(false)} aria-label={ta('close')} className="text-lg text-neutral-500">×</button>
            </div>
            <div className="grid grid-cols-6 gap-1.5">
              {pages.map((n) => (
                <button
                  key={n}
                  ref={n === page.printed ? currentPageRef : undefined}
                  onClick={() => { setPagesOpen(false); if (n !== page.printed) go(n) }}
                  className={`rounded-md border py-2 text-[13px] ${n === page.printed ? 'border-nw bg-nw text-white' : 'border-neutral-200 text-neutral-600'}`}
                >
                  {n}
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      <span className="hidden">{total}</span>
    </div>
  )
}

const fmt = (s: number) => {
  const m = Math.floor(s / 60)
  const r = Math.floor(s % 60)
  return `${m}:${String(r).padStart(2, '0')}`
}

function MatchLayer({
  matching, W, H, answers, results, onPair, t,
}: {
  matching: ScanPage['matchings'][number]
  W: number
  H: number
  answers: Answers
  results: Results
  onPair: (i: number, value: string) => void
  t: (k: Key, params?: Record<string, string | number>) => string
}) {
  const [active, setActive] = useState<number | null>(null)
  const colors = ['#e11d48', '#0284c7', '#059669', '#d97706', '#7c3aed', '#0d9488']
  const lineFor = (i: number) => {
    const target = answers[`${matching.id}-${i}`]
    if (target === undefined) return null
    const r = matching.right.findIndex((x) => x.text === target)
    if (r < 0) return null
    const L = matching.left[i]
    const R = matching.right[r]
    const ok = results[`${matching.id}-${i}`]
    return {
      x1: L.x + L.w, y1: L.y + L.h / 2, x2: R.x, y2: R.y + R.h / 2,
      color: ok === undefined ? colors[i % colors.length] : ok ? '#059669' : '#e11d48',
    }
  }
  return (
    <>
      <svg className="pointer-events-none absolute inset-0 h-full w-full" viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none">
        {matching.left.map((_, i) => {
          const l = lineFor(i)
          return l ? <line key={i} x1={l.x1} y1={l.y1} x2={l.x2} y2={l.y2} stroke={l.color} strokeWidth={3} strokeLinecap="round" /> : null
        })}
      </svg>
      {matching.left.map((it, i) => (
        <span key={`l-${i}`}>
          {it.control && active === i && (
            <span className="pointer-events-none absolute rounded bg-sky-200/50 ring-2 ring-sky-400" style={{ left: pct(it.x, W), top: pct(it.y, H), width: pct(it.w, W), height: pct(it.h, H) }} />
          )}
          <button
            onClick={(e) => { e.stopPropagation(); setActive(i); playTap() }}
            className={`absolute rounded ${!it.control && active === i ? 'bg-sky-200/50 ring-2 ring-sky-400' : 'hover:bg-sky-100/50'}`}
            style={it.control
              ? { left: pct(it.control.x, W), top: pct(it.control.y, H), width: pct(it.control.w, W), height: pct(it.control.h, H) }
              : { left: pct(it.x, W), top: pct(it.y, H), width: pct(it.w, W), height: pct(it.h, H) }}
            aria-label={t('question', { t: it.text })}
          />
        </span>
      ))}
      {matching.right.map((it, r) => (
        <button
          key={`r-${r}`}
          onClick={(e) => { e.stopPropagation(); if (active !== null) { onPair(active, it.text); setActive(null) } }}
          className="absolute rounded hover:bg-sky-100/50"
          style={it.control
            ? { left: pct(it.control.x, W), top: pct(it.control.y, H), width: pct(it.control.w, W), height: pct(it.control.h, H) }
            : { left: pct(it.x, W), top: pct(it.y, H), width: pct(it.w, W), height: pct(it.h, H) }}
          aria-label={t('answer', { t: it.text })}
        />
      ))}
    </>
  )
}
