# Reise – Kochen lernen als Spiel

Stand: 11.12.2026 · Phase 0 (Mockup) ist abgenommen. Phase 1–7 sind gebaut (`backend/app/reise.py`, `frontend/src/lib/reise-api.ts`). Phase 1 und 2 wurden mit den echten Modellen durchgespielt; Phase 3–7 im Browser mit einer Fake-KI und ihre neuen Prompts einmal mit den echten Modellen.

## Idee

Du wählst eine **Welt** (ein Thema mit einem festen Format, z. B. „Mittagessen, Low Cal, High Protein“ oder „Kaffee“) und läufst auf einer vertikalen Karte von **Station** zu **Station**. Jede Station ist ein KI-Gericht mit einem **Lernziel** und einer zusätzlichen **Lernschicht** (Warum?, Profi-Tipp, typischer Fehler, woran erkennst du's, Zusatzschritte, Zwischenfotos, Lexikon). Gespeichert wird nur das normale Rezept. Eine **Jury** bewertet Fotos und Selbsteinschätzung, die Punkte bringen XP und Ränge.

Aufbau: Welt → Regionen (ca. 5 Stationen + Regionsprüfung) → Stationen.

**Eine Welt pro Format.** Jede Welt liefert genau eine Art Gericht, z. B. nur Mittagessen oder nur Kaffee. In einer Mahlzeiten-Welt ist jede Station eine **ganze Mahlzeit**, nie nur eine Sauce oder Beilage. Das Lernziel darf trotzdem auf einem Teil liegen: dann ist es ein einfaches Gericht, bei dem die Sauce der Mehrwert ist.

## Entscheidungen

- Der Tab heißt **Reise**.
- **Ein Rang für alle Welten**, Fortschritt pro Welt.
- Ränge hängen nur an den **XP**.
- **Jede Abgabe schaltet die nächste Station frei.** Prüfungen muss man bestehen.
- **Sterne pro Station** (1–3), nachkochen verbessert sie, und jeder Versuch bleibt an der Station sichtbar.
- Die Jury wächst mit dem Rang: erst Ausbilder, dann Küchenchef, dann Inspektor.
- **Look: dunkel** (Espresso-Töne, mehr Kontrast für Icons). Akzentfarben nur aus der warmen Crave-Palette (`WORLD_ACCENTS` in `lib/reise.ts`: Safran, Glut, Paprika, Latte, Honig, Salbei), kein Türkis.

## Ränge

Der höchste Rang liegt bei grob **500 Gerichten**.

| Rang | ab XP | ≈ Gerichte | Hürde |
|---|---|---|---|
| Küchenhilfe | 0 | 0 | |
| Lehrling · 1./2./3. Lehrjahr | 150 / 500 / 1.000 | 2 / 5 / 10 | |
| Jungkoch (Commis) | 3.000 | 25 | Gesellenprüfung |
| Demi-Chef de Partie | 7.000 | 50 | |
| Chef de Partie | 12.000 | 80 | |
| Sous-Chef | 18.000 | 115 | |
| Küchenchef | 25.000 | 160 | |
| Küchenmeister | 35.000 | 220 | Meisterprüfung |
| ★ / ★★ / ★★★ | 50.000 / 65.000 / 80.000 | 310 / 400 / 500 | Sterne-Restaurants (seit 9c) |

Die XP laufen weiter, aber Titel mit Hürde gibt es erst nach bestandener Prüfung. Die Werte stehen in `frontend/src/lib/reise.ts` (`RANKS`).

**XP pro Station:** `(100 + 10 × (Region − 1)) × Score/100`, der Regionsbonus endet bei 150 (ab Region 6). Zwischenfotos geben +10 % (höchstens +20 %), eine bestandene Prüfung ×3 (nicht bestanden: ×1). Beim Nachkochen zählt nur die Verbesserung gegenüber dem besten Versuch.

Die Gerichte-Spalte rechnet mit einem Schnitt von 75 Punkten und +10 % für Fotos: Eine Region (5 Stationen + Prüfung) bringt ab Region 6 rund 990 XP, also ~165 XP pro Gericht. Durch die Obergrenze beim Regionsbonus hängt der Rang an der Zahl der Gerichte und nicht daran, wie tief man in einer Welt ist.

## Welt erschaffen

1. **Eingabe:** Du beschreibst frei, was du lernen willst (z. B. „Mittagessen im Cut, viel Protein, schnell“), optional mit Regeln.
2. **Prüfung durch die KI:** Sie erkennt das Format (Mittagessen, Kaffee, Kuchen …), macht die Regeln messbar und meldet Widersprüche (z. B. 70 g Protein bei 350 kcal, vegan).
3. **Rückfragen, die für diese Welt zählen:** 3–6 Fragen als Auswahl oder Skala, z. B. „Wie scharf magst du es?“, „Wie viel Zeit hast du mittags?“, „Meal-Prep oder frisch?“, „Hast du einen Bräter?“. Was im Küchenprofil schon steht, wird nicht gefragt.
4. **Steckbrief:** Name, Tagline, Format, Regeln, Vorlieben, Akzentfarbe aus der Palette, ein KI-generiertes Welt-Icon, der Lehrplan und die Planung von Region 1. Dann beginnt die Reise.

**Lehrplan der Welt** (seit 11.12.2026): Beim Erschaffen schreibt die KI einen eigenen Lehrplan für genau diese Welt: eine Leitidee (was man hier lernt, z. B. bei „Cut & Diät“ satt essen mit wenig Kalorien und viel Protein: Volumen, magere Proteinquellen, Saucen ohne Sahne, Ersatzprodukte) und acht Etappen von den Grundlagen des Formats bis zur Meisterschaft (beim Backen beginnt es mit Abwiegen und Teigarten, bei Bowls mit dem Quellen von Getreide, bei Kaffee mit Mahlgrad und Extraktion). Jede Etappe hat Titel, Lernziel, Kerntechniken und ihren Bezug zum Ziel der Welt. Jede neue Region setzt eine Etappe um; die Lektionen kennen die Leitidee und greifen sie in den Lernkarten auf, und damit auch die Theoriefragen. Welten von vorher bekommen ihren Lehrplan (acht Etappen ab der nächsten Region), wenn ihre nächste Region geplant wird. Fällt die KI dafür aus, wird die Region trotzdem geplant, mit dem allgemeinen Aufbau. Der Lehrplan wird nicht angezeigt – kommende Etappen bleiben im Nebel (`learn_worlds.curriculum`).

**Etappen sind Stufen, eine Spirale statt Schubladen** (seit 15.12.2026, nachdem zwei Mahlzeiten-Welten in Region 1 nur mageres Geflügel mit Gemüse aus der Pfanne brachten – eine Region „Geflügelgasse“ hing an einer Zutat, die andere an einer Technik): Eine Etappe ist eine Schwierigkeitsstufe mit einem Stufennamen („Sicher im Alltag“), nie nach einer Zutat, Garmethode oder Küche benannt. Sie übt eine Mischung von Fähigkeiten aus dem Katalog der Reise, jede mit dem, was auf dieser Stufe neu ist („Hitze: Kruste ohne Anbrennen“); die wichtigsten Fähigkeiten kommen in jeder Etappe anspruchsvoller wieder. Eine Etappe darf eine kulinarische Richtung haben (Hausmannskost, Mittelmeer, Asia). Die Region verteilt die Fähigkeiten auf ihre Stationen: jede Station ein anderes echtes Gericht mit eigenem Lernziel und eigener Hauptzutat; die Prüfung ist ein Gericht, an dem mehrere Fähigkeiten zusammenkommen. Zweige bleiben bewusst an ihrem Spezialgebiet. Mit dem echten Modell geprüft: Statt Geflügel-Kapiteln kamen Stufen, und Region 1 einer Cut-Welt brachte Pute, Thunfisch mit Bohnen, Shakshuka, Rind und Garnelen. Neu anfangen lässt sich eine Welt mit `python -m app.admin reset-worlds "<Welt>" … [--apply]` (vorher ein Backup): Regionen, Stationen und Versuche gehen, Lehrplan und Region 1 entstehen neu; Name, Regeln, Icon, XP, Fähigkeiten und Safran bleiben.

**Abschluss und Zweige** (wie ein Master nach dem Studium): Mit der bestandenen Prüfung der letzten Etappe ist der Lehrplan der Welt abgeschlossen – eine Karte in der Verkostung, ein Band am Regions-Banner, ein Eintrag unter „Abschlüsse“ im Profil und 150 Safran. Hier gabelt sich die Welt (die Abzweigung):

- **Der Hauptweg** geht von selbst weiter, ohne Spezialgebiet und ohne Ende: Die KI schreibt immer drei Etappen auf Profi-Niveau weiter, quer durch alles, was die Welt hergibt (neue Küchen, Techniken, Zutaten, Anlässe), und lässt die Gebiete der Zweige aus.
- **Zweige** öffnet man selbst, beliebig viele (höchstens acht pro Welt): aus drei Vorschlägen der KI, die zur Welt und zum Lehrplan passen (z. B. in einer Mittagessen-Welt Nudeln, Reisgerichte oder Sichuan), oder mit einem eigenen Spezialgebiet, das die KI wie ein Thema prüft (passt es nicht zu Format, Regeln oder Küchenprofil, sagt sie warum und schlägt etwas vor). Jeder Zweig beginnt an der Abzweigung, hat eigene Regionen (ihre Nummern zählen ab der Abzweigung weiter), eine eigene aktuelle Station und einen eigenen Fortschritt. Er bekommt drei Etappen Spezialisierung; mit deren letzter Prüfung ist sie abgeschlossen (100 Safran, Band, Abschluss im Profil), danach geht der Zweig immer tiefer ins Spezialgebiet, wieder drei Etappen nach der anderen.
- **Wechseln** geht jederzeit über „Deine Wege“ oben bei der Welt; die Karte zeigt immer einen Weg: den Hauptweg, oder einen Zweig samt dem Hauptweg bis zur Abzweigung. Bis zum ersten Zweig steht dort eine Karte mit den Vorschlägen (wegklickbar), die erste Region eines Zweigs trägt sein Schild. XP, Sterne, Safran, Fähigkeiten und Prüfungs-Hürden zählen auf allen Wegen gleich; Wunsch- und Trainingsstationen gehören zum Weg auf der Karte.
- **Nie doppelt:** Jede neue Region bekommt die zuletzt gekochten Gerichte aller Welten und Wege als Verbot; was trotzdem gleich heißt wie ein Gericht von früher, plant die KI einmal neu.

Läuft der Lehrplan ohne aufgezeichneten Abschluss aus (nur nach einem Ausfall), geht der Hauptweg frei weiter und die Abzweigung wird nachgetragen. Technisch: `learn_regions.branch` (leer für den Hauptweg), im Lehrplan `fork`, `branches`, `active`, `suggestions` und pro Weg, was gerade geplant wird oder fehlgeschlagen ist.

## Küchenprofil (global)

Gilt für alle Welten und wird nie doppelt gefragt:

- **Figur:** Koch oder Köchin. Wird beim ersten Erschaffen einer Welt gewählt und lässt sich im Profil ändern.
- **Allergien und Unverträglichkeiten:** harte Ausschlüsse, auch als Spur.
- **Abneigungen:** Zutaten, die du nicht magst.
- **Geräte:** Herd, Ofen, Pfanne, Topf, Messer, Brett, Reibe, Waage und Backblech gelten als Standardküche. Darüber hinaus gibt es eine gruppierte Liste (Pfannen und Töpfe, Formen, Geräte, Schneiden/Mixen/Messen, Kaffee und Bar); was dort nicht angetippt ist, gilt als „nicht vorhanden“. Vorhandene Extras *darf* ein Gericht nutzen, sie müssen nicht vorkommen – sonst kocht die KI jedes Gericht in der einen Edelstahlpfanne. Beantwortet man in einer Welt eine Geräte-Frage, landet die Antwort hier.

## Bilder und Deko

- **Welt-Icons** generiert die KI beim Erschaffen, im einheitlichen Stil statt generischer Emojis.
- **Koch-Avatar:** zwei feste Serien mit je einem Bild pro Rang, Koch und Köchin (`frontend/public/reise/avatars/m|f/rank-0…12.webp`), einmal erzeugt mit `backend/scripts/reise_avatars.py`. Die Figur ist bewusst kein Porträt, sondern ein einfaches, allgemeines Koch-Icon wie eine Spielfigur (Punktaugen, im Ton-Look der Welt-Icons). Pro Figur entsteht zuerst die Küchenhilfe; sie liegt ungeschnitten in `backend/scripts/reise_avatar_templates/` und ist die Vorlage für jeden weiteren Rang, damit es dieselbe Figur bleibt: Streifen für die Lehrjahre, wachsende Mütze, Halstuch, Medaille, goldene Sterne. Die Köchin wurde mit dem Koch als Stil-Vorlage gezeichnet. Zur Laufzeit wird kein Avatar generiert. Prompts, Kosten und wie neue Figuren oder Ränge dazukommen: `docs/reise-avatare.md`.
- **Wahrzeichen:** Jede Region hat ein Wahrzeichen (Name und Motiv plant die KI mit der Region), das als kleines Ton-Diorama über dem Regions-Banner steht. Das Bild entsteht direkt nach der Planung, ein Bildaufruf pro Region (ca. 3,4 Cent). Bis es da ist, zeigt das Banner das Emoji der Region mit Schimmer. Regionen aus der Zeit vor Phase 4 bekommen ihr Bild nachträglich, wenn man die Welt öffnet (Name und Motiv fehlen dort, das Bild entsteht aus Name und Thema der Region). Status in `learn_regions.landmark_phase`: none → pending → ready oder failed.
- **Ausrüstung:** 8 feste Bilder in `frontend/public/reise/gear/`, einmal erzeugt mit `backend/scripts/reise_gear.py` (siehe `docs/reise-avatare.md`).
- **Gerichte** zeigen ihr generiertes Bild als Teller auf der Karte.
- **Schwebende Zutaten:** Jede Station hat 1–2 Schlüsselzutaten als Emoji, die versetzt neben ihr schweben (Ingwer-Gericht → 🫚). Die Hintergrund-Deko einer Region ist kleiner und leicht unscharf, damit die Zutaten davor stehen.

## Jury

Abgabe: ein Foto vom fertigen Gericht, bis zu zwei Zwischenfotos (freiwillig, je +10 % XP) und optional eine Notiz „Was hast du anders gemacht, was lief schief?“. Die Zeit fragt die Abgabe nur in Prüfungen und beim Mittagsansturm. Bis 18.12.2026 gab es eine Selbsteinschätzung (Geschmack 1–10, zwei Skalen, Zeit); sie fiel weg, weil die Geschmacksnote die eigene Vorliebe misst und nicht das Kochen, und weil die Skalen immer in der Mitte landeten. Ist das Foto das Beispielbild aus der Lektion (auch neu gespeichert oder leicht beschnitten), lehnt der Server die Abgabe ab: Die Jury kann das KI-Bild nicht von einem echten Gericht unterscheiden und hat es im Test mit drei Sternen bewertet.

Die Jury (ein Vision-Aufruf pro Abgabe) läuft im Hintergrund, die App fragt den Stand ab. Jede Abgabe schaltet die nächste Station sofort frei, egal wie sie bewertet wird. Fällt die Jury aus, bleibt der Versuch mit den Fotos gespeichert und kann neu bewertet werden. Beim Nachkochen bekommt sie den letzten Versuch und den bisherigen Bestwert mit und misst „besser geworden“ am Bestwert.

| Kriterium | Gewicht |
|---|---|
| Lernziel erreicht (Technik) | ×2 |
| Garpunkt & Textur | ×1 – nur, was die Fotos zeigen; sonst zählt es nicht (`OPTIONAL_CRITERIA`) |
| Optik & Anrichten | ×1 |

Seit 18.12.2026 nur noch, was ein Foto zeigen kann. Vorher gab es auch Geschmack & Würzung (×1,5) und Rezepttreue & Sorgfalt (×1). Beim ersten Schweinekotelett hat die Jury eine blasse Kruste ein zweites Mal beim Geschmack abgezogen, beim Garpunkt einen Anschnitt verlangt, um den niemand gebeten hatte, und den weggelassenen Rosenkohl (mag die Person nicht) bei der Sorgfalt bestraft. Bewusste Änderungen am Rezept kosten jetzt nichts, solange die Technik des Lernziels noch zu sehen ist. Hängt das Lernziel am Garpunkt im Inneren (z. B. ein rosa Steak), bittet die Lektion vorher in einer Foto-Karte um den Anschnitt. Weitere Kategorien wurden bewusst verworfen: Jede Kategorie ist eine Stelle, an der die Jury einen Fehler finden muss, und sie gelten für alle Welten (auch Getränke und Overnight Oats).

Der Score (0–100) ergibt die Sterne: ab 50 ★, ab 70 ★★, ab 80 ★★★ (bis 16.12.2026 ab 88 – das verlangte ein fast perfektes Gericht). Jeder Fehler zählt nur in einem Kriterium; Zwischenfotos sind bei Stationen freiwillig und ziehen nichts ab.

Wer bewertet: Bis zur Gesellenprüfung „Dein Ausbilder“, danach „Dein Küchenchef“ (strenger). Prüfungen bewertet „Der Prüfungsausschuss“ mit eigenen Kriterien und Bestehen statt Sternen (siehe „Prüfungen“).

- **Ehrliche Kommentare** (seit 12.12.2026, nach dem ersten echten Porridge: „wunderbar sämig“ neben einer 8 und zwei Sternen wirkte rätselhaft): Liegt ein Kriterium unter 10, sagt sein Kommentar immer, was zur 10 gefehlt hat, und ohne Fehler gibt es die 10 (bis 18.12.2026: unter 9 und „mindestens eine 9“, was eine glatte 9 für Perfektes nach sich zog). Starke Lobworte nur bei 9 oder 10. Die Jury behauptet nur, was sie sieht oder was die Person schreibt; was die Fotos nicht zeigen, bestätigt sie nicht und zieht dafür nichts ab. Sie geht auf jeden Punkt der Notiz ein. Garpunkt und Textur misst sie an den „So erkennst du es“-Karten der Lektion. Gilt für Stationen, Prüfungen, Meister, Inspektor und Einspruch (`HONEST_COMMENTS`).
- **Der Weg zum nächsten Stern:** Unter den Sternen steht, wie viele Punkte zum nächsten Stern fehlen und bei welchen zwei Kriterien die meisten liegen (Abstand zur 10 mal Gewicht, `nextStarHint`).

## Fähigkeiten

Ein fester Katalog mit 16 Fähigkeiten (`SKILLS` in `lib/reise.ts`). Jede Station trainiert ein bis zwei davon, und die Jury bewertet jede trainierte Fähigkeit mit 0–10. Pro Fähigkeit gibt es zwei Werte:

- **Stufe (1–10):** kommt aus den Fähigkeits-XP (Stations-XP × Bewertung/10). Stufe 1 gibt es beim ersten Training, Stufe 2–10 ab 100, 250, 500, 850, 1.300, 1.900, 2.700, 3.700 und 5.000 Fähigkeits-XP (`SKILL_LEVEL_XP` in `backend/app/reise.py`). Sie steigt nur, das hält die Motivation.
- **Form:** der Schnitt der letzten 3 Bewertungen, kann also fallen. Liegt sie unter 6, plant die KI in der nächsten Region eine Wiederholung ein.

Fähigkeiten zählen über alle Welten hinweg. Eine neue Welt fängt deshalb nicht bei den Grundlagen an, die man schon kann.

## Prüfungen

**Regionsprüfung**, am Ende jeder Region:

- keine Schritt-für-Schritt-Anleitung, nur Zutaten, Ziel und drei Hinweise
- Theorie-Teil mit 4 Fragen aus der Region (aus den Lernkarten und dem Lexikon)
- 2 Pflicht-Zwischenfotos, eine Zeitvorgabe, eine strenge Jury
- bestanden ab 60 Punkten, und kein Kriterium darf unter 4 liegen

Wer besteht, öffnet das Tor zur nächsten Region, bekommt XP ×3 und ein Siegel. Ab 90 Punkten gibt es ein goldenes Siegel („mit Auszeichnung“).

Wer durchfällt, kocht zuerst eine Nachhilfe-Station für das schwächste Kriterium. Danach folgt die Nachprüfung mit einem neuen Gericht.

So ist es gebaut (Phase 3):

- **Ablauf in der App:** Intro (gedrückt halten) → Teil 1 Theorie → Teil 2 Aufgabe (öffnet erst nach der Theorie) → bei großen Prüfungen der Plan → Kochen mit Uhr → Abgabe. Die Uhr läuft auf dem Gerät weiter (`localStorage`) und ist nur eine Hilfe: Die Zeit gibt man bei der Abgabe an, sie ist Pflicht und wird aus der Uhr vorausgefüllt.
- **Theorie:** 4 Fragen mit 3–4 Antworten aus Lernzielen, Lernkarten und Lexikon der Region, eine nach der anderen. Jede Antwort wird sofort aufgelöst und lässt sich nicht mehr ändern; die Optionen mischt der Server (die Modelle setzen die richtige gern nach vorn). Eine Nachprüfung stellt andere Fragen. Die Theorie ist ein eigenes Kriterium: 0–4 richtige ergeben 0/3/5/8/10 Punkte. Mit höchstens einer richtigen Antwort ist die Prüfung also verloren; die App sagt das gleich, kochen lohnt sich trotzdem (XP).
- **Kriterien der Prüfung:** Theorie ×1, Technik der Region ×2, Garpunkt & Textur ×1 (nur, was die Fotos zeigen), Optik & Anrichten ×1, Zeit & Pflichtfotos ×1 (bis 18.12.2026 auch Geschmack & Würzung ×1,5). Große Prüfungen: „Technik & Können“ statt „Technik der Region“ und zusätzlich „Planung“ bzw. „Menü & Zeitplan“ ×1,5.
- **Strenge Jury:** „Der Prüfungsausschuss“. In der Zeit und mit beiden Pflichtfotos gibt es bei Zeit & Pflichtfotos die 10, über der Zeitvorgabe höchstens 5, mehr als 25 % darüber höchstens 3; zeigt ein Pflicht-Zwischenfoto nicht, was verlangt war, höchstens 4. Im Test mit gezeichneten Testbildern hat sie alles als „kein echtes Essen“ erkannt und die überzogene Zeit bemerkt.
- **Zeitvorgabe der Regionsprüfung:** Rezeptzeit +20 %, auf 5 Minuten aufgerundet, mindestens 15. Große Prüfungen: Die KI legt sie mit dem Warenkorb fest.
- **Musterlösung:** Die Regionsprüfung kocht ein KI-Rezept ohne Anleitung (Aufgabe, Ziel, Zutaten, drei Hinweise, zwei Pflichtfotos, Zielbild). Das Rezept selbst sieht man erst nach dem Bestehen, erst dann lässt es sich speichern.
- **Durchgefallen:** Die Prüfung ist abgeschlossen (kein zweiter Versuch). Neu angelegt werden eine Nachhilfe-Station (`role = "nachhilfe"`) zum schwächsten Kriterium – bei der Theorie mit Lernkarten genau zu diesem Stoff – und dahinter die Nachprüfung (`retake`), die wie eine neue Prüfung vorbereitet wird. Die Karte zeigt die alte Prüfung mit ✕, der Koch hüpft zur Nachhilfe.
- **Bestanden:** Die Prüfung wird auf der Karte zum Wachssiegel mit dem Emoji der Region (golden ab 90). Über der letzten Prüfung jeder Region steht ein Tor; es ist zu, bis die Prüfung bestanden ist, und schwingt auf, wenn man danach zur Karte zurückkommt. Danach wird die nächste Region geplant. Nochmal kochen geht, um das Siegel zu vergolden; wie bei Stationen zählt nur die Verbesserung.
- **Große Prüfungen ersetzen eine Regionsprüfung:** Reichen die XP für Jungkoch (3.000) und die Gesellenprüfung fehlt, wird die nächste Regionsprüfung – egal in welcher Welt – zur Gesellenprüfung; bei 35.000 XP ebenso zur Meisterprüfung. Sie zählen zugleich als Regionsprüfung (Siegel, Tor). Statt eines Rezepts gibt es einen Warenkorb (mit Zielbild des Korbs und erlaubtem Vorrat); den Plan gibt man vor dem Kochen ab, danach ist er fest. Die Meisterprüfung braucht ein Foto von jedem der zwei Gänge. Bestanden gibt es den Rang frei (`cleared_ranks`), die Urkunde (Gesellen- bzw. Meisterbrief) erscheint im Ergebnis.
- **Jury-Wechsel:** Nach der Gesellenprüfung bewertet „Dein Küchenchef“ die Stationen statt „Dein Ausbilder“, mit denselben Kriterien, aber strenger.

**Große Prüfungen** (Hürden für bestimmte Ränge):

- **Gesellenprüfung (Warenkorb):** Du bekommst Zutaten, planst das Gericht selbst und kochst es. Bewertet werden Plan und Ergebnis. Danach wird die Jury zum Küchenchef.
- **Meisterprüfung:** ein Zwei-Gänge-Menü aus dem Warenkorb, mit Zeitplan.
- **Inspektor (★/★★/★★★):** Seit Phase 9c hängen die Sterne-Ränge an deinen Restaurants: Der Inspektor isst unangekündigt in deinen Lokalen und vergibt ihnen Sterne (siehe „Dein Restaurant“). Bis Phase 9c kam er zu einer der nächsten fünf Stationen.
- Belohnungen: Urkunde (Gesellen- oder Meisterbrief mit dem Prüfungsfoto), Avatar-Ausrüstung und Freischaltungen (Wunsch-Stationen). Siehe „Sammeln“.

## Sammeln

So ist es gebaut (Phase 4):

- **Ausrüstung:** 8 Gegenstände zu festen Meilensteinen (`GEAR` in `backend/app/reise.py` und `lib/reise.ts`, gleiche Schlüssel und Reihenfolge). Der Server vergibt sie nach jeder Bewertung und beim Öffnen des Profils (`sync_gear`, Datum pro Gegenstand in `learn_profiles.gear`). Neue Ausrüstung erscheint in der Verkostung; der Koch auf der Karte trägt das zuletzt verdiente Stück als kleines Abzeichen.

  | Gegenstand | Meilenstein |
  |---|---|
  | Schürze | 5 Gerichte gekocht |
  | Eigenes Kochmesser | erste Prüfung bestanden |
  | Goldener Schneebesen | erstes Gold-Siegel |
  | Goldene Kelle | erste perfekte Region |
  | Kupferpfanne | Gesellenprüfung |
  | Reisekoffer | Siegel in zwei Welten |
  | Rezeptbuch | 50 Gerichte gekocht |
  | Damastmesser | Meisterprüfung |

- **Urkunden:** Gesellen- und Meisterbrief werden beim Bestehen im Profil gespeichert (`learn_profiles.certificates`: Rang, Titel, Datum, Punkte, Prüfungsfoto, Welt, Region). Das Profil zeigt sie mit Siegel; noch fehlende Urkunden stehen gesperrt mit ihrer Bedingung da.
- **Lexikon:** Buch-Knopf in der Kopfzeile, mit zwei Reitern. **Zutaten** ist das Zutatenbuch (siehe „Enthüllung und Zutatenbuch“), **Begriffe** sammelt über alle Welten die Fachbegriffe (Glossar der Lektionen) aller fertigen Stationen, ohne Dopplungen. Noch geheime Gerichte zählen nicht mit.
- **Fähigkeiten-Netz:** Netzdiagramm der 16 Fähigkeiten (Stufe 0–10) über der Liste im Profil; Antippen eines Namens zeigt Stufe und Form.
- **Perfekte Regionen:** Haben alle Stationen einer Region drei Sterne und ist das Siegel golden, wird die Region golden: Band und Banner in Gold, Glitzern, „Perfekt“-Chip. Im Moment, in dem es passiert, gibt es eine Karte in der Verkostung und einen Funkenregen am Banner.
- **Wunsch-Stationen:** Ab der Gesellenprüfung darf man sich pro Region eine Station wünschen, ab der Meisterprüfung zwei. Der Wunsch ersetzt die nächste noch nicht generierte Station der aktuellen Region (`role = "wunsch"`). Die KI prüft ihn gegen Format, Weltregeln und Küchenprofil, passt das Gericht an (z. B. leichter) oder lehnt freundlich mit Vorschlag ab; Allergien sind hart. Im Test mit den echten Modellen hat sie passende Wünsche angepasst, Kuchen in einer Mittagessen-Welt, Allergie-Konflikte und eine eingeschleuste Anweisung abgelehnt. Die Station leuchtet danach golden auf der Karte.

## Enthüllung und Zutatenbuch

Seit 16.12.2026. Wer eine Station öffnet, sieht nicht mehr nur ein Ladebild, sondern wartet vor einer Servierszene und enthüllt sein Gericht selbst.

**Ablauf:** Laden → „Enthüllen“ → Gericht mit Foto, Name und Beschreibung → jede neue Zutat einzeln → Regal → Rezept.

- **Laden:** Der Balken und die vier Schritte (Gericht, Zutaten, Lernkarten, Foto) zeigen echte Zwischenstände aus `MAKING` (im Speicher des einen Server-Prozesses). Man kann zur Karte zurück, die Küche arbeitet weiter.
- **Geheim bis zur Enthüllung:** Name, Bild und Deko der Station kommen erst nach dem Enthüllen aus der API (`is_sealed`), auch in der Kochschule. Auf der Karte steht „Neues Gericht“ und „Jetzt enthüllen“. Wunschgerichte und Extra-Stationen sind nicht geheim, dort hat man das Gericht selbst gewählt.
- **Szenen:** Servierglocke, Ofen, Wok, Topf, Shaker, Grill, Dampfkorb, Kühlschrank. Ein kleines Modell wählt sie nach dem **geplanten** Gericht, weil der Gegenstand schon beim Laden zu sehen ist. Getränke bekommen immer den Shaker. Etwa jedes zwanzigste Mal kommt stattdessen die goldene Glocke. Klappt die Wahl nicht, kommt die Servierglocke.
- **Neue Zutaten:** Vorgestellt wird alles, was dieser Account noch nie in der Reise hatte, auch Öl und Salz. Nur Wasser nicht. Jede Vorstellung hat Bild, Beschreibung, „Wann und wieso“, „Gut zu wissen“ und die Rolle in diesem Gericht. Wer abbricht, macht bei der nächsten offenen Zutat weiter. Das X springt zum Regal, alle restlichen gelten dann als kennengelernt.
- **Zutatenbuch:** Alle kennengelernten Zutaten nach Regalen, mit Suche, Bild, Texten und den eigenen Gerichten damit. Aus der Zutatenliste eines Rezepts führt ein Buch-Symbol direkt zur Seite.

**Katalog** (`zutaten.py`): `learn_ingredients` (Texte, für alle Accounts gemeinsam), `learn_ingredient_aliases` (jede Schreibweise zeigt auf einen Eintrag), `learn_pantry` (was ein Account kennt). Jede unbekannte Schreibweise geht genau einmal an das kleine Modell. Es nennt zuerst das Produkt und entscheidet dann, ob es einem Eintrag entspricht; direkt gefragt warf es Limette und Zitrone zusammen. Die Bilder teilt sich der Katalog mit den Events (`ingredient_images`, gleicher Prompt), jede Zutat wird einmal gemalt.

Scheitert etwas an den Zutaten, bleibt die Station trotzdem spielbar, nur ohne Vorstellungen. Stationen von vor dem 16.12.2026 haben keine Enthüllung und behalten ihre alten „neu“-Notizen. Für fertige, noch nicht gekochte Gerichte lässt sie sich nachtragen: `python -m app.admin add-reveals [--expect N]` (ohne `--expect` nur eine Liste; Rezept, Foto und Lektion bleiben).

## Besuche

Ab und zu kommt jemand in deine Küche. Es gibt zwei Arten. Die meisten kommen **überraschend zur Verkostung**: Du kochst ganz normal, und erst bei der Auflösung platzt jemand herein, mit eigenem Auftritt, eigener Stimme und eigenem Urteil. Andere **kündigen sich vor dem Kochen an** und verändern die Aufgabe. Die Jury der Station bewertet in beiden Fällen wie immer; der Besuch gibt sein Urteil obendrauf und bringt bei manchen Aufgaben Bonus-XP mit. Nur der Inspektor bewertet selbst.

**Bonuspunkte (seit Phase 7):** Ein Überraschungsgast legt aus seiner eigenen Note Punkte auf das Jury-Urteil: Note 6 → +2, 7 → +4, 8 → +6, 9 → +8, 10 → +10 (höchstens 100). Sterne, XP und Safran zählen nach dem Score mit den Punkten; in der Verkostung zählt der Score hoch, sobald der Gast aufgetreten ist, vielleicht mit einem Stern mehr. Es gibt nur Pluspunkte: Besuche sind Zufall, und viele Gäste bewerten gar nicht das Kochen (Klau-Faktor, Viral-Faktor). Angekündigte Besuche haben ihre Aufgabe statt Punkten, eingeladene Gäste geben keine (eine Einladung soll keine Sterne kaufen), der Inspektor ist selbst die Jury. Ein Einspruch prüft nur das Jury-Urteil neu; die Punkte des Gastes bleiben obendrauf.

**Auftritt:** im Vollbild wie das „Objection!“-Meme: Blitz, Wackeln, Konzentrationslinien, der Ausruf in einer gezackten Comic-Blase, die freigestellte Figur rutscht von unten herein, dann tippt sich ihr Satz in eine Textbox mit Namensschild. Antippen beschleunigt und schließt. Überraschungsgäste platzen nach dem Feedback in die Verkostungs-Show (danach ihre Karte, dann die XP mit Bonus), der Inspektor gleich zu Beginn, angekündigte Besuche beim ersten Öffnen der Station (einmal pro Station, danach über das Banner in der Lektion). Ohne Animationen erscheint alles ruhig auf einmal.

Überraschend zur Verkostung:

| Besuch | Worauf er schaut | Besonderes |
|---|---|---|
| Inspektor | alles, sehr streng; ab 85 Punkten bestanden | die Sterne-Ränge ★/★★/★★★, erst ab der Meisterprüfung (siehe unten) |
| Gordon Ramsay (5 % aller Besuche) | roastet das Gericht gnadenlos, nie die Person; ab 90 kommt widerwillig ein Lob | +30 Bonus-XP fürs Überleben |
| Restaurantkritiker (ab Chef de Partie) | Gesamteindruck, Idee, Erzählung | Kritik mit Schlagzeile im Feuilleton-Look |
| Food-Influencerin | nur Optik und Foto | „Likes“-Zähler |
| Oma | Herzhaftigkeit, Portion, „schmeckt wie früher“ | immer gnädig, dazu ein Geheimtipp |
| Ernährungsberaterin | Gemüse, Balance, Nährwerte | nicht in Café-, Drink- und Cocktail-Welten |
| Hüter einer Küche: Nonna, Sushi-Meister, Saucier, Thai-Köchin und seit der Kochschule die 18 neuen Länder-Meister (Asador, Taquera, Cevichero, Baiana, Creole-Koch, Valenciana, Yiayia, Wiener Wirt, Tamada, Usta, Teta, Khanum, Lalla, Emaye, Dhaba-Koch, Wok-Meister, Imo, Pho-Meister) | Echtheit (Sahne in der Carbonara …) | nur zu Gerichten seiner Küche (die Lektion nennt die Küche); passt keine, kommt ein anderer Gast |
| Der Neffe (5) | nur „lecker“ oder „igitt, was ist das Grüne“ | |
| Fitness-Coach | Makros und Protein | nur in Welten mit ganzen Mahlzeiten |
| Food-Wissenschaftler | erklärt, was in *deinem* Gericht chemisch passiert ist | +15 Bonus-XP |
| Sommelier | schlägt ein Getränk vor und bewertet, wie gut sich das Gericht kombinieren lässt | |
| Die Katze des Hauses | nichts, klaut im Text das Beste vom Teller | reiner Gag, sehr selten |
| Dinner-Runde | vier Gäste geben je 1–10 mit einem Satz und sind sich uneinig | |

Vor dem Kochen angekündigt:

| Ereignis | Was sich ändert | Bonus-XP |
|---|---|---|
| Lebensmittelkontrolle | zwei Pflichtfotos nach dem Kochen, zufällig aus Arbeitsplatz, Brettern, Kühlschrank-Lagerung, Lappen und Kerntemperatur; Ergebnis ist eine Hygiene-Plakette Grün (ab 8), Gelb (ab 5) oder Rot | 20 bei Grün |
| Tellerwäscher | Pflichtfoto von der Spüle; je weniger Abwasch, desto besser | 10 ab 7/10 |
| Stammgast mit Sonderwunsch | ein Wunsch für dieses Gericht (z. B. „ohne Knoblauch“), den der Koch einbaut | 15 ab 7/10 |
| Mittagsansturm | Zeitlimit: Rezeptzeit minus ein Fünftel, auf 5 Minuten abgerundet, mindestens 10; die Zeit ist bei der Abgabe Pflicht | 30, wenn in der Zeit |
| Dein früheres Ich | das älteste Gericht mit einer gemeinsamen Fähigkeit (mindestens eine Woche alt) kommt mit, als Vorher-Nachher | 15 |
| Mystery-Zutat | eine Überraschungszutat muss rein (ohne Allergien und Abneigungen) | 20 ab 6/10 |
| Stromausfall | kein Ofen, keine Geräte, nur Herd und eine Pfanne (nur Welten mit ganzen Mahlzeiten) | 15 |
| ~~Kühlschrank-Check~~ | abgeschafft am 11.12.2026 (der Kühlschrank ist meist leer): kommt nicht mehr und lässt sich nicht einladen; schon gezogene Stationen funktionieren weiter, im Gästebuch zählt er nur, wenn er schon da war | – |
| Bauer mit Kiste | eine Zutat der deutschen Saison des aktuellen Monats muss rein | 15 ab 6/10 |
| Der Kochschüler | fragt nach dem Warum eines Schritts (aus einer „Warum?“-Karte); bei der Abgabe erklärst du es, er bewertet die Erklärung | 20 ab 7/10 |

Regeln:

- **Häufigkeit:** Beim ersten Öffnen einer Station wird gewürfelt: 8 % Chance auf einen Besuch, danach mindestens 5 Stationen Pause. Im Schnitt kommt so etwa jede 18. Station Besuch. Wer kommt, ist zufällig: Ramsay mit 5 %, alle anderen nach Gewicht (häufig Oma, Influencerin und die Hüter der Küche, selten die Katze). Prüfungen und Nachhilfe-Stationen bekommen nie Besuch.
- **Inspektor (bis Phase 9c; seitdem isst er in deinen Restaurants, `INSPECTOR_AT_STATIONS`):** Ab der bestandenen Meisterprüfung kam er unangekündigt zu einer der nächsten fünf Stationen (gleich verteilt, spätestens zur fünften, im Schnitt jede dritte), unabhängig vom normalen Würfeln. Er ersetzt die Jury dieser Station und bewertet strenger. Ab 85 Punkten ist die Inspektion bestanden: Die erste gibt den Rang ★ frei, die zweite ★★, die dritte ★★★ (die XP-Schwellen gelten weiter). Nach drei bestandenen Inspektionen kommt er nicht mehr.
- **Urteil:** Nach der Jury ein zweiter KI-Aufruf in der Stimme des Besuchs (Ausruf, erster Satz, Urteil, Note 0–10, je nach Gast Schlagzeile, Getränk oder vier Gäste). Fällt er aus, sagt der Besuch nur einen kurzen Ersatzsatz und es gibt keinen Bonus. Im Test mit den echten Modellen kamen Roast, Kritik mit Schlagzeile, die uneinige Dinner-Runde und die Bewertung der Schüler-Erklärung sauber im Format; die Mystery-Zutat landete im Rezept.
- **Gästebuch** im Profil: alle Gäste (seit der Kochschule 44) als Raster, wer schon da war mit Icon und Anzahl (antippen zeigt jedes Urteil), wer noch nie da war als schwarze Silhouette mit „???“. Ab der Meisterprüfung steht dort auch, wie viele der drei Sterne-Ränge verdient sind (seit 9c über die Restaurants).
- **Zeitungsarchiv:** Kritiken, Inspektionen, Ramsay-Roasts und Hygiene-Plaketten als Zeitungsausschnitte, neueste zuerst.
- **Karte:** Eine Station mit angekündigtem Besuch trägt sein Icon.
- **Technik:** gewürfelt in `POST /reise/stages/{id}/generate` (`learn_stages.visit`, Zähler in `learn_profiles.visits`), Kontrollfotos in `learn_attempts.visit_images`, das Urteil in `verdict.visit`, Gästebuch über `GET /reise/guestbook`. Die Namen, Farben und Ausrufe stehen in `VISITORS` in `frontend/src/lib/reise.ts`, Gewichte, Aufgaben und Bonus in `backend/app/reise.py` (gleiche Schlüssel).
- **Bilder:** 26 feste Ton-Icons in `frontend/public/reise/visitors/<schlüssel>.webp`, erzeugt mit `backend/scripts/reise_visitors.py`, dazu freigestellt in `visitors/cut/` für die Auftritte (`backend/scripts/reise_cutouts.py`). Die Jury (Ausbilder, Küchenchef, Prüfungsausschuss) hat eigene Figuren in `reise/jury`, die in der Verkostung je nach Ergebnis springen oder den Kopf schütteln; beim Rang-Aufstieg steht der freigestellte Koch im Vollbild (siehe `docs/reise-avatare.md`).

## Themen und Feiertage

**Welt-Thema.** Auf der Karte steht unter den Regeln der Welt „Thema wählen“. Man gibt ein Thema ein oder tippt einen Vorschlag an (passend zur Jahreszeit, dazu „Streetfood“ und „Omas Küche“). Der Reiseplaner prüft, ob es zur Welt passt: zum Format, zu den Regeln und zum Küchenprofil. Passt es auch angepasst nicht (z. B. „Steakhouse“ in einer veganen Welt), lehnt er freundlich ab und schlägt etwas vor. Sonst gibt er dem Thema einen Namen, ein Emoji und einen Satz, wie Gerichte dieser Welt dazu werden. Ab dann passt jedes neu generierte Gericht der Welt zum Thema, bis man es herausnimmt. Regionen, Lernziele, Schwierigkeit und Regeln bleiben, nur der Arbeitstitel des Gerichts darf sich ändern. Schon generierte Stationen behalten ihr Gericht.

**Feiertage.** Ein fester Kalender in `backend/app/reise.py` (`holidays_of`), jeweils mit einem Fenster von ein paar Tagen bis zum Tag selbst (deutsche Zeit):

| Feiertag | Fenster |
|---|---|
| Valentinstag | 12.–14.2. |
| Fasching | Weiberfastnacht bis Faschingsdienstag (an Ostern gekoppelt) |
| Ostern | Gründonnerstag bis Ostermontag |
| Muttertag | Freitag bis Sonntag (2. Sonntag im Mai) |
| Oktoberfest | Samstag nach dem 15.9. bis zum ersten Sonntag im Oktober, mindestens bis 3.10. |
| Halloween | 29.–31.10. |
| Sankt Martin | 9.–11.11. |
| Nikolaus | 4.–6.12. |
| Weihnachten | 20.–26.12. |
| Silvester | 28.–31.12. |

Die erste Station einer Welt, die im Fenster neu generiert wird, wird zum Gericht für diesen Feiertag (typische Zutaten und Anlässe stehen als Beispiele im Prompt, Welt-Regeln und Küchenprofil gehen vor). Das geplante Gericht wird dafür ersetzt, Lernziel, Fähigkeiten und Niveau bleiben; ein festlicher Name oder eine Prise Zimt reichen nicht (so sah es im ersten Test mit den echten Modellen aus). Beim Welt-Thema gilt dasselbe. Pro Welt und Feiertag gibt es genau ein solches Gericht, und zwar jedes Jahr neu (Weihnachten 2027 kommt also wieder). Solange das Fenster offen ist und die Welt noch keins hatte, kündigt ein Banner auf der Karte es an. Überschneiden sich zwei Fenster (Valentinstag und Fasching), kommen beide nacheinander dran.

Regeln:

- Ein Feiertag geht dem Welt-Thema vor; das Thema gilt danach weiter.
- Wunsch-Stationen bleiben, wie gewünscht. Die Regionsprüfung folgt dem Welt-Thema, aber keinem Feiertag; Gesellen- und Meisterprüfung (Warenkorb) bleiben ohne.
- Ein Kühlschrank-Check kocht aus dem Kühlschrank und lässt den Feiertag für die nächste Station liegen.
- Weil Stationen erst beim Öffnen generiert werden, zählt der Tag, an dem man die Station öffnet.
- Auf der Karte trägt eine solche Station oben das Emoji von Thema oder Feiertag, in der Lektion steht „Gericht zu Weihnachten“ bzw. „Thema: Advent“. Das Emoji der Station folgt dem fertigen Gericht.
- **Technik:** `learn_worlds.theme` (Name, Emoji, Satz für den Koch), `learn_worlds.holidays` (welche Feiertage die Welt schon hatte, z. B. `weihnachten-2026`), `learn_stages.special` (festgelegt in `POST /reise/stages/{id}/generate`, beim Wiederholen nach einem Fehler bleibt es). Thema setzen und herausnehmen über `PUT`/`DELETE /reise/worlds/{id}/theme`.

## Der Rivale

Günther ist dein Rivale (Phase 8) – wie der Rivale in einem Videospiel: selbstsicher, frech, ein bisschen angeberisch, nie gemein. Er taucht unangekündigt auf und kocht dasselbe Gericht wie du, um zu zeigen, dass er es besser kann.

- **Wann:** beim ersten Öffnen einer Station mit 25 % Chance, nie zwei Stationen hintereinander (also etwa jede fünfte Station), nie bei Prüfungen, Nachhilfe-Stationen oder zusammen mit einem Besuch.
- **Versteckt:** Sein Gericht entsteht gleich mit deinem Rezept (Sprüche, seine Version, Stärken, Fehler und ein Foto seines Tellers), bleibt aber unsichtbar, bis die Verkostung beginnt. Weder Karte noch Station verraten vorher, dass er da ist.
- **Das Duell** kommt nach dem Feedback der Jury, im Vollbild: Streifen-Übergang, „Rivale!“, er stellt sich mit einem Spruch zum Gericht vor (Textbox, Schreibmaschine). Dann stehen beide Teller nebeneinander, die Punkte zählen hoch, Sieg / Niederlage / Unentschieden wird gestempelt, die Jury vergleicht beide Teller in ein, zwei Sätzen, und Günther reagiert – großspurig, wenn er gewinnt, angefressen, aber ehrgeizig, wenn er verliert. Vergleich und Reaktion schreibt die KI nach dem Urteil; fällt sie aus, nimmt er einen seiner vorbereiteten Sätze.
- **Er wächst mit dir:** Seine Punkte richten sich nach deiner Form (Schnitt der letzten fünf Stationen), gedeckelt durch deinen Rang (64 + 3 je Rang), mit etwas Glück in beide Richtungen. Am Anfang ist sein Teller also klar unperfekt (Niveau Anfänger oder Fortgeschritten, das Foto zeigt die Fehler), später Profi und Meister, und das Duell steht etwa 50:50. Auch sein Aussehen wächst: Lehrling, ab der Gesellenprüfung Koch, ab der Meisterprüfung Meister (drei feste Figuren, `backend/scripts/reise_rival.py`).
- **Folgen:** Er ändert dein Urteil nie (keine Punkte, keine Sterne). Ein Sieg bringt 20 Safran. Nach einer Niederlage oder einem Unentschieden wartet er an der Station auf die Revanche: Beim nächsten Versuch dort tritt er wieder an, nach einem Sieg kommt er an diese Station nicht mehr. Die Bilanz zählt jede Station einmal, mit deinem besten Ergebnis, und steht im Profil; auf der Karte zeigen gekreuzte Klingen, wo er war (golden nach einem Sieg). Ein Einspruch prüft nur das Urteil der Jury, das Duell bleibt, wie es war.

Technisch: `learn_stages.rival` (Wurf, sein Gericht samt Bild, bestes Ergebnis) und `learn_profiles.rival` (Bilanz, Stationen seit dem letzten Auftritt); das Duell steht im Urteil des Versuchs, das Bild seines Tellers nur einmal an der Station.

## Dein Restaurant

Ein Spiel im Spiel (Phase 9): **„Deine Straße“** – eine kleine Straße am Abend, in der deine Restaurants nebeneinander stehen. Jedes entsteht aus einem deiner Lieblingsgerichte und verkauft nur dieses eine. Personal, Kasse und Ausbau laufen wie in einem Aufbauspiel; die Qualität aber kommt aus deinem echten Kochen. Gedacht für einmal am Tag: Kasse leeren, ein, zwei Entscheidungen.

- **Freischaltung:** mit der Gesellenprüfung. Plätze in der Straße: 1 ab Jungkoch, 2 ab Chef de Partie, 3 ab Küchenchef, 4 ab der Meisterprüfung, 5 in der Sterne-Ära.
- **Welches Gericht:** nur eine Station mit drei Sternen (80+). Holt ein Versuch die drei Sterne, taucht in der Verkostung ein Scout auf und bietet an, damit ein Restaurant zu eröffnen; sonst geht es über einen freien Platz in der Straße. **Eröffnen kostet Safran, jeder Platz der Altstadt mehr: 300 / 500 / 800 / 1.200 / 1.600** (`OPEN_PRICES`; gezählt werden die belegten Plätze, auch Filialen). Die KI entwirft das Konzept (Name, Stil, Slogan) und malt die Ladenfront als Ton-Diorama; mit jeder Ausbaustufe wird sie neu gemalt. Beim ersten Restaurant gibt es 300 € Startkapital; der erste Koch jedes Restaurants ist umsonst.
- **Eigene Kasse in Euro:** Spielgeld nur für die Straße (Personal, Ausbau). Safran bleibt wertvoll und kommt nur über die ersten Sterne vom Inspektor, Siege gegen Günthers Läden und Meilensteine (1.000 / 10.000 / 100.000 € verdient: 30 / 60 / 100 Safran).
- **Die Rechnung pro Stunde:** Gäste = das Kleinste aus Nachfrage (Ruf × Qualität × Preis), Plätzen, Küche, Service und Spülküche. Ohne Servicekraft bringt die Küche nebenbei bis zu 4 Teller pro Stunde selbst raus, ohne Spüler wird nebenbei für bis zu 6 Teller gespült – so verdient ein frisches Imbiss mit seinem Gratis-Koch schon ein wenig. Umsatz minus Wareneinsatz (30 %) minus Löhne landet in der Kasse des Restaurants. Sie füllt sich auch ohne dich, aber höchstens 8 Stunden lang („Die Kasse ist voll“); Leeren lässt die Münzen in die Leiste fliegen. Die App zeigt immer, was gerade bremst („Deine Küche schafft nur 5 Teller pro Stunde“).
- **Preis:** günstig, fair oder gehoben – teurer bringt mehr pro Teller, aber weniger Gäste und lohnt sich nur bei hoher Qualität.
- **Personal:** Koch (Teller pro Stunde), Service (Gäste pro Stunde, Trinkgeld) und Spüler (ohne genug Spülküche wird alles langsam). 30 feste Figuren, je 10 pro Rolle, jede mit Namen und Eigenart; dieselbe Person arbeitet nie in zwei Restaurants zugleich. Jeden Tag stellen sich drei vor. Wer bleibt, wird erfahrener (Stufe 1–5) und teurer.
- **Ausbau:** Imbiss (4 Plätze) → Bistro (12) → Restaurant (24) → Gourmet (40). Jeder Umbau kostet Euro und dauert echte Zeit (2 / 6 / 12 Stunden); das Restaurant bleibt solange offen.
- **Qualität und Probekochen:** Die Qualität ist dein Bestwert bei diesem Gericht, mal dem Können deines Teams. Nach dem Eröffnen und jedem Probekochen hält das Team den Standard 3 Wochen; danach sinkt er um einen Punkt alle 3 Tage, nie unter 85 % deines Bestwerts. Probekochen heißt: die Station in echt nochmal kochen – ein besseres Ergebnis wird der neue Standard (ein schlechteres senkt ihn nie), die drei Wochen beginnen von vorn, und „der Chef ist da“: 24 Stunden lang 20 % mehr Gäste.
- **Ruf und Bewertungen – eine echte Gästesimulation:** Jeden Tag schreiben drei Gäste, und jede Bewertung ist ein simulierter Besuch mit dem Lokal, wie es gerade ist: Welcher Koch hat gekocht (Stufe und Eigenart machen den Teller – der schludrige richtet manchmal hastig an), wer hat bedient (charmant, erfahren, gestresst; der ruhige bleibt ruhig, ohne Service bringt die Küche die Teller selbst), wie lange wurde gewartet (aus der echten Auslastung), war der Preis das Geld wert, und war der Chef da. Am Teller fällt ihnen auf, was die Jury an deinem besten Versuch stark oder schwach fand. Daraus werden die Sterne **berechnet**, nicht gewürfelt; die KI schreibt nur auf, was der Gast erlebt hat, und unter jeder Bewertung steht, wer gekocht und bedient hat und wie lange es dauerte. Der **Ruf** (1–5) zieht langsam zu dem, was ein durchschnittlicher Gast nach demselben Modell geben würde. Neue Gäste kommen jeden Tag, nach einem Probekochen und nach einem Umbau sofort.
- **Zeitungskritik im Restaurant:** Bestellt man die Kritik (80 Safran) zu einem Gericht, das ein Restaurant ist – nach der Verkostung oder im Restaurant mit „Kritiker einladen“ –, hängt sie gerahmt im Lokal und wirkt: ab 9 von 10 Punkten 5 Tage lang 30 % mehr Gäste und ein besserer Ruf, ab 7 drei Tage 15 % mehr, ab 5 nichts, darunter drei Tage 15 % weniger Gäste und ein schlechterer Ruf. Der Kritiker schreibt über jeden Versuch nur einmal (im Restaurant über den besten noch nicht besprochenen); die Kritik steht auch im Zeitungsarchiv.
- **So sieht es aus:** Oben in der Reise führt ein Laden-Symbol in die Straße; ist eine Kasse halb voll, hüpft dort eine Münze. Die Straße ist eine Abendszene zum Wischen – Sternenhimmel, Stadt-Silhouette, Laternen, die Ladenfronten nebeneinander, kleine Gäste auf dem Bürgersteig. Über jeder Kasse schwebt eine Münze mit dem Betrag (voll: sie hüpft und glüht); antippen lässt die Münzen in die Kasse der Straße fliegen. Freie Plätze stehen als gestrichelter Umriss hinter einem Zaun, gesperrte als dunkle Silhouette mit dem Rang, der sie öffnet. Eröffnen: Gericht wählen, gedrückt halten, Baustelle mit Gerüst und Kran, dann das rote Band selbst durchschneiden (gedrückt halten) und Konfetti. Im Restaurant: die große Kasse mit Kassenbon einer Stunde, fünf Säulen von Nachfrage bis Spülküche (die kürzeste leuchtet), das Team mit freien Stellen und den Bewerbern des Tages als Karten (Einstellen knallt einen Stempel drauf), Preis als Wort mit gleitendem Strich, Qualität mit Standard und Boden, Ausbau mit Countdown, Bewertungen. Die 30 Porträts: `backend/scripts/reise_staff.py` (Beschreibungen aus `STAFF` in `backend/app/restaurant.py`), freigestellt mit `reise_cutouts.py`.
- **Geld und Lokal (9d):** Das Geld der Straße hat zwei Ausgänge wie bei einem Aufbauspiel: investieren, damit später mehr reinkommt, und ausgeben für anderes. Der Gastraum wird gekauft: Ein Imbiss öffnet mit einem Tisch (4 Plätze); jeder Ausbau macht nur Platz für mehr Tische (Bistro 3, Restaurant 6, Gourmet 10), die man einzeln kauft (100, 150, 200 € …). Dazu Technik (Profi-Herd: Küche +20 % je Stufe, Spülmaschine, Kassensystem: die Kasse fasst 10 / 12 Stunden, Kühltheke und Bar schalten auf der Karte Desserts und Getränke frei), ein Pausenraum fürs Team und Deko (Pflanzen, Blumen, Lampen, Bilder, Musik – jedes Stück hebt den Ruf etwas). Der Gastraum zeigt alles als Ton-Figuren an seinem Platz (`backend/scripts/reise_interior.py`). **Lieferanten:** Großhandel (30 % Wareneinsatz), Wochenmarkt (36 %, +2 Punkte), Bio-Hof (42 %, +4), Spitzenlieferant (50 %, +6). **Werbung:** Flyer (1 Tag +20 %), Radiospot (3 Tage +35 %), Food-Festival-Stand (2 Tage +60 %, ab Bistro), eine zur Zeit; die App sagt, ob gerade die Gäste der Engpass sind – sonst verpufft sie. **Zufriedenheit:** Jede Person hat eine Stimmung, die langsam dahin zieht, wo sie hingehört: Gehaltserhöhungen (+10 % Lohn) und ein Pausenraum heben sie, ein Teamessen für drei Tage, dauerhaft der Engpass zu sein senkt sie. Gute Laune macht etwas schneller, schlechte langsamer; wer lange sehr unzufrieden ist, sagt es zuerst und kündigt drei Tage später, wenn sich nichts ändert. Ein freier Tag hebt die Laune, kostet aber einen Tag Arbeitskraft. Das Restaurant hat Reiter: Überblick, Gastraum, Team.
- **Die Speisekarte (9e):** Jedes Gericht, das du je gekocht hast, ist eine Karte deiner Sammlung – egal mit wie vielen Sternen: Wert (dein bestes Ergebnis), Gang (Vorspeise, Hauptgang, Snack, Dessert, Getränk), vegetarisch, Küche; den Gang ordnet einmal die schnelle KI ein. Jedes Lokal stellt um sein Signature-Gericht (bleibt immer drauf) eine Karte zusammen: 2 / 4 / 6 / 8 Gerichte je nach Ausbau, Desserts erst mit Kühltheke, Getränke erst mit Bar. Die Qualität ist der Schnitt der Gerichte (das Signature zählt doppelt); jedes Gericht hält wie das Signature drei Wochen und lässt dann nach, bis du es wieder kochst. Mehr Gerichte bringen mehr Gäste, machen die Küche aber langsamer. Die **Menü-Jury** (der Kritiker, der Gastro-Berater, der Stammgast) liest die Karte nach jeder Änderung und einmal pro Woche: sechs Kategorien (Thema & Stimmigkeit, Vielfalt & Balance, Kreativität, Saison, Preis & Zielgruppe, Vegetarisch & Optionen) und die Chemie 0–10, die Nachfrage und Ruf bewegt. Die **Gäste** bestellen von der Karte (ein Hauptgericht, vielleicht Vorspeise, Dessert, Getränk), schreiben über genau das und manchmal über die Karte als Ganzes. Die Karte sieht aus wie eine echte Speisekarte auf Papier.
- **Die Testküche (9e):** Eigene Gerichte, die auf keiner Weltkarte vorkommen (das Dessert in einer Mittagswelt): Im Blatt „Karte zusammenstellen“ gibst du eine Idee und den Gang ein und zahlst Euro (Tellerpreis × 10). Daraus wird eine Station in deiner versteckten Testküche – sofort offen, nicht in der Weltenliste, ohne Besuche, Günther und Feiertagsgerichte. Der Koch schreibt das Rezept passend zum Lokal, du kochst und die Jury bewertet wie überall; es gibt XP, aber keinen Safran für Sterne. Danach ist das Gericht eine Karte deiner Sammlung und darf auf die Speisekarte.
- **Ereignisse (9b):** Etwa an sieben von zehn Tagen passiert in einem Lokal etwas, mit zwei Antworten und echten Folgen: ein Reisebus (alle reinlassen: sechs Stunden viel mehr Gäste und Schlangen – oder nur so viele, wie reinpassen), ein Lieferengpass (teure Ersatzware oder einen Tag schlechtere Teller), das Gesundheitsamt (schrubben lassen oder riskieren: Mängel kosten Ruf und Gäste), eine Influencerin (Gratis-Essen gegen ein Video, das nur bei guter Qualität zieht), eine Oma mit Geheimtipp (meist besser, manchmal nicht), jemand aus dem Team ist krank (Aushilfe oder halbe Küche) und ein Stammgast mit Geburtstagsrunde. Kosten kommen aus der Kasse der Straße und wachsen mit dem Ausbau; wer an einem Tag nicht antwortet, verpasst es einfach. Laufende Wirkungen stehen im Restaurant unter „Was gerade bremst“.
- **Günthers Läden (9b):** Ein paar Tage nach deinem ersten Restaurant eröffnet Günther seinen ersten Laden – direkt neben deinem bestlaufenden Lokal, mit demselben Gericht. Später kommen an verdeckten Tagen (7 bis 12 Tage nach dem letzten) weitere dazu, bis zu drei, nie mehr als du Restaurants hast, jeweils neben einem Lokal, das noch keinen Konkurrenten hat. Jeder Laden wird wie deine generiert: Name, Slogan und Spruch von der KI (ohne die Namen seiner anderen Läden zu wiederholen) und eine protzige Ladenfront als Ton-Diorama. Ein Laden klaut nur dem Lokal daneben Gäste, 25 %. Los wirst du ihn Laden für Laden im echten Duell: das Gericht an der Station mit mehr Punkten kochen als er (dein Bestwert + 2, höchstens 94). Gewinnst du, macht dieser Laden dicht (40 Safran, besserer Ruf, und das Lokal hat drei Wochen Ruhe); verlierst du, klaut er 5 % mehr (höchstens 40 %).
- **Der Inspektor im Restaurant (9c):** Die Sterne-Ränge verdient man jetzt über die Restaurants; an die Stationen kommt der Inspektor nicht mehr. Läuft ein Lokal gut genug (Ruf ab 4,0, ein Koch, Ausbau mindestens Bistro für den 1. Stern, Restaurant für den 2., Gourmet für den 3.), kommt er unangekündigt innerhalb von zwei bis sechs Tagen, später alle ein, zwei Wochen wieder. Er isst einen simulierten Besuch wie jeder Gast und urteilt streng: Teller ab 85 / 90 / 94 Punkten, höchstens 20 Minuten Wartezeit, ein aufmerksamer Service (nicht gestresst, nicht schludrig). Bestanden heißt ein Stern mehr (höchstens drei, sie bleiben) und ein besserer Ruf; sonst steht im Brief, woran es lag. Den Brief zeigt die App einmal groß, die Sterne stehen am Lokal.
- **Sterne-Ränge (9c):** ★ Ein Stern: ein Restaurant mit einem Stern. ★★ Zwei Sterne: ein Restaurant mit zwei Sternen und drei gut laufende Lokale. ★★★ Drei Sterne: ein Restaurant mit drei Sternen und fünf gut laufende Lokale. Gut laufend heißt: Ruf ab 4,0 und Gewinn. Die Ränge kommen der Reihe nach, bleiben für immer, und die XP braucht man trotzdem; die Straße zeigt, wie weit man ist.

## Die Kochschule (Meisterkurse)

Gebaut am 12.12.2026. Ein Haus fest am Anfang der Straße, sobald sie offen ist: Meister geben kurze, intensive Kurse, die man mit dem Geld der Straße kauft. Sie sind Zusatz und ersetzen nie den Hauptweg oder die Zweige.

- **Die Meister (50, `backend/app/meister.py`):** auf vier Etagen.
  - **Profiküche (3. Etage):** Ramsay, der Inspektor, der Kritiker, die Influencerin, der Food-Wissenschaftler, der Sommelier, die Dinner-Runde, der Restaurantleiter (Mittagsansturm).
  - **Küchen der Welt (2. Etage):** 22 Länder-Meister, jeder mit der Flagge seines Landes auf dem Shirt und drei Meisterrezepten seiner Heimat. Dazu gehören Nonna, der Sushi-Meister, der Saucier und die Thai-Köchin (neu gemalt mit Flagge) sowie 18 neue: Argentinien, Mexiko, Peru, Brasilien, USA (New Orleans), Spanien, Griechenland, Österreich, Georgien, Türkei, Libanon, Iran, Marokko, Äthiopien, Indien, China, Korea, Vietnam.
  - **Handwerk (1. Etage):** Patissière, Bäckerin, Metzger, Fischhändlerin vom Hamburger Fischmarkt, Grillmeister, Messerschmied aus Solingen, Gewürzhändler, Sennerin, Barista, Barkeeper.
  - **Alltag (Erdgeschoss):** Oma, Ernährungsberaterin, Fitness-Coach, der Neffe, Tellerwäscher, Stammgast, Bauer, der Nachbar beim Stromausfall, die Lebensmittelkontrolle, die Mystery-Kiste.
  - Jeder Meister hat zwei oder drei Kurse, zusammen 138. Jeder hat eine eigene Stimme (`voice`) und ein Ausrüstungsteil. Die Länder-Meister kommen auch zu Stationen: Sie sind Hüter ihrer Küche wie Nonna (siehe „Besuche“).
- **Ein Kurs:** zwei Lektionen und das Meisterstück.
  - Beim Kauf plant der Meister den Kurs passend zur Person (Rang, Fähigkeiten, Küchenprofil): Jede Lektion ist ein ganzes Gericht, das eine Technik des Meisterstücks übt.
  - Bei den Länder-Meistern ist das Meisterstück genau das Rezept (Mole poblano, Pho …), bei den anderen wählt er es.
  - Dessert- und Getränkekurse (Patissière, Barista, Barkeeper, Sommelier) bleiben bei Desserts und Getränken; Getränke ohne Alkohol, wenn das Küchenprofil dagegen spricht.
  - Das Niveau folgt dem Rang (Region 3–8 der Kochschul-Welt, die Profiküche mindestens 7).
- **Kochen:** Die Stationen liegen in einer versteckten Welt pro Person (`icon_motif` „kochschule“), ein Weg (`branch` „kurs:<key>“) pro Kurs. Sie gehen wie die Testküche über der Karte auf.
  - Keine Besuche, kein Günther, keine Feiertage, kein Station-Tauschen.
  - Der Meister schreibt Beschreibung und Lernkarten in seiner Stimme und antwortet im Chat.
  - Die Lektionen bewertet die normale Jury; XP wie immer, Safran für Sterne nicht.
  - Das Meisterstück (`role` „meisterwerk“) bewertet der Meister selbst, streng wie bei einer Abnahme; er steht als Figur in der Verkostung. Auch ein Einspruch geht an ihn; hebt der den Score über die Schwelle, gibt es den Meisterbrief nachträglich.
- **Bestanden ab 70 Punkten:**
  - der **Meisterbrief** (in der Kochschule, mit Foto, Punkten und „gez. Meister“)
  - **+150 Fähigkeits-XP** auf die Fähigkeiten des Kurses
  - die **Goldkarte**
  - Wer alle Kurse eines Meisters schafft, bekommt sein **Ausrüstungsteil** (Nonnas Nudelholz, die Tortilla-Presse …; ein Regal mit 50 Plätzen).
  - Das Meisterstück darf man beliebig oft nachkochen; der Bestwert zählt.
- **Goldkarten auf der Speisekarte:** Das Meisterstück ist in der Sammlung eine Goldkarte mit dem Porträt des Meisters. Auf einer Speisekarte:
  - wird es 1,5-mal so oft bestellt
  - bringt es 4 % mehr Gäste (höchstens drei Goldkarten zählen)
  - die Menü-Jury und die Gäste sehen es als Meisterrezept
  - Der **Segen** hebt auf derselben Karte alle Gerichte seiner Küche um 3 Punkte (bei Länder-Meistern, z. B. „Italienische Gerichte +3“), bei allen anderen alle Gerichte desselben Gangs. Mehrere Goldkarten mit demselben Segen zählen einmal.
- **Preise:** in Euro, je Kurs verschieden (150 € im Alltag bis 3.000 € für das Degustationsmenü), keine Rang-Sperre. Mehrere Kurse dürfen gleichzeitig laufen. Schlägt die Planung fehl, plant der Meister ihn kostenlos neu.
- **In der Straße:** Das Haus steht immer zuerst; ein Fenster leuchtet, wenn ein Kurs läuft. Unter der Szene liegt ein **Straßenplan**: alle Häuser als kleine Zeichen in einer Leiste, der sichtbare Teil ist eingerahmt, und Antippen fährt die Straße dorthin.
- **In der Kochschule:** Das Haus hat vier Etagen. Am rechten Rand fährt ein Aufzug mit, der zeigt, wo man ist; Antippen springt hin. Jede Etage ist ein Flur mit den Meistern in Rundbogen-Türen; ein Licht über der Tür heißt, ein Kurs läuft, Punkte darunter zeigen bestandene Kurse. Hinter jeder Tür steht der Meister mit Ausruf, seinem Ausrüstungsteil und seinen Kursen (halten zum Buchen, dann der Kursweg aus drei Tellern). Darunter liegen die Meisterbriefe und das Regal der Ausrüstung.
- **Technik:** `backend/app/kochschule.py` (`/reise/kochschule`, Kauf, Planung, `after_judged` aus der Jury), der Zustand in `learn_profiles.school`, die Goldkarten in `restaurant.py` (`gold_of`, `blessings`), Frontend `components/reise-school.tsx`.
- **Bilder:** `backend/scripts/reise_meister.py` malt die neuen Meister, die 50 Ausrüstungsteile und das Haus. Länder-Meister liegen in `reise/visitors`, Handwerker in `reise/meister`, Ausrüstung in `reise/meister/gear`; die Figuren werden mit `reise_cutouts.py` freigestellt. Gemessen am 12.12.2026: **0,034 $ pro Bild** (`google/gemini-3.1-flash-lite-image` über den eigenen Google-Schlüssel); die 87 Bilder dieser Runde kosteten 2,99 $.

## Das Imperium (Phase 11)

Gebaut am 12.12.2026, nachts in einem Rutsch nach den Antworten des Nutzers. Aus der Straße wird eine Stadt: das Endspiel, das dem Geld der Straße einen langen Sinn gibt. Die Regel bleibt: Jedes große Ziel schickt dich an den echten Herd. Mit „mein Vorschlag“ markiert ist, was ich ohne Rückfrage entschieden habe.

- **Freischaltung über Geld:** Viertel kauft man mit Euro, sobald die Straße offen ist. Den Foodtruck gibt es schon mit dem ersten Restaurant.
- **Die Stadt (`backend/app/stadt.py`):** zehn Viertel, jedes mit eigener Straße, eigenen Gästen und einem Ton-Diorama auf dem Stadtplan. Gesperrte Viertel liegen im Nebel.

  | Viertel | Preis | Plätze | Gäste |
  |---|---|---|---|
  | Altstadt | – | nach Rang | gemischt (deine bisherige Straße) |
  | Uni-Viertel | 15.000 € | 3 | viele, zahlen wenig, mögen Vegetarisches und Snacks |
  | Hafen | 25.000 € | 3 | lieben Fisch und Deftiges |
  | Klein-Italien | 35.000 € | 2 | wollen echte italienische Küche (stark ab-/aufgewertet) |
  | Basarviertel | 50.000 € | 2 | Orient, Levante, Indien |
  | Fernost-Viertel | 70.000 € | 2 | Japan, China, Korea, Vietnam, Thailand |
  | Barrio Latino | 90.000 € | 2 | Lateinamerika und Spanien, Drinks |
  | Szeneviertel | 120.000 € | 3 | kreativ, Bar und Desserts, Chemie der Karte zählt mehr |
  | Bankenviertel | 180.000 € | 3 | zahlen viel, warten nie (doppelt so ungeduldig) |
  | Villenviertel | 300.000 € + Rang „Ein Stern“ | 2 + Flaggschiff | wenige, zahlen sehr viel, nur Gourmet lohnt |

  Die vier Viertel nach Küchen (Klein-Italien, Basar, Fernost, Latino) sind mein Vorschlag zur Antwort „noch ein paar wären nice“.
  - **Wie ein Viertel rechnet:** Es verändert in der Simulation, wie viele Gäste kommen, wie sie auf die Preisstufe reagieren und wie sie auf Küche und Gerichte der Karte ansprechen. Gezählt wird der Anteil passender Gerichte, das Signature-Gericht doppelt; Küche und Gang werden beim Eröffnen einmal einsortiert. Dazu kommen Vorlieben (Vegetarisches, Desserts, Bar, Chemie, Gourmet) und die Geduld beim Warten.
  - **Neue Lokale in einem Viertel** kommen weiter nur aus Drei-Sterne-Gerichten. Sie kosten 4.000 € statt Safran.
- **Filialen:** Ein laufendes Original lässt sich in ein anderes Viertel kopieren (2.500 € + 1.500 € pro Stufe über dem Imbiss).
  - Die Filiale hat dasselbe Gericht, denselben Namen und dieselbe Ladenfront, ist eine Stufe kleiner, hat ein eigenes Team und startet mit 80 % des Rufs.
  - Ein Probekochen hebt Original und alle Filialen.
  - Pro Viertel gibt es eine Filiale je Original. Der eindeutige Index auf das Gericht gilt nur noch für Originale.
- **Geschäftsführung:** Pro Viertel wird jemand aus dem Team befördert und verlässt dafür sein Lokal.
  - Sie leert bei jedem Blick auf die Straße die Kassen des Viertels und behält 8 % (sparsame Leute 5 %).
  - Sie entscheidet das Ereignis des Tages nach einer Haltung: sicher, mutig oder sparsam. Fehlt das Geld, nimmt sie die kostenlose Antwort.
  - Sie stellt die Bewerbung des Tages ein, wenn eine Rolle leer ist.
  - Ihre Meldungen stehen in der Zentrale. Nach dem Finale kann auch Günther ein Viertel führen.
- **Aushilfen:** Wenn alle 30 Leute der Straße angestellt sind, bewerben sich Aushilfen („hilfe-<rolle>-<n>“). Sie haben einen eigenen Namen und eine Eigenschaft; statt eines Bildes zeigt die App ihre Initialen.
- **Wünsche der Viertel:** Jedes eigene Viertel wünscht sich pro Woche etwas („ein richtig gutes Fischgericht“). Daraus wird eine echte Station. Ab 70 Punkten bekommt das ganze Viertel eine Woche lang 20 % mehr Gäste, dazu gibt es +25 Ruhm.
- **Foodtrucks (bis zu 3, 2.000 €):**
  - Jeder Truck fährt 2–4 Gerichte aus der Sammlung, je nach Ausbau: kleiner Truck, Truck mit Grill (6.000 €), großer Truck mit Bar (18.000 €).
  - Die Wochenroute legt pro Wochentag einen Stopp fest: Wochenmarkt, Uni-Campus, Bürohöfe, Stadion, Stadtpark, Hafenpromenade, Feierabendmarkt, im Advent der Weihnachtsmarkt. Jeder Stopp hat eigene Tage, Menschenmengen und Vorlieben.
  - Ein Fahrer (60 € am Tag) wählt stattdessen jeden Tag den besten Stopp und bringt das Geld direkt in die Kasse.
  - Abgerechnet wird pro abgeschlossenem Tag. Die Kasse des Trucks fasst eine Woche.
- **Street-Food-Festival:** einmal im Monat, mit einem Thema pro Monat, als echte Station.
  - Drei Trucks treten an: die Taco-Brüder, Wok'n'Roll und Günthers Grillmobil (deine Form + 2).
  - Der Platz bringt Preisgeld (3.000 / 1.500 / 800 / 200 €), Ruhm und einen Pokal in Gold, Silber oder Bronze. Nachkochen verbessert den Platz.
- **Große Projekte:** Sie brauchen echte Stunden zum Bauen und wirken danach in jedem Lokal (`learn_restaurants.perks`, von `sync_perks` frisch gehalten).

  | Projekt | Preis | Bauzeit | Wirkung |
  |---|---|---|---|
  | Markthalle | 40.000 € | 24 Std. | 5 Prozentpunkte weniger Wareneinsatz |
  | Zentralküche | 60.000 € | 36 Std. | Küchen schaffen 15 % mehr |
  | Manufaktur | 50.000 € | 24 Std. | 6 % mehr Umsatz |
  | Akademie | 80.000 € | 48 Std. | Neue Leute starten eine Stufe höher, Kochschule −20 % |
  | Fernsehstudio | 100.000 € | 48 Std. | die Kochshow |
  | Flaggschiff | 750.000 € | 96 Std. | ein Lokal nur für Goldkarten im Villenviertel |

- **Ruhm:**
  - Quellen: Wünsche, Festival, Kochshow (Zuschauer × 0,02), jede neu gewonnene Krone (+50) und das Finale (+300).
  - Stufen: Unbekannt → Lokal bekannt (100) → Stadtgespräch (300) → Überregional (700) → Berühmt (1.500) → Legende der Stadt (3.000).
  - Jede Stufe bringt 4 % mehr Gäste in allen Lokalen.
- **Die Kochshow (Fernsehstudio):** Jede Woche gibt es eine Folge. Du nennst eine Idee, und daraus wird eine echte Station.
  - **Live-Chat:** Beim Kochen läuft ein Chat im Stil von Twitch mit Zuschauerzahl, Nachrichten zu den Schritten, Abos und Spenden. Das schnelle Modell schreibt ihn einmal pro Folge, sobald das Rezept steht.
  - **Nach der Verkostung:** Zuschauer (aus Followern, Ruhm und Punkten), neue Follower, Spenden in Euro und Reaktionen des Chats passend zum Ergebnis. Danach kommen zwei Tage lang 10 % mehr Gäste in alle Lokale.
- **Das Kochbuch:** für 2.500 € eine Auflage mit den 20 besten Gerichten der ganzen Reise.
  - Es gibt ein Titelblatt, ein Inhaltsverzeichnis und pro Rezept eine Seite mit Foto, Punkten, Zutaten, Schritten, Lernkarten-Tipps und dem Lob der Jury.
  - Die Seite liegt unter `/reise/kochbuch/<id>`, in Papier-Optik. „Als PDF speichern“ öffnet den Druckdialog, und jedes Rezept beginnt auf einer neuen Seite.
- **Günther Gastro GmbH:**
  - **Seine Kette** wächst mit deiner Stadt: bis zu 3 Läden plus einen pro eigenem Viertel, höchstens 8.
  - **Kronen:** Jedes Viertel hat eine Krone für den Marktführer, gerechnet als deine Gäste pro Stunde gegen das, was seine Läden dort wegnehmen und selbst verkaufen.
  - **Finale:** Mit 4 Kronen und dem Villenviertel fordert er dich zum großen Menü-Duell. Es sind drei echte Stationen (Vorspeise, Hauptgang, Dessert), und seine Punkte stehen von Anfang an fest (deine Form + 4, 86–95). Ein Unentschieden reicht ihm, und jeden Gang darfst du nachkochen.
  - **Nach dem Sieg** verkauft er dir seine Kette: Seine Läden schließen, es gibt 10 % mehr Gäste überall und +300 Ruhm, und Günther kann ein Viertel führen.
- **Titel nach den Sterne-Rängen:**
  - Gastronom: ein zweites Viertel
  - Gastro-Baron: in jedem Viertel ein Lokal
  - Bezwinger Günthers: das Finale gewonnen
  - König der Stadt: alle Kronen
  - Legende: das Flaggschiff mit drei Sternen
- **Safran-Meilensteine:** neu bei 1 Mio. € (150) und 10 Mio. € Umsatz (200).
- **In der App:**
  - **Straße:** Ein schwebender Knopf „Stadtplan“ sitzt im Himmel der Straße, und die Straße zeigt immer ein Viertel. Freie Plätze eröffnen dort, im Villenviertel gibt es den Platz fürs Flaggschiff.
  - **Stadtplan:** oben Ruhm und Titel, darunter die Viertel als versetzte Dioramen mit Kronen. Antippen öffnet ein Blatt mit Gästen, Kauf, „Zur Straße im Viertel“, dem Wunsch der Woche und der Geschäftsführung.
  - **Zentrale** mit allen Kassen auf einmal und den Meldungen, dazu Projekte, Foodtrucks mit Festival, Kochshow, Kochbuch und Günther Gastro GmbH.
  - **Restaurant:** Es zeigt „Filiale eröffnen“, Filialen und das Flaggschiff sind gekennzeichnet.
  - **Verkostung:** Sie zeigt eine eigene Karte für Wunsch, Festival-Podium, Kochshow mit Chat-Reaktionen und Finale.
- **Technik:**
  - Code: `backend/app/imperium.py` (`/reise/imperium`), `stadt.py` (Daten und Rechnung der Viertel), Zustand in `learn_profiles.empire`, neue Spalten an `learn_restaurants` (`district`, `branch_of`, `perks`, `flagship`).
  - Echtes Kochen liegt in einer versteckten Welt „imperium“ mit je einem Weg für Wünsche, Festival, Show und Finale; die Jury ruft `imperium.after_judged`.
  - Frontend: `components/reise-city.tsx`, `reise-cookbook.tsx`, `app/reise/kochbuch/[id]`.
- **Bilder:** 21 Ton-Dioramen (Viertel, Zentrale, drei Trucks, Projekte, Günthers Palast) von `backend/scripts/reise_stadt.py` in `reise/stadt/`. Sie kosteten 0,72 $ (0,034 $ pro Bild).

## Muskat, die Küchenkatze

Bei so vielen Funktionen braucht die Reise eine Erklärung, aber keine lange Tour am Anfang, die man wegklickt und vergisst. Muskat, eine rot getigerte Ton-Katze mit Kochmütze und safrangelbem Halstuch, erklärt jede Funktion in dem Moment, in dem man sie zum ersten Mal sieht. Vom Nutzer entschieden (12.12.2026): Name und Look, Mitmachen statt Weiterklicken, alles startet von selbst (man geht pro Konto nur einmal durch), Muskat tritt auch außerhalb der Tutorials auf, und im Profil lässt sich alles nochmal erklären.

- **So sieht ein Tutorial aus:**
  - Alles wird dunkel und leicht unscharf. Nur ein Loch mit runden Ecken und warmem, pulsierendem Lichtrand bleibt hell; es gleitet federnd von Ziel zu Ziel und folgt ihm, wenn ein Blatt hochfährt oder die Seite scrollt.
  - Muskat sitzt auf der freien Seite (oben oder unten, links oder rechts), zeigt in Richtung des Ziels und wechselt die Pose mit einem kleinen Stauchen. Beim Sprechen hüpft sie kurz, im Stand atmet sie.
  - Die Sprechblase tippt den Text hinein (Antippen zeigt ihn ganz), höchstens zwei Sätze, ein Wort hervorgehoben. Oben die Schritte als Punkte, unten „Überspringen“ und „Weiter“ (am Ende „Alles klar!“).
  - Mitmachen: Bei Tipp-Schritten ist nur das Ziel antippbar („Tipp drauf“), es reagiert ganz normal. Sonst ist der ganze Bildschirm gesperrt, bis „Weiter“.
  - Haptik: leichter Tick pro Blase, Pop beim Antippen des Ziels, Erfolg am Ende. Escape überspringt.
- **Wann ein Tutorial startet:** Jedes hat einen Auslöser, ein Element mit `data-tut="…"`. Der Provider sucht alle 650 ms das erste noch nicht gesehene Tutorial (Reihenfolge im Katalog), dessen Auslöser sichtbar ganz oben liegt (ein Tipp in seine Mitte trifft ihn), und startet es, wenn das auch beim nächsten Blick noch so ist.
  - „Sofort“-Tutorials (Jury, Rivale, Besuch) brauchen nur ihre Ebene ganz oben: Wer die Verkostungs-Show überspringt, steht oben, der Auslöser ganz unten.
  - Nie mitten in etwas: Solange ein Element `data-tut-busy` trägt (die laufende Verkostungs-Show), startet nichts; Vollbild-Auftritte, Rang-Aufstieg und Briefe verdecken den Auslöser ohnehin. Nach einem Tutorial 1,5 Sekunden Pause.
  - Ziele, die gerade außerhalb des Bildes liegen, holt Muskat erst hinein (auch seitlich, z. B. ein freier Platz in der Straße). Ein Ziel, das nicht auftaucht, beendet das Tutorial nach 5 Sekunden; optionale Schritte werden nach gut einer Sekunde übersprungen.
- **Die Tutorials** (31, Texte fest geschrieben, keine KI, nichts über generierte Gerichte): Willkommen, Küchenprofil, Welt erschaffen, Karte, Station, Abgabe, Jury, Prüfungen, Besuch, Günther, Straße frei (Gesellenprüfung), Wunsch-Stationen, Feiertage, Abzweigungen, Laden, Spielerkarte, Lexikon, Straße, Günthers Läden, Ereignisse, Restaurant (mit Tipp auf „Team“), Gastraum, Speisekarte, Testküche, Inspektor, Filialen, Kochschule, Stadt, Viertel, Foodtrucks und Festival, Kochshow und Kochbuch.
- **Außerhalb der Tutorials** (höchstens selten, nie neben einem Tutorial):
  - Mitfeiern: Beim Rang-Aufstieg, einer bestandenen Prüfung, einem Meisterbrief und einem Stern vom Inspektor lugt Muskat vom linken Rand herein, jubelt mit einem Satz und verschwindet nach gut fünf Sekunden. Drei Sterne feiert sie höchstens einmal am Tag.
  - Trösten: Nach null Sternen oder einer nicht bestandenen Prüfung kommt sie mit einem Kakao, höchstens einmal am Tag. Erst, wenn sie die Jury schon erklärt hat.
  - Muskat schläft rechts oben auf der Karte und in der Straße (mit kleinen „z“). Antippen: Das Handy schnurrt, sie wacht auf und liest einen von 60 festen Küchentipps vor, nach neun Sekunden schläft sie wieder.
  - Willkommen zurück: Nach mindestens 7 Tagen Pause begrüßt sie beim ersten Öffnen des Tages, zeigt auf volle Kassen und auf die nächste Station (wird nicht als gesehen gemerkt).
- **Im Profil:** „Muskat erklärt“ listet alles, was sie schon gezeigt hat (die neuesten fünf, der Rest auf Antippen). Antippen setzt es zurück, dann erklärt sie es beim nächsten Mal dort nochmal.
- **Technik:**
  - Gesehen steht in `learn_profiles.tutorials` (`{"seen": {key: Datum}, "visit": letzter Tag}`); `POST`/`DELETE /reise/tutorials/{key}`. `GET /reise/profile` liefert `tutorials` und `away` (Tage seit dem letzten Öffnen, nur beim ersten Laden eines Tages). Zusätzlich ein Spiegel in localStorage, falls ein Aufruf scheitert.
  - Frontend: `lib/muskat.ts` (Posen, Katalog, Sätze, Küchentipps), `components/reise-muskat.tsx` (Provider, Bühne, Figur, Auftritte, schlafende Muskat, Liste im Profil). Das Loch ist ein `clip-path: path(evenodd, …)` aus Federn; der Clip-Pfad nimmt auch die Tipps im Loch heraus.
  - `localStorage.crave_muskat = "off"` schaltet die Tutorials ab (Screenshots, Tests).
- **Bilder:** 12 Posen (hallo, zeigt, oben, unten, erklärt, staunt, jubelt, denkt, misstrauisch, tröstet, schläft, liest) von `backend/scripts/reise_muskat.py`. Die erste Pose nutzt den Koch als Stilvorlage, alle weiteren die erste als Vorlage. Freigestellt mit `reise_cutouts.py` (Ordner `muskat`). Kosten: 0,45 $ (13 Bilder inklusive einer neu gemalten Pose).

## Safran und Laden

Safran ist die Währung der Reise (Phase 7). Die Preise sind bewusst hoch, damit sich nichts stapelt und Safran nie wertlos wird; später kommt das Restaurant (Phase 9) als großer Verbraucher dazu. Werte: `SAFFRON_*`, `PRICES` und `SKINS` in `backend/app/reise.py`, gleich in `frontend/src/lib/reise.ts`.

**Verdienen** (mit jedem Urteil der Jury, Posten für Posten in der Verkostung):

| Wofür | Safran |
|---|---|
| 1 / 2 / 3 Sterne einer Station oder Prüfung | 5 / 10 / 20 – nach dem besten Ergebnis, beim Nachkochen nur die Verbesserung (wie die XP) |
| Regionsprüfung zum ersten Mal bestanden | 30 (Gesellenprüfung 100, Meisterprüfung 200) |
| Erstes Gold-Siegel einer Region | 30 |
| Region wird perfekt | 50 |
| Lehrplan der Welt abgeschlossen / Spezialisierung eines Zweigs abgeschlossen | 150 / 100 |
| Sieg gegen den Rivalen (einmal pro Station) | 20 |
| Besuch hat ein Urteil gesprochen | 10 (Ramsay 40) |
| Zum ersten Mal ein Restaurant mit 1 / 2 / 3 Sternen vom Inspektor | je 100, zusammen höchstens 300 (steht im Brief; Sterne von früher werden nachgezahlt) |

Was vor Phase 7 schon gekocht war, wird einmal nachgezahlt (nach denselben Regeln) und erscheint beim ersten Öffnen als Geschenk zum Einsammeln. Wer Safran bekommt, sieht die Fäden aus der Quelle springen und in die Safran-Leiste fliegen (oben neben Rang und XP, in der Verkostung eine eigene); die Leiste zählt mit jedem Faden hoch. Antippen der Leiste öffnet den Laden.

**Laden** (alles, was eine KI braucht, wird erst abgebucht, wenn es geklappt hat; ein Bild, das nicht gemalt werden kann, wird erstattet):

| Was | Safran | Wo |
|---|---|---|
| 50:50-Joker | 40 | Bei einer offenen Theoriefrage: zwei falsche Antworten (bei drei Antworten eine) verschwinden |
| Einspruch! | 60 | Nach der Verkostung einer Station (letzter Versuch, nicht beim Inspektor, nicht bei Prüfungen). Die Jury prüft mit Begründung und optionalem Beweisfoto neu: Der Score kann steigen (dann XP und Safran der besseren Sterne) oder fallen (Sterne sinken, schon Bezahltes bleibt). Einmal pro Versuch; Szene im Objection-Stil |
| Zeitungskritik | 80 | Nach einer Verkostung: Der Kritiker schreibt über das Gericht, die Kritik steht im Zeitungsarchiv (einmal pro Versuch) |
| Welt-Icon / Wahrzeichen neu malen | je 100 | Laden, mit optionalem Wunsch |
| Gast einladen | 120 (Ramsay 400) | Laden: Gäste, die schon einmal da waren, und immer Ramsay. Er kommt zur nächsten Station, die geöffnet wird (egal welche Welt), wartet dort wie ein angekündigter Besuch und urteilt in der Verkostung |
| Extra-Wunsch-Station | 80 | Laden: ein Wunsch über die freien hinaus, auch vor der Gesellenprüfung |
| Trainingsstation | 80 | Laden: eine Extra-Station für eine frei gewählte Fähigkeit, direkt vor der aktuellen Station |
| Station tauschen | 50 | In der Lektion, solange die Station nicht gekocht ist: ein anderes Gericht mit demselben Lernziel, einmal pro Region |
| Kartenstil | 300 (Sterne-Ära 600, erst mit dem ersten Stern) | Laden: Schatzkarte, Gewürzroute, Kreidetafel, Winternacht, Sterne-Ära – einmal gekauft, in jeder Welt wählbar |

Bewusst nicht im Laden: Prüfungen überspringen oder Sterne kaufen.

**Chat der Station** (kostenlos): Bei jeder Station ein Chat mit dem Ausbilder bzw. Küchenchef zu genau diesem Gericht (Ersatz, Mengen, Technik, wenn etwas schiefgeht), gern mit Foto. Er kennt Rezept, Lernkarten, die Regeln der Welt, das Küchenprofil und einen angekündigten Besuch. In Prüfungen erst nach der Abgabe, die Musterlösung erst nach dem Bestehen. Der Verlauf bleibt an der Station (`learn_stages.chat`, die letzten 40 Nachrichten).

**Technik:** `learn_profiles.saffron` und `.shop` (gekaufte Kartenstile, Einladung, ob alter Fortschritt schon nachgezahlt ist), `learn_worlds.skin`, `learn_stages.swapped` und `.chat`, `learn_attempts.saffron`, `.objection` und `.review`. Jede Sperre auf eine Zeile liest sie frisch aus der Datenbank (`populate_existing`), damit zwei gleichzeitige Aufrufe (Doppeltippen, eine Jury, die währenddessen fertig wird) nichts überschreiben.

## Phasen

0. **Look & Feel** ✅: Karte, Eintauchen, Lektion, Verkostungs-Show (scrollt mit), Prüfungs-Intro, Stempel, Rang-Aufstieg, Haptik und schwebende Zutaten als Mockup mit Testdaten. Die Testdaten sind inzwischen durch echte ersetzt; die letzte Vorschau (✨-Menü für die Prüfung) ist mit Phase 3 entfallen.
1. **Fundament & Generierung** (gebaut, am 10.12.2026 mit den echten Modellen durchgespielt): Tabellen (`learn_worlds`, `learn_regions`, `learn_stages`, `learn_attempts`, `learn_profiles`), Küchenprofil, Welt erschaffen (Eingabe → KI-Prüfung → Rückfragen → Steckbrief mit Welt-Icon), Regionsplanung, Station generieren (erst Koch, dann Ausbilder und Bild parallel, im Hintergrund mit Fortschritt), Prüfung der Weltregeln, Schutz vor Wiederholungen, Karte und Lektion an echte Daten anschließen, Rezept speichern. `WORLD_ACCENTS` steht auch in `backend/app/reise.py` und muss mit `lib/reise.ts` gleich bleiben.
2. **Verkostung, Sterne & XP** (gebaut, am 10.12.2026 mit den echten Modellen durchgespielt): Abgabe, Jury, Sterne, XP, Fähigkeiten (Stufe und Form), Versuche pro Station, beim Nachkochen Hinweise aus dem letzten Versuch, neues Porträt bei jedem Rang-Aufstieg (feste Bilder, siehe „Bilder und Deko“). Bis Phase 3 wurde die Regionsprüfung wie eine Station bewertet; solche alten, noch offenen Prüfungen bereitet der Server beim Start neu als echte Prüfung vor.
3. **Prüfungen** (gebaut, mit Fake-KI im Browser durchgespielt, Prompts einmal mit den echten Modellen): Regionsprüfung mit Theorie, Nachhilfe und Nachprüfung, Tor-Animation, Siegel, Gesellen- und Meisterprüfung, Jury-Wechsel. Details unter „Prüfungen“.
4. **Immersion & Sammeln** (gebaut, mit Fake-KI im Browser durchgespielt, Prompts einmal mit den echten Modellen): Wahrzeichen-Bilder pro Region, Avatar-Ausrüstung, Profil mit Fähigkeiten-Netz, Lexikon und Urkunden, perfekte Regionen in Gold, Wunsch-Stationen. Details unter „Sammeln“.
5. **Besuche & Sterne-Ära** (gebaut, mit Fake-KI im Browser durchgespielt, Besuchs-Prompts einmal mit den echten Modellen): Inspektor mit den Sterne-Rängen, alle Besuche mit Vollbild-Auftritt, Gästebuch und Zeitungsarchiv, Jury-Figuren und Rang-Aufstieg im Vollbild. Details unter „Besuche“.
6. **Welt-Themen & Feiertage** (gebaut, mit Fake-KI im Browser durchgespielt, Prompts mit den echten Modellen getestet und nachgeschärft): Pro Welt ein Thema mit KI-Prüfung, das neue Gerichte prägt, bis man es herausnimmt; ein Feiertagskalender, der pro Welt und Feiertag ein Gericht festlich macht. Stationen werden deshalb weiter erst beim Öffnen generiert und nicht vorab. Details unter „Themen und Feiertage“.
7. **Safran & Laden** (gebaut, mit Fake-KI im Browser durchgespielt, Prompts einmal mit den echten Modellen): Safran als Währung mit Flug in die Leiste, Laden mit Kartenstilen, Gästen, Trainings- und Extra-Wunsch-Stationen, Neu malen, dazu unterwegs 50:50-Joker, Einspruch, Zeitungskritik und Station tauschen; kostenloser Chat pro Station. Details unter „Safran und Laden“.
8. **Der Rivale** (gebaut am 11.12.2026, mit Fake-KI im Browser durchgespielt, Prompts und ein Teller-Bild einmal mit den echten Modellen): Günther taucht bei etwa jeder fünften Station unangekündigt auf und kocht dasselbe Gericht; Duell in der Verkostung mit Sprüchen, beiden Tellern und Bilanz, er wächst mit dir. Details unter „Der Rivale“. Duelle mit Freunden sind bewusst weggelassen.
9. **Dein Restaurant:** ein Spiel im Spiel – „Deine Straße“ mit Restaurants aus deinen Drei-Sterne-Gerichten, eigener Euro-Kasse, Personal, Ausbau und Probekochen; danach Ereignisse, Günthers Laden gegenüber und die Sterne-Ränge über die Restaurants. Details unter „Dein Restaurant“.
10. **Die Kochschule** (gebaut am 12.12.2026, mit Fake-KI im Browser durchgespielt, Prompts einmal mit den echten Modellen): Meisterkurse in einem Haus am Anfang der Straße, Meisterbriefe, Goldkarten mit Segen auf der Speisekarte, die Ausrüstung der Meister, der Straßenplan. Details unter „Die Kochschule (Meisterkurse)“. Das Imperium folgt als Phase 11.
11. **Das Imperium** (gebaut am 12.12.2026, mit Fake-KI im Browser durchgespielt): Viertel, Filialen, Geschäftsführung, Foodtrucks und Festival, große Projekte, Ruhm, Kochshow mit Live-Chat, Kochbuch, Günther Gastro GmbH mit Kronen und Finale, Titel. Details unter „Das Imperium (Phase 11)“.
12. **Muskat, die Küchenkatze** (gebaut am 12.12.2026, mit Fake-KI im Browser durchgespielt): Tutorials mit Spotlight für jede Funktion beim ersten Sehen, Mitfeiern, Trösten, Küchentipps, Willkommen zurück, „Muskat erklärt“ im Profil. Details unter „Muskat, die Küchenkatze“.

Zwischendurch, unabhängig von den Phasen (beide gebaut am 11.12.2026):

- **Umstände pro Welt** (15.12.2026): Ein Ernährungsziel oder eine Stimmung („viel Protein, wenig Kalorien“, „Aufbau“, „Comfort Food“) ist kein Teil dessen, was man in einer Welt lernt, sondern ein Umstand, der sich ändern kann. Jede Welt hat dafür ein Feld „Umstände“ in eigenen Worten (`learn_worlds.circumstances`, `PUT /reise/worlds/{id}/circumstances`); der Reiseplaner übersetzt es in Regeln und Grenzwerte der Welt (die Regeln, die nichts damit zu tun haben, bleiben). Sie wirken ab der nächsten Station, Lernstand und Pfad bleiben. Der Lehrplan nimmt sie bewusst nicht auf (Ernährungsformen wie vegetarisch dagegen schon). Beim Erschaffen werden die erkannten Regeln die ersten Umstände.
- **Extra-Stationen** (15.12.2026): „Extra-Station wünschen“ oben bei der Welt: ein Wunsch in eigenen Worten (Reste, Lust, Anlass), kostenlos und unbegrenzt. Der Reiseplaner macht daraus ein echtes Gericht auf dem aktuellen Niveau, an dem die Person etwas Neues lernt (eine Fähigkeit, die sie noch nicht hatte oder die schwach ist). Sie liegt in einer Neben-Region der Welt (Weg „extra“, eine pro Niveau), öffnet sich sofort und zählt wie jede Station (XP, Sterne, Fähigkeiten, Jury, keine Besuche), ist aber kein Schritt des Pfads, keine Bedingung für die Prüfung und zählt nicht zu den Sternen der Region (`POST /reise/worlds/{id}/extra`, Rolle `extra`).
- **Ziel pro Portion und Vorschläge** (16.12.2026): Aus „wenig Kalorien“ als Satz machte das Modell das Extreme (magere Pute mit Gemüse, kein Reis, keine Tortilla). Die Umstände werden deshalb zu Zahlen, die Forge bei jedem Rezept nachrechnet: Kalorien als Bereich (`limits.min_kcal`–`max_kcal`, die Untergrenze hält eine Portion satt), Protein als Untergrenze (`min_protein_g`), Zeit höchstens (`max_minutes`). Die Zahlen stehen als „Ziel pro Portion“ in jeder Weltbeschreibung (`world_brief`) und nicht mehr zusätzlich als Regel-Satz; bricht ein Rezept sie (±5 %), bessert der Koch mit den echten Zahlen nach. Von Hand: „Ziel pro Portion“ im Umstände-Blatt (`PUT /reise/worlds/{id}/limits`, ohne KI). Extra-Stationen: was weg muss (Text und/oder Kühlschrankfoto) → `POST /reise/worlds/{id}/extra/ideas` liefert drei verschiedene Vorschläge (andere Küche, Garmethode, Art Gericht), „Neue Vorschläge“ schließt die gezeigten aus; erst der gewählte wird mit `POST …/extra` (`wish`, `idea`) zur Station, ohne zweiten KI-Aufruf. Die Portionen richten sich nach der Menge. Auf der Karte hängen Extras als kleine Kreise an einer Station: offene und das „+“ an der aktuellen, gekochte dort, wo sie gewünscht wurden (`special.at`); der Kasten oben bei der Welt ist weg. Offene Extra-Stationen lassen sich in ihrer Station unten entfernen (`DELETE /reise/stages/{id}/extra`, mit Rückfrage); gekochte bleiben, sie haben XP und Sterne gebracht.
- **Kompletter Neustart einer Person:** `python -m app.admin reset-reise --owner-of "<Welt>" [--apply]` löscht alle Welten (mit allem darin) und das Reise-Profil; im Kochbuch gespeicherte Rezepte bleiben.
- **Echte Gerichte statt Technik-Vorführungen** (15.12.2026): In zwei Mahlzeiten-Welten gab es fast nur mageres Geflügel mit Gemüse aus der Pfanne, weil der Planer jedes Gericht um seine Technik herum baute. Region- und Tausch-Planer bekommen dafür nur einen Satz (`REAL_DISHES`): Gerichte planen, wie man sie wirklich kocht und isst – Klassiker, Hausmannskost, Gerichte aus aller Welt –, die Technik steckt darin. Bewusst keine weiteren Regeln (Beilage, Sauce): Der Planer entscheidet selbst. Für schon geplante Regionen gibt es `python -m app.admin replan-stations "<Welt>" … [--apply]`: neue Gerichte für alle noch nicht gekochten Stationen und das Prüfungsgericht, Lernziele bleiben, nicht als Tausch gezählt.
- **Ein Kochmodus für Rezepte und Reise** (gebaut am 12.12.2026): Die Station der Reise nutzt jetzt denselben Kochmodus wie die Rezeptseite (`components/recipe-cooking.tsx`), im dunklen Reise-Look. Man kann Zutaten abhaken (neue Zutaten tragen „neu“ und klappen ihre Erklärung auf), die Mengen in den Schritten sind hervorgehoben (`lesson.units`), der nächste offene Schritt leuchtet, die Lernkarten hängen unter ihrem Schritt. Dazu Fortschrittsleiste, „Bildschirm bleibt an“, gespeicherter Fortschritt und am Ende „Alles gekocht!“ mit dem Weg zur Jury. In Prüfungen lassen sich die Zutaten abhaken. Die Haptik ist überall gleich: Abhaken tickt, ein erledigter Schritt poppt, das Ende ist ein Erfolg. Die Rezeptseite bekam dafür „Erklär mir diesen Schritt“: eine Glühbirne pro Schritt, ein kurzer KI-Text erst auf Antippen (`POST /ai/step-tip`), den das Gerät sich merkt, solange der Schritt gleich bleibt.

- **Einkaufswagen an jeder Zutat:** rechts neben jeder Zutat ein Symbol, das sie sofort und ohne KI auf die Crave-Einkaufsliste legt, wie bei den Events; danach steht dort ein Haken. In der Lektion, in der Zutatenliste der Prüfung (dazu „Alle auf die Einkaufsliste“) und bei normalen Rezepten (dort mit der gewählten Portionenzahl). Der Haken prüft, ob die Zutat für dieses Gericht schon auf der Liste steht (`components/ingredient-cart.tsx`).
- **Welten archivieren:** In „Deine Welten“ neben dem Papierkorb. Die Welt verschwindet aus der Auswahl und steht unten im Archiv; Sterne, XP und Fortschritt bleiben, und „Zurückholen“ öffnet sie wieder (`POST /reise/worlds/{id}/archive`, `learn_worlds.archived`). Liegen alle Welten im Archiv, bietet die Reise das Archiv oder eine neue Welt an.
