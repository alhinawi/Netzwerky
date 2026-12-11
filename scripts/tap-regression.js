// Live tap regression list for the Netzwerky reader.
//
// Run after EVERY glossary change (scripts/build-glossary.mjs output) and
// every ScanReader popup-semantics change, so new fixes cannot re-break old ones.
//
// How to run (cloud browser):
//   1. acquire a lease, then for every page key in SPECS:
//      navigate to https://netzwerky.pages.dev<PAGE>?cb=<PR-number>  (fresh cache)
//   2. execute-js this whole file in that tab
//   3. every case must come back pass:true — a fail means a regression
const SPECS = {
  // "Es" must be the neuter pronoun, never a tatweel placeholder (PR 157 regression)
  '/read/a1-kb/120/': [
    ['Es', 0.5, 'هو / ده'],
    // "ist" is the verb, natural Egyptian (K4 reviewer round 3)
    ['ist', 0.5, 'هو / ده'],
  ],
  // "zur" gloss is a real preposition gloss, not a fragment (reviewer OK-fixes)
  '/read/a2-kb/19/': [['zur', 0.5, 'إلى / لـ']],
  // preposition "an" without meta text (K4 reviewer)
  '/read/a1-kb/104/': [['an', 0.5, 'على / عند']],
  // modal verbs without the echoed German label (K4 reviewer)
  '/read/a2-kb/156/': [
    ['können', 0.5, 'يقدر'],
    ['werden', 0.5, 'يبقى / يصير'],
  ],
  // Konjunktiv-II forms without 1st-person pronouns (K4 reviewer round 3)
  '/read/a2-kb/27/': [
    ['sollte', 0.5, 'كان المفروض'],
    ['durfte', 0.5, 'كان مسموح'],
  ],
  // haben as a real Arabic gloss (K4 reviewer round 3); the card now carries both
  // senses, possession and the Perfekt auxiliary (QA: "Sie haben verloren")
  '/read/a1-kb/118/': [['haben', 0.5, 'عنده / معاه، وفعل مساعد في الماضي التام']],
  // wählen = choose, not vote (K4 reviewer round 3)
  '/read/a1-kb/174/': [['wählen', 0.5, 'يختار']],
  // a bare hyphen box opens nothing in any mode (reviewer OK-fixes)
  '/read/b1-kb/23/': [['–', 0.5, null, 'none']],
  // "natürlich" clean gloss (reviewer OK-fixes)
  '/read/b1-kb/32/': [['Abend essen wir in einem guten Restaurant - natürlich mit einem leckeren Nachtisch.', 0.58, 'طبعا / طبيعي']],
  // article before a noun is never the separable verb (PR 157)
  '/read/b1-kb/17/': [
    ['ein Gespräch über die Reiseplanung führen', 0.03, 'أداة نكرة'],
    // preposition "mit", not the mitbringen verb fragment (PR 157)
    ['Waren Sie schon mal in ...? / Wie wäre es mit ...? /', 0.84, 'مع / بـ'],
  ],
  // a list marker maps to the number itself, never to a word gloss (PR 152)
  '/read/a1-kb/54/': [['6. Er besucht seine Oma.', 0.03, '٦']],
  // a separable prefix alone at the end of a box is no word gloss (round 4);
  // the labeled sentence opens instead
  '/read/b1-kb/16/': [['Sehen Sie die Szene noch einmal', 0.99, 'شوفوا المشهد كمان مرة. إيه مهام فلوريان هوفمان؟ رتّبوا.', 'sentence']],
  // article + noun: the noun wins (der Hafen -> الميناء)
  '/read/a1-kb/28/': [['der Hafen', 0.5, 'الميناء']],
  // official Klett glossary entry stays reachable
  '/read/a1-kb/111/': [['Ihnen gefällt etwas sehr gut.', 0.21, 'حاجة / شيء ما']],
  // stray scan pipes never leak into a gloss (PR 161 reviewer)
  '/read/b1-kb/21/': [['die Powerbank', 0.5, 'الباور بانك']],
  // a conjugation-table form shows the verb gloss, never the whole row (PR 161 reviewer)
  '/read/b1-kb/27/': [['er/es/sie lässt | sie/Sie lassen', 0.4, 'يترك / يخلّي']],
  // word taps give word-level glosses; an unglossed word opens the labeled sentence,
  // and a tap on a list separator opens nothing (PR 163 reviewer)
  '/read/b1-kb/43/': [
    // the sentence fallback first, then a word tap on the same box: the word
    // lookup must still run (PR 165: the fallback must not flip the global mode)
    ['Die Gedenkstätte Berliner Mauer erinnert', 0.43, 'نصب سور برلين التذكاري بيفكّر بتقسيم ألمانيا ومكانه في وسط', 'sentence'],
    ['Die Gedenkstätte Berliner Mauer erinnert', 0.12, 'النصب التذكاري'],
    // "einem" labeled as Dativ, "Glaskuppel" with the full adjective (reviewer OK-fixes)
    ['Der Checkpoint Charlie war ein Grenzübergang zwischen Ost- und West-Berlin. Mit einem', 0.97, 'أداة نكرة (Dativ)'],
    ['im Bundestag zusehen und in die moderne Glaskuppel gehen. Es lohnt sich: Die Aussicht von der', 0.51, 'القبة الزجاجية'],
  ],
  '/read/b1-kb/28/': [
    ['Berichte über Veränderungen im Leben verstehen |', 0.2, 'التغييرات'],
    ['Berichte über Veränderungen im Leben verstehen |', 0.485, null, 'none'],
  ],
}

// K4 reviewer fixes: word-level glosses, no sentence leaks, numbers as written
SPECS['/read/b1-kb/44/'] = [
  ['Gespräche bei der Arbeit verstehen | Irreales ausdrücken | sich entschuldigen | auf Entschuldigungen reagieren |', 0.05, 'محادثات'],
  ['Begründen Sie Ihre Vermutung.', 0.1, 'يبرّر'],
  ['Frau Mersa, sind Sie zufrieden in Ihrem Beruf?', 0.05, 'السيدة'],
]
SPECS['/read/b1-kb/47/'] = [
  // a track number opens nothing (numbers as written or not at all)
  ['1.33', 0.5, null, 'none'],
  // "(Es)" is no word tap target: the labeled sentence opens instead
  ['(Es) Tut mir (sehr/schrecklich) leid.', 0.05, '(أنا) آسف (جامد/جدا).', 'sentence'],
  // wählen = choose (K4 reviewer round 3)
  ['d Arbeiten Sie zu zweit. Wählen Sie zwei Situationen und planen Sie die Gespräche. Spielen Sie die', 0.27, 'يختار'],
]
SPECS['/read/b1-kb/50/'] = [
  ['Haben Sie denn schon in diesem Bereich', 0.03, 'عندك / عندكم'],
  // a phone number shows its Arabic-Indic digits (reviewer: no empty popup)
  ['0551–893 022 99', 0.1, '٠٥٥١–٨٩٣ ٠٢٢ ٩٩'],
  ['Freie Zeiteinteilung zwischen', 0.1, 'حرة / فاضية'],
  ['Ja, die Stelle ist noch nicht besetzt.', 0.03, 'أيوه، الوظيفة لسه فاضية.', 'sentence'],
]
SPECS['/read/b1-kb/51/'] = [
  ['Gespräch an etwas Positives. Vielen Bewerbern', 0.03, 'محادثة'],
  ['Staus oder andere Verkehrsprobleme. Bei einem', 0.33, 'تاني / تانيين'],
  ['d Welche anderen Tipps zu Vorstellungsgesprächen gibt es? Recherchieren Sie und erstellen Sie in', 0.57, 'فيه'],
  ['Tipps für ein erfolgreiches Vorstellungsgespräch', 0.04, 'نصايح'],
  ['beste Verbindung heraus und denken Sie auch an', 0.05, 'الأفضل'],
  ['üben. Wenn Sie im Gespräch vor lauter Aufregung', 0.34, 'أصحابها. ولو من التوتر في المقابلة', 'sentence'],
]
SPECS['/read/b1-kb/52/'] = [
  ['neue Möglichkeiten durch Technik haben', 0.3, 'إمكانيات / احتمالات'],
  ['Laptop und schnelles Internet brauchen', 0.05, 'اللاب توب / الكمبيوتر المحمول'],
]
SPECS['/read/b1-kb/53/'] = [
  ['Rufen Sie den Personalchef', 0.08, 'كلم مدير الموظفين', 'sentence'],
  ['(Es) Tut mir (sehr/schrecklich) leid.', 0.05, 'متآسف (جدا/أوي).', 'sentence'],
  ['nach Informationen fragen', 0.05, 'بعد / عن'],
  ['Ich würde gern wissen, ...', 0.75, 'يعرف'],
  ['Ich würde gern wissen, ...', 0.2, 'كان هـ'],
]

SPECS['/read/a2-kb/156/'].push(
  // modal verbs without the echoed German label (K4 reviewer round 4)
  ['wollen', 0.5, 'يريد / عايز'],
  ['sollen', 0.5, 'المفروض / لازم'],
)
SPECS['/read/a1-kb/165/'] = [
  // "es" alone is هو / ده (round 4 context rule)
  ['es', 0.5, 'هو / ده'],
  // suffix token of a noun entry opens no popup at all (round 4)
  ['Festspiel, das, -e', 0.93, null, 'none'],
  // fit: short natural gloss, no leftover fragments (round 4)
  ['fit', 0.5, 'فت / لياقة كويسة'],
]
SPECS['/read/a1-kb/125/'] = [
  // "ist" as a perfect-tense auxiliary is not هو / ده: labeled sentence instead (round 4)
  ['fahren – ist gefahren, gehen – ist gegangen, kommen – ist gekommen, …', 0.18, 'يروح – راح، يمشي – مشي، ييجي – جه، …', 'sentence'],
]
SPECS['/read/a2-kb/10/'] = [
  // a separable prefix alone at the end of a box is no word gloss (round 4)
  ['früher dort gelebt und spricht perfekt Spanisch. Wir haben ein', 0.97, 'عاشت هناك زمان وبتتكلم إسباني ممتاز. أجّرنا', 'sentence'],
]
SPECS['/read/a2-kb/166/'] = [
  // glossary cleanup round 4: clean Behinderung gloss, suffix token silent
  ['Behinderung, die, -en 2/7a', 0.1, 'إعاقة جسدية'],
  ['Behinderung, die, -en 2/7a', 0.7, null, 'none'],
]
SPECS['/read/a2-kb/68/'] = [
  // no stray question mark in a word gloss (round 4)
  ['Der Traumberuf?', 0.3, 'وظيفة الحلم'],
]
SPECS['/read/a1-kb/165/'].push(
  // a separable prefix inside a conjugation list gets the verb gloss (round 5)
  ['ein|laden, er lädt ein, hat eingeladen', 0.54, 'يدعو'],
)
SPECS['/read/a1-kb/163/'] = [
  // bestellung: clean short gloss, no repeat or stray fragment (round 5)
  ['Bestellung, die, -en', 0.1, 'طلب / طلبية'],
]
SPECS['/read/b1-kb/44/'].push(
  // formal Ihre: your (polite) first, not only their (round 5)
  ['Begründen Sie Ihre Vermutung.', 0.5, 'بتاعتك / بتاعتكم (حضرتك) / بتاعتهم'],
)
SPECS['/read/a1-kb/162/'] = [
  // akku box gloss stays clean (round 4)
  ['Akku, der, -s', 0.1, 'بطارية قابلة للشحن'],
]

// K5 self-written vocabulary (pp 54-61)
SPECS['/read/b1-kb/54/'] = [
  ['... Trinkwasser verbraucht jeder Mensch in Deutsch-', 0.42, 'بيستهلك'],
  ['1 Trinkwasser', 0.5, 'ماية شرب'],
]
SPECS['/read/b1-kb/59/'] = [
  ['Die SUNNYBAG-Taschen haben einen Akku, damit man das Handy immer aufladen kann.', 0.53, 'بكده / عشان'],
  ['Nebensätze mit damit und um ... zu', 0.1, 'جمل تابعة'],
]
SPECS['/read/b1-kb/60/'] = [
  ['trocken | mild | warm | heiß | es schneit | kalt/kühl | es regnet |', 0.59, 'بينزل تلج'],
  ['2. der Regen:', 0.6, 'المطر'],
]
SPECS['/read/b1-kb/61/'] = [
  ['gibt es inzwischen immer mehr Mitfahrbänke, die auch immer mehr', 0.55, 'ترابيزات ركوب معانا'],
  ['1. „Plogging” bedeutet „beim Joggen aufheben“.', 0.2, 'بلوجينج (جري ولقط زبالة)'],
]

// K5 round 2 reviewer fixes
SPECS['/read/b1-kb/54/'].push(
  // official typo fixed: نسبة مئوية, no stray ن, the بس. box override is gone
  ['Prozent.', 0.5, 'نسبة مئوية'],
  // the printed page number opens nothing (footer box removed)
  ['54', 0.5, null, 'none'],
)
SPECS['/read/b1-kb/59/'].push(
  // zustimmen: يوافق / يؤيد everywhere, no a2-kb box precedence conflict left
  ['die eigene Meinung äußern zustimmen widersprechen', 0.63, 'يوافق / يؤيد'],
  ['neunundfünfzig 59', 0.9, null, 'none'],
)
SPECS['/read/b1-kb/61/'].push(
  // ihrem: clean word gloss, no (Dativ) fragment (word spans are OCR-based, not char-proportional)
  ['b Tauschen Sie Ihre Fragen mit Ihrem Partner / Ihrer Partnerin.', 0.34, 'بتاعته / بتاعتها / بتاعتك'],
  // sendung: gloss with separator
  ['Sendung verpasst?', 0.2, 'برنامج / بث'],
  ['einundsechzig 61', 0.9, null, 'none'],
)
SPECS['/read/a1-kb/120/'].push(
  // gefahren is the participle, not the sentence translation راحت
  ['gefahren', 0.5, 'سافر / اتحرك'],
)
SPECS['/read/b1-kb/58/'] = [
  // hyphenation half of Außenseite (the line starts with ßenseite, SUNNYBAG text)
  ['ßenseite ein Solarpanel haben, um die Sonnenenergie zu nut-', 0.04, 'الناحية الخارجية'],
]

// K5 round 3 reviewer fixes: footer page-number boxes and standalone
// audio-track boxes are gone everywhere (validator gate keeps them out),
// plus the four corrected glosses
SPECS['/read/b1-kb/54/'].push(
  // produktion: clean gloss, no إلنتاج typo, no leaked other-sense text
  ['Liter, wenn man das Wasser für die Produktion von', 0.85, 'إنتاج'],
  ['vierundfünfzig', 0.5, null, 'none'],
)
SPECS['/read/b1-kb/55/'] = [
  // hälfte: alternatives joined by " / "
  ['Rund die Hälfte der Kilometer verbrauchen die', 0.25, 'النصف / الشطر'],
  ['fünfundfünfzig', 0.5, null, 'none'],
]
SPECS['/read/b1-kb/56/'] = [['sechsundfünfzig', 0.5, null, 'none']]
SPECS['/read/b1-kb/57/'] = [['siebenundfünfzig', 0.5, null, 'none']]
SPECS['/read/b1-kb/58/'].push(
  // Waren (goods) not the verb كانوا
  ['können diese Waren dann günstig kaufen. Damit die Waren in', 0.26, 'كانوا / بضاعة / سلع'],
  // den: plain short article gloss, no grammar fragment
  ['Wenn sie den Becher zurückbringen, bekommen sie ihr Geld', 0.17, 'الـ'],
)
SPECS['/read/b1-kb/59/'].push(
  // standalone audio-track box removed, nothing to tap
  ['1.36', 0.5, null, 'none'],
)
SPECS['/read/b1-kb/61/'].push(
  ['1.44', 0.5, null, 'none'],
)
SPECS['/read/a2-kb/10/'].push(['zehn', 0.5, null, 'none'])
SPECS['/read/a2-kb/20/'] = [['zwanzig', 0.5, null, 'none']]
SPECS['/read/a2-kb/33/'] = [['dreiunddreißig', 0.5, null, 'none']]
SPECS['/read/a2-kb/45/'] = [['fünfundvierzig', 0.5, null, 'none']]
SPECS['/read/a2-kb/60/'] = [['sechzig', 0.5, null, 'none']]

// K5 round 3b: leftover footer/track SENTENCES removed (word boxes were
// already gone; the orphan sentences fed labeled-sentence popups)
SPECS['/read/a2-kb/13/'] = [['dreizehn', 0.5, null, 'none']]
SPECS['/read/a2-kb/26/'] = [['sechsundzwanzig', 0.5, null, 'none']]
SPECS['/read/a2-kb/55/'] = [['fünfundfünfzig', 0.5, null, 'none']]
SPECS['/read/a2-kb/57/'] = [['siebenundfünfzig', 0.5, null, 'none']]
SPECS['/read/a2-kb/58/'] = [['achtundfünfzig', 0.5, null, 'none'], ['Wann waren Sie bei einer Behörde, einer Bank oder', 0.15, 'كانوا']]
// Kleidung lives in the sentence box w75 on p56; no standalone noun 'Waren' box exists in a2-kb
SPECS['/read/a2-kb/56/'] = [['bunte Kleidung tragen.', 0.45, 'ملابس']]
SPECS['/read/a2-kb/61/'] = [['einundsechzig', 0.5, null, 'none']]
SPECS['/read/a2-kb/71/'] = [['einundsiebzig', 0.5, null, 'none']]
SPECS['/read/a2-kb/59/'] = [['neunundfünfzig', 0.5, null, 'none']]
SPECS['/read/a2-kb/80/'] = [['2.1', 0.5, null, 'none']]
SPECS['/read/a2-kb/81/'] = [['2.2', 0.5, null, 'none']]
SPECS['/read/a2-kb/82/'] = [['2.3', 0.5, null, 'none']]
SPECS['/read/a2-kb/84/'] = [['2.4', 0.5, null, 'none'], ['2.5', 0.5, null, 'none']]
SPECS['/read/a2-kb/96/'] = [['2.17', 0.5, null, 'none']]
SPECS['/read/a2-kb/97/'] = [['2.18', 0.5, null, 'none']]
SPECS['/read/a2-kb/115/'] = [['2.29', 0.5, null, 'none']]
SPECS['/read/a2-kb/121/'] = [['2.37', 0.5, null, 'none'], ['2.38', 0.5, null, 'none'], ['2.39', 0.5, null, 'none']]
SPECS['/read/a2-kb/122/'] = [['2.40', 0.5, null, 'none'], ['2.41', 0.5, null, 'none']]
SPECS['/read/b1-kb/23/'].push(['1.17', 0.5, null, 'none'])
SPECS['/read/b1-kb/57/'] = [['1.37', 0.5, null, 'none'], ['1.38', 0.5, null, 'none']]

// K5 round 3c: einhundert* footers (generator bug had missed pages 100+)
// and the remaining track boxes with translated ar
SPECS['/read/a2-kb/115/'].push(['einhundertfünfzehn', 0.5, null, 'none'])
SPECS['/read/a2-kb/121/'].push(['einhunderteinundzwanzig', 0.5, null, 'none'])
SPECS['/read/a2-kb/122/'].push(['einhundertzweiundzwanzig', 0.5, null, 'none'])
SPECS['/read/a2-kb/21/'] = [['1.13', 0.5, null, 'none'], ['1.14', 0.5, null, 'none'], ['1.15', 0.5, null, 'none']]
SPECS['/read/a2-kb/22/'] = [['1.16', 0.5, null, 'none']]
SPECS['/read/a2-kb/23/'] = [['1.17', 0.5, null, 'none']]
SPECS['/read/a2-kb/43/'] = [['1.28', 0.5, null, 'none']]
SPECS['/read/a2-kb/138/'] = [['2.52', 0.5, null, 'none']]
SPECS['/read/a2-kb/139/'] = [['2.53', 0.5, null, 'none'], ['2.54', 0.5, null, 'none']]
SPECS['/read/a2-kb/142/'] = [['2.55', 0.5, null, 'none']]
SPECS['/read/a2-kb/149/'] = [['2.56', 0.5, null, 'none'], ['2.57', 0.5, null, 'none']]

// K5 round 3d: einund* unit-1 compounds + digit-word combo footers
SPECS['/read/a2-kb/131/'] = [['einhunderteinunddreißig', 0.5, null, 'none']]
SPECS['/read/a2-kb/141/'] = [['einhunderteinundvierzig', 0.5, null, 'none']]
SPECS['/read/a2-kb/100/'] = [['100 einhundert', 0.5, null, 'none']]
SPECS['/read/a2-kb/150/'] = [['150 einhundertfünfzig', 0.5, null, 'none']]
SPECS['/read/a2-kb/40/'] = [['40 vierzig', 0.5, null, 'none']]
SPECS['/read/a2-kb/21/'].push(['einundzwanzig', 0.5, null, 'none'])
SPECS['/read/b1-kb/21/'] = [['einundzwanzig', 0.5, null, 'none']]
SPECS['/read/b1-kb/31/'] = [['einunddreißig', 0.5, null, 'none']]
SPECS['/read/b1-kb/41/'] = [['einundvierzig', 0.5, null, 'none']]
SPECS['/read/b1-kb/51/'] = [['einundfünfzig', 0.5, null, 'none']]
SPECS['/read/b1-kb/58/'] = [['58 achtundfünfzig', 0.5, null, 'none']]

SPECS['/read/a1-kb/22/'] = [['(ein)tausendzweihundertfünfzig', 0.5, '١٢٥٠']]

// K5 round 4: track ranges with dots/commas/dashes + paren number boxes
SPECS['/read/a1-kb/22/'].push(['(ein)hundert', 0.5, '١٠٠'])
SPECS['/read/a2-kb/77/'] = [['1,5', 0.5, null, 'none']]
SPECS['/read/a2-kb/87/'] = [['2.6-9', 0.5, null, 'none']]
SPECS['/read/a2-kb/91/'] = [['2.10-12', 0.5, null, 'none']]
SPECS['/read/a2-kb/150/'].push(['2.58-59', 0.5, null, 'none'])
SPECS['/read/a2-kb/117/'] = [['2.30–34', 0.5, null, 'none']]
SPECS['/read/a2-kb/137/'] = [['2.47–51', 0.5, null, 'none']]
SPECS['/read/a2-kb/44/'] = [['1.29–31', 0.5, null, 'none']]
SPECS['/read/b1-kb/29/'] = [['1.19-21', 0.5, null, 'none']]
SPECS['/read/b1-kb/60/'] = [['1.40-43', 0.5, null, 'none']]
SPECS['/read/b1-kb/59/'] = [['2.12-13', 0.5, null, 'none']]
SPECS['/read/b1-kb/14/'] = [['1.9–12', 0.5, null, 'none']]
SPECS['/read/b1-kb/46/'] = [['1.27–29', 0.5, null, 'none']]

// reviewer empty-popup fix: digit/dot/dash and marker boxes carry Arabic glosses
SPECS['/read/b1-kb/9/'] = [['1–3', 0.5, '١–٣']]
SPECS['/read/b1-kb/20/'] = [['4–5', 0.5, '٤–٥']]
SPECS['/read/b1-kb/31/'] = [['6-8', 0.5, '٦-٨']]
SPECS['/read/b1-kb/45/'] = [['9–11', 0.5, '٩–١١']]
SPECS['/read/b1-kb/60/'].push(['4) b', 0.2, '٤) ب'])
SPECS['/read/b1-kb/50/'].push(['0551–29 19 39 93', 0.1, '٠٥٥١–٢٩ ١٩ ٣٩ ٩٣'])
SPECS['/read/a2-kb/20/'] = [['1989–1998', 0.5, '١٩٨٩–١٩٩٨']]
SPECS['/read/a2-kb/12/'] = [['10:08', 0.5, '١٠:٠٨']]
SPECS['/read/b1-kb/23/'].push(['B', 0.5, 'ب'])

const cases = SPECS[location.pathname]
if (!cases) return 'no spec for ' + location.pathname
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
const results = []
for (const [label, frac, expect, mode] of cases) {
  const btns = [...document.querySelectorAll('button')]
  const btn = btns.find((b) => (b.getAttribute('aria-label') || '') === label + ' — Bedeutung') || btns.find((b) => (b.getAttribute('aria-label') || '').startsWith(label))
  if (!btn) { results.push({ label, pass: mode === 'none', note: mode === 'none' ? 'box removed, nothing to tap' : 'button not found' }); continue }
  const r = btn.getBoundingClientRect()
  btn.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, clientX: r.left + r.width * frac, clientY: r.top + r.height / 2 }))
  await sleep(1400)
  const pop = document.querySelector('[class*="bg-neutral-900/95"]')
  if (mode === 'none') { results.push({ label, frac, expect: null, pass: !pop }); continue }
  const de = pop ? (pop.querySelector('div.font-semibold') || {}).textContent : null
  const ar = pop ? (pop.querySelector('div.ar') || {}).textContent : null
  const sentTab = pop && [...pop.querySelectorAll('button')].find((b) => b.textContent.trim() === 'جملة')
  const sentActive = Boolean(sentTab && /font-semibold/.test(sentTab.className))
  results.push({ label, frac, de, ar, expect, mode, sentActive, pass: ar === expect && (mode !== 'sentence' || sentActive) })
  const x = pop && [...pop.querySelectorAll('button')].find((b) => b.getAttribute('aria-label') === 'اقفل')
  if (x) { x.dispatchEvent(new MouseEvent('click', { bubbles: true })); await sleep(250) }
}
return results

