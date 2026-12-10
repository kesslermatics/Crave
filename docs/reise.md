# Reise – Kochen lernen als Spiel

Stand: 10.12.2026 · Phase 0 (Mockup mit Testdaten) ist gebaut, ab Phase 1 kommen echte Daten.

## Idee

Du wählst eine **Welt** (ein Thema, z. B. „Low Cal, High Protein“) und läufst auf einer vertikalen Karte von **Station** zu **Station**. Jede Station ist ein KI-Gericht mit einem **Lernziel** und einer zusätzlichen **Lernschicht** (Warum?, Profi-Tipp, typischer Fehler, woran erkennst du's, Zusatzschritte, Zwischenfotos, Lexikon). Gespeichert wird nur das normale Rezept. Eine **Jury** bewertet Fotos und Selbsteinschätzung, die Punkte bringen XP und Ränge.

Aufbau: Welt → Regionen (ca. 5 Stationen + Regionsprüfung) → Stationen.

## Entscheidungen

- Der Tab heißt **Reise**.
- **Ein Rang für alle Welten**, Fortschritt pro Welt.
- Ränge hängen nur an den **XP**.
- **Jede Abgabe schaltet die nächste Station frei.** Prüfungen muss man bestehen.
- **Sterne pro Station** (1–3), nachkochen verbessert sie, und jeder Versuch bleibt an der Station sichtbar.
- Die Jury wächst mit dem Rang: erst Ausbilder, dann Küchenchef, dann Inspektor.
- Hell oder dunkel: wird nach Phase 0 entschieden.

## Ränge

| Rang | ab XP | Hürde |
|---|---|---|
| Küchenhilfe | 0 | |
| Lehrling · 1./2./3. Lehrjahr | 150 / 500 / 1.000 | |
| Jungkoch (Commis) | 1.800 | Gesellenprüfung |
| Demi-Chef de Partie | 3.000 | |
| Chef de Partie | 4.500 | |
| Sous-Chef | 7.000 | |
| Küchenchef | 10.000 | |
| Küchenmeister | 14.000 | Meisterprüfung |
| ★ / ★★ / ★★★ | 20.000 / 28.000 / 40.000 | Inspektor |

Die XP laufen weiter, aber Titel mit Hürde gibt es erst nach bestandener Prüfung. Die Werte stehen in `frontend/src/lib/reise.ts` (`RANKS`).

**XP pro Station:** `(100 + 15 × (Region − 1)) × Score/100`. Zwischenfotos geben +10 % (höchstens +20 %), eine bestandene Regionsprüfung ×3. Beim Nachkochen zählt nur die Verbesserung gegenüber dem besten Versuch.

## Jury

Selbsteinschätzung: Geschmack 1–10, Würzung (fad ↔ versalzen), Garpunkt (roh ↔ übergart), Zeit und optional „Was lief schief?“.

| Kriterium | Gewicht |
|---|---|
| Lernziel erreicht (Technik) | ×2 |
| Geschmack & Würzung | ×1,5 |
| Garpunkt & Textur | ×1 |
| Optik & Anrichten | ×1 |
| Rezepttreue & Sorgfalt | ×1 |

Der Score (0–100) ergibt die Sterne: ab 50 ★, ab 70 ★★, ab 88 ★★★.

## Fähigkeiten

Ein fester Katalog mit 16 Fähigkeiten (`SKILLS` in `lib/reise.ts`). Jede Station trainiert ein bis zwei davon, und die Jury bewertet jede trainierte Fähigkeit mit 0–10. Pro Fähigkeit gibt es zwei Werte:

- **Stufe (1–10):** kommt aus den Fähigkeits-XP (Stations-XP × Bewertung/10). Sie steigt nur, das hält die Motivation.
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

**Große Prüfungen** (Hürden für bestimmte Ränge):

- **Gesellenprüfung (Warenkorb):** Du bekommst Zutaten, planst das Gericht selbst und kochst es. Bewertet werden Plan und Ergebnis. Danach wird die Jury zum Küchenchef.
- **Meisterprüfung:** ein Zwei-Gänge-Menü aus dem Warenkorb, mit Zeitplan.
- **Inspektor (★/★★/★★★):** Unangekündigt wird eine der nächsten 5 Stationen streng bewertet. Welche es war, erfährst du erst danach. ★★ braucht 2 Besuche, ★★★ braucht 3, jeweils mit mindestens 85 Punkten.
- Belohnungen: Urkunde (Gesellen- oder Meisterbrief mit dem Prüfungsfoto), Avatar-Ausrüstung und Freischaltungen (z. B. Wunsch-Stationen).

## Phasen

0. **Look & Feel** ✅: Karte, Eintauchen, Lektion, Verkostungs-Show, Prüfungs-Intro, Stempel, Rang-Aufstieg, Haptik und hell/dunkel als Mockup mit Testdaten (`lib/reise-mock.ts`).
1. **Fundament & Generierung:** Tabellen (`learn_worlds`, `learn_regions`, `learn_stages`, `learn_attempts`, `learn_profiles`), Welt anlegen (KI-Steckbrief, Geräte, Ausschlüsse, Einkaufsradius), Regionsplanung, Station generieren (erst Koch, dann Ausbilder und Bild parallel, im Hintergrund mit Fortschritt), Prüfung der Weltregeln, Schutz vor Wiederholungen, Karte und Lektion an echte Daten anschließen, Rezept speichern.
2. **Verkostung, Sterne & XP:** Abgabe, Jury, Sterne, XP, Fähigkeiten (Stufe und Form), Versuche pro Station, beim Nachkochen Hinweise aus dem letzten Versuch.
3. **Prüfungen:** Regionsprüfung mit Theorie, Nachhilfe und Nachprüfung, Tor-Animation, Siegel, Gesellen- und Meisterprüfung, Jury-Wechsel.
4. **Immersion & Sammeln:** Wahrzeichen-Bilder pro Region, Avatar-Ausrüstung, Profil mit Fähigkeiten-Netz, Lexikon und Urkunden, perfekte Regionen in Gold.
5. **Sterne-Ära & Feinschliff:** Inspektor, nächste Station vorgenerieren, „Anderes Gericht“, Zutaten auf die Einkaufsliste, Welten archivieren.
