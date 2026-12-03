import type { Lang } from './i18n'

/** Text of the usage guide (/hilfe/). Same three languages as the reader chrome; de is the default. */
export type GuideText = {
  title: string
  back: string
  items: { h: string; p: string }[]
  note: string
}

export const GUIDE: Record<Lang, GuideText> = {
  de: {
    title: 'So benutzt du das Buch',
    back: 'Zurück zum Buch',
    items: [
      { h: 'Seiten umblättern', p: 'Wische auf der Seite nach links oder rechts, oder nutze die Pfeile unten. Mit der Seitenauswahl springst du zu jeder Seite.' },
      { h: 'Wörter antippen', p: 'Tippe im Wortmodus auf ein Wort der Seite: Du siehst die Bedeutung und hörst die Aussprache.' },
      { h: 'Sätze antippen', p: 'Mit der Taste Wort / Satz wechselst du in den Satzmodus. Dann gehört ein Tipp zum ganzen Satz.' },
      { h: 'Aufnahmen abspielen', p: 'Tippe auf eine Audio-Markierung, um die Aufnahme zum Buch zu hören. Unten startest du den Player mit Abspielen und Pause.' },
      { h: 'Tempo und Wiederholung', p: 'Die Tempo-Taste wechselt zwischen 1× und 0,75×. Mit Satz wiederholen hörst du einen Satz in Schleife, mit Track wiederholen die ganze Aufnahme.' },
      { h: 'Transkript und Übersetzung', p: 'Die Taste Transkript zeigt den gesprochenen Text zur Aufnahme. Mit Übersetzung siehst du ihn in deiner Sprache.' },
      { h: 'Aufgaben prüfen', p: 'Trage deine Antworten ein und tippe auf das Prüfen-Zeichen an der Aufgabe. Mit Zurücksetzen fängst du die Seite neu an.' },
      { h: 'Buch und Kapitel wechseln', p: 'Das Menü oben links öffnet die Bibliothek mit allen Büchern und Kapiteln. Hat das Buch Seiten vor Lektion 1 (Umschlag, Inhalt), findest du sie dort im ersten Eintrag oder mit den Pfeilen.' },
      { h: 'Sprache der Oberfläche', p: 'Im Profil unter Einstellungen wählst du Deutsch, English oder العربية. Die Auswahl bleibt auf diesem Gerät gespeichert.' },
    ],
    note: 'Das Original der Seite öffnest du mit der Taste Original oben.',
  },
  en: {
    title: 'How to use the book',
    back: 'Back to the book',
    items: [
      { h: 'Turn the pages', p: 'Swipe left or right on the page, or use the arrows at the bottom. The page picker jumps to any page.' },
      { h: 'Tap words', p: 'In word mode, tap a word on the page to see its meaning and hear it.' },
      { h: 'Tap sentences', p: 'The Word / Sentence button switches to sentence mode. Then a tap belongs to the whole sentence.' },
      { h: 'Play the recordings', p: 'Tap an audio marker to hear the recording that goes with the book. Use Play and Pause in the player at the bottom.' },
      { h: 'Speed and repeat', p: 'The speed button switches between 1× and 0.75×. Repeat sentence loops one sentence, Repeat track loops the whole recording.' },
      { h: 'Transcript and translation', p: 'The Transcript button shows the spoken text of the recording. Translation shows it in your language.' },
      { h: 'Check exercises', p: 'Enter your answers and tap the check mark on the exercise. Reset starts the page over.' },
      { h: 'Switch book and chapter', p: 'The menu at the top left opens the library with all books and chapters. If the book has pages before lesson 1 (cover, contents), they are the first entry there, or a few arrows back.' },
      { h: 'Interface language', p: 'In Profile under Settings, choose Deutsch, English or العربية. Your choice is saved on this device.' },
    ],
    note: 'Open the original scan of a page with the Original button at the top.',
  },
  ar: {
    title: 'كيف تستخدم الكتاب',
    back: 'العودة إلى الكتاب',
    items: [
      { h: 'تقليب الصفحات', p: 'اسحب الصفحة يمينًا أو يسارًا، أو استخدم الأسهم في الأسفل. ومن اختيار الصفحة تنتقل إلى أي صفحة.' },
      { h: 'الضغط على الكلمات', p: 'في وضع الكلمة، اضغط على أي كلمة في الصفحة لترى معناها وتسمع نطقها.' },
      { h: 'الضغط على الجمل', p: 'زر كلمة / جملة ينقلك إلى وضع الجملة، فيصبح الضغط للجملة كاملة.' },
      { h: 'تشغيل التسجيلات', p: 'اضغط على علامة الصوت لتسمع تسجيل الكتاب. وفي الشريط السفلي استخدم تشغيل وإيقاف.' },
      { h: 'السرعة والتكرار', p: 'زر السرعة يبدّل بين 1× و0.75×. إعادة الجملة تكرر جملة واحدة باستمرار، وإعادة المقطع تكرر التسجيل كله.' },
      { h: 'النص والترجمة', p: 'زر النص يعرض الكلام المسموع في التسجيل، وزر ترجمة يعرضه بلغتك.' },
      { h: 'مراجعة التمارين', p: 'اكتب إجاباتك ثم اضغط على زر تحقق من التمرين. وزر إعادة تعيين يبدأ الصفحة من جديد.' },
      { h: 'تغيير الكتاب والفصل', p: 'القائمة في أعلى اليسار تفتح المكتبة بكل الكتب والفصول. إن كان للكتاب صفحات قبل الدرس الأول (الغلاف والمحتوى) فستجدها في أول بند هناك، أو بالرجوع بالأسهم.' },
      { h: 'لغة الواجهة', p: 'من الملف ثم الإعدادات اختر Deutsch أو English أو العربية. يبقى اختيارك محفوظًا على هذا الجهاز.' },
    ],
    note: 'لفتح الصفحة الأصلية اضغط زر الأصل في الأعلى.',
  },
}
