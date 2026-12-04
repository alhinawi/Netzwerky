'use client'

// The account part of the reader's profile panel: the learner's identity, the
// sign-in form when nobody is signed in, the points the leaderboard counts,
// and the top ten. The panel itself (settings, language, the sidebar rows)
// stays in ScanReader.

import { useEffect, useState } from 'react'
import * as api from '@/lib/auth/api'
import { startProgressSync } from '@/lib/auth/progress-sync'

type Mode = 'login' | 'register'

export default function ProfileAccount({ onSignedIn }: { onSignedIn?: () => void }) {
  const [user, setUser] = useState<api.ApiUser | null>(null)
  const [loading, setLoading] = useState(true)
  const [mode, setMode] = useState<Mode>('login')
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [board, setBoard] = useState<{ top: api.LeaderboardRow[]; me: { rank: number; points: number } | null }>({ top: [], me: null })

  useEffect(() => {
    let live = true
    ;(async () => {
      try {
        const d = await api.me()
        if (live) setUser(d.user)
      } catch {
        if (live) setUser(null)
      }
      try {
        const b = await api.getLeaderboard()
        if (live) setBoard(b)
      } catch {
        /* board stays empty */
      }
      if (live) setLoading(false)
    })()
    return () => {
      live = false
    }
  }, [])

  const afterAuth = async (u: api.ApiUser) => {
    setUser(u)
    try {
      await startProgressSync()
    } catch {
      /* sync retries on the next write */
    }
    try {
      setBoard(await api.getLeaderboard())
    } catch {
      /* board stays as it was */
    }
    onSignedIn?.()
  }

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    setBusy(true)
    setError(null)
    try {
      if (mode === 'register') {
        if (name.trim().length < 2) throw new Error('name')
        if (password.length < 8) throw new Error('password')
        await afterAuth(await api.register(name.trim(), email.trim(), password))
      } else {
        await afterAuth(await api.login(email.trim(), password))
      }
      setPassword('')
    } catch (err) {
      const code = err instanceof Error ? err.message : 'error'
      setError(
        code === 'email_taken'
          ? 'الإيميل ده متسجل قبل كده، جرّب تدخل بيه.'
          : code === 'invalid_credentials'
            ? 'الإيميل أو الباسورد مش مظبوطين.'
            : code === 'name'
              ? 'اكتب اسمك (حرفين على الأقل).'
              : code === 'password'
                ? 'الباسورد لازم ٨ حروف على الأقل.'
                : 'حصلت مشكلة، جرّب تاني.',
      )
    } finally {
      setBusy(false)
    }
  }

  const signOut = async () => {
    await api.logout()
    setUser(null)
    try {
      setBoard(await api.getLeaderboard())
    } catch {
      /* ignore */
    }
  }

  if (loading) return <p className="py-4 text-center text-[12px] text-neutral-500">لحظة…</p>

  if (!user) {
    return (
      <form onSubmit={submit} className="mb-3">
        <div className="mb-2 flex gap-1 rounded-xl bg-neutral-100 p-1 text-[13px]">
          {(['login', 'register'] as Mode[]).map((m) => (
            <button
              key={m}
              type="button"
              onClick={() => {
                setMode(m)
                setError(null)
              }}
              className={`flex-1 rounded-lg py-1.5 font-medium ${mode === m ? 'bg-white shadow-sm' : 'text-neutral-500'}`}
            >
              {m === 'login' ? 'دخول' : 'حساب جديد'}
            </button>
          ))}
        </div>

        {mode === 'register' && (
          <label className="mb-2 block">
            <span className="mb-1 block text-[12px] text-neutral-600">الاسم</span>
            <input value={name} onChange={(e) => setName(e.target.value)} autoComplete="name" className="w-full rounded-xl border border-neutral-300 px-3 py-2 text-[14px] outline-none focus:border-neutral-900" />
          </label>
        )}

        <label className="mb-2 block">
          <span className="mb-1 block text-[12px] text-neutral-600">الإيميل</span>
          <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" dir="ltr" className="w-full rounded-xl border border-neutral-300 px-3 py-2 text-[14px] outline-none focus:border-neutral-900" />
        </label>

        <label className="mb-1 block">
          <span className="mb-1 block text-[12px] text-neutral-600">الباسورد</span>
          <input
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            autoComplete={mode === 'register' ? 'new-password' : 'current-password'}
            dir="ltr"
            className="w-full rounded-xl border border-neutral-300 px-3 py-2 text-[14px] outline-none focus:border-neutral-900"
          />
        </label>

        {error && <p className="mt-2 text-[12px] text-red-600">{error}</p>}

        <button type="submit" disabled={busy} className="mt-2 w-full rounded-xl bg-neutral-900 py-2 text-[14px] font-medium text-white disabled:opacity-50">
          {busy ? '…' : mode === 'login' ? 'دخول' : 'اعمل حساب'}
        </button>

        <p className="mt-2 text-[11px] leading-4 text-neutral-500">الحساب بيحفظ إجاباتك على كل الأجهزة وبيظهرك في لوحة المتصدرين.</p>
      </form>
    )
  }

  const initial = (user.name || '?').trim().charAt(0).toUpperCase()

  return (
    <div className="mb-3">
      <div className="flex flex-col items-center">
        {user.avatar ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={user.avatar} alt="" className="h-14 w-14 rounded-full object-cover" />
        ) : (
          <span className="grid h-14 w-14 place-items-center rounded-full bg-neutral-100 text-[18px] font-bold text-neutral-500">{initial}</span>
        )}
        <span className="mt-2 text-[15px] font-semibold text-neutral-800">{user.name}</span>
        <span className="text-[12px] text-neutral-500" dir="ltr">{user.email}</span>
        <span className="mt-1 flex items-center gap-1 text-[12px] text-neutral-500">
          متزامن على حسابك <span className="inline-block h-2 w-2 rounded-full bg-emerald-500" />
        </span>
      </div>

      <div className="mt-3 grid grid-cols-2 gap-2 text-center">
        <div className="rounded-xl bg-neutral-50 p-2">
          <p className="text-lg font-semibold tabular-nums">{board.me?.points ?? 0}</p>
          <p className="text-[11px] text-neutral-500">نقطة</p>
        </div>
        <div className="rounded-xl bg-neutral-50 p-2">
          <p className="text-lg font-semibold tabular-nums">{board.me ? board.me.rank : '—'}</p>
          <p className="text-[11px] text-neutral-500">ترتيبك</p>
        </div>
      </div>

      <button type="button" onClick={signOut} className="mt-2 w-full rounded-xl border border-neutral-300 py-1.5 text-[13px] font-medium text-neutral-700">
        خروج
      </button>

      <div className="mt-3 border-t border-neutral-200 pt-2">
        <div className="mb-1 text-[12px] font-semibold text-neutral-400">أول ١٠ · Top 10</div>
        {board.top.length === 0 ? (
          <p className="text-[12px] text-neutral-500">لسه محدش على اللوحة.</p>
        ) : (
          <ol className="divide-y divide-neutral-100">
            {board.top.map((r) => (
              <li key={`${r.rank}-${r.name}`} className="flex items-center gap-2 py-1">
                <span className="w-5 text-[12px] tabular-nums text-neutral-400">{r.rank}</span>
                {r.avatar ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={r.avatar} alt="" className="h-6 w-6 rounded-full object-cover" />
                ) : (
                  <span className="flex h-6 w-6 items-center justify-center rounded-full bg-neutral-100 text-[10px] font-semibold text-neutral-600">
                    {r.name.trim().charAt(0).toUpperCase()}
                  </span>
                )}
                <span className="min-w-0 flex-1 truncate text-[12px]">{r.name}</span>
                <span className="text-[12px] tabular-nums text-neutral-500">{r.points}</span>
              </li>
            ))}
          </ol>
        )}
      </div>
    </div>
  )
}
