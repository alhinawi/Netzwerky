'use client'

// The board as its own view: top ten learners by points, the signed-in
// learner's own row, and nothing scattered through the profile panel.
// Fictional starters fill the free slots (see lib/leaderboard-starters).

import { tr, type Lang } from '@/lib/i18n'
import { leaderboardRows, type DisplayRow } from '@/lib/leaderboard-starters'
import type { LeaderboardRow } from '@/lib/auth/api'

const MEDAL_COLORS = ['#c9a227', '#9aa0a6', '#b0773a']

function Medal({ rank }: { rank: number }) {
  return (
    <svg viewBox="0 0 20 20" width="18" height="18" aria-hidden="true" className="shrink-0">
      <circle cx="10" cy="10" r="9" fill={MEDAL_COLORS[rank - 1]} />
      <text x="10" y="14" textAnchor="middle" fontSize="10.5" fontWeight="700" fill="#fff">
        {rank}
      </text>
    </svg>
  )
}

function Avatar({ row }: { row: DisplayRow }) {
  if (row.avatar) {
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img src={row.avatar} alt="" className="h-8 w-8 shrink-0 rounded-full object-cover" />
    )
  }
  return (
    <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-neutral-100 text-[12px] font-semibold text-neutral-600">
      {row.name.trim().charAt(0).toUpperCase()}
    </span>
  )
}

export default function LeaderboardPanel({
  top,
  me,
  own,
  loading,
  unavailable,
  lang,
  onClose,
}: {
  top: LeaderboardRow[]
  me: { rank: number; points: number } | null
  own: { name: string; avatar?: string | null } | null
  loading: boolean
  unavailable: boolean
  lang: Lang
  onClose: () => void
}) {
  const t = (k: Parameters<typeof tr>[1]) => tr(lang, k)
  const rows = loading || unavailable ? [] : leaderboardRows(top, me, own)

  return (
    <div className="fixed inset-0 z-50" role="dialog" aria-label={t('accLeaderboard')}>
      <div className="absolute inset-0 bg-black/30" onClick={onClose} />
      <div className="absolute bottom-[92px] left-1/2 flex max-h-[72vh] w-[94vw] max-w-[520px] -translate-x-1/2 flex-col overflow-hidden rounded-2xl border border-neutral-200 bg-white shadow-2xl">
        <div className="flex items-center justify-between border-b border-neutral-100 px-4 py-3">
          <span className="flex items-center gap-2 text-[15px] font-semibold text-neutral-800">
            <svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M8 21h8M12 17v4M7 4h10v5a5 5 0 0 1-10 0V4Z" />
              <path d="M7 6H4a3 3 0 0 0 3 5M17 6h3a3 3 0 0 1-3 5" />
            </svg>
            {t('accLeaderboard')}
          </span>
          <button type="button" onClick={onClose} aria-label={t('close')} className="text-lg leading-none text-neutral-500">
            ×
          </button>
        </div>

        <div className="min-h-[120px] overflow-y-auto px-4 py-2">
          {loading && (
            <div aria-busy="true" aria-label={t('accLoading')}>
              {Array.from({ length: 6 }).map((_, i) => (
                <div key={i} className="flex items-center gap-3 py-2.5">
                  <span className="h-4 w-4 animate-pulse rounded bg-neutral-100" />
                  <span className="h-8 w-8 animate-pulse rounded-full bg-neutral-100" />
                  <span className="h-3.5 flex-1 animate-pulse rounded bg-neutral-100" />
                  <span className="h-3.5 w-8 animate-pulse rounded bg-neutral-100" />
                </div>
              ))}
            </div>
          )}
          {!loading && unavailable && <p className="py-6 text-center text-[13px] text-neutral-500">{t('accBoardUnavailable')}</p>}
          {!loading && !unavailable && rows.length === 0 && (
            <p className="py-6 text-center text-[13px] text-neutral-500">{t('accBoardEmpty')}</p>
          )}
          {!loading &&
            !unavailable &&
            rows.map((r) => (
              <div key={`${r.rank}-${r.name}`}>
                {r.outside && <div className="my-1 border-t border-dashed border-neutral-200" aria-hidden="true" />}
                <div className={`flex items-center gap-3 rounded-xl px-1.5 py-2 ${r.own ? 'bg-nw-soft' : ''}`}>
                  <span className="w-6 shrink-0 text-center text-[13px] tabular-nums text-neutral-400">
                    {r.rank <= 3 ? <Medal rank={r.rank} /> : r.rank}
                  </span>
                  <Avatar row={r} />
                  <span className={`min-w-0 flex-1 truncate text-[13px] ${r.own ? 'font-semibold text-neutral-900' : 'text-neutral-800'}`}>
                    {r.own ? `${r.name} · ${t('accYou')}` : r.name}
                  </span>
                  <span className="shrink-0 text-[13px] tabular-nums text-neutral-500">
                    {r.points} {t('accPoints')}
                  </span>
                </div>
              </div>
            ))}
        </div>

        <div className="border-t border-neutral-100 px-4 py-2">
          <button type="button" onClick={onClose} className="w-full rounded-xl border border-neutral-300 py-2 text-[13px] font-medium text-neutral-700">
            {t('accBack')}
          </button>
        </div>
      </div>
    </div>
  )
}
