/**
 * Phase 0: Beispieldaten für das Mockup der Reise. Ab Phase 1 kommen Welten, Regionen, Stationen und
 * Lektionen aus dem Backend; die Typen in lib/reise bleiben.
 */
import { Lesson, Station, World } from "@/lib/reise";

const station = (s: Partial<Station> & Pick<Station, "id" | "number" | "title" | "teaser" | "emoji" | "state" | "skills">): Station =>
    ({ kind: "station", attempts: [], ...s });

export const MOCK_WORLDS: World[] = [
    {
        id: "cut",
        name: "Die Cut-Küche",
        emoji: "🥩",
        tagline: "Low Cal, High Protein – satt werden im Defizit.",
        rules: ["≤ 600 kcal pro Portion", "≥ 40 g Protein pro Portion"],
        accent: { dark: "#5ee3ae", light: "#0c9466" },
        started: "4. Nov.",
        upcoming: { number: 3, emoji: "🌶️" },
        regions: [
            {
                id: "cut-r1", number: 1, name: "Die Markthalle", emoji: "🏪", tone: "#3fb68b",
                theme: "Grundlagen: Hitze lesen, Messer führen, richtig würzen.",
                decor: ["🥕", "🧅", "🍋", "🧄", "🌿", "🥬"],
                stations: [
                    station({ id: "c1", number: 1, title: "Kräuter-Rührei", teaser: "Sanfte Hitze", emoji: "🍳", state: "done", skills: ["eier", "hitze"],
                        attempts: [{ id: "a1", date: "4. Nov.", score: 91, emoji: "🍳", note: "Cremig, nicht gestockt – genau so." }] }),
                    station({ id: "c2", number: 2, title: "Hähnchenbrust aus der Pfanne", teaser: "Anbraten & Ruhen", emoji: "🍗", state: "done", skills: ["hitze", "fleisch"], lesson: "haehnchen",
                        attempts: [
                            { id: "a2", date: "6. Nov.", score: 48, emoji: "🍗", note: "Zu früh gewendet – keine Kruste, das Fleisch hat geklebt." },
                            { id: "a3", date: "9. Nov.", score: 67, emoji: "🍗", note: "Kruste gut, innen etwas trocken." },
                            { id: "a4", date: "13. Nov.", score: 79, emoji: "🍗", note: "Saftig und gleichmäßig gebräunt. Für drei Sterne: Bratensatz ablöschen und als Sauce nutzen." },
                        ] }),
                    station({ id: "c3", number: 3, title: "Bunte Gemüsepfanne", teaser: "Würfeln wie ein Profi", emoji: "🥦", state: "done", skills: ["messer", "gemuese"],
                        attempts: [{ id: "a5", date: "15. Nov.", score: 90, emoji: "🥦", note: "Gleichmäßige Würfel, alles gleichzeitig gar." }] }),
                    station({ id: "c4", number: 4, title: "Linsen-Bolognese", teaser: "Schmoren", emoji: "🍝", state: "done", skills: ["schmoren", "getreide"],
                        attempts: [{ id: "a6", date: "18. Nov.", score: 58, emoji: "🍝", note: "Zu kurz geschmort – die Linsen hatten noch Biss." }] }),
                    station({ id: "c5", number: 5, title: "Skyr-Bowl mit Beeren", teaser: "Süße & Säure", emoji: "🫐", state: "done", skills: ["saeure", "anrichten"],
                        attempts: [{ id: "a7", date: "20. Nov.", score: 74, emoji: "🫐", note: "Schön angerichtet, Säure könnte kräftiger sein." }] }),
                    station({ id: "c6", kind: "exam", number: 6, title: "Prüfung: Die Markthalle", teaser: "Alles aus Region 1", emoji: "📜", state: "done", skills: ["hitze", "messer", "wuerzen"],
                        attempts: [{ id: "a8", date: "23. Nov.", score: 72, emoji: "🍲", note: "Bestanden. Garpunkt sauber, beim Würzen noch zu vorsichtig." }] }),
                ],
            },
            {
                id: "cut-r2", number: 2, name: "Die Röststraße", emoji: "🔥", tone: "#e07a3f",
                theme: "Röstaromen, Gewürze in Fett anrösten, Fisch auf den Punkt.",
                decor: ["🌶️", "🧂", "🫚", "🔥", "🍋", "🧄"],
                stations: [
                    station({ id: "c7", number: 7, title: "Ofengemüse mit Za'atar", teaser: "Röstaromen im Ofen", emoji: "🫑", state: "done", skills: ["gemuese", "hitze"],
                        attempts: [{ id: "a9", date: "27. Nov.", score: 76, emoji: "🫑", note: "Schöne Röststellen, das Blech war etwas zu voll." }] }),
                    station({ id: "c8", number: 8, title: "Kreuzkümmel-Hack mit Paprika", teaser: "Gewürze anrösten", emoji: "🌶️", state: "done", skills: ["wuerzen", "hitze"],
                        attempts: [{ id: "a10", date: "2. Dez.", score: 89, emoji: "🌶️", note: "Gewürze perfekt angeröstet, nichts verbrannt." }] }),
                    station({ id: "c9", number: 9, title: "Ofenlachs mit Kräuterkruste", teaser: "Kerntemperatur", emoji: "🐟", state: "current", skills: ["fisch", "messer"], lesson: "lachs" }),
                    station({ id: "c10", number: 10, title: "Säure als Werkzeug", teaser: "Säure & Balance", emoji: "🍋", state: "locked", skills: ["saeure"] }),
                    station({ id: "c11", number: 11, title: "Marinieren", teaser: "Marinaden verstehen", emoji: "🫙", state: "locked", skills: ["wuerzen", "fleisch"] }),
                    station({ id: "c12", kind: "exam", number: 12, title: "Prüfung: Die Röststraße", teaser: "Alles aus Region 2", emoji: "📜", state: "locked", skills: ["hitze", "fisch", "wuerzen"] }),
                ],
            },
        ],
    },
    {
        id: "barista",
        name: "Die Barista-Bar",
        emoji: "☕",
        tagline: "Vom ersten Espresso bis zur Latte Art.",
        rules: ["Siebträger vorhanden", "Kaffee & Getränke"],
        accent: { dark: "#f0a967", light: "#a35a1c" },
        started: "1. Dez.",
        upcoming: { number: 2, emoji: "🥛" },
        regions: [
            {
                id: "bar-r1", number: 1, name: "Die Rösterei", emoji: "🫘", tone: "#b07a4f",
                theme: "Mahlgrad, Brühverhältnis, Extraktion verstehen.",
                decor: ["☕", "🫘", "🥛", "⚖️", "⏱️", "🍫"],
                stations: [
                    station({ id: "b1", number: 1, title: "Der erste Espresso", teaser: "Brühverhältnis 1:2", emoji: "☕", state: "done", skills: ["kaffee"],
                        attempts: [{ id: "b-a1", date: "1. Dez.", score: 71, emoji: "☕", note: "Etwas sauer – feiner mahlen." }] }),
                    station({ id: "b2", number: 2, title: "Mahlgrad einstellen", teaser: "Extraktion schmecken", emoji: "⚙️", state: "current", skills: ["kaffee"] }),
                    station({ id: "b3", number: 3, title: "Milch aufschäumen", teaser: "Mikroschaum", emoji: "🥛", state: "locked", skills: ["kaffee"] }),
                    station({ id: "b4", number: 4, title: "Cappuccino", teaser: "Verhältnisse", emoji: "🍮", state: "locked", skills: ["kaffee"] }),
                    station({ id: "b5", number: 5, title: "Filterkaffee V60", teaser: "Aufgießen", emoji: "🫖", state: "locked", skills: ["kaffee"] }),
                    station({ id: "b6", kind: "exam", number: 6, title: "Prüfung: Die Rösterei", teaser: "Alles aus Region 1", emoji: "📜", state: "locked", skills: ["kaffee"] }),
                ],
            },
        ],
    },
];

export const MOCK_XP = 940;

export const LESSONS: Record<string, Lesson> = {
    lachs: {
        title: "Ofenlachs mit Kräuterkruste & Zitronen-Skyr",
        emoji: "🐟",
        description: "Saftiger Lachs unter einer knusprigen Kräuterkruste, dazu Brokkoli vom Blech und ein frischer Zitronen-Skyr. Heute lernst du, Fisch nach Kerntemperatur statt nach Gefühl zu garen.",
        minutes: 30, kcal: 560, protein: 44, difficulty: "Mittel",
        goals: [
            { skill: "fisch", text: "Fisch auf den Punkt garen – Kerntemperatur statt Bauchgefühl" },
            { skill: "messer", text: "Kräuter sauber hacken mit dem Wiegeschnitt" },
            { skill: "saeure", text: "Mit Säure abschmecken" },
        ],
        ingredients: [
            { name: "Lachsfilet mit Haut", amount: "160 g" },
            { name: "Brokkoli", amount: "200 g" },
            { name: "Skyr", amount: "100 g" },
            { name: "Panko", amount: "15 g", isNew: true, note: "Japanisches Paniermehl: gröber und luftiger als normales, darum wird die Kruste knuspriger. Im Supermarkt im Asia-Regal. Ersatz: normales Paniermehl." },
            { name: "Petersilie", amount: "½ Bund" },
            { name: "Dill", amount: "3 Zweige" },
            { name: "Bio-Zitrone", amount: "1" },
            { name: "Dijon-Senf", amount: "1 TL", isNew: true, note: "Feiner, scharfer Senf aus Frankreich. Hier ist er der Kleber für die Kruste. Ersatz: mittelscharfer Senf." },
            { name: "Olivenöl", amount: "1 TL" },
            { name: "Salz, Pfeffer", amount: "" },
        ],
        steps: [
            { text: "Lachs 20 Minuten vor dem Garen aus dem Kühlschrank nehmen und mit Küchenpapier trocken tupfen.", cards: [
                { kind: "warum", text: "Ein eiskalter Kern gart langsamer als der Rand – der Fisch wird außen trocken, bevor er innen fertig ist. Und eine trockene Oberfläche bräunt, statt zu dämpfen." },
            ] },
            { text: "Ofen auf 180 °C Ober-/Unterhitze vorheizen. Brokkoli in Röschen teilen, den Strunk schälen und in Scheiben schneiden.", cards: [
                { kind: "tipp", text: "Der Strunk ist das Beste vom Brokkoli: geschält ist er zart und süßlich. Wegwerfen verboten." },
            ] },
            { text: "Petersilie und Dill fein hacken, mit Panko (15 g), dem Abrieb der halben Zitrone und Olivenöl (1 TL) mischen, mit Salz und Pfeffer würzen.", cards: [
                { kind: "zusatz", title: "Wiegeschnitt", text: "Kräuter zu einem festen Bündel rollen. Die Messerspitze bleibt auf dem Brett, die Klinge wippt auf und ab. Ziehen statt drücken – sonst quetschst du die Kräuter und sie werden dunkel." },
                { kind: "erkennen", text: "Die Mischung stimmt, wenn sie sich wie feuchter Sand zusammendrücken lässt und dann wieder zerfällt." },
            ] },
            { text: "Lachs mit der Hautseite nach unten auf ein Blech mit Backpapier legen, die Oberseite dünn mit Dijon-Senf (1 TL) bestreichen und die Kräutermischung andrücken. Brokkoli daneben verteilen und leicht salzen.", cards: [
                { kind: "warum", text: "Der Senf hält die Kruste fest und bringt eine feine Schärfe, die das Fett des Lachses ausbalanciert." },
            ] },
            { text: "12–15 Minuten garen, bis der Lachs im Kern 50–52 °C hat.", cards: [
                { kind: "wissen", text: "Ab etwa 50 °C ziehen sich die Eiweiße im Lachs zusammen und drücken Saft heraus. Bei 50–52 °C ist er saftig und gerade noch glasig, ab 60 °C wird er trocken." },
                { kind: "erkennen", text: "Ohne Thermometer: seitlich auf das Filet drücken. Lösen sich die Lamellen leicht und ist die Mitte noch zart rosa-glasig, ist er perfekt." },
                { kind: "fehler", text: "Weiße Flocken auf dem Lachs? Das ist ausgetretenes Eiweiß – er war zu heiß oder zu lange im Ofen." },
                { kind: "foto", text: "Schneide das Filet an der dicksten Stelle an und fotografiere den Garpunkt. Die Jury bewertet damit deine Technik." },
            ] },
            { text: "Skyr (100 g) mit dem restlichen Zitronenabrieb, 1–2 TL Zitronensaft und einer Prise Salz verrühren und abschmecken.", cards: [
                { kind: "tipp", text: "Abschmecken in Runden: Salz, probieren, Säure, probieren. Säure lässt Gerichte frischer und sogar salziger wirken – oft brauchst du dann weniger Salz." },
            ] },
            { text: "Lachs 2 Minuten ruhen lassen, dann mit Brokkoli und Zitronen-Skyr anrichten.", cards: [
                { kind: "warum", text: "Die Restwärme gart den Kern noch 1–2 °C nach. Darum holst du ihn knapp vor dem Ziel heraus." },
            ] },
        ],
        glossary: [
            { term: "Kerntemperatur", text: "Die Temperatur in der dicksten Stelle. Der verlässlichste Weg, den Garpunkt zu treffen." },
            { term: "Nachgaren", text: "Restwärme gart nach dem Herausnehmen weiter – meist um 1–3 °C." },
            { term: "Wiegeschnitt", text: "Hacktechnik, bei der die Messerspitze auf dem Brett bleibt und die Klinge wippt." },
        ],
    },
    haehnchen: {
        title: "Hähnchenbrust aus der Pfanne mit Paprika-Gemüse",
        emoji: "🍗",
        description: "Goldbraune, saftige Hähnchenbrust mit knackigem Paprika-Zucchini-Gemüse aus derselben Pfanne. Die Lektion: Hitze aufbauen, Kruste braten, Fleisch ruhen lassen.",
        minutes: 25, kcal: 420, protein: 46, difficulty: "Leicht",
        goals: [
            { skill: "hitze", text: "Die Pfanne richtig heiß bekommen und eine Kruste braten" },
            { skill: "fleisch", text: "Hähnchen saftig garen – Kerntemperatur & Ruhen" },
        ],
        ingredients: [
            { name: "Hähnchenbrust", amount: "180 g" },
            { name: "Rote Paprika", amount: "1" },
            { name: "Zucchini", amount: "½" },
            { name: "Rapsöl", amount: "1 TL" },
            { name: "Paprikapulver edelsüß", amount: "½ TL" },
            { name: "Salz, Pfeffer", amount: "" },
        ],
        steps: [
            { text: "Hähnchenbrust (180 g) zwischen Backpapier auf eine gleichmäßige Dicke flach klopfen.", cards: [
                { kind: "warum", text: "Gleichmäßige Dicke heißt gleichmäßig gar. Sonst ist das dünne Ende trocken, bevor das dicke durch ist." },
            ] },
            { text: "Fleisch trocken tupfen und rundum salzen.", cards: [
                { kind: "warum", text: "Eine nasse Oberfläche kocht, statt zu braten – das Wasser muss erst verdampfen, bevor Bräune entstehen kann." },
            ] },
            { text: "Pfanne bei mittlerer bis hoher Hitze 2 Minuten vorheizen, dann Rapsöl (1 TL) hineingeben.", cards: [
                { kind: "zusatz", title: "Pfannentest", text: "Lass einen Wassertropfen in die Pfanne fallen. Zischt er nur und verdampft, ist sie noch zu kalt. Tanzt er als Kugel über den Boden, ist sie bereit." },
            ] },
            { text: "Hähnchen hineinlegen und 4 Minuten nicht bewegen, dann wenden.", cards: [
                { kind: "letztes", text: "Beim ersten Versuch hast du zu früh gewendet. Warte, bis es sich von selbst löst – dann ist die Kruste fertig." },
                { kind: "fehler", text: "Zu früh wenden: Das Fleisch klebt, reißt und bekommt keine Kruste." },
                { kind: "erkennen", text: "Goldbraun mit etwas dunkleren Rändern – nicht grau." },
                { kind: "foto", text: "Fotografiere die Kruste direkt nach dem Wenden." },
            ] },
            { text: "Hitze reduzieren und weitere 3–4 Minuten garen, bis das Hähnchen im Kern 68–70 °C hat. Dann 3 Minuten ruhen lassen.", cards: [
                { kind: "letztes", text: "Letztes Mal war es innen etwas trocken. Hol es diesmal bei 68 °C heraus und lass es ruhen." },
                { kind: "wissen", text: "Ab etwa 140 °C reagieren Eiweiß und Zucker an der Oberfläche miteinander – die Maillard-Reaktion. Sie macht die Farbe und den typischen Bratengeschmack." },
            ] },
            { text: "Paprika (1) und Zucchini (½) in Streifen schneiden, im Bratensatz 4 Minuten scharf anbraten, mit Paprikapulver, Salz und Pfeffer abschmecken.", cards: [
                { kind: "tipp", text: "Der braune Belag in der Pfanne ist pures Aroma. Ein Schluck Wasser löst ihn – das heißt Deglacieren." },
            ] },
        ],
        glossary: [
            { term: "Maillard-Reaktion", text: "Bräunung von Eiweiß und Zucker ab ca. 140 °C – Farbe und Röstaroma." },
            { term: "Deglacieren", text: "Bratensatz mit Flüssigkeit vom Pfannenboden lösen." },
            { term: "Leidenfrost-Effekt", text: "Auf sehr heißem Metall schwebt ein Tropfen auf seinem eigenen Dampf." },
        ],
    },
};

export type Criterion = { name: string; weight: number; score: number; comment: string };
export type TastingResult = {
    jury: string; criteria: Criterion[]; strong: string; next: string; xp: number;
    skills: { skill: string; from: number; to: number }[];
};

export const weightedScore = (criteria: Criterion[]) =>
    Math.round(criteria.reduce((sum, c) => sum + c.score * c.weight, 0) / criteria.reduce((sum, c) => sum + c.weight, 0) * 10);

export const MOCK_TASTING: TastingResult = {
    jury: "Dein Ausbilder",
    criteria: [
        { name: "Lernziel erreicht", weight: 2, score: 8, comment: "Lamellen glasig, Kern auf den Punkt – genau darum ging es heute." },
        { name: "Garpunkt & Textur", weight: 1, score: 9, comment: "Saftig, die Kruste knuspert sichtbar." },
        { name: "Geschmack & Würzung", weight: 1.5, score: 7, comment: "Du sagst selbst: etwas fad. Beim Skyr mutiger mit Salz und Säure." },
        { name: "Optik & Anrichten", weight: 1, score: 8, comment: "Sauber angerichtet, der Brokkoli bringt Farbe." },
        { name: "Rezepttreue & Sorgfalt", weight: 1, score: 9, comment: "Alles wie besprochen, Zwischenfoto inklusive." },
    ],
    strong: "Du hast den Ofen nicht nach Uhr, sondern nach Kerntemperatur verlassen. Das ist der Schritt vom Nachkochen zum Kochen.",
    next: "Abschmecken in Runden: erst Salz, probieren, dann Säure. Für drei Sterne muss der Skyr knallen.",
    xp: 102,
    skills: [{ skill: "Fisch", from: 1, to: 2 }, { skill: "Messertechnik", from: 2, to: 2 }, { skill: "Säure & Balance", from: 1, to: 2 }],
};

export const MOCK_EXAM = {
    region: "Die Röststraße",
    examiner: "Der Prüfungsausschuss",
    quote: "Zeig mir, dass du Hitze lesen kannst – ohne dass ich dir sage, wann.",
    rules: [
        { icon: "steps", text: "Keine Schritt-für-Schritt-Anleitung – nur Zutaten, Ziel und drei Hinweise." },
        { icon: "theory", text: "Theorie-Teil: 4 Fragen aus der Region, bevor du kochst." },
        { icon: "camera", text: "2 Pflicht-Zwischenfotos." },
        { icon: "timer", text: "Zeitvorgabe: 45 Minuten." },
        { icon: "pass", text: "Bestanden ab 60 Punkten – und kein Kriterium unter 4." },
    ],
    rewards: ["Tor zu Region 3", "XP ×3", "Siegel „Röststraße“"],
};

export const MOCK_EXAM_RESULT = (passed: boolean): TastingResult => ({
    jury: "Der Prüfungsausschuss",
    criteria: [
        { name: "Theorie", weight: 1, score: 7, comment: "3 von 4 richtig. Warum man Gewürze in Fett anröstet, saß nicht." },
        { name: "Technik", weight: 2, score: 7, comment: "Kruste sauber, Gewürze angeröstet statt verbrannt." },
        { name: "Garpunkt & Textur", weight: 1, score: passed ? 6 : 3, comment: passed ? "Knapp – der Fisch war am Rand schon trocken." : "Der Fisch war durch und trocken. Das ist der Kern dieser Region." },
        { name: "Geschmack & Würzung", weight: 1.5, score: 7, comment: "Mutiger als bei deiner letzten Prüfung." },
        { name: "Optik & Anrichten", weight: 1, score: 6, comment: "Funktional, nicht schön. Der Teller braucht Höhe." },
    ],
    strong: passed ? "Du hast ohne Anleitung gekocht und die Region verstanden." : "Theorie und Würzen sitzen – der Rest kommt.",
    next: passed ? "Am Garpunkt feilen: Thermometer immer an der dicksten Stelle." : "Erst eine Nachhilfe-Station zum Garpunkt, dann die Nachprüfung mit einem neuen Gericht.",
    xp: passed ? 255 : 0,
    skills: passed ? [{ skill: "Hitze & Anbraten", from: 3, to: 4 }, { skill: "Würzen & Abschmecken", from: 2, to: 3 }] : [],
});
