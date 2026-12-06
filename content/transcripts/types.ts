// Transcript data for the scan reader's listening exercises.
// One JSON file per audio track in content/transcripts/<book>/<track>.json,
// produced in Maha's lane; the reader looks a transcript up from the track it
// is playing.

export type TranscriptSegment = {
  /** start of the segment in seconds */
  start: number
  /** end of the segment in seconds */
  end: number
  /** German line as heard on the track */
  de: string
  /** Egyptian Arabic translation */
  ar: string
  /** how this line's times were obtained: measured against the audio, partial
   *  (from its matched words only), or interpolated (no words matched, so the
   *  panel must not claim it is the line being heard) */
  timing?: 'measured' | 'partial' | 'interpolated'
}

export type Transcript = {
  /** short track id, e.g. "1-003" (the audio file is ..._Audio_1-003.mp3) */
  track: string
  /** book id the track belongs to, e.g. "a2-kb" */
  book: string
  /** printed page the track belongs to */
  page?: number
  /** shown in the panel header, e.g. "Aufgabe 2a (1.1)" */
  label: string
  /** review state of the transcript, when the data carries one */
  status?: string
  /** how the timings were obtained, when the data carries one */
  timing?: string
  segments: TranscriptSegment[]
}
