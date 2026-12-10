# Reise: Koch-Avatare

Stand: 10.12.2026. Die Figur der Reise ist ein festes Bild pro Rang, kein Porträt und keine Generierung zur Laufzeit. Es gibt zwei Figuren: Koch (`m`) und Köchin (`f`). Die Person wählt ihre Figur im Küchenprofil.

- Bilder: `frontend/public/reise/avatars/<figur>/rank-0…12.webp` (512 px, leicht eng geschnitten, damit die Figur den runden Rahmen füllt)
- Vorlagen (Rang 0, ungeschnitten): `backend/scripts/reise_avatar_templates/<figur>.webp`
- Skript mit allen Prompts: `backend/scripts/reise_avatars.py`
- Modell: `google/gemini-3.1-flash-lite-image` über OpenRouter (Bild-Ausgabe über Chat Completions mit `modalities: ["image", "text"]`)
- Kosten: ca. 3,4 Cent pro Bild, also ca. 0,45 $ für eine Figur (13 Bilder) und ca. 0,90 $ für beide (Stand Dezember 2026, über den eigenen Google-Key)

## So entsteht eine Serie

1. **Rang 0 (Küchenhilfe)** wird nur aus dem Prompt erzeugt. Für jede weitere Figur gibt es den Koch als **Stil-Vorlage** dazu, damit Stil, Licht und Bildausschnitt gleich bleiben.
2. Rang 0 wird ungeschnitten als **Vorlage** gespeichert.
3. **Rang 1–12** bekommen diese Vorlage als Bild mit: dieselbe Figur, nur das Outfit wechselt.
4. Jedes Bild wird auf 87 % zugeschnitten (Ausschnitt etwas nach oben gesetzt, damit hohe Mützen ganz bleiben) und als WebP mit 512 px gespeichert.

## Der Prompt

Er setzt sich aus Bausteinen zusammen, alle in `backend/scripts/reise_avatars.py`:

| Baustein | Inhalt |
|---|---|
| Einleitung | leer (Rang 0 des Kochs), Stil-Vorlage (Rang 0 jeder weiteren Figur) oder Vorlage (Rang 1–12) |
| Figur | `FIGURES[<figur>]`: wer es ist und wie das Gesicht aussieht |
| Rahmen | Kopf und Oberkörper, mittig, frontal, füllt das Bild |
| Outfit | `RANK_LOOKS[<rang>]`, siehe Tabelle unten |
| Stil | `STYLE`: der Ton-Look der Welt-Icons |
| Hintergrund | quadratisch, dunkles Espressobraun mit Safran-Glühen, kein Text |

### Rang 0, Koch (ohne Vorlage)

```text
Game avatar icon of a cute, generic chef mascot: a simple toy-like young man, like a game piece on a board game map, not a realistic portrait. Very simple face: a round head, two small dark dot eyes, a small friendly smile and soft rosy cheeks, short dark-brown hair mostly hidden under the headwear. Head and upper body, centred, facing the viewer, filling most of the frame. Outfit: a simple white cotton kitchen cap and a plain beige apron over a t-shirt. Style: stylised 3D render with soft clay-like materials, rounded friendly shapes, warm saffron-gold, caramel and espresso-brown palette, gentle rim light, playful premium game UI look, as simple and iconic as an app icon. Square 1:1, plain dark espresso-brown background with a soft saffron glow behind the head. Absolutely no text, letters, numbers or logos.
```

### Rang 0, Köchin (mit dem Koch als Stil-Vorlage)

```text
Use the attached picture as the style reference: the same rendering style, materials, colours, proportions, pose, framing, lighting and background, but a different figure as described. Game avatar icon of a cute, generic chef mascot: a simple toy-like young woman, like a game piece on a board game map, not a realistic portrait. Very simple face: a round head, two small dark dot eyes with tiny lashes, a small friendly smile and soft rosy cheeks, dark-brown hair in a short ponytail peeking out under the headwear. Head and upper body, centred, facing the viewer, filling most of the frame. Outfit: a simple white cotton kitchen cap and a plain beige apron over a t-shirt. Style: stylised 3D render with soft clay-like materials, rounded friendly shapes, warm saffron-gold, caramel and espresso-brown palette, gentle rim light, playful premium game UI look, as simple and iconic as an app icon. Square 1:1, plain dark espresso-brown background with a soft saffron glow behind the head. Absolutely no text, letters, numbers or logos.
```

### Rang 1–12 (mit Rang 0 der Figur als Vorlage), hier Rang 4 des Kochs

```text
Use the attached picture as the template: the very same figure with the same head, face, colours, pose, framing, lighting and background, only the outfit changes. Game avatar icon of a cute, generic chef mascot: a simple toy-like young man, like a game piece on a board game map, not a realistic portrait. Very simple face: a round head, two small dark dot eyes, a small friendly smile and soft rosy cheeks, short dark-brown hair mostly hidden under the headwear. Head and upper body, centred, facing the viewer, filling most of the frame. Outfit: a medium white chef's toque, a crisp white double-breasted chef jacket and a saffron neckerchief. Style: stylised 3D render with soft clay-like materials, rounded friendly shapes, warm saffron-gold, caramel and espresso-brown palette, gentle rim light, playful premium game UI look, as simple and iconic as an app icon. Square 1:1, plain dark espresso-brown background with a soft saffron glow behind the head. Absolutely no text, letters, numbers or logos.
```

### Outfits pro Rang

| # | Rang | Outfit (`RANK_LOOKS`) |
|---|---|---|
| 0 | Küchenhilfe | a simple white cotton kitchen cap and a plain beige apron over a t-shirt |
| 1 | Lehrling, 1. Lehrjahr | a small white chef's toque and a white chef jacket with exactly one wide saffron stripe around the upper sleeve |
| 2 | Lehrling, 2. Lehrjahr | … exactly two wide saffron stripes around the upper sleeve, clearly separated |
| 3 | Lehrling, 3. Lehrjahr | … exactly three wide saffron stripes around the upper sleeve, clearly separated |
| 4 | Jungkoch | a medium white chef's toque, a crisp white double-breasted chef jacket and a saffron neckerchief |
| 5 | Demi-Chef de Partie | … plus a small copper ladle pin |
| 6 | Chef de Partie | a medium white chef's toque, a white double-breasted chef jacket and a caramel-brown bib apron |
| 7 | Sous-Chef | a tall white chef's toque and a white double-breasted jacket with espresso-brown piping |
| 8 | Küchenchef | a tall pleated white chef's toque and an elegant white jacket with golden buttons |
| 9 | Küchenmeister | a very tall pleated chef's toque, a white jacket with golden buttons and a golden medal on a ribbon |
| 10 | Ein Stern | … golden collar trim, and exactly one large shiny golden star badge on the chest, clearly visible |
| 11 | Zwei Sterne | … exactly two large shiny golden star badges side by side on the chest, clearly visible |
| 12 | Drei Sterne | … toque with a thin golden band, … exactly three large shiny golden star badges in a row on the chest, clearly visible |

Der vollständige Text steht im Skript.

## Befehle

Der Key ist der Crave-OpenRouter-Key (`OPENROUTER_API_KEY` in den Dokploy-Variablen des Backends).

```bash
# beide Figuren, alle Ränge (Rang 0 wird nur neu gemalt, wenn er angefragt ist oder die Vorlage fehlt)
OPENROUTER_API_KEY=... python backend/scripts/reise_avatars.py

# einzelne Ränge einer Figur neu
OPENROUTER_API_KEY=... python backend/scripts/reise_avatars.py --chef f --ranks 3 7

# eine Figur komplett neu, auch die Vorlage
OPENROUTER_API_KEY=... python backend/scripts/reise_avatars.py --chef m
```

Wird die Vorlage (Rang 0) neu gemalt, müssen alle anderen Ränge dieser Figur mit neu entstehen, sonst passt die Figur nicht mehr zusammen.

## Neue Figur hinzufügen

1. Im Skript einen Eintrag in `FIGURES` anlegen, z. B. `"b"` für eine Figur mit Bart, und `python backend/scripts/reise_avatars.py --chef b` ausführen. Rang 0 bekommt den Koch automatisch als Stil-Vorlage.
2. Bilder ansehen. Passt ein Rang nicht, mit `--ranks` einzeln neu erzeugen.
3. Die Figur in der App freischalten:
   - `frontend/src/lib/reise.ts`: den Typ `Chef` erweitern und `avatarSrc` anpassen (dort ist bisher nur `"f"` neben dem Standard `"m"` vorgesehen)
   - `frontend/src/components/reise-create.tsx`: Eintrag in `CHEFS` mit dem Namen für die Auswahl; mehr als zwei Figuren brauchen ggf. ein anderes Raster als `grid-cols-2`
   - `backend/app/reise.py`: `ProfileUpdate.chef` (`Literal["m", "f"]`) erweitern
   - Die Spalte `learn_profiles.chef` ist `VARCHAR(1)`: Schlüssel mit einem Zeichen wählen, sonst Spalte und Migration in `backend/app/db.py` anpassen
   - Der Titel des Profil-Blatts in `frontend/src/components/reise-view.tsx` („Dein Koch“/„Deine Köchin“)

## Neuen Rang hinzufügen

Ränge stehen an drei Stellen, alle in derselben Reihenfolge: `RANKS` in `frontend/src/lib/reise.ts`, `RANK_XP` in `backend/app/reise.py` und `RANK_LOOKS` im Skript. Danach den neuen Rang für jede Figur erzeugen (`--chef m --ranks 13` und `--chef f --ranks 13`).

## Ausrüstung

Die 8 Ausrüstungs-Bilder (`frontend/public/reise/gear/<schlüssel>.webp`, 256 px) entstehen mit `backend/scripts/reise_gear.py` im selben Stil wie die Figuren (`STYLE` aus `reise_avatars.py`). Die Schürze wird zuerst ohne Vorlage gemalt und liegt ungeschnitten in `backend/scripts/reise_avatar_templates/gear.webp`; alle anderen Gegenstände bekommen sie als Stil-Vorlage. Die Motive stehen in `ITEMS` im Skript, Schlüssel und Reihenfolge wie `GEAR` in `backend/app/reise.py` und `frontend/src/lib/reise.ts`.

```bash
OPENROUTER_API_KEY=... python backend/scripts/reise_gear.py                  # alle
OPENROUTER_API_KEY=... python backend/scripts/reise_gear.py --items pfanne    # einzelne neu
```

Kosten: 8 Bilder und ein neu gemalter Schneebesen, zusammen ca. 0,30 $. Gelernt: Die Vorlage überträgt auch ihren Hintergrund. Der erste Schneebesen hatte deshalb ein braunes Quadrat hinter sich; „standing upright on its own, nothing behind it“ hat es behoben.

Neuer Gegenstand: Eintrag in `ITEMS`, in `GEAR` (Backend, mit Meilenstein in `earned_gear`) und in `GEAR` (Frontend, mit Name, Ziel und Text), dann `--items <schlüssel>`.

## Besuche

Die 26 Besucher-Bilder (`frontend/public/reise/visitors/<schlüssel>.webp`, 512 px) entstehen mit `backend/scripts/reise_visitors.py`. Personen (und die Katze) bekommen den Koch (`reise_avatar_templates/m.webp`) als Stil-Vorlage und sehen deshalb aus wie Figuren aus demselben Brettspiel. Ereignisse ohne Person (Stromausfall, Mystery-Kiste …) bekommen die Ausrüstungs-Vorlage. Die Motive stehen in `PEOPLE` und `EVENTS` im Skript.

```bash
OPENROUTER_API_KEY=... python backend/scripts/reise_visitors.py                   # alle
OPENROUTER_API_KEY=... python backend/scripts/reise_visitors.py --items ramsay    # einzelne neu
```

Im selben Skript stehen die drei Jury-Figuren (`JURY`: Ausbilder, Küchenchef, Prüfungsausschuss); sie landen in `frontend/public/reise/jury/`.

Kosten: 26 Besucher, 3 Jury-Figuren und 5 neu gemalte, zusammen ca. 1,15 $. Gelernt: Alter muss man deutlich sagen („a very old … grandmother (about 85) with wrinkles“, „clearly a small kid and not an adult“), sonst sehen alle wie der junge Koch aus. Bei Tieren und Szenen hilft „nothing behind it“, sonst malt das Modell eine helle Küche dazu.

## Freigestellt

Für die Vollbild-Szenen (Auftritt eines Besuchers, Jury, Rang-Aufstieg) gibt es jede Figur zusätzlich mit transparentem Hintergrund in `cut/` neben dem Original, z. B. `visitors/cut/ramsay.webp` oder `avatars/m/cut/rank-3.webp`. Sie entstehen lokal und ohne API-Kosten mit `backend/scripts/reise_cutouts.py` (Freistell-Modell `rembg`, einmal ca. 180 MB). Das Skript nach jedem neu gemalten Bild für dieses Bild erneut laufen lassen:

```bash
pip install "rembg[cpu]"
python backend/scripts/reise_cutouts.py                     # alles
python backend/scripts/reise_cutouts.py visitors/ramsay     # einzelne
```

Gelernt: Ein Tisch oder Hintergrund-Teil, der bis an den Bildrand reicht, wird mit entfernt, und was darauf liegt, schwebt dann. Gruppen deshalb ohne Tisch malen („no table, nothing in front of them“). Bei der Dinner-Runde schneidet das Standardmodell die hellen Stimmkarten weg; für sie nimmt das Skript `u2net` (`MODEL_FOR`).

## Was wir gelernt haben

- Ein detailliertes Porträt wirkte zu sehr wie eine bestimmte Person. Gewollt ist eine allgemeine Spielfigur wie im ersten Mockup: Punktaugen, runder Kopf, Ton-Look wie die Welt-Icons. Eine flache Vektor-Variante wurde verglichen und verworfen.
- Mengen braucht das Modell ausdrücklich: „exactly two wide stripes … clearly separated“ statt „two thin stripes“. Sterne sind am Kragen kaum zu sehen und gehören groß auf die Brust („large shiny golden star badges … clearly visible“).
- Mit der Vorlage als Bild bleibt die Figur über alle Ränge stabil, ohne Vorlage nicht.
- Im kleinen Kreis (Karte 52 px, Kopfzeile 40 px) wirkt die Figur nur mit engerem Zuschnitt. Vorher immer einmal klein im Kreis ansehen.
