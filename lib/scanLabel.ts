/** Printed exercise labels and item numbers ("A", "b", "1.", "2)", "8a") sit inside the
 *  box text of the scan data, because every box covers what the book page prints. The
 *  popup shows and speaks a sentence on its own, so a leading label is dropped there:
 *  the data, the box geometry and the book view stay exactly as printed.
 *
 *  Only labels that are clearly separated from the sentence are dropped:
 *   - one letter before a capitalised word   "A Meine Hochzeit in Spanien", "b Hören Sie"
 *   - a number with a period or bracket      "1. Woher kommen Sie?", "2) ..."
 *   - an exercise number with a lowercase letter   "8a Lesen Sie"
 *  Kept on purpose:
 *   - a letter before a lowercase word: in "A ist an der Uni." the letter is the subject
 *   - a letter that starts a compound: "E Mail", "E Post"
 *   - a bare number: "14 Jahre alt", "9 Stunden" and "1 Jahr" are content, not labels
 *   - an ordinal naming a date, floor or rank: "15. Mai", "5. Stock: Alles für den Sport"
 *   - a number with an uppercase letter: "2D", "3D", "4K" and role cards like "1A" cannot
 *     be told apart from an exercise number, so they stay
 */

const CAPITAL = /^[A-ZÄÖÜ]/
const LETTER = /[A-Za-zÄÖÜäöüß]/
const ORDINAL_NOUN =
  /^(Januar|Februar|März|April|Mai|Juni|Juli|August|September|Oktober|November|Dezember|Stock|Etage|Obergeschoss|Platz|Jahrhundert|Weltkrieg|Bundesliga|Liga|Klasse)\b/
/** a single letter that belongs to the first word ("E Mail", "E Post"), not a label */
const COMPOUND = /^[Ee][ .-]?(Mail|Post|Bike|Auto|Scooter|Roller|Gitarre|Tank)\b/i

/** drop a leading exercise label from a German sentence */
export function stripLabel(text: string): string {
  const t = text.trim()
  if (COMPOUND.test(t)) return text
  let m = /^([A-Za-z])[.):]?\s+(\S.*)$/.exec(t)
  if (m && CAPITAL.test(m[2]) && LETTER.test(m[2])) return m[2]
  m = /^(\d{1,2})[.)]\s+(\S.*)$/.exec(t)
  if (m && LETTER.test(m[2]) && !/^\d/.test(m[2]) && !ORDINAL_NOUN.test(m[2])) return m[2]
  m = /^(\d{1,2}[a-z])[.):]?\s+(\S.*)$/.exec(t)
  if (m && CAPITAL.test(m[2]) && LETTER.test(m[2])) return m[2]
  return text
}

const ARABIC = /[\u0600-\u06FF]/
const hasWord = (s: string) => ARABIC.test(s) || LETTER.test(s)

/** drop the same label from the Arabic line: it is written as a Latin letter, an Arabic
 *  letter or a numeral (Arabic-Indic or Latin) with punctuation in front of the translation */
export function stripLabelAr(ar: string): string {
  const t = ar.trim()
  let m = /^([A-Za-z])[.):]?\s+(\S.*)$/.exec(t)
  if (m && hasWord(m[2]) && !/^\d/.test(m[2])) return m[2]
  m = /^([\u0621-\u064A]\u0640?)[.):]?\s+(\S.*)$/.exec(t)
  if (m && m[1] !== '\u0648' && ARABIC.test(m[2]) && !/^\d/.test(m[2])) return m[2]
  m = /^([\u0660-\u0669]{1,2})[.):]\s+(\S.*)$/.exec(t)
  if (m && hasWord(m[2]) && !/^\d/.test(m[2])) return m[2]
  m = /^(\d{1,2})[.):]\s+(\S.*)$/.exec(t)
  if (m && hasWord(m[2]) && !/^\d/.test(m[2])) return m[2]
  return ar
}

/** the sentence popup pair: the Arabic line follows the German one, so it is only
 *  stripped when the German text carried a label */
export function stripSentenceLabels(text: string, ar: string): { text: string; ar: string } {
  const stripped = stripLabel(text)
  return { text: stripped, ar: stripped === text ? ar : stripLabelAr(ar) }
}

/** print furniture left in front of a sentence: "1 a · Die Verabredung" keeps the middle dot
 *  once its label is gone, and a dash or a bullet marks a list item ("- Kennen Sie ...").
 *  The book keeps them; a voice reads them as a pause or a noise, so speech drops them. */
const LEAD_MARK = /^[·•–—-]+(?=\s|$)\s*/

const stripMark = (t: string) => t.replace(LEAD_MARK, '').trim()

/** Speech input: the same strip, plus the label shapes the popup keeps on purpose.
 *  A device voice reading "3 a" or "A" aloud is never wanted, so a leading exercise
 *  number with a single letter ("3 a", "1 A", "(4)", "8a)") goes too, and a box that
 *  is nothing but a label returns '' so the caller stays silent instead of reading it. */
const LABEL_TOKEN = /^(?:[A-Za-z]|\d{1,2}[a-zA-Z]?[.)]?|\(\s*\d{1,2}\s*\))$/

export function stripLabelForSpeech(text: string): string {
  let t = stripLabel(stripMark(text)).trim()
  // only a lone letter after the number is a label ("3 a", "1 A"): "15. Mai" stays content
  const extra = /^(?:\(\s*\d{1,2}\s*\)|\d{1,2}\s*[.)]?\s+[A-Za-z][.)]?)\s+(\S.*)$/.exec(t)
  if (extra && LETTER.test(extra[1]) && !/^\d/.test(extra[1])) t = extra[1].trim()
  t = stripMark(t) // the label can be what was hiding the mark: "1 a · Die Verabredung"
  const tokens = t.split(/\s+/).filter(Boolean)
  // "3 a", "A", "1." and "(4)" are printed labels, not sentences: say nothing
  if (tokens.length && tokens.every((w) => LABEL_TOKEN.test(w))) return ''
  return t
}
