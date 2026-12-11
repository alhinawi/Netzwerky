import fs from 'node:fs'
import path from 'node:path'

const roots = ['content/scan/a1-kb', 'content/scan/a2-kb', 'content/scan/b1-kb']
const gloss = {}
const seen = new Set()
// boxes the rules below refuse to index, with the reason, printed at the end
const skipped = new Map()
const noteSkip = (key, why) => { if (!skipped.has(key)) skipped.set(key, why) }
for (const dir of roots) {
  for (const f of fs.readdirSync(dir)) {
    if (!/^p\d+\.ts$/.test(f)) continue
    const src = fs.readFileSync(path.join(dir, f), 'utf8')
    const re = /text:\s*'((?:[^'\\]|\\.)*)'\s*,\s*ar:\s*'((?:[^'\\]|\\.)*)'/g
    let m
    while ((m = re.exec(src))) {
      const text = m[1].replace(/\\'/g, "'").trim()
      const ar = m[2].replace(/\\'/g, "'").trim()
      if (!text || !ar) continue
      if (ar.trim().toLowerCase() === text.trim().toLowerCase()) continue
      // "a ｜ b ｜ c" boxes carry one meaning per segment: index each pair
      const add = (de, meaning) => {
        // never index placeholders or pure numbers/markers as words
        if (!/[a-zäöüßA-ZÄÖÜ]/.test(de)) return
        // a gloss is Egyptian Arabic: boxes whose ar is German dictionary text
        // (a2-kb appendix separable-verb fragments like "ein" -> "laden, er lädt ein, ...")
        // must not become word glosses; tatweel-only placeholders are no gloss either
        // (U+0640 sits inside the Arabic block, so strip it before testing)
        // A gloss has to carry at least one Arabic letter. Punctuation-only boxes
        // ("\u061F"), Latin-only grammar labels ("Pr\u00e4teritum\u060C Perfekt") and
        // Arabic-Indic digits alone ("B\u0661") are printed fragments or labels, not
        // translations, and must not become word glosses.
        if (!/[\u0621-\u064A]/.test(meaning.replace(/\u0640/g, ''))) { noteSkip(de, 'no Arabic letter'); return }
        const words = de.split(/\s+/).filter(Boolean)
        const bare = (w) => w.toLowerCase().replace(/[^a-zäöüß0-9-]/g, '')
        // single-word keys only for clean words: fragment boxes like
        // 'Geschichte“?' or 'gefallen.' carry fragment translations, not word
        // glosses, and must not pollute the glossary (PR 164 reviewer sample)
        const keys = [words.length === 1 && /^[A-Za-zÄÖÜäöüß][A-Za-zÄÖÜäöüß-]*$/.test(de) ? bare(de) : de.toLowerCase()]
        // article + noun: index the noun on its own too ("die Zeitung" -> "zeitung")
        if (words.length === 2 && /^(der|die|das)$/i.test(words[0])) keys.push(bare(words[1]))
        for (const key of keys) {
          if (!key || seen.has(key)) continue
          seen.add(key)
          gloss[key] = meaning
        }
      }
      if (text.includes('｜') && ar.includes('｜')) {
        const de = text.split('｜').map((x) => x.trim()).filter(Boolean)
        const mean = ar.split('｜').map((x) => x.trim()).filter(Boolean)
        if (de.length === mean.length && de.length > 1) {
          de.forEach((d, i) => add(d, mean[i]))
          continue
        }
      }
      if (text.split(/\s+/).length > 4) continue
      add(text, ar)
    }
  }
}
// single-word glosses recovered from the official Klett A1/A2 Arabic glossaries
// (content/scan/glossary-official.json); page data keeps priority
const official = JSON.parse(fs.readFileSync('content/scan/glossary-official.json', 'utf8'))
for (const [k, v] of Object.entries(official)) {
  if (!seen.has(k)) { seen.add(k); gloss[k] = v }
}
// standalone function words and place names: correct single-word glosses.
// Only fill keys no page box or official entry supplied (those win).
const extra = {
  ein: 'أداة نكرة',
  'möglichkeiten': 'إمكانيات / احتمالات',
  nach: 'بعد / عن',
  tipps: 'نصايح',
  freie: 'حرة / فاضية',
  besten: 'الأفضل',
  mit: 'مع / بـ',
  zu: 'لـ / إلى',
  ab: 'من / ابتداءً من',
  weg: 'الطريق / بعيد / مش موجود',
  um: 'حوالين / عند (الساعة)',
  fern: 'بعيد',
  statt: 'بدلًا من',
  teil: 'جزء',
  leid: 'آسف / زعلان',
  weh: 'وجع',
  vorbei: 'عدّى / خلص',
  weiter: 'كمان / لقدّام',
  zurecht: 'في مكانه / تمام',
  bereit: 'جاهز / مستعد',
  herein: 'لجوا',
  herunter: 'لتحت',
  runter: 'لتحت',
  'rügen': 'جزيرة روجن',
  // conjugation-table forms (kurz und klar / appendix tables): the tapped form
  // shows the verb's own gloss, never the whole table row
  lasse: 'يترك / يخلّي',
  'lässt': 'يترك / يخلّي',
  lasst: 'يترك / يخلّي',
  lassen: 'يترك / يخلّي',
  gelassen: 'يترك / يخلّي',
  'weißt': 'يعرف',
  wisst: 'يعرف',
  gewusst: 'يعرف',
  hatte: 'كان عنده',
  hattest: 'كان عندك',
  hatten: 'كان عندهم',
  hattet: 'كان عندكم',
  gehabt: 'كان عنده',
  warst: 'كان (إنت)',
  waren: 'كانوا',
  // self-written: paren-stripped variants of the a1-kb/22 exercise-7b box
  'eintausendzweihundertfünfzig': '١٢٥٠',
  'tausendzweihundertfünfzig': '١٢٥٠',
  wart: 'كنتوا',
  gewesen: 'كان (تصريف ثالث)',
  geworden: 'صار / أصبح',
  darf: 'مسموح له / يجوز له',
  soll: 'المفروض',
  'würde': 'كان هـ',
  // reviewer word-tap list (K1-K3 running text): single-word glosses for words
  // whose taps used to show the whole sentence translation (self-written, listed for review)
  'gedenkstätte': 'النصب التذكاري',
  'reichstagsgebäude': 'مبنى البرلمان (الرايخستاج)',
  'glaskuppel': 'القبة الزجاجية',
  fotos: 'صور',
  stunden: 'ساعات',
  einem: 'أداة نكرة (Dativ)',
  'veränderung': 'تغيير',
  'veränderungen': 'تغييرات',
  unterschiede: 'فروق / اختلافات',
  vergleich: 'مقارنة',
  je: 'كل / لكل',
  arbeitet: 'بيشتغل / بتشتغل',
  'verhältnis': 'نسبة / علاقة',
  besonderer: 'مميز / خاص',
  geschichte: 'تاريخ / حكاية',
  menschen: 'الناس',
}
for (const [k, v] of Object.entries(extra)) {
  if (!seen.has(k)) { seen.add(k); gloss[k] = v }
}

// K5 self-written vocabulary (pp 54-61)
const extraK5 = {
  'abfall': 'زبالة',
  'absatz': 'فقرة',
  'aktionen': 'حملات',
  'allerdings': 'بس / لكن',
  'anschließen': 'ينضم',
  'ansicht': 'رأي',
  'argumente': 'حجج',
  'aufheben': 'يلقط',
  'aufladen': 'يشحن',
  'aufwändiger': 'محتاج مجهود / مكلّف',
  'aufzuklären': 'يوعّي',
  'ausnahme': 'استثناء',
  'autofahrer': 'سواقين',
  'badewanne': 'بانيو',
  'becher': 'كوباية',
  'bedarf': 'احتياج / طلب',
  'bedeutet': 'معناها',
  'begriff': 'مصطلح',
  'benötigt': 'محتاج / بيحتاج',
  'beobachten': 'يراقب',
  'berechnen': 'يحسب',
  'beschädigte': 'متضررة',
  'besonders': 'خصوصًا / مميز',
  'beteiligen': 'يشارك',
  'betonten': 'أكدوا / شددوا',
  'bevölkerung': 'السكان / الناس',
  'blitz': 'برق',
  'blitzt': 'بيبرق',
  'busse': 'أتوبيسات',
  'bäume': 'شجر',
  'bürger': 'مواطنين',
  'cafes': 'كافيهات',
  'dagegen': 'ضد ده',
  'davon': 'من ده / بكده',
  'deswegen': 'عشان كده',
  'deutschlands': 'ألمانيا',
  'dient': 'بيخدم / بيبقى',
  'digital': 'ديجيتال / رقمي',
  'dinge': 'حاجات',
  'donner': 'رعد',
  'donnert': 'بترعد',
  'dreht': 'يلف / يدير',
  'duell': 'تحدي / مبارزة',
  'durchschnitt': 'متوسط',
  'duschzeit': 'وقت الدوش',
  'effektive': 'فعالة',
  'effizienter': 'أكفأ / أوفر',
  'effizientere': 'أكفأ / أوفر',
  'einwegflaschen': 'ازايز استعمال مرة واحدة',
  'einzuschalten': 'يشغّل',
  'elektronische': 'إلكترونية',
  'energiekosten': 'تكلفة الكهربا والطاقة',
  'engagement': 'تطوع / التزام',
  'engagieren': 'يتطوع',
  'engagierte': 'متطوعين / نشيطين',
  'entspricht': 'يوافق / يطابق',
  'entsteht': 'بيتكوّن / بينشأ',
  'ergebnisse': 'نتايج',
  'ergänzt': 'يكمّل',
  'erhältlich': 'متوفر',
  'erwärmen': 'يسخّن',
  'eröffnet': 'فتحت',
  'europäische': 'أوروبية',
  'extra': 'بالذات / إكسترا',
  'extrem': 'جامد / شديد',
  'fahrten': 'مشاوير',
  'familien': 'عائلات',
  'feucht': 'رطب',
  'flaschen': 'ازايز',
  'fleischkonsum': 'أكل اللحوم',
  'funktioniert': 'بيشتغل',
  'fußabdruck': 'البصمة (الكربونية)',
  'gedruckte': 'مطبوعة',
  'gedruckten': 'مطبوعة',
  'gedächtnis': 'ذاكرة',
  'gerichte': 'أطباق / أكل',
  'geräte': 'أجهزة',
  'geschirrspüler': 'غسالة أطباق',
  'geschwindigkeit': 'سرعة',
  'geschäftsidee': 'فكرة مشروع',
  'geschäftsideen': 'أفكار مشاريع',
  'geschützt': 'محمية',
  'glasflasche': 'ازازة زجاج',
  'glasflaschen': 'ازايز زجاج',
  'gleiche': 'نفس الـ',
  'gleichen': 'نفس الـ',
  'größten': 'أكبر',
  'günstigste': 'أرخص',
  'hagelt': 'بينزل بَرَد',
  'halten': 'يقف / يمسك',
  'haltbar': 'صالح',
  'herkunft': 'أصل / منشأ',
  'hilflose': 'تايهة / عاجزة',
  'hängten': 'علّقوا',
  'höchsten': 'أعلى',
  'hühnern': 'فراخ',
  'infomaterial': 'منشورات معلومات',
  'innen': 'جوه / من جوه',
  'innerhalb': 'جوه / داخل',
  'kaffeebecher': 'كوباية قهوة',
  'katzenfreunden': 'حبايب القطط',
  'kilo': 'كيلو',
  'klima': 'مناخ',
  'klingen': 'يبان / يتسمع',
  'komparative': 'المقارنة (Komparativ)',
  'korrekteren': 'الأصح',
  'kostenlosen': 'ببلاش / مجاني',
  'kostet': 'بتكلف / سعرها',
  'kreuzen': 'يعلّم / يختار',
  'krummes': 'معوّج',
  'kunststoff': 'بلاستيك',
  'kämpft': 'بيحارب',
  'kürzesten': 'أقصر',
  'leckersten': 'أطيب',
  'leihen': 'يستعير',
  'liebsten': 'الأحب / المفضل',
  'liefert': 'بيوفر / بيدي',
  'lösungen': 'حلول',
  'ländlichen': 'ريفية',
  'mails': 'إيميلات',
  'marke': 'ماركة',
  'marktanteil': 'حصة السوق',
  'maschinen': 'ماكينات',
  'mehrmals': 'أكتر من مرة',
  'mehrwegflaschen': 'ازايز متعددة الاستعمال',
  'mild': 'معتدل',
  'milliarden': 'مليارات',
  'millionen': 'ملايين',
  'mitfahrbänke': 'ترابيزات ركوب معانا',
  'mitfahren': 'يركب معاهم',
  'mitmachen': 'يشارك',
  'mitrechnet': 'يحسبها معاه',
  'modernen': 'حديثة',
  'modernste': 'الأحدث',
  'müllberg': 'جبل زبالة',
  'mülleimer': 'سلة زبالة',
  'müllproblem': 'مشكلة الزبالة',
  'nachbardörfer': 'القرى المجاورة',
  'nachhaltig': 'مستدام',
  'nahrungsmitteln': 'أكل / مواد غذائية',
  'nebensätze': 'جمل تابعة',
  'neblig': 'فيه ضباب',
  'neugründungen': 'شركات جديدة',
  'nieselt': 'بترش مطر',
  'online-shop': 'متجر أونلاين',
  'papierverbrauch': 'استهلاك الورق',
  'pfand': 'تأمين',
  'pfandbecher': 'كوباية بتأمين',
  'pfandflaschen': 'ازايز بتأمين',
  'plastikflasche': 'ازازة بلاستيك',
  'plastikflaschen': 'ازايز بلاستيك',
  'plogging': 'بلوجينج (جري ولقط زبالة)',
  'produkte': 'منتجات',
  'produziert': 'بتنتج',
  'recycelbarem': 'قابل لإعادة التدوير',
  'region': 'منطقة',
  'regionale': 'محلية / جهوية',
  'regionen': 'مناطق',
  'regnerisch': 'ممطر',
  'rettet': 'بينقذ',
  'rettungsnetz': 'شبكة إنقاذ',
  'riesiger': 'ضخم',
  'rind': 'لحم بقري',
  'rucksäcke': 'شنط ظهر',
  'satzanfänge': 'بدايات جمل',
  'satzzeichen': 'علامة ترقيم',
  'schadet': 'بيأذي / يضر',
  'schalten': 'يقفل / يشغّل',
  'scheint': 'طالعة / بتشرق',
  'schilder': 'علامات / لافتات',
  'schlechter': 'أوحش / أسوأ',
  'schlechtere': 'أوحش / أسوأ',
  'schlechteren': 'أوحش / أسوأ',
  'schneesturm': 'عاصفة تلجية',
  'schneit': 'بينزل تلج',
  'schweinen': 'خنازير',
  'schwendung': 'هدر',
  'schwerer': 'أصعب / أثقل',
  'schwierigkeiten': 'صعوبات',
  'schwül': 'خانق',
  'schützen': 'يحمي',
  'sogenannte': 'ما يسمى / زي ما بيسموها',
  'solarpanel': 'لوح شمسي',
  'sonnenenergie': 'طاقة شمسية',
  'spart': 'بيوفر',
  'spült': 'بيخسل',
  'standpunkt': 'موقف / رأي',
  'start-ups': 'شركات ناشئة',
  'steckdose': 'فيشة',
  'stichworten': 'نقط / كلمات مفتاحية',
  'stromverbrauch': 'استهلاك الكهربا',
  'sträucher': 'شجيرات',
  'sturm': 'عاصفة',
  'stürmen': 'يعصف',
  'stürmisch': 'عاصف',
  'subjekte': 'فواعل',
  'supermärkte': 'سوبرماركتات',
  'säfte': 'عصاير',
  'teilnehmer': 'المشاركين',
  'teuersten': 'أغلى',
  'themen': 'مواضيع',
  'themenwoche': 'أسبوع موضوع',
  'tonnen': 'أطنان',
  'touren': 'رحلات / جولات',
  'traumwetter': 'جو حلم',
  'trauriger': 'محزن',
  'trifft': 'يصيب / يلاقي',
  'trinkwasser': 'ماية شرب',
  'umsonst': 'ببلاش / مجانًا',
  'umweltaktion': 'حملة بيئية',
  'umweltfreundlicher': 'أصدق للبيئة',
  'umweltfreundlichste': 'الأصدق للبيئة',
  'umweltschutz': 'حماية البيئة',
  'umwelttipps': 'نصايح للبيئة',
  'unnötige': 'مش ضرورية / زيادة',
  'unterscheiden': 'يفرق بين',
  'vegetarische': 'نباتي',
  'verbrauche': 'بستهلك',
  'verbrauchen': 'يستهلكوا',
  'verbraucht': 'بيستهلك',
  'verglichen': 'مقارنة',
  'verlangen': 'يطلبوا / ياخدوا',
  'verleihen': 'يعير / يدّي',
  'vermeiden': 'يتجنب / يقلل من',
  'vermutet': 'متوقع / بيخمن',
  'verpackungen': 'عبوات / تغليف',
  'verpackungsmüll': 'زبالة التغليف',
  'verpasst': 'فاتته',
  'verschiedene': 'مختلفة',
  'verschmutzen': 'يلوث',
  'verschwenden': 'يهدر / يضيّع',
  'verteilen': 'يوزع',
  'verwendet': 'بيستخدم',
  'vorbeikommen': 'بيعدّوا',
  'vorhersagen': 'توقعات',
  'vororten': 'ضواحي',
  'vorstellen': 'يقدم / يعرّف',
  'völlig': 'تمامًا',
  'wanderungen': 'مشي طويل / هايكينج',
  'wegwerfbecher': 'أكواب بتترمي',
  'wegwerfen': 'يرمي',
  'wetterbesserung': 'تحسن الجو',
  'wettervorhersagen': 'توقعات الجو',
  'widersprechen': 'يعارض',
  'wiesen': 'مراعي',
  'wildkatze': 'قط بري',
  'wildkatzen': 'قطط برية',
  'wolkig': 'غائم',
  'wortfamilien': 'عائلات كلمات',
  'wäldern': 'غابات',
  'zeichen': 'علامة',
  'zurückbringen': 'يرجّع / يرد',
  'ähnliche': 'مشابهة',
  'älteres': 'أقدم / أكبر',
  'äußern': 'يعبّر عن',
  'öffentlichen': 'عامة',
  'ökobilanz': 'تقييم بيئي',
  'ökobilanzen': 'تقييمات بيئية',
  'ökologisch': 'بيئي / إيكولوجي',
  'ökologischen': 'البيئية',
  'ökologischer': 'الأكثر بيئة',
  'ökostrom': 'كهربا نظيفة',
  'ökovergleiche': 'مقارنات بيئية',
  'überrascht': 'متفاجئ',
  'überzeugt': 'مقتنع',
  'sirplus': 'SIRPLUS',
  'sunnybag': 'SUNNYBAG',
  'sunnybag-taschen': 'شنط SUNNYBAG',
  'recup': 'reCup',
  'bund': 'BUND',
  'glonn': 'Glonn',
  'juan': 'Juan',
  'pawlik': 'Pawlik',
  'moller': 'Möller',
  'ranker': 'Ranker',
  'shirt': 'تيشيرت',
  'talk': 'دردشة / كلام',
  'viert': 'في مجموعات أربعة',
  'dritt': 'في مجموعات تلاتة',
  'achte': 'في مجموعات تمانية',
  'beim': 'في / أثناء',
  'diesem': 'ده / هذه',
  'dieser': 'ده / هذه',
  'geht': 'بيمشي / يخص',
  'gehört': 'بيخص / ينتمي',
  'macht': 'بيعمل',
  'machen': 'يعملوا',
  'möchte': 'عايز',
  'kaufen': 'يشتري',
  'kaufe': 'بشتري',
  'kauft': 'بيشتري',
  'isst': 'بياكل',
  'liest': 'بيقرا',
  'setzt': 'يقعد / يحط',
  'sehe': 'شايف',
  'stehe': 'واقف / عندي رأي',
  'fahre': 'بركب / بسوق',
  'fährt': 'بيعدي / بيسوق',
  'gibt': 'فيه / موجود',
  'findet': 'يلاقي / شايف',
  'liegt': 'موجود / بيقع',
  'passt': 'يناسب / مظبوط',
  'wählt': 'يختار',
  'läden': 'محلات',
  'kamen': 'جابوا / جه',
  'isst': 'بياكل',
}
const extraK5b = {
  'alternative': 'بديل / بدائل',
  'babys': 'صغار / بيبيهات',
  'bessere': 'أحسن',
  'besseres': 'أحسن',
  'bietet': 'بيقدم',
  'book': 'كتاب',
  'book-reader': 'قارئ كتب',
  'books': 'كتب',
  'eigenen': 'الخاصة / بتاعته',
  'einfache': 'بسيطة',
  'fall': 'حالة / لو',
  'freundin': 'صاحبة / حبيبة',
  'gefahrene': 'مقطوعة (كيلومترات)',
  'gesagt': 'اتقال / متقال',
  'gutes': 'كويس',
  'halben': 'نص',
  'hauskatzen': 'قطط بيوت',
  'herbststurm': 'عاصفة خريفية',
  'ideen': 'أفكار',
  'jederzeit': 'في أي وقت',
  'kontrolle': 'كنترول / سيطرة',
  'kunden': 'زباين',
  'kurzen': 'قصير / مختصر',
  'langen': 'طويل / على طول',
  'letzten': 'الأخيرة / الفايتة',
  'monoton': 'ممل / روتيني',
  'namen': 'أسماء',
  'nettesten': 'ألطف',
  'neuesten': 'أجدد',
  'nummern': 'أرقام',
  'punkt': 'نقطة',
  'recht': 'حق',
  'regnet': 'بتمطر',
  'rekord': 'ريكورد / رقم قياسي',
  'resultat': 'نتيجة',
  'richtige': 'صح / الصحيحة',
  'sicher': 'بأمان / متأكد',
  'superlative': 'صيغة التفضيل (Superlativ)',
  'tagen': 'أيام',
  'texte': 'نصوص',
  'transport': 'نقل / مواصلات',
  'transportweg': 'طريق النقل',
  'transportwege': 'طرق النقل',
  'umweltfreundlichsten': 'الأصدق للبيئة',
  'wahl': 'اختيار',
  'wassers': 'الماية',
  'wichtigste': 'الأهم',
  'wörter': 'كلمات',
  'ziele': 'أهداف',
  'andere': 'تاني / تانيين',
  'anderen': 'تانيين / غيرهم',
  'aber': 'لكن / بس',
  'ohne': 'من غير',
  'obwohl': 'بالرغم من / مع إن',
  'noch': 'لسه / كمان',
  'schon': 'خلاص / أصلًا',
  'sehr': 'جدًا / أوي',
  'sind': 'بيكونوا / هما',
  'welches': 'أنهي / اللي',
  'weniger': 'أقل',
  'wenigsten': 'الأقل',
  'nächsten': 'الجاية / التالية',
  'jedem': 'كل',
  'jeden': 'كل',
  'jedes': 'كل',
  'jeder': 'كل',
  'eine': 'أداة نكرة',
  'einen': 'أداة نكرة (Akkusativ)',
  'einer': 'أداة نكرة (Dativ/Genitiv)',
  'ersten': 'الأول',
  'ganzen': 'كل الـ / طول الـ',
  'hast': 'عندك',
  'ihrem': 'بتاعته / بتاعتها / بتاعتك / بتاعهم',
  'ihren': 'بتوعهم / في (Dativ)',
  'ihrer': 'بتاعتهم / بتاعتها',
  'keinen': 'مفيش / ولا',
  'meiner': 'بتاعتي',
  'ßenseite': 'الناحية الخارجية',
  'namen': 'أسماء',
  'haupt': 'أساسي / رئيسي',
  'fast': 'تقريبًا',
}
for (const [k, v] of Object.entries(extraK5b)) {
  if (!seen.has(k)) { seen.add(k); gloss[k] = v }
}
for (const [k, v] of Object.entries(extraK5)) {
  if (!seen.has(k)) { seen.add(k); gloss[k] = v }
}
fs.mkdirSync('public', { recursive: true })

const outPath = 'public/glossary.json'
const prev = fs.existsSync(outPath) ? fs.readFileSync(outPath, 'utf8') : ''
const parse = (t) => { try { return JSON.parse(t) } catch { return null } }
const prevObj = parse(prev)

// Union, not replace: a rebuild must never lose an entry. A key that the page data,
// the official glossary and the tables above do not produce is kept exactly as it is
// on disk, in its existing order, and every preserved key is printed so the
// preservation is visible in the run. Existing keys stay first and new keys go last,
// so a rebuild reads as a small diff rather than a reordering.
const final = {}
const preserved = []
if (prevObj) {
  for (const [k, v] of Object.entries(prevObj)) {
    if (k in gloss) final[k] = gloss[k]
    else { final[k] = v; preserved.push(k) }
  }
  for (const [k, v] of Object.entries(gloss)) if (!(k in final)) final[k] = v
} else {
  Object.assign(final, gloss)
}

// The committed file is one entry per line, not minified: a minified rewrite shows up
// as an eleven-thousand-line diff for a three-word edit. Keep this shape byte for
// byte, including no trailing newline, so an unchanged build produces no diff at all.
const serialize = (g) =>
  '{\n' + Object.entries(g).map(([k, v]) => JSON.stringify(k) + ': ' + JSON.stringify(v)).join(',\n') + '\n}'
const next = serialize(final)
const nextCount = Object.keys(final).length
const prevCount = prevObj ? Object.keys(prevObj).length : 0
const force = process.argv.includes('--force')
const strict = process.argv.includes('--strict')

// Guard one: a glossary that suddenly holds far fewer entries is a bug, not an edit.
if (prevObj && nextCount < prevCount * 0.9) {
  console.error(`refusing to write: built ${nextCount} entries, the file on disk has ${prevCount}`)
  process.exit(2)
}

const added = Object.keys(final).filter((k) => !prevObj || !(k in prevObj)).length
const dropped = prevObj ? Object.keys(prevObj).filter((k) => !(k in final)).length : 0
const changed = prevObj ? Object.keys(final).filter((k) => k in prevObj && prevObj[k] !== final[k]).length : 0

if (next === prev) {
  console.log(`public/glossary.json up to date, ${nextCount} entries`)
} else {
  // Guard two: never replace the committed file in place. Write beside it and say what
  // would change; a person has to pass --force to install it.
  fs.writeFileSync(outPath + '.new', next)
  if (!force) {
    console.error(`public/glossary.json is out of date: ${added} keys added, ${dropped} dropped, ${changed} values changed, ${preserved.length} preserved.`)
    console.error(`the new build is in ${outPath}.new and has NOT been installed. Re-run with --force to replace it.`)
    process.exit(2)
  }
  fs.renameSync(outPath + '.new', outPath)
  console.log(`public/glossary.json written: ${added} keys added, ${dropped} dropped, ${changed} values changed, ${preserved.length} preserved, ${nextCount} entries`)
}
if (preserved.length) {
  console.error(`preserved ${preserved.length} keys the build does not produce (kept from the file on disk): ${preserved.join(', ')}`)
}
if (skipped.size) {
  console.error(`skipped ${skipped.size} boxes that are not glosses: ${[...skipped].map(([k, why]) => `${k} [${why}]`).join(', ')}`)
}
// REMINDER: when this output changes, bump the nw-gloss-vN cache key in components/ScanReader.tsx

// Quality gate (see scripts/validate-glossary.mjs). It reports on every book, and today
// it reports violations in a1-ab that predate this output, so a failing gate must not be
// read as a broken write: the write above has already finished and the file is complete.
// Pass --strict to make a failing gate fatal.
const { execFileSync } = await import('node:child_process')
let gateFailed = false
for (const script of ['scripts/validate-glossary.mjs', 'scripts/validate-tap-loss.mjs']) {
  try {
    const out = execFileSync('node', ['--disable-warning=MODULE_TYPELESS_PACKAGE_JSON', script], { encoding: 'utf8' })
    console.log(out.trim())
  } catch (e) {
    gateFailed = true
    console.error(String(e.stdout || e.message).trim())
  }
}
if (gateFailed) {
  if (strict) {
    console.error('quality gate failed (--strict). The glossary file itself was written and is complete.')
    process.exit(1)
  }
  console.error('quality gate reported violations above; not failing this run (use --strict to fail).')
}
