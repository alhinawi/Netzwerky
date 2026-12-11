// Names and screen names in the books are not dictionary words.
//
// a2-kb/103 prints three fans over their comments (Mike07, Tor3000, LeoB.) and the
// books name people all through their pages. A tap on one of those ended on the
// "no entry" line, which reads to a student as the dictionary failing on a word.
//
// Nothing here decides how a word resolves: the reader still asks the glossary
// first and only asks this module when the lookup came back empty. A word with an
// entry never reaches it, so the glossary chain is untouched.

export type NameKind = 'name' | 'handle'

/** a screen name: a letter and a digit in one token (Mike07, Tor3000, ehrlich97).
 *  Exercise and level labels are not screen names: R1, K12, A2, G3, P1, 8b, 6b-c,
 *  2Std. Neither is an all-caps code with digits and no lower case (NP00860717601). */
const isHandle = (t: string) =>
  /[0-9]/.test(t) && /[a-zäöüß]/.test(t) && !/^[0-9]/.test(t) && !/^[A-ZÄÖÜ][0-9]+$/.test(t)

/** a capitalised compound: a lower-case letter running straight into a capital
 *  (LeoB, McDonald, iPhone), or dotted initials (M.V.) — the shapes a printed name
 *  takes when it is written as one token. A hyphen ("Nord-Süd") is a word, not this. */
const isCompound = (t: string) => /\p{Ll}\p{Lu}/u.test(t) || /^\p{Lu}\.\p{Lu}\.?$/u.test(t)

/** the people the books print by name, lower case, taken from the pages themselves:
 *  a2-kb/24-25, a2-kb/8-9, b1-kb/3, /10, /12, /23, /26, /29, /49, /73, a1-kb/1, b1-kb/1.
 *  The five at the end already carry a glossary entry; they are here so a page that
 *  prints one without an entry still reads as a name. */
const NAMES = new Set([
  'angelo', 'anton', 'berger', 'claudia', 'darian', 'defne', 'dengler', 'dominik',
  'eickhoff', 'emma', 'ernst', 'freytag', 'gargamel', 'helen', 'iolanda', 'isabel',
  'julius', 'klett', 'kulprin', 'lamm', 'lawson', 'lena', 'lädke', 'marie', 'matteo',
  'matthias', 'niko', 'nora', 'paolo', 'paul', 'paula', 'richter', 'rusch', 'schmitz',
  'schwab', 'sieber', 'stefanie', 'tanja', 'yilmaz',
  'ben', 'felix', 'julia', 'sebastian', 'vanessa',
])

/** how a tapped token is a name, or null when it is a word to look up */
export function nameKind(tok: string): NameKind | null {
  const t = tok.trim().replace(/^[^\p{L}\p{N}]+/u, '')
  if (!t) return null
  if (isHandle(t)) return 'handle'
  if (isCompound(t)) return 'name'
  return null
}

/** a box that prints a person's name and nothing else: every word is one the books
 *  print as a name ("Defne Yilmaz", "Niko Berger", "Marie") */
export function boxIsName(text: string): boolean {
  const words = text.trim().split(/\s+/)
  if (!words.length || words.length > 3) return false
  return words.every((w) => {
    const k = w.toLowerCase().replace(/[^\p{L}]/gu, '')
    return !!k && NAMES.has(k)
  })
}

/** how a tap on tok inside the box it sits in reads as a name, or null when it is a
 *  word to look up. A name printed alone in its box ("Defne Yilmaz") is a name; a
 *  word that happens to share a name's spelling inside a sentence ("Lamm") is not. */
export function tapName(tok: string, boxText: string): NameKind | null {
  return nameKind(tok) ?? (boxIsName(boxText) ? 'name' : null)
}
