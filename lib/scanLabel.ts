/** Printed exercise labels and item numbers ("A", "b", "1.", "2)", "8a") sit inside the
 *  box text of the scan data, because every box covers what the book page prints. The
 *  popup shows and speaks a sentence on its own, so a leading label is dropped there:
 *  the data, the box geometry and the book view stay exactly as printed.
 *
 *  Only labels that are clearly separated from the sentence are dropped:
 *   - one letter before a capitalised word   "A Meine Hochzeit in Spanien", "b Hören Sie"
 *   - a number with a period or bracket      "1. Woher kommen Sie?", "2) ..."
 *   - an exercise number with a letter       "8a Lesen Sie", "1E Ben lädt"
 *  A bare number is kept: "14 Jahre alt", "9 Stunden" and "1 Jahr" are content, not
 *  labels, and the text alone cannot tell them from an exercise number. A letter before
 *  a lowercase word is kept too: in "A ist an der Uni." the letter is the subject.
 */

const CAPITAL = /^[A-ZÄÖÜ]/
const LETTER = /[A-Za-zÄÖÜäöüß]/
/** an ordinal that names a date, a floor, a rank or an era is content, not a label:
 *  "5. Stock: Alles für den Sport" and "15. Mai" must keep their number */
const ORDINAL_NOUN =
  /^(Januar|Februar|März|April|Mai|Juni|Juli|August|September|Oktober|November|Dezember|Stock|Etage|Obergeschoss|Platz|Jahrhundert|Weltkrieg|Bundesliga|Liga|Klasse)\b/

/** drop a leading exercise label from a German sentence */
export function stripLabel(text: string): string {
  const t = text.trim()
  let m = /^([A-Za-z])[.):]?\s+(\S.*)$/.exec(t)
  if (m && CAPITAL.test(m[2]) && LETTER.test(m[2])) return m[2]
  m = /^(\d{1,2})[.)]\s+(\S.*)$/.exec(t)
  if (m && LETTER.test(m[2]) && !/^\d/.test(m[2]) && !ORDINAL_NOUN.test(m[2])) return m[2]
  m = /^(\d{1,2}[A-Za-z])[.):]?\s+(\S.*)$/.exec(t)
  if (m && CAPITAL.test(m[2]) && LETTER.test(m[2])) return m[2]
  return text
}

const ARABIC = /[\u0600-\u06FF]/

/** drop the same label from the Arabic line: it is written as a Latin letter, an Arabic
 *  letter or a numeral (Arabic-Indic or Latin) in front of the translation */
export function stripLabelAr(ar: string): string {
  const t = ar.trim()
  const rules = [
    /^([A-Za-z])[.):]?\s+(\S.*)$/, // A, b.
    /^([\u0621-\u064A]\u0640?)[.):]?\s+(\S.*)$/, // أ, هـ
    /^([\u0660-\u0669]{1,2}[\u0621-\u064A])[.):]?\s+(\S.*)$/, // ٨ا
    /^([\u0660-\u0669]{1,2})[.):]?\s+(\S.*)$/, // ١.
    /^(\d{1,2}[A-Za-z])[.):]?\s+(\S.*)$/, // 1E
    /^(\d{1,2})[.):]\s+(\S.*)$/, // 1.
  ]
  for (const re of rules) {
    const m = re.exec(t)
    if (m && (ARABIC.test(m[2]) || LETTER.test(m[2])) && !/^\d/.test(m[2])) return m[2]
  }
  return ar
}

/** the sentence popup pair: the Arabic line follows the German one, so it is only
 *  stripped when the German text carried a label */
export function stripSentenceLabels(text: string, ar: string): { text: string; ar: string } {
  const stripped = stripLabel(text)
  return { text: stripped, ar: stripped === text ? ar : stripLabelAr(ar) }
}
