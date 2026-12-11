// Every probe blocks speech synthesis at the browser level before it taps.
// A word tap asks the TTS Worker for audio, and each such request spends ElevenLabs
// characters on the owner's keys, so the request is aborted here and recorded instead.
// Nothing in the app changes: this is the probe refusing the request.
export const TTS_HOST = 'netzwerky-tts.hnz.workers.dev'

export async function blockAudio(context, attempts = []) {
  await context.route('**/*', async (route) => {
    const url = route.request().url()
    if (url.includes(TTS_HOST) || /\/tts\?/.test(url) || /\/api\/tts/.test(url)) {
      attempts.push({ url: url.slice(0, 120), at: Date.now() })
      await route.abort('blockedbyclient')
      return
    }
    await route.continue()
  })
  return attempts
}
