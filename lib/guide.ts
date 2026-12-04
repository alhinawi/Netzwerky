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
      { h: 'Aufgaben prüfen', p: 'Trage deine Antworten ein und tippe auf das Prüfen-Zeichen an der Aufgabe. Mit Zurücksetzen fängst du die Seite neu an. Das Übungsbuch besteht aus solchen Aufgaben zum Eintragen und Prüfen.' },
      { h: 'Buch und Kapitel wechseln', p: 'Das Menü oben links öffnet die Bibliothek mit allen Büchern und Kapiteln. Hat das Buch Seiten vor Lektion 1 (Umschlag, Inhalt), findest du sie dort im ersten Eintrag oder mit den Pfeilen.' },
      { h: 'Sprache der Oberfläche', p: 'Im Profil unter Einstellungen wählst du Deutsch, English oder العربية. Die Auswahl bleibt auf diesem Gerät gespeichert.' },
      { h: 'Fortschritt speichern', p: 'Über die Taste Profil legst du ein Konto an oder meldest dich mit E-Mail und Passwort an. Deine Antworten liegen dann im Konto und folgen dir auf jedes Gerät. Ohne Konto bleiben sie nur auf diesem Gerät.' },
      { h: 'Sprache der Bedeutung', p: 'Unter Einstellungen wählst du bei Übersetzung, in welcher Sprache ein angetipptes Wort erklärt wird. Arabisch ist die Bedeutung aus dem Buch, Englisch und Deutsch sind automatische Übersetzungen und tragen den entsprechenden Hinweis.' },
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
      { h: 'Check exercises', p: 'Enter your answers and tap the check mark on the exercise. Reset starts the page over. The Übungsbuch (workbook) is made of exercises like these.' },
      { h: 'Switch book and chapter', p: 'The menu at the top left opens the library with all books and chapters. If the book has pages before lesson 1 (cover, contents), they are the first entry there, or a few arrows back.' },
      { h: 'Interface language', p: 'In Profile under Settings, choose Deutsch, English or العربية. Your choice is saved on this device.' },
      { h: 'Save your progress', p: 'Use the Profile button to create an account or sign in with email and password. Your answers are then kept in the account and follow you to any device. Without an account they stay on this device only.' },
      { h: 'Language of the meaning', p: 'Under Settings, Translation sets the language a tapped word is explained in. Arabic is the meaning from the book; English and German are automatic translations and are labelled as such.' },
    ],
    note: 'Open the original scan of a page with the Original button at the top.',
  },
  ar: {
    title: 'ازاي تستخدم الكتاب',
    back: 'ارجع للكتاب',
    items: [
      { h: 'قلّب الصفحات', p: 'اسحب الصفحة يمين أو شمال، أو استخدم الأسهم اللي تحت. ومن زرار اختيار الصفحة تروح لأي صفحة على طول.' },
      { h: 'اضغط على الكلمة', p: 'في وضع كلمة، اضغط على أي كلمة في الصفحة وهتشوف معناها وتسمع نطقها.' },
      { h: 'اضغط على الجملة', p: 'زرار كلمة / جملة بيحوّلك لوضع الجملة، فالضغطة بتبقى على الجملة كلها.' },
      { h: 'شغّل التسجيلات', p: 'اضغط على علامة الصوت في الصفحة عشان تسمع تسجيل الكتاب. وفي الشريط اللي تحت فيه تشغيل وإيقاف.' },
      { h: 'السرعة والإعادة', p: 'زرار السرعة بيبدّل بين 1× و0.75×. إعادة الجملة بتكرر جملة واحدة، وإعادة المقطع بتكرر التسجيل كله.' },
      { h: 'النص والترجمة', p: 'زرار النص بيعرض الكلام اللي في التسجيل وانت بتسمعه، وزرار ترجمة بيعرضه بلغتك.' },
      { h: 'حل التمارين', p: 'اكتب إجاباتك واضغط على علامة التحقق جنب التمرين. وزرار إعادة تعيين بيبدأ الصفحة من الأول. كتاب التمارين (Übungsbuch) كله تمارين تكتب فيها وتتحقق منها.' },
      { h: 'غيّر الكتاب أو الفصل', p: 'القايمة اللي فوق على الشمال بتفتح المكتبة بكل الكتب والفصول. ولو الكتاب فيه صفحات قبل الدرس الأول (الغلاف والمحتويات) هتلاقيها في أول بند هناك، أو بالأسهم.' },
      { h: 'احفظ تقدمك بحساب', p: 'من زرار الملف اعمل حساب أو سجّل دخول بالإيميل والباسورد. إجاباتك بتتحفظ على حسابك وتفتحها من أي جهاز. من غير حساب بتفضل محفوظة على الجهاز ده بس.' },
      { h: 'لغة الواجهة ولغة المعنى', p: 'من الملف ثم الإعدادات اختار Deutsch أو English أو العربية للواجهة. وفي لغة الترجمة اختار اللغة اللي المعنى يظهر بيها لما تضغط على كلمة. العربي هو المعنى اللي في الكتاب، والإنجليزي والألماني ترجمة آلية وبيتكتب تحتها كده.' },
    ],
    note: 'عشان تفتح الصفحة الأصلية اضغط زرار الأصل فوق.',
  },
}
