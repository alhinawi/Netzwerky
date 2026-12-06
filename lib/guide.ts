// Maintenance: when Chrome or Safari change their menus, re-check the three-dot and
// Share positions in the install text. This text needs a native reader for the Arabic
// and the German before it changes again.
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
      { h: 'Seiten umblättern', p: 'Wische auf der Seite nach links oder rechts, oder nutze die Pfeile unten. Die Seitenzahl in der Mitte unten (zum Beispiel 12 mit einem kleinen Pfeil) öffnet die Seitenauswahl, mit der du zu jeder Seite springst.' },
      { h: 'Als App auf dem Handy installieren', p: 'In Chrome: Tippe oben rechts auf die drei Punkte und wähle „App installieren“ (oder „Zum Startbildschirm hinzufügen“). In Safari auf dem iPhone: Tippe unten auf Teilen und dann auf „Zum Startbildschirm“. Danach liegt das Netzwerky-Symbol auf dem Startbildschirm und öffnet ohne Adressleiste, wie eine App.' },
      { h: 'Eine Lektion offline herunterladen', p: 'Öffne die Bibliothek (drei Striche oben links): neben jeder Lektion steht „Für offline herunterladen“. Ein Tipp genügt, danach steht dort „Offline gespeichert“. Die Lektion öffnet dann mit ihren Seiten, Aufnahmen und Bedeutungen ohne Internet, du kannst also jederzeit die Aufnahmen hören und die Aufgaben lösen. Gespeichert bleibt sie auf dem Gerät, bis du sie an derselben Stelle mit „Speicher freigeben“ löschst.' },
      { h: 'Wörter antippen', p: 'Tippe im Wortmodus auf ein Wort der Seite: Du siehst die Bedeutung und hörst die Aussprache.' },
      { h: 'Sätze antippen', p: 'Mit der Taste Wort / Satz wechselst du in den Satzmodus. Dann gehört ein Tipp zum ganzen Satz.' },
      { h: 'Aufnahmen abspielen', p: 'Tippe auf eine Audio-Markierung, um die Aufnahme zum Buch zu hören. Unten startest du den Player mit Abspielen und Pause.' },
      { h: 'Tempo und Wiederholung', p: 'Die Tempo-Taste im Player wechselt zwischen 1× und 0,75×. Das Symbol mit den zwei Pfeilen im Player wiederholt die ganze Aufnahme. Einen einzelnen Satz wiederholst du mit dem Symbol an der jeweiligen Zeile im Transkript.' },
      { h: 'Transkript und Übersetzung', p: 'Die Taste Transkript zeigt den gesprochenen Text zur Aufnahme. Mit Übersetzung siehst du ihn auf Arabisch. Nicht jede Aufnahme hat ein Transkript.' },
      { h: 'Aufgaben prüfen', p: 'Trage deine Antworten ein und tippe auf das Prüfen-Zeichen an der Aufgabe. Der runde Pfeil unten rechts setzt die Seite zurück. Das Übungsbuch besteht aus solchen Aufgaben zum Eintragen und Prüfen.' },
      { h: 'Buch und Lektion wechseln', p: 'Das Menü mit den drei Strichen oben links öffnet die Bibliothek mit allen Büchern und Lektionen. Hat das Buch Seiten vor Lektion 1 (Umschlag, Inhalt), findest du sie dort im ersten Eintrag oder mit den Pfeilen.' },
      { h: 'Sprache der Oberfläche', p: 'Tippe unten links auf das Personen-Symbol (Profil) und wähle unter Einstellungen Deutsch, English oder العربية. Die Auswahl bleibt auf diesem Gerät gespeichert.' },
      { h: 'Fortschritt speichern', p: 'Tippe unten links auf das Personen-Symbol (Profil), um ein Konto anzulegen oder dich mit E-Mail und Passwort anzumelden. Deine Antworten liegen dann im Konto und folgen dir auf jedes Gerät. Ohne Konto bleiben sie nur auf diesem Gerät.' },
      { h: 'Sprache der Bedeutung', p: 'Unter Einstellungen wählst du bei Übersetzung, in welcher Sprache ein angetipptes Wort erklärt wird. Arabisch ist die Bedeutung aus dem Buch, Englisch und Deutsch sind automatische Übersetzungen und tragen den entsprechenden Hinweis.' },
    ],
    note: 'Das Original der Seite öffnest du mit der Taste Original oben.',
  },
  en: {
    title: 'How to use the book',
    back: 'Back to the book',
    items: [
      { h: 'Turn the pages', p: 'Swipe left or right on the page, or use the arrows at the bottom. The page number in the middle at the bottom (for example 12 with a small arrow) opens the page picker, which jumps to any page.' },
      { h: 'Install it as an app on your phone', p: 'In Chrome: tap the three dots at the top right and choose "Install app" (or "Add to Home screen"). In Safari on the iPhone: tap Share at the bottom, then "Add to Home Screen". The Netzwerky icon then sits on your home screen and opens without the address bar, like an app.' },
      { h: 'Download a lesson for offline use', p: 'Open the library (three lines at the top left): next to every lesson it says "Download for offline". One tap is enough, and it then says "Saved offline". The lesson opens with its pages, recordings and meanings without internet, so you can listen and do the exercises at any time. It stays on the device until you delete it in the same place with "Free up space".' },
      { h: 'Tap words', p: 'In word mode, tap a word on the page to see its meaning and hear it.' },
      { h: 'Tap sentences', p: 'The Word / Sentence button switches to sentence mode. Then a tap belongs to the whole sentence.' },
      { h: 'Play the recordings', p: 'Tap an audio marker to hear the recording that goes with the book. Use Play and Pause in the player at the bottom.' },
      { h: 'Speed and repeat', p: 'The speed button in the player switches between 1× and 0.75×. The icon with two arrows in the player loops the whole recording. To loop a single sentence, use the icon on that line of the transcript.' },
      { h: 'Transcript and translation', p: 'The Transcript button shows the spoken text of the recording. Translation shows it in Arabic. Not every recording has a transcript.' },
      { h: 'Check exercises', p: 'Enter your answers and tap the check mark on the exercise. The round arrow at the bottom right resets the page. The Übungsbuch (workbook) is made of exercises like these.' },
      { h: 'Switch book and lesson', p: 'The menu with three lines at the top left opens the library with all books and lessons. If the book has pages before lesson 1 (cover, contents), they are the first entry there, or a few arrows back.' },
      { h: 'Interface language', p: 'Tap the person icon at the bottom left (Profile) and choose Deutsch, English or العربية under Settings. Your choice is saved on this device.' },
      { h: 'Save your progress', p: 'Tap the person icon at the bottom left (Profile) to create an account or sign in with email and password. Your answers are then kept in the account and follow you to any device. Without an account they stay on this device only.' },
      { h: 'Language of the meaning', p: 'Under Settings, Translation sets the language a tapped word is explained in. Arabic is the meaning from the book; English and German are automatic translations and are labelled as such.' },
    ],
    note: 'Open the original scan of a page with the Original button at the top.',
  },
  ar: {
    title: 'ازاي تستخدم الكتاب',
    back: 'ارجع للكتاب',
    items: [
      { h: 'قلّب الصفحات', p: 'اسحب الصفحة يمين أو شمال، أو استخدم الأسهم اللي تحت. ورقم الصفحة اللي في النص تحت (زي 12 وجنبه سهم صغير) بيفتح اختيار الصفحة وتروح لأي صفحة على طول.' },
      { h: 'ضيفه على شاشة تليفونك', p: 'في كروم: دوس على التلات نقط اللي فوق على اليمين واختار «تثبيت التطبيق» (أو «إضافة إلى الشاشة الرئيسية»). وفي سفاري على الآيفون: دوس على زرار المشاركة اللي تحت، وبعدين «إضافة إلى الشاشة الرئيسية». بعدها هتلاقي أيقونة نتزويركي على شاشة تليفونك، وتفتح منها على طول من غير شريط المتصفح.' },
      { h: 'نزّل الدرس وافتحه من غير نت', p: 'افتح المكتبة (التلات خطوط اللي فوق على الشمال)، وهتلاقي جنب كل درس زرار «نزّل الدرس للأوفلاين». دوس عليه مرة واحدة، ولما يخلص هيكتب جنبه «متاح من غير نت». بعد كده الدرس بيفتح بصوره وصوته ومعاني كلماته وانت مش على النت، تقدر تسمع الصوت وتحل التمارين في أي وقت. اللي نزّلته بيفضل على الجهاز لحد ما تمسحه من نفس المكان بـ«فضّي المساحة».' },
      { h: 'اضغط على الكلمة', p: 'في وضع كلمة، اضغط على أي كلمة في الصفحة وهتشوف معناها وتسمع نطقها.' },
      { h: 'اضغط على الجملة', p: 'زرار كلمة / جملة بيحوّلك لوضع الجملة، فالضغطة بتبقى على الجملة كلها.' },
      { h: 'شغّل التسجيلات', p: 'اضغط على علامة الصوت في الصفحة عشان تسمع تسجيل الكتاب. وفي الشريط اللي تحت فيه تشغيل وإيقاف.' },
      { h: 'السرعة والإعادة', p: 'زرار السرعة في المشغّل بيبدّل بين 1× و0.75×. أيقونة السهمين في المشغّل بتكرر التسجيل كله. ولو عاوز تكرر جملة واحدة اضغط على الأيقونة اللي جنبها في سطر النص.' },
      { h: 'النص والترجمة', p: 'زرار النص بيعرض الكلام اللي في التسجيل وانت بتسمعه، وزرار ترجمة بيعرضه بالعربي. مش كل تسجيل ليه نص.' },
      { h: 'حل التمارين', p: 'اكتب إجاباتك واضغط على علامة التحقق جنب التمرين. والسهم المدوّر تحت على اليمين بيبدأ الصفحة من الأول. كتاب التمارين (Übungsbuch) كله تمارين تكتب فيها وتتحقق منها.' },
      { h: 'غيّر الكتاب أو الدرس', p: 'القايمة اللي فيها تلات شرط فوق على الشمال بتفتح المكتبة بكل الكتب والدروس. ولو الكتاب فيه صفحات قبل الدرس الأول (الغلاف والمحتويات) هتلاقيها في أول بند هناك، أو بالأسهم.' },
      { h: 'احفظ تقدمك بحساب', p: 'اضغط على أيقونة الشخص تحت على الشمال (الملف) واعمل حساب أو سجّل دخول بالإيميل والباسورد. إجاباتك بتتحفظ على حسابك وتفتحها من أي جهاز. من غير حساب بتفضل محفوظة على الجهاز ده بس.' },
      { h: 'لغة الواجهة ولغة المعنى', p: 'من أيقونة الشخص (الملف) ثم الإعدادات اختار Deutsch أو English أو العربية للواجهة. وفي لغة الترجمة اختار اللغة اللي المعنى يظهر بيها لما تضغط على كلمة. العربي هو المعنى اللي في الكتاب، والإنجليزي والألماني ترجمة آلية وبيتكتب تحتها كده.' },
    ],
    note: 'عشان تفتح الصفحة الأصلية اضغط زرار الأصل فوق.',
  },
}
