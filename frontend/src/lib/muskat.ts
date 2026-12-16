/**
 * Muskat, die Küchenkatze der Reise: Sie erklärt jede Funktion, wenn man sie zum ersten Mal sieht (Tutorials mit
 * Spotlight), feiert große Momente mit, tröstet nach einem schwachen Teller und schläft am Kartenrand – antippen gibt
 * einen Küchentipp. Die Texte sind fest geschrieben (keine KI, nichts über generierte Gerichte).
 *
 * Ein Tutorial startet von selbst, sobald sein Auslöser (ein Element mit `data-tut="…"`) sichtbar ganz oben auf dem
 * Bildschirm liegt und es noch nicht gesehen wurde. Jeder Schritt zeigt auf ein Ziel (`data-tut`) oder spricht ohne Ziel
 * in die Mitte. Gesehen merkt sich das Profil (backend/app/reise.py → /reise/tutorials).
 */

/** Gleiche Schlüssel wie POSES in backend/scripts/reise_muskat.py; die App zeigt nur die freigestellten Bilder. */
export type MuskatPose = "hallo" | "zeigt" | "oben" | "unten" | "erklaert" | "staunt" | "jubelt" | "denkt" | "misstrauisch" | "troestet" | "schlaeft" | "liest";

export const MUSKAT_POSES: readonly MuskatPose[] = ["hallo", "zeigt", "oben", "unten", "erklaert", "staunt", "jubelt", "denkt", "misstrauisch", "troestet", "schlaeft", "liest"];

export const muskatSrc = (pose: MuskatPose) => `/reise/muskat/cut/${pose}.webp`;

export type TutorialStep = {
    /** `data-tut` des Ziels. Ohne Ziel bleibt alles dunkel und Muskat spricht unten in der Mitte. */
    target?: string;
    /** Höchstens zwei Sätze; **so** wird ein Wort hervorgehoben. */
    text: string;
    /** Ohne: Muskat zeigt zum Ziel (ohne Ziel: sie erklärt). */
    pose?: MuskatPose;
    /** Erst das Antippen des Ziels geht weiter (statt „Weiter“). */
    tap?: boolean;
    /** Taucht das Ziel nicht auf, wird nur dieser Schritt übersprungen (sonst endet das Tutorial). */
    optional?: boolean;
};

export type Tutorial = {
    key: string;
    /** Für die Liste „Muskat erklärt“ im Profil. */
    title: string;
    /** `data-tut` des Elements, mit dem das Tutorial startet. */
    trigger: string;
    /** Sofort, sobald die Ebene mit dem Auslöser ganz oben liegt – auch wenn er gerade außerhalb des Bildes ist
     *  (die Verkostung: Wer die Show überspringt, steht oben, der Auslöser ganz unten). */
    eager?: boolean;
    steps: TutorialStep[];
};

/** Reihenfolge = Vorrang, wenn mehrere Auslöser gleichzeitig sichtbar sind. */
export const TUTORIALS: readonly Tutorial[] = [
    {
        key: "willkommen", title: "Willkommen", trigger: "erste-welt", steps: [
            { text: "Hallo! Ich bin **Muskat**, die Küchenkatze. Immer wenn du etwas Neues entdeckst, zeig ich es dir kurz.", pose: "hallo" },
            { target: "erste-welt", text: "Hier beginnt deine Reise: Erschaff deine erste **Welt**. Tipp drauf!", tap: true },
        ],
    },
    {
        key: "kuechenprofil", title: "Dein Küchenprofil", trigger: "kuechenprofil", steps: [
            { target: "kuechenprofil", text: "Erst ein paar Fragen zu **deiner Küche**: Allergien, was du nicht magst, welche Geräte du hast.", pose: "erklaert" },
            { target: "kuechenprofil", text: "Das gilt dann für **jede Welt**. Ändern kannst du es jederzeit über deine Figur oben." },
        ],
    },
    {
        key: "welt-idee", title: "Eine Welt erschaffen", trigger: "welt-idee", steps: [
            { target: "welt-idee", text: "Jetzt das Wichtigste: **Was willst du lernen?** Je genauer du es beschreibst, desto besser passt die Welt." },
            { target: "welt-idee", text: "Die KI baut daraus eine ganze Welt mit **Regionen und Stationen** – nur für dich.", pose: "staunt" },
        ],
    },
    {
        key: "karte", title: "Die Karte", trigger: "station-aktuell", steps: [
            { text: "Hier ist deine **Karte**! Kurz das Wichtigste, dann geht es an den Herd.", pose: "staunt" },
            { target: "station-aktuell", text: "Jeder Kreis ist eine **Station**: ein Gericht, das du wirklich kochst. Hier stehst du gerade." },
            { target: "region", text: "Stationen gehören zu **Regionen**. Am Ende jeder Region wartet eine Prüfung.", optional: true },
            { target: "rang", text: "Das bist du. Mit jedem Gericht sammelst du **XP** und steigst im Rang auf." },
            { target: "safran", text: "Und das ist **Safran**, die Währung der Reise. Du verdienst ihn mit Sternen und gibst ihn im Laden aus." },
            { target: "station-aktuell", text: "Genug geredet: Tipp auf deine **Station**!", tap: true, pose: "jubelt" },
        ],
    },
    {
        key: "station", title: "Eine Station", trigger: "fertig-gekocht", steps: [
            { target: "lernziele", text: "Hier steht, was du an dieser Station **lernst**. Genau darauf achtet nachher die Jury." },
            { target: "zutaten", text: "Die **Zutaten**: Antippen hakt ab, der Wagen daneben setzt sie auf deine Einkaufsliste." },
            { target: "zubereitung", text: "Hak jeden **Schritt** ab, wenn er erledigt ist. Der nächste leuchtet auf, und der Bildschirm bleibt an." },
            { target: "lernkarten", text: "**Lernkarten** erklären die Handgriffe direkt unter den Schritten. Hier blendest du sie ein und aus." },
            { target: "chat", text: "Unsicher? Im **Chat** fragst du deinen Ausbilder alles zum Gericht. Kostet nichts." },
            { target: "fertig-gekocht", text: "Gekocht? Dann hier tippen, ein **Foto** machen und abgeben. Ich bin gespannt!", pose: "jubelt" },
        ],
    },
    {
        key: "abgabe", title: "Die Abgabe", trigger: "abgabe-foto", steps: [
            { target: "abgabe-foto", text: "Ein **Foto** vom fertigen Teller. Gutes Licht hilft der Jury mehr als jeder Filter." },
            { target: "abgabe-zwischenfotos", text: "**Zwischenfotos** sind freiwillig und bringen je 10 % mehr XP. In Prüfungen sind sie Pflicht." },
            { target: "abgabe-einschaetzung", text: "Die Jury kann nicht probieren. Sag ihr **ehrlich**, wie es geschmeckt hat – das bringt dich am weitesten.", pose: "erklaert" },
        ],
    },
    {
        key: "jury", title: "Die Jury", trigger: "verkostung-fertig", eager: true, steps: [
            { target: "jury-kriterien", text: "Die Jury bewertet jedes **Kriterium** von 0 bis 10. Manche zählen doppelt." },
            { target: "jury-gesamt", text: "Daraus wird die **Gesamtnote**. Ab 50 Punkten gibt es einen Stern, ab 70 zwei, ab 80 drei." },
            { target: "jury-feedback", text: "Das lohnt sich am meisten: was **stark** war und was du **nächstes Mal** anders machst.", pose: "erklaert" },
            { target: "jury-xp", text: "Dazu **XP** für deinen Rang und für deine **Fähigkeiten**. Nachkochen zählt, sobald du besser wirst." },
            { target: "einspruch", text: "Findest du die Note unfair? Mit **Einspruch** schaut die Jury nochmal hin – das kostet Safran.", optional: true, pose: "denkt" },
            { target: "verkostung-fertig", text: "Das war's! Jede Station kannst du jederzeit **nochmal kochen**.", pose: "jubelt" },
        ],
    },
    {
        key: "pruefung", title: "Prüfungen", trigger: "pruefung", steps: [
            { text: "Eine **Prüfung**! Die ist strenger als eine Station – aber du schaffst das.", pose: "erklaert" },
            { target: "pruefung-regeln", text: "Lies dir die **Regeln** kurz durch. Zwischenfotos sind hier Pflicht." },
            { target: "pruefung-belohnung", text: "Bestanden gibt es ein **Siegel** und Bonus-XP. Sonst erst eine Nachhilfe, dann die Nachprüfung. Kein Drama." },
            { target: "pruefung-start", text: "Bereit? **Gedrückt halten**, dann geht es los. Viel Glück!", pose: "jubelt" },
        ],
    },
    {
        key: "besuch", title: "Besuch in der Küche", trigger: "besuch", eager: true, steps: [
            { target: "besuch", text: "**Besuch** in deiner Küche! Manchmal schaut jemand vorbei und will etwas Bestimmtes sehen.", pose: "staunt" },
            { target: "besuch", text: "Nach der Jury sagt er seine Meinung – und legt dir bis zu **10 Punkte** obendrauf." },
        ],
    },
    {
        key: "rivale", title: "Günther, dein Rivale", trigger: "rivale-karte", eager: true, steps: [
            { target: "rivale-karte", text: "Das ist **Günther**, dein Rivale. Manchmal kocht er dasselbe Gericht wie du – und gibt gern an.", pose: "misstrauisch" },
            { target: "rivale-karte", text: "Schlägst du ihn, gibt es **Safran**. Verlierst du, kochst du einfach nochmal: Er tritt zur **Revanche** an.", pose: "misstrauisch" },
        ],
    },
    {
        key: "strasse-frei", title: "Deine Straße öffnet", trigger: "strasse-knopf", steps: [
            { text: "Du hast die **Gesellenprüfung**! Ab jetzt darfst du eigene **Restaurants** eröffnen.", pose: "jubelt" },
            { target: "strasse-knopf", text: "Tipp auf **deine Straße**!", tap: true },
        ],
    },
    {
        key: "wunsch", title: "Wunsch-Stationen", trigger: "wunsch", steps: [
            { target: "wunsch", text: "Neu: Pro Region darfst du dir eine Station **wünschen**. Tipp drauf und sag, was du kochen willst!", pose: "staunt" },
        ],
    },
    {
        key: "feiertag", title: "Feiertage", trigger: "feiertag", steps: [
            { target: "feiertag", text: "Ein **Feiertag** steht an! Das nächste neue Gericht in dieser Welt passt dazu.", pose: "jubelt" },
        ],
    },
    {
        key: "abzweigung", title: "Abzweigungen", trigger: "abzweigung", steps: [
            { text: "Dein **Lehrplan** in dieser Welt ist geschafft. Stark!", pose: "jubelt" },
            { target: "abzweigung", text: "Jetzt kannst du **abzweigen**: ein eigener Weg für ein Thema, das dich reizt." },
            { target: "wege", text: "Jeder Weg hat seinen eigenen Fortschritt. Hier **wechselst** du – der Hauptweg geht immer weiter.", optional: true },
        ],
    },
    {
        key: "extra", title: "Extra-Stationen und Umstände", trigger: "extra-wunsch", steps: [
            { target: "extra-wunsch", text: "Muss im Kühlschrank was weg? Tipp aufs **+** an deiner Station: Du bekommst drei Vorschläge für eine **Extra-Station** – kostenlos, so oft du willst." },
            { target: "umstaende", text: "Und hier stehen deine **Umstände**, z. B. Cut oder Comfort Food, mit einem Ziel pro Portion. Ändern geht jederzeit – dein Lernstand bleibt.", optional: true },
        ],
    },
    {
        key: "laden", title: "Der Laden", trigger: "laden", steps: [
            { target: "laden", text: "Im **Laden** tauschst du Safran gegen Hilfen: Joker, Einspruch, Gäste und schöne Kartenstile.", pose: "erklaert" },
        ],
    },
    {
        key: "profil", title: "Deine Spielerkarte", trigger: "profil", steps: [
            { target: "profil", text: "Deine **Spielerkarte**: Rang, Ausrüstung, Urkunden und alles, was du gesammelt hast." },
            { target: "faehigkeiten", text: "Hier siehst du, worin du **stark** bist. Schwache Fähigkeiten kommen gezielt wieder dran.", optional: true },
            { target: "muskat-erklaert", text: "Und hier erkläre ich dir alles **nochmal**, wann immer du willst.", pose: "hallo" },
        ],
    },
    {
        key: "lexikon", title: "Das Lexikon", trigger: "lexikon", steps: [
            { target: "lexikon", text: "Jede **Zutat** und jeder **Fachbegriff**, die dir unterwegs begegnen, landen hier. Zum Nachschlagen, wann immer du willst.", pose: "liest" },
        ],
    },
    {
        key: "strasse", title: "Deine Straße", trigger: "strasse-offen", steps: [
            { text: "Willkommen in **deiner Straße**! Hier verdienen deine besten Gerichte Geld.", pose: "hallo" },
            { target: "freier-platz", text: "Auf jedem **freien Platz** kann ein Restaurant stehen. Es verkauft genau ein Gericht.", optional: true },
            { target: "neues-restaurant", text: "Dafür brauchst du ein Gericht mit **drei Sternen**. Ab 80 Punkten kommt ein Scout vorbei.", optional: true },
            { target: "euro", text: "Restaurants verdienen **Euro**. Damit zahlst du Personal und Einrichtung – und irgendwann eine ganze Stadt." },
        ],
    },
    {
        key: "guenther-laden", title: "Günthers Läden", trigger: "guenther-laden", steps: [
            { target: "guenther-laden", text: "Günther hat **gegenüber eröffnet** und klaut deinem Lokal Gäste.", pose: "misstrauisch" },
            { target: "guenther-laden", text: "Fordere ihn zum **Duell**: Koch das Gericht besser als er, dann macht sein Laden dicht." },
        ],
    },
    {
        key: "ereignis", title: "Ereignisse", trigger: "ereignis", steps: [
            { target: "ereignis", text: "In deinem Restaurant ist **etwas passiert**! Du entscheidest – beide Antworten haben Folgen.", pose: "denkt" },
        ],
    },
    {
        key: "restaurant", title: "Dein Restaurant", trigger: "restaurant-offen", steps: [
            { text: "Dein **Restaurant** hat offen! Kurz, wie der Laden läuft.", pose: "jubelt" },
            { target: "kasse", text: "Hier landet das Geld. Die **Kasse** fasst nur ein paar Stunden, also leer sie regelmäßig." },
            { target: "engpass", text: "Hier siehst du, **was gerade bremst**: die Küche, der Service oder zu wenige Gäste." },
            { target: "qualitaet", text: "Die **Qualität** hält ein paar Wochen, dann sinkt sie. Koch das Gericht nach – das ist das **Probekochen**." },
            { target: "tab-team", text: "Ohne Leute läuft nichts. Tipp auf **Team**!", tap: true },
            { target: "team", text: "Köche kochen, der **Service** bedient. Jeder hat Stärken, Schwächen und eine Stimmung." },
        ],
    },
    {
        key: "raum", title: "Gastraum und Einrichtung", trigger: "raum", steps: [
            { target: "raum", text: "Dein **Gastraum**. Mehr Tische heißt mehr Plätze für Gäste." },
            { target: "einrichten", text: "Geräte machen die Küche schneller, **Deko** verbessert deinen Ruf. Alles zahlst du mit Euro." },
        ],
    },
    {
        key: "speisekarte", title: "Die Speisekarte", trigger: "speisekarte", steps: [
            { target: "speisekarte", text: "Deine **Speisekarte**. Jedes Gericht, das du je gekocht hast, kann darauf – das Signature-Gericht immer." },
            { target: "menue-jury", text: "Die **Menü-Jury** prüft, wie gut alles zusammenpasst. Gute Chemie bringt mehr Gäste.", optional: true },
        ],
    },
    {
        key: "testkueche", title: "Die Testküche", trigger: "testkueche", steps: [
            { target: "testkueche", text: "In der **Testküche** erfindest du ein eigenes Gericht. Du kochst es wie eine Station, dann darf es auf die Karte.", pose: "staunt" },
        ],
    },
    {
        key: "michelin", title: "Der Inspektor", trigger: "michelin", steps: [
            { target: "michelin", text: "Der **Inspektor** kommt unangekündigt. Überzeugt ihn dein Restaurant, gibt es einen **Stern**.", pose: "erklaert" },
        ],
    },
    {
        key: "filiale", title: "Filialen", trigger: "filiale", steps: [
            { target: "filiale", text: "Eine **Filiale** kopiert dieses Lokal in ein anderes Viertel. Ein Probekochen hebt dann alle auf einmal." },
        ],
    },
    {
        key: "kochschule", title: "Die Kochschule", trigger: "kochschule", steps: [
            { target: "kochschule", text: "Die **Kochschule**! Fünfzig Meister unterrichten hier, jeder mit eigenen Kursen.", pose: "staunt" },
            { target: "meister-tuer", text: "Hinter jeder **Tür** wartet ein Meister. Kurse zahlst du mit Euro aus deiner Straße.", optional: true },
            { target: "aufzug", text: "Mit dem **Aufzug** springst du zwischen den Etagen.", optional: true },
            { text: "Ein Kurs: zwei Lektionen und ein **Meisterstück**. Ab 70 Punkten gibt es den Meisterbrief und eine **Goldkarte**.", pose: "erklaert" },
        ],
    },
    {
        key: "imperium", title: "Deine Stadt", trigger: "ruhm", steps: [
            { text: "Eine ganze **Stadt**! Aus deiner Straße wird jetzt ein Imperium.", pose: "staunt" },
            { target: "ruhm", text: "**Ruhm** bringt in allen Vierteln mehr Gäste. Du bekommst ihn für Wünsche, Festivals und deine Show." },
            { target: "stadtplan", text: "Jedes **Viertel** hat eigene Gäste mit eigenem Geschmack. Mit genug Euro gehört es dir." },
            { target: "projekte", text: "**Große Projekte** bauen echte Stunden lang – und machen danach jedes Lokal besser." },
            { target: "guenther-kette", text: "Und Günther baut seine eigene **Kette**. Hol dir vier Kronen, dann kommt das große Finale.", pose: "misstrauisch" },
        ],
    },
    {
        key: "viertel", title: "Ein Viertel", trigger: "viertel", steps: [
            { target: "viertel", text: "Lies, was die **Gäste hier** mögen. Passt dein Gericht dazu, läuft es besser." },
            { target: "viertel-wunsch", text: "Jede Woche **wünscht** sich das Viertel ein Gericht. Kochst du es gut, kommen mehr Gäste.", optional: true },
            { target: "geschaeftsfuehrung", text: "Eine **Geschäftsführung** leert hier die Kassen für dich und entscheidet Ereignisse.", optional: true },
        ],
    },
    {
        key: "foodtruck", title: "Foodtrucks und Festival", trigger: "foodtrucks", steps: [
            { target: "foodtrucks", text: "Ein **Foodtruck** fährt jeden Tag zu einem Stopp: nach deiner Wochenroute oder mit einem Fahrer, der selbst sucht." },
            { target: "festival", text: "Einmal im Monat ist **Festival**: Du kochst echt gegen drei Trucks – auch gegen Günther.", optional: true },
        ],
    },
    {
        key: "kochshow", title: "Kochshow und Kochbuch", trigger: "kochshow", steps: [
            { target: "kochshow", text: "Mit dem Fernsehstudio drehst du jede Woche eine **Kochshow** – mit Live-Chat, der beim Kochen mitfiebert.", pose: "staunt" },
            { target: "kochbuch", text: "Und dein **Kochbuch**: die besten Gerichte deiner Reise, schön gesetzt zum Ausdrucken.", optional: true },
        ],
    },
];

export const TUTORIAL_BY_KEY: Record<string, Tutorial> = Object.fromEntries(TUTORIALS.map((tutorial) => [tutorial.key, tutorial]));

/** Willkommen zurück nach mindestens so vielen Tagen weg. */
export const AWAY_DAYS = 7;

/** Muskat feiert mit (Rang, Prüfung, Meisterbrief, Stern) oder tröstet. */
export const CHEERS = {
    rang: ["Neuer Rang! Ich hab's immer gewusst.", "Aufgestiegen! Darauf ein Schälchen Sahne.", "Schau dich an – ein ganz neuer Rang!"],
    pruefung: ["Bestanden! Ich wusste es.", "Siegel drauf – das war eine echte Prüfung.", "Durch! Und wie."],
    sterne: ["Drei Sterne! Das riecht bis hierher gut.", "Perfekt. Ich bin ganz still vor Staunen.", "Drei Sterne – das Gericht sitzt."],
    meisterbrief: ["Ein Meisterbrief! Den hängen wir auf.", "Vom Meister selbst unterschrieben – stark!"],
    stern: ["Ein Stern vom Inspektor! Das ist ganz große Küche.", "Der Inspektor war begeistert – ich auch!"],
    trost: [
        "Kopf hoch. Jeder große Koch hat mal etwas anbrennen lassen.",
        "Nicht schlimm. Beim zweiten Mal weißt du, worauf es ankommt.",
        "Hier, ein Kakao. Lies dir das „Nächstes Mal“ durch – dann klappt's.",
        "Das wird. Schon das Kochen hat dich weitergebracht.",
        "Auch ich bin nicht immer auf den Pfoten gelandet. Nochmal!",
    ],
    trostPruefung: [
        "Knapp daneben. Die Nachhilfe zeigt dir genau, woran es lag.",
        "Kein Drama: Nachhilfe, dann Nachprüfung. Du schaffst das.",
    ],
} as const;

export const pick = <T,>(items: readonly T[]) => items[Math.floor(Math.random() * items.length)];

/** Antippen der schlafenden Muskat: ein kurzer Küchentipp. */
export const KITCHEN_TIPS: readonly string[] = [
    "Salz das Nudelwasser erst, wenn es kocht – es soll schmecken wie Meerwasser, nur milder.",
    "Fleisch nach dem Braten ein paar Minuten ruhen lassen. So bleibt der Saft drin.",
    "Ein scharfes Messer ist sicherer als ein stumpfes: Es rutscht nicht ab.",
    "Zwiebeln schneiden ohne Tränen? Ein scharfes Messer und eine kalte Zwiebel helfen.",
    "Die Pfanne erst heiß werden lassen, dann das Öl hinein, dann das Fleisch.",
    "Nicht zu viel auf einmal in die Pfanne: Sonst kocht alles im eigenen Saft statt zu braten.",
    "Ein Spritzer Zitrone am Ende macht fast jedes Gericht frischer.",
    "Kräuter wie Basilikum und Petersilie erst ganz zum Schluss dazugeben.",
    "Getrocknete Kräuter kurz im Öl anschwitzen, dann entfalten sie ihr Aroma.",
    "Abschmecken, abschmecken, abschmecken – vor dem Servieren immer nochmal probieren.",
    "Etwas Nudelwasser bindet die Sauce. Heb vor dem Abgießen eine Tasse auf.",
    "Knoblauch verbrennt schnell. Gib ihn erst dazu, wenn die Zwiebeln schon glasig sind.",
    "Reis vor dem Kochen waschen, bis das Wasser klar bleibt – dann klebt er weniger.",
    "Eier mit Zimmertemperatur gelingen beim Backen besser als kalte aus dem Kühlschrank.",
    "Butter für Mürbeteig muss kalt sein, für Rührteig weich.",
    "Ein feuchtes Tuch unter dem Brett, und es rutscht nicht mehr.",
    "Gemüse für Ofengemüse gleich groß schneiden, dann wird alles gleichzeitig gar.",
    "Ofengemüse braucht Platz auf dem Blech. Zu eng liegt es, wird es matschig.",
    "Steak vor dem Braten trocken tupfen: Nur eine trockene Oberfläche bekommt eine Kruste.",
    "Fett ist Geschmacksträger – ein Löffel Butter am Ende rundet eine Sauce ab.",
    "Säure, Salz, Fett, Schärfe: Schmeckt etwas flach, fehlt meist eines davon.",
    "Bevor du startest: alles schneiden und bereitstellen. Profis nennen das Mise en Place.",
    "Ein Holzlöffel quer über den Topf hilft, wenn etwas überzukochen droht.",
    "Pilze brauchen eine heiße Pfanne und Platz – übereinander gestapelt dünsten sie nur.",
    "Pilze erst salzen, wenn sie schon Farbe haben – sonst ziehen sie Wasser.",
    "Kartoffeln in kaltem Wasser aufsetzen, dann garen sie gleichmäßig.",
    "Nudeln nie abschrecken, wenn noch Sauce dazukommt. Die Stärke hilft beim Binden.",
    "Frischer Ingwer lässt sich mit einem Teelöffel ganz leicht schälen.",
    "Eine Prise Zucker nimmt Tomatensauce die Säure.",
    "Gewürze im Ganzen kurz trocken rösten und dann mahlen – der Duft ist unschlagbar.",
    "Hähnchen ist gar bei 74 °C im Kern. Ein Thermometer nimmt dir das Raten ab.",
    "Ein Risotto will Zeit: Brühe kellenweise dazu und immer wieder rühren.",
    "Teig ruhen lassen ist kein Trödeln – das Gluten entspannt sich, er lässt sich besser ausrollen.",
    "Zitrusschale erst abreiben, dann auspressen. Andersherum ist es mühsam.",
    "Sahne schlägt sich am besten richtig kalt, in einer kalten Schüssel.",
    "Eischnee wird nur steif, wenn kein Fitzelchen Eigelb drin ist.",
    "Brot vom Vortag? Kurz anfeuchten und in den Ofen – fast wie frisch.",
    "Schneidebrett für rohes Fleisch und für Gemüse trennen.",
    "Ein Schuss Essig ins Pochierwasser hält das Eiweiß zusammen.",
    "Bratkartoffeln aus gekochten Kartoffeln vom Vortag werden am knusprigsten.",
    "Fisch auf der Hautseite braten und nicht zu früh wenden – er löst sich von selbst.",
    "Avocado reift schneller neben einem Apfel oder einer Banane.",
    "Angebratenes am Pfannenboden ist Gold: Mit etwas Flüssigkeit lösen, schon hast du eine Sauce.",
    "Tomaten oder Essig erst zu Linsen und Bohnen geben, wenn sie weich sind – Säure hält sie hart.",
    "Ein Spritzer Sojasauce bringt Tiefe in Saucen, auch in nicht-asiatische.",
    "Kalte Butter in die heiße Sauce rühren macht sie glänzend und sämig.",
    "Ein Messer mit dem Rücken über das Brett schieben schont die Klinge.",
    "Tomaten nicht in den Kühlschrank – dort verlieren sie ihr Aroma.",
    "Zwiebeln langsam bei kleiner Hitze karamellisieren. Das dauert, lohnt sich aber.",
    "Beim Backen genau abwiegen. Beim Kochen darfst du nach Gefühl gehen.",
    "Paniermehl hält besser, wenn du zuerst in Mehl, dann in Ei, dann in Brösel wendest.",
    "Ein Deckel auf dem Topf spart Energie – das Wasser kocht viel schneller.",
    "Frische Nudeln brauchen nur wenige Minuten. Bleib in der Nähe!",
    "Ein Kartoffelstampfer macht auch aus Avocado in Sekunden Guacamole.",
    "Schalotten sind milder als Zwiebeln – perfekt für Dressings.",
    "Ein gutes Dressing: drei Teile Öl, ein Teil Säure, Salz, Pfeffer, ein bisschen Senf.",
    "Wenn's zu salzig ist: mit etwas Säure, Sahne oder mehr von den übrigen Zutaten ausgleichen.",
    "Teller vorwärmen: Warme Gerichte bleiben so viel länger warm.",
    "Aufräumen beim Kochen spart nachher die halbe Abwasch.",
    "Und das Wichtigste: Fehler beim Kochen sind die besten Lehrer.",
];
