/** ElevenLabs speech from the netzwerky-tts Worker, the fallback between the book's own
 *  recordings and the device voice. The keys live on the Worker as Cloudflare secrets;
 *  nothing here holds or sees one. Set NEXT_PUBLIC_TTS_BASE to an empty string to turn
 *  the fallback off (the reader then goes straight from a missing clip to the device voice). */
export const TTS_BASE = (
  process.env.NEXT_PUBLIC_TTS_BASE ?? 'https://netzwerky-tts.hnz.workers.dev'
).replace(/\/+$/, '')

/** The Worker refuses a request over 500 characters (413), so a long popup text is cut here
 *  first: a cut sentence still gets audio, and the reader never sees a refusal it caused itself.
 *  The allowlist build imports this, because the cut is what the Worker is asked for. */
export const MAX_SPOKEN_CHARS = 400

export function ttsUrl(text: string): string | null {
  const t = text.replace(/\s+/g, ' ').trim().slice(0, MAX_SPOKEN_CHARS)
  if (!TTS_BASE || !t) return null
  return `${TTS_BASE}/tts?text=${encodeURIComponent(t)}`
}
