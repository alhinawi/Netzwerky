export type Chapter = { n: number | string; title: string; pages: string; grammar: string; ar: string }
export type Book = {
  id: string
  level: 'A1' | 'A2' | 'B1'
  kind: 'Kursbuch' | 'Übungsbuch' | 'Glossar'
  title: string
  chapters: Chapter[]
  ready: boolean
  note?: string
  /** thumbnail for the book picker when the book has no scanned page yet */
  cover?: string
  /** default entry page: the first lesson page. Front matter (cover, imprint, contents) stays in the book, reached by paging back or the chapter menu. */
  firstPage?: number
}

const a1kb: Chapter[] = [
  { n: 0, title: 'Umschlag & Inhalt', pages: '1–7', grammar: 'Umschlag, Impressum, Inhaltsverzeichnis', ar: 'الغلاف والمحتوى' },
  { n: 1, title: 'Guten Tag!', pages: '8–17', grammar: 'W-Frage · Aussagesatz · Verben und Personalpronomen', ar: 'التحيات والتعريف بالنفس' },
  { n: 2, title: 'Freunde, Kollegen und ich', pages: '18–27', grammar: 'unregelmäßige Verben · Artikel: der, das, die · haben und sein', ar: 'الأصدقاء والزملاء' },
  { n: 3, title: 'In Hamburg', pages: '28–37', grammar: 'unbestimmter Artikel · kein, keine · Imperativ mit Sie', ar: 'في هامبورج' },
  { n: 'P1', title: 'Plattform 1', pages: '38–43', grammar: 'wiederholen und trainieren', ar: 'مراجعة' },
  { n: 4, title: 'Guten Appetit!', pages: '44–53', grammar: 'Akkusativ · Verben mit Akkusativ · mögen und möchten', ar: 'بالهنا والشفا' },
  { n: 5, title: 'Alltag und Familie', pages: '54–63', grammar: 'Possessivartikel · Modalverben · Satzklammer', ar: 'اليوميات والعيلة' },
  { n: 6, title: 'Zeit mit Freunden', pages: '64–73', grammar: 'Temporalangaben · trennbare Verben · Personalpronomen im Akkusativ', ar: 'وقت مع الأصحاب' },
  { n: 'P2', title: 'Plattform 2', pages: '74–79', grammar: 'wiederholen und trainieren', ar: 'مراجعة' },
  { n: 7, title: 'Arbeitsalltag', pages: '80–89', grammar: 'Sätze verbinden · Artikel im Dativ · Präposition mit Dativ', ar: 'يوم العمل' },
  { n: 8, title: 'Fit und gesund', pages: '90–99', grammar: 'Imperativ mit du, ihr und Sie · Modalverben sollen, müssen, dürfen', ar: 'الصحة والرشاقة' },
  { n: 9, title: 'Meine Wohnung', pages: '100–109', grammar: 'sein + Adjektiv · Präposition in + Akkusativ · Wechselpräpositionen mit Dativ', ar: 'شقتي' },
  { n: 'P3', title: 'Plattform 3', pages: '110–115', grammar: 'wiederholen und trainieren', ar: 'مراجعة' },
  { n: 10, title: 'Studium und Beruf', pages: '116–125', grammar: 'Perfekt: Satzklammer · Partizip II · Perfekt mit haben und sein', ar: 'الدراسة والشغل' },
  { n: 11, title: 'Die Jacke gefällt mir!', pages: '126–135', grammar: 'Welcher? Welches? Welche? · Personalpronomen im Dativ', ar: 'الجاكيت عاجبني' },
  { n: 12, title: 'Ab in den Urlaub!', pages: '136–145', grammar: 'Pronomen man · Sätze verbinden: denn · Präpositionen mit Dativ', ar: 'يلا في إجازة' },
  { n: 'P4', title: 'Plattform 4', pages: '146–151', grammar: 'wiederholen und trainieren', ar: 'مراجعة' },
  { n: 13, title: 'Anhang', pages: '152–175', grammar: 'Grammatikübersicht · unregelmäßige Verben · alphabetische Wortliste · Quellenverzeichnis', ar: 'الملحق' },
]

const a2kb: Chapter[] = [
  { n: 1, title: 'Und was machst du?', pages: '8–17', grammar: 'Genitiv: Name + s · Wiederholung: Perfekt · Nebensatz mit weil', ar: 'إيه اللي بتعمله؟' },
  { n: 2, title: 'Nach der Schulzeit', pages: '18–27', grammar: 'Modalverben im Präteritum · Wiederholung: Artikel · Possessivartikel im Dativ', ar: 'بعد المدرسة' },
  { n: 3, title: 'Immer online?', pages: '28–37', grammar: 'Adjektive: Komparativ und Superlativ · Vergleiche mit als und wie · Nebensatz mit dass', ar: 'دايمًا أونلاين؟' },
  { n: 'P1', title: 'Plattform 1', pages: '38–43', grammar: 'wiederholen und trainieren', ar: 'مراجعة' },
  { n: 4, title: 'Große und kleine Gefühle', pages: '44–53', grammar: 'Nebensatz mit wenn · reflexive Verben', ar: 'مشاعر كبيرة وصغيرة' },
  { n: 5, title: 'Leben in der Stadt', pages: '54–63', grammar: 'Adjektive nach dem bestimmten Artikel · Präpositionen ohne + Akkusativ und mit + Dativ · Konjunktiv II: könnte', ar: 'الحياة في المدينة' },
  { n: 6, title: 'Arbeitswelten', pages: '64–73', grammar: 'Adjektive nach dem unbestimmten Artikel · werden', ar: 'عوالم الشغل' },
  { n: 'P2', title: 'Plattform 2', pages: '74–79', grammar: 'wiederholen und trainieren', ar: 'مراجعة' },
  { n: 7, title: 'Ganz schön mobil', pages: '80–89', grammar: 'indirekte Fragesätze: W-Fragen und Ja/Nein-Fragen mit ob · Ortsangaben: Präpositionen', ar: 'موبايل خالص' },
  { n: 8, title: 'Gelernt ist gelernt!', pages: '90–99', grammar: 'Konjunktiv II: sollte (Ratschläge) · Interrogativartikel Was für ein(e)?', ar: 'اللي اتعلمته اتعلمته' },
  { n: 9, title: 'Sportlich, sportlich', pages: '100–109', grammar: 'Sätze verbinden: deshalb, trotzdem · Verben mit Dativ und Akkusativ', ar: 'رياضة رياضة' },
  { n: 'P3', title: 'Plattform 3', pages: '110–115', grammar: 'wiederholen und trainieren', ar: 'مراجعة' },
  { n: 10, title: 'Zusammen leben', pages: '116–125', grammar: 'Wechselpräpositionen · Positions- und Richtungsverben · Nebensatz mit als und wenn', ar: 'عيشة سوا' },
  { n: 11, title: 'Wie die Zeit vergeht!', pages: '126–135', grammar: 'Konjunktiv II · Verben mit Präposition · W-Fragen mit Präposition', ar: 'الوقت بيمر بسرعة' },
  { n: 12, title: 'Gute Unterhaltung!', pages: '136–145', grammar: 'Indefinitpronomen · Relativsätze im Nominativ und Akkusativ', ar: 'تسلية حلوة' },
  { n: 'P4', title: 'Plattform 4', pages: '146–151', grammar: 'wiederholen und trainieren', ar: 'مراجعة' },
  { n: 13, title: 'Anhang', pages: '152–178', grammar: 'Grammatikübersicht · unregelmäßige Verben · alphabetische Wortliste · Quellenverzeichnis', ar: 'الملحق' },
]

const b1kb: Chapter[] = [
  { n: 0, title: 'Umschlag & Inhalt', pages: '1–7', grammar: 'Umschlag, Impressum, Inhaltsverzeichnis', ar: 'الغلاف والمحتوى' },
  { n: 1, title: 'Gute Reise!', pages: '8–17', grammar: 'Infinitiv mit zu · Nebensatz mit da/weil · Nebensatz obwohl', ar: 'رحلة سعيدة!' },
  { n: 2, title: 'Das ist ja praktisch!', pages: '18–27', grammar: 'Verb lassen · Folgen ausdrücken: deshalb/daher/sodass · Genitiv · wegen/trotz + Genitiv', ar: 'ده عملي جدًا!' },
  { n: 3, title: 'Veränderungen', pages: '28–37', grammar: 'Präteritum · Zeitangaben: Präpositionen mit Dativ und Genitiv', ar: 'تغييرات' },
  { n: 'P1', title: 'Plattform 1', pages: '38–43', grammar: 'wiederholen und trainieren', ar: 'مراجعة' },
  { n: 4, title: 'Arbeitswelt', pages: '44–53', grammar: 'Konjunktiv II · irreale Bedingungssätze · Pronomen und Pronominaladverbien · Verben mit Präposition und Nebensatz', ar: 'عالم الشغل' },
  { n: 5, title: 'Umweltfreundlich?', pages: '54–63', grammar: 'Komparativ und Superlativ vor Nomen · Nebensatz mit damit und um … zu', ar: 'صديق للبيئة؟' },
  { n: 6, title: 'Blick nach vorn', pages: '64–73', grammar: 'Futur I · n-Deklination · Relativsätze im Dativ und mit Präposition', ar: 'بص لقدام' },
  { n: 'P2', title: 'Plattform 2', pages: '74–79', grammar: 'wiederholen und trainieren', ar: 'مراجعة' },
  { n: 7, title: 'Zwischenmenschliches', pages: '80–89', grammar: 'Plusquamperfekt · temporale Nebensätze: bevor, bis, nachdem, seit/seitdem, während', ar: 'علاقات إنسانية' },
  { n: 8, title: 'Rund um Körper und Geist', pages: '90–99', grammar: 'nicht/kein/nur + brauchen + zu + Infinitiv · Reflexivpronomen im Akkusativ und Dativ · zweiteilige Konnektoren', ar: 'الجسم والعقل' },
  { n: 9, title: 'Kunststücke', pages: '100–109', grammar: 'Stellung von nicht im Satz · Adjektive ohne Artikel', ar: 'فنون وشطارة' },
  { n: 'P3', title: 'Plattform 3', pages: '110–115', grammar: 'wiederholen und trainieren', ar: 'مراجعة' },
  { n: 10, title: 'Miteinander', pages: '116–125', grammar: 'Passiv Präsens, Präteritum und Perfekt · Passiv mit Modalverb', ar: 'مع بعض' },
  { n: 11, title: 'Stadt, Land, Fluss', pages: '126–135', grammar: 'Artikelwörter als Pronomen · irgendein/-eine/-welche · Adjektive als Nomen · Relativsätze mit was und wo', ar: 'مدينة وبلد ونهر' },
  { n: 12, title: 'Geld regiert die Welt?', pages: '136–145', grammar: 'Sätze mit je …, desto/umso … · Partizip II als Adjektiv · Partizip I als Adjektiv', ar: 'الفلوس بتحكم العالم؟' },
  { n: 'P4', title: 'Plattform 4', pages: '146–151', grammar: 'wiederholen und trainieren', ar: 'مراجعة' },
  { n: 13, title: 'Anhang', pages: '152–176', grammar: 'Grammatikübersicht · unregelmäßige Verben · Verben mit Präposition · reflexive Verben · Quellenverzeichnis', ar: 'الملحق' },
]

const a2ab: Chapter[] = [
  { n: 0, title: 'Titel & Inhalt', pages: '1–5', grammar: 'Umschlag, Inhaltsverzeichnis', ar: 'الغلاف والمحتوى' },
  { n: 1, title: 'Und was machst du?', pages: '6–17', grammar: 'Vorstellen · über Vergangenes berichten · sich verabreden', ar: 'إيه اللي بتعمله؟' },
  { n: 2, title: 'Nach der Schulzeit', pages: '18–29', grammar: 'über die Schulzeit sprechen · Meinung sagen · eine Mail schreiben', ar: 'بعد المدرسة' },
  { n: 3, title: 'Immer online?', pages: '30–41', grammar: 'über Medien sprechen · Vergleiche · Kommentare verstehen', ar: 'دايمًا أونلاين؟' },
  { n: 'P1', title: 'Prüfungstraining 1', pages: '42–45', grammar: 'prüfen und trainieren', ar: 'تدريب على الامتحان' },
  { n: 4, title: 'Große und kleine Gefühle', pages: '46–57', grammar: 'über Gefühle sprechen · Glückwünsche · auf Einladungen reagieren', ar: 'مشاعر كبيرة وصغيرة' },
  { n: 5, title: 'Leben in der Stadt', pages: '58–69', grammar: 'Bilder beschreiben · Stellenanzeigen · höflich bitten', ar: 'الحياة في المدينة' },
  { n: 6, title: 'Arbeitswelten', pages: '70–81', grammar: 'über Arbeit und Freizeit sprechen · Durchsagen verstehen', ar: 'عوالم الشغل' },
  { n: 'P2', title: 'Prüfungstraining 2', pages: '82–85', grammar: 'prüfen und trainieren', ar: 'تدريب على الامتحان' },
  { n: 7, title: 'Ganz schön mobil', pages: '86–97', grammar: 'Gespräche über Verkehrsmittel verstehen', ar: 'تنقّل على طول' },
  { n: 8, title: 'Gelernt ist gelernt!', pages: '98–109', grammar: 'einen Chat über Lernen verstehen', ar: 'اللي اتعلمته اتعلمته' },
  { n: 9, title: 'Sportlich, sportlich', pages: '110–121', grammar: 'über Sportarten sprechen', ar: 'رياضة رياضة' },
  { n: 'P3', title: 'Prüfungstraining 3', pages: '122–125', grammar: 'prüfen und trainieren', ar: 'تدريب على الامتحان' },
  { n: 10, title: 'Zusammen leben', pages: '126–137', grammar: 'Informationen zur Wohnsituation verstehen und geben', ar: 'نعيش مع بعض' },
  { n: 11, title: 'Wie die Zeit vergeht!', pages: '138–149', grammar: 'über Lebensphasen und Aktivitäten sprechen', ar: 'الوقت بيجري!' },
  { n: 12, title: 'Gute Unterhaltung!', pages: '150–161', grammar: 'ein Partnerinterview machen', ar: 'كلام يسلّي' },
  { n: 'P4', title: 'Prüfungstraining 4', pages: '162–165', grammar: 'prüfen und trainieren', ar: 'تدريب على الامتحان' },
]

const b1ab: Chapter[] = [
  { n: 0, title: 'Umschlag & Inhalt', pages: '1–5', grammar: 'Umschlag, Impressum, Inhaltsverzeichnis', ar: 'الغلاف والمحتوى' },
  { n: 1, title: 'Gute Reise!', pages: '6–17', grammar: 'Nachrichten aus dem Urlaub verstehen · Gespräche über die Reiseplanung verstehen · über Vorlieben und Abneigungen sprechen · Gründe und Gegengründe ausdrücken · eine Geschichte schreiben · Wortbildung – Infinitiv als Nomen', ar: 'رحلة سعيدة!' },
  { n: 2, title: 'Das ist ja praktisch!', pages: '18–29', grammar: 'einen Kommentar über Techniknutzung schreiben · Ansagen auf dem Anrufbeantworter verstehen · Folgen ausdrücken · etwas reklamieren · über Wohnen sprechen · über Werbung sprechen und schreiben · Wortbildung – Nomen mit -er und -erin', ar: 'ده عملي جدًا!' },
  { n: 3, title: 'Veränderungen', pages: '30–41', grammar: 'Texte über Veränderungen verstehen · über Vergangenes berichten · Zeitangaben machen · über gutes Benehmen sprechen · Wortbildung – Komposita I', ar: 'تغييرات' },
  { n: 4, title: 'Arbeitswelt', pages: '42–53', grammar: 'über Berufe sprechen und schreiben · Gespräche bei der Arbeit verstehen · Irreales ausdrücken · sich entschuldigen · einen Lebenslauf schreiben · am Telefon nach Informationen fragen · Wortbildung – Komposita II', ar: 'عالم الشغل' },
  { n: 5, title: 'Umweltfreundlich?', pages: '54–55', grammar: 'über Umwelt und Ressourcen sprechen · Informationen über den ökologischen Fußabdruck verstehen', ar: 'الاستدامة' },
]

const a1ab: Chapter[] = [
  { n: 1, title: 'Guten Tag!', pages: '7–17', grammar: 'grüßen, sich vorstellen, nach dem Befinden fragen · W-Frage · Aussagesatz', ar: 'التحيات والتعريف بالنفس' },
  { n: 2, title: 'Freunde, Kollegen und ich', pages: '18–31', grammar: 'unregelmäßige Verben · Artikel · haben und sein', ar: 'الأصدقاء والزملاء' },
  { n: 3, title: 'In Hamburg', pages: '32–41', grammar: 'unbestimmter Artikel · kein, keine · Imperativ mit Sie', ar: 'في هامبورج' },
  { n: 'P1', title: 'Plattform 1', pages: '42–45', grammar: 'wiederholen und trainieren', ar: 'مراجعة' },
  { n: 4, title: 'Guten Appetit!', pages: '46–57', grammar: 'Akkusativ · Verben mit Akkusativ · mögen und möchten', ar: 'بالهنا والشفا' },
  { n: 5, title: 'Alltag und Familie', pages: '58–69', grammar: 'Possessivartikel · Modalverben · Satzklammer', ar: 'اليوميات والعيلة' },
  { n: 6, title: 'Zeit mit Freunden', pages: '70–78', grammar: 'Temporalangaben · trennbare Verben', ar: 'وقت مع الأصحاب' },
]

const empty = (level: string): Chapter[] => [
  { n: 1, title: 'Kapitel 1', pages: '—', grammar: 'in Vorbereitung', ar: 'قيد التجهيز' },
]

/** The Glossar prints one chapter per Kursbuch chapter, so its titles, grammar and
 *  Arabic come from the Kursbuch's own chapter list; only the page ranges differ,
 *  and those are the Glossar PDF's own pages. */
const glossarChapters = (src: Chapter[], starts: Record<number, number>, last: number): Chapter[] => {
  const ns = Object.keys(starts).map(Number).sort((a, b) => a - b)
  return ns.map((n, i) => {
    const hit = src.find((c) => c.n === n)
    const end = i + 1 < ns.length ? starts[ns[i + 1]] - 1 : last
    return { n, title: hit?.title ?? `Kapitel ${n}`, pages: `${starts[n]}–${end}`, grammar: hit?.grammar ?? '', ar: hit?.ar ?? '' }
  })
}

const glossarA1 = glossarChapters(a1kb, { 1: 1, 2: 6, 3: 13, 4: 17, 5: 22, 6: 26, 7: 30, 8: 34, 9: 38, 10: 42, 11: 45, 12: 49 }, 53)
const glossarA2 = glossarChapters(a2kb, { 1: 1, 2: 3, 3: 5, 4: 8, 5: 11, 6: 13, 7: 16, 8: 19, 9: 23, 10: 26, 11: 29, 12: 30 }, 33)

export const books: Book[] = [
  { id: 'a1-kb', level: 'A1', kind: 'Kursbuch', title: 'Netzwerk neu A1 · Kursbuch', chapters: a1kb, ready: true, note: 'Interaktive Seiten folgen Kapitel für Kapitel — mit Wort-Taps, Lösungen und Audio.', cover: '/pages/a1-kb/001.jpg', firstPage: 8 },
  { id: 'a1-ab', level: 'A1', kind: 'Übungsbuch', title: 'Netzwerk neu A1 · Übungsbuch', chapters: a1ab, ready: true, note: 'Reader – Kapitel 1–6 und Plattform 1 sind lesbar, der Rest des Buchs folgt Kapitel für Kapitel.', cover: '/covers/a1-ab.webp', firstPage: 7 },
  { id: 'a2-kb', level: 'A2', kind: 'Kursbuch', title: 'Netzwerk neu A2 · Kursbuch', chapters: a2kb, ready: true, cover: '/covers/a2-kb.webp', note: 'Interaktive Seiten folgen Kapitel für Kapitel — mit Wort-Taps, Lösungen und Audio.', firstPage: 8 },
  { id: 'a2-ab', level: 'A2', kind: 'Übungsbuch', title: 'Netzwerk neu A2 · Übungsbuch', chapters: a2ab, ready: true, note: 'Reader – Kapitel 1–12 und Prüfungstraining 1–4 sind lesbar. Wort-Taps: Kapitel 1, Seiten 6–10, der Rest folgt. Lösungen und Audio fehlen noch.', cover: '/covers/a2-ab.webp', firstPage: 6 },
  { id: 'b1-kb', level: 'B1', kind: 'Kursbuch', title: 'Netzwerk neu B1 · Kursbuch', chapters: b1kb, ready: true, note: 'Reader – nur Seiten: Kapitel 1–12 und Plattform 1–4 sind lesbar, Wort-Taps, Lösungen und Audio folgen Kapitel für Kapitel.', cover: '/pages/b1-kb/001.jpg', firstPage: 8 },
  { id: 'b1-ab', level: 'B1', kind: 'Übungsbuch', title: 'Netzwerk neu B1 · Übungsbuch', chapters: b1ab, ready: true, note: 'Reader – Kapitel 1–4 und der Anfang von Kapitel 5 sind lesbar, die restlichen Kapitel folgen Kapitel für Kapitel.', cover: '/covers/b1-ab.webp', firstPage: 6 },
  { id: 'glossar-a1', level: 'A1', kind: 'Glossar', title: 'Netzwerk neu A1 · Glossar Deutsch–Arabisch', chapters: glossarA1, ready: true, note: 'Glossar Deutsch–Arabisch von Klett Sprachen, Kapitel für Kapitel. Nur Seiten: keine Wort-Taps, kein Audio.', cover: '/pages/glossar-a1/001.jpg', firstPage: 1 },
  { id: 'glossar-a2', level: 'A2', kind: 'Glossar', title: 'Netzwerk neu A2 · Glossar Deutsch–Arabisch', chapters: glossarA2, ready: true, note: 'Glossar Deutsch–Arabisch von Klett Sprachen, Kapitel für Kapitel. Nur Seiten: keine Wort-Taps, kein Audio.', cover: '/pages/glossar-a2/001.jpg', firstPage: 1 },
]

export const bookById = (id: string) => books.find((b) => b.id === id)
