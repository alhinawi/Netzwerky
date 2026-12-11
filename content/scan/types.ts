export type Box = { x: number; y: number; w: number; h: number }

export type ScanWord = Box & {
  id: string
  text: string
  ar: string
  /** a box holding several sentences: each one with its own Arabic, so a tap opens the
      sentence under the finger and never the whole chunk */
  parts?: { text: string; ar: string }[]
}
export type ScanAudio = Box & {
  id: string
  src: string[]
  label: string
  /** one name per entry in `src`, for a spot that lists several recordings: the player
      shows the name of the clip that is playing, so a student can tell the stories apart */
  srcLabels?: string[]
  /** draw the button as a pill with the label inside it (track names on a listening
      exercise), instead of the bare round play glyph */
  pill?: boolean
  /** track file not deployed yet: keep the data, hide the play button until it exists */
  disabled?: boolean
}
export type ScanField = Box & {
  id: string
  group: string
  /** expected answer; leave empty when the official key does not cover the item */
  answer?: string
  /** an item the book leaves open: no official key covers either option, so the reader
      shows it as ungraded and keeps it out of the exercise total (never inferred from a
      missing key: only the boxes marked here are ungraded) */
  ungraded?: boolean
  /** a worked example printed on the page: the book answers it, so the reader never grades
      it and never counts it as an answer the student has to give */
  example?: boolean
  label?: string
  kind?: 'text' | 'select' | 'check'
  options?: string[]
}
export type ScanMatchItem = Box & {
  text: string
  /** when the row also carries tappable text, the matching control shrinks to this rect
      (the printed badge/icon zone) so the word box underneath keeps its gloss */
  control?: Box
}
export type ScanMatching = {
  id: string
  group: string
  left: ScanMatchItem[]
  right: ScanMatchItem[]
  answers: string[]
}
export type ScanSentence = {
  id: string
  text: string
  ar: string
  /** ids of the words that make up the sentence, so a tap can open its sentence */
  words?: string[]
}

export type ScanGroup = { id: string; label: string; ar: string }

export type ScanPage = {
  book: string
  printed: number
  chapter: number
  /** set on Prüfungstraining pages: P1..P4, so they group apart from the chapter before them */
  part?: string
  image: string
  width: number
  height: number
  words: ScanWord[]
  audio: ScanAudio[]
  fields: ScanField[]
  matchings: ScanMatching[]
  groups: ScanGroup[]
  /** whole-sentence translations for the sentence tab in the word popup */
  sentences?: ScanSentence[]
  /** weiße Flecken über handschriftlichen Eintragungen im Scan */
  patches?: Box[]
}
