/**
 * „Reise“: Kochen lernen als Spiel. Welten (Themen) bestehen aus Regionen, Regionen aus Stationen (je ein Gericht
 * mit Lernziel) und enden mit einer Prüfung. Ränge hängen nur an den XP – Gesellen-, Meister- und Sterne-Rang
 * brauchen zusätzlich eine bestandene große Prüfung.
 */

import { Making, Reveal } from "@/lib/enthuellung";
import type { RecipeNutrition } from "@/lib/nutrition";

export type Rank = { title: string; sub?: string; xp: number; exam?: string };

/** Schwellen für grob 500 Gerichte bis drei Sterne (im Schnitt ~165 XP pro Gericht, siehe docs/reise.md). */
export const RANKS: Rank[] = [
    { title: "Küchenhilfe", xp: 0 },
    { title: "Lehrling", sub: "1. Lehrjahr", xp: 150 },
    { title: "Lehrling", sub: "2. Lehrjahr", xp: 500 },
    { title: "Lehrling", sub: "3. Lehrjahr", xp: 1_000 },
    { title: "Jungkoch", sub: "Commis", xp: 3_000, exam: "Gesellenprüfung" },
    { title: "Demi-Chef de Partie", xp: 7_000 },
    { title: "Chef de Partie", xp: 12_000 },
    { title: "Sous-Chef", xp: 18_000 },
    { title: "Küchenchef", xp: 25_000 },
    { title: "Küchenmeister", xp: 35_000, exam: "Meisterprüfung" },
    { title: "Ein Stern", xp: 50_000, exam: "Inspektor" },
    { title: "Zwei Sterne", xp: 65_000, exam: "Inspektor" },
    { title: "Drei Sterne", xp: 80_000, exam: "Inspektor" },
];

/** Höchster Rang, den die XP erreichen. Ein Rang mit Prüfung (und alles darüber) wartet auf die bestandene Prüfung;
 *  `cleared` sind die Rang-Indizes, deren Prüfung bestanden ist (gleiche Regel wie rank_index im Backend). */
export function rankIndex(xp: number, cleared: number[] = []) {
    let index = 0;
    for (let position = 0; position < RANKS.length; position++) {
        const rank = RANKS[position];
        if (xp < rank.xp || (rank.exam && !cleared.includes(position))) break;
        index = position;
    }
    return index;
}

/** Fortschritt zum nächsten Rang; nach drei Sternen gibt es keinen nächsten mehr (später: Legende I, II …).
 *  `blocked`: Die XP reichen schon, es fehlt nur noch die Prüfung des nächsten Rangs. */
export function xpProgress(xp: number, cleared: number[] = []) {
    const index = rankIndex(xp, cleared);
    const rank = RANKS[index];
    const next = RANKS[index + 1] ?? null;
    const ratio = next ? (xp - rank.xp) / (next.xp - rank.xp) : 1;
    const blocked = Boolean(next?.exam && xp >= next.xp);
    return { index, rank, next, blocked, ratio: Math.min(1, Math.max(0, ratio)) };
}

export const rankLabel = (rank: Rank) => rank.sub ? `${rank.title} · ${rank.sub}` : rank.title;

/** Die Koch-Figur, die die Person gewählt hat: männlich oder weiblich. */
export type Chef = "m" | "f";

/** Das Bild des Kochs pro Rang: feste Bilder, einmal erzeugt mit backend/scripts/reise_avatars.py (gleiche Reihenfolge wie RANKS). */
export const avatarSrc = (rankIndex: number, chef: Chef = "m", cut = false) =>
    `/reise/avatars/${chef === "f" ? "f" : "m"}/${cut ? "cut/" : ""}rank-${Math.min(RANKS.length - 1, Math.max(0, rankIndex))}.webp`;

/** Fester, weltübergreifender Fähigkeiten-Katalog. Jede Station trainiert ein bis zwei davon. */
export const SKILLS = {
    messer: "Messertechnik",
    hitze: "Hitze & Anbraten",
    schmoren: "Schmoren & Sanftgaren",
    wuerzen: "Würzen & Abschmecken",
    saeure: "Säure & Balance",
    saucen: "Saucen & Emulsionen",
    eier: "Eier",
    gemuese: "Gemüse",
    fleisch: "Fleisch",
    fisch: "Fisch",
    getreide: "Getreide & Hülsenfrüchte",
    teig: "Teige & Backen",
    ferment: "Fermentieren",
    anrichten: "Anrichten",
    kaffee: "Kaffee & Getränke",
    planung: "Mise en place & Timing",
} as const;
export type SkillKey = keyof typeof SKILLS;

/** Score (0–100) → Sterne der Station. Jede Abgabe schaltet frei; Prüfungen brauchen „bestanden“. */
export const STAR_THRESHOLDS = [50, 70, 80] as const;
export const starsFor = (score: number) => STAR_THRESHOLDS.filter((threshold) => score >= threshold).length;

/** Ein Versuch: Abgabe → die Jury bewertet im Hintergrund (judging) → judged mit Score, oder failed. */
export type Attempt = {
    id: string; date: string; phase: "judging" | "judged" | "failed"; score: number | null; xp: number;
    /** Was laut der Person schieflief, und der Tipp der Jury fürs nächste Mal. */
    note: string; tip: string | null; error: string | null;
    /** Das eigene Foto (nur in der Station, nicht auf der Karte). */
    photo?: string | null;
    /** Nur bei Prüfungen: bestanden oder nicht (null bei Stationen). */
    passed?: boolean | null;
    /** Wer bei diesem Versuch zu Besuch war (Phase 5). */
    visit?: VisitKey | null;
    /** Phase 7: Einspruch eingelegt, Zeitungskritik bestellt. */
    objection?: boolean; review?: boolean;
    /** Phase 8: das Duell gegen den Rivalen bei diesem Versuch, aus deiner Sicht. */
    rival?: DuelOutcome | null;
};
export type StationState = "done" | "current" | "locked";
/** planned → generating → ready (oder failed): Die KI erzeugt eine Station erst, wenn man sie öffnet. */
export type StationPhase = "planned" | "generating" | "ready" | "failed";
/** Regionsprüfung oder eine der großen Prüfungen, die eine Regionsprüfung ersetzen, sobald die XP für den Rang reichen. */
export type ExamType = "region" | "geselle" | "meister";
export const EXAM_TITLES: Record<ExamType, string> = { region: "Regionsprüfung", geselle: "Gesellenprüfung", meister: "Meisterprüfung" };
/** Ab diesem Score ist das Siegel einer Region golden („mit Auszeichnung“). */
export const GOLD_SEAL = 90;
export const examType = (role: string | null | undefined): ExamType => role === "geselle" || role === "meister" ? role : "region";
/** Wer Stationen bewertet: nach der Gesellenprüfung (Rang 4) der strengere Küchenchef. Prüfungen bewertet der Prüfungsausschuss. */
export const juryName = (cleared: number[]) => cleared.includes(4) ? "Dein Küchenchef" : "Dein Ausbilder";
export const EXAM_JURY = "Der Prüfungsausschuss";
export type Station = {
    id: string; kind: "station" | "exam"; number: number; title: string; teaser: string; emoji: string;
    state: StationState; phase: StationPhase; skills: SkillKey[]; attempts: Attempt[];
    /** Schlüsselzutaten als Emoji – schweben auf der Karte neben der Station. */
    float: string[];
    /** Vorschaubild des generierten Gerichts (Teller auf der Karte). */
    image: string | null;
    /** Das Gericht ist fertig, aber noch nicht enthüllt: Name und Bild kommen dann nicht mit. */
    sealed?: boolean;
    /** Prüfung: region, geselle oder meister (bei noch nicht vorbereiteten Prüfungen die erwartete).
     *  Station: null, „nachhilfe“ (nach einer nicht bestandenen Prüfung), „wunsch“ (selbst gewähltes Gericht) oder
     *  „training“ (im Laden gekaufte Trainingsstation für eine Fähigkeit). */
    role: ExamType | "nachhilfe" | "wunsch" | "training" | "meisterwerk" | null;
    /** Nachprüfung nach einer nicht bestandenen Prüfung. */
    retake: boolean;
    /** Ein angekündigter Besuch, der noch auf die Abgabe wartet (Überraschungsgäste stehen hier nie). */
    visit?: StationVisit | null;
    /** Das Gericht wurde für das Welt-Thema oder einen Feiertag gekocht (Phase 6). */
    special?: StationSpecial | null;
    /** Im Laden getauscht (Phase 7). */
    swapped?: boolean;
    /** Phase 8: Der Rivale war hier; best ist dein bestes Duell. Vor dem ersten Duell steht hier nichts – niemand soll ihn kommen sehen. */
    rival?: { best: DuelOutcome } | null;
};
export type Region = {
    id: string; number: number; name: string; theme: string; emoji: string; tone: string; decor: string[]; exam_quote: string; stations: Station[];
    /** Prüfung bestanden: Siegel der Region, das Tor zur nächsten ist offen. exam_score ist der Bestwert (Gold ab GOLD_SEAL). */
    exam_passed: boolean; exam_score: number | null;
    /** Das Wahrzeichen: ein Ton-Diorama auf dem Banner der Region. pending, solange es gemalt wird. */
    landmark: { name: string; image: string | null; pending: boolean };
    /** In dieser Region wurde schon eine Station getauscht (einmal pro Region). */
    swapped?: boolean;
    /** Mit dieser Region wurde der Lehrplan oder eine Spezialisierung abgeschlossen. */
    milestone?: string | null;
    /** null: der Hauptweg. Sonst der Zweig (Spezialisierung nach dem Lehrplan), zu dem die Region gehört. */
    branch?: string | null;
};
export type WorldSummary = {
    id: string; name: string; emoji: string; icon: string | null; icon_pending: boolean;
    /** Was jede Station liefert, z. B. „Mittagessen“: immer eine ganze Mahlzeit, nie nur eine Sauce. */
    meal: string; tagline: string; rules: string[];
    /** Die Umstände in eigenen Worten (Cut, Aufbau, Comfort Food …): wirken auf die Gerichte, nicht auf den Lehrplan. */
    circumstances?: string;
    /** Die Zahlen dazu, von Forge bei jedem Rezept nachgerechnet: kcal von–bis, Protein mindestens, Minuten höchstens. */
    limits?: WorldLimits;
    /** meal, bowl, baking, cafe, drink oder cocktail – bestimmt die Skalen der Selbsteinschätzung. */
    recipe_type: string;
    /** Akzentfarbe aus der warmen Crave-Palette (WORLD_ACCENTS). */
    accent: string;
    started: string; planning: boolean; plan_error: string | null;
    region?: { number: number; name: string } | null; done?: number;
    /** Welt-Thema (Phase 6): Neue Gerichte passen dazu, bis man es herausnimmt. note: wie die KI das Thema in dieser Welt umsetzt. */
    theme: WorldTheme | null;
    /** Archivierte Welten stehen nicht mehr in der Auswahl; Sterne, XP und Fortschritt bleiben. */
    archived: boolean;
    /** Kartenstil aus dem Laden (Phase 7); null ist die normale Karte. */
    skin: SkinKey | null;
};
export type WorldTheme = { label: string; emoji: string; note: string };
/** Wofür eine Station gekocht wurde: das Welt-Thema oder ein Feiertag (je Welt ein Gericht pro Feiertag). */
export type StationSpecial = {
    kind: "theme" | "holiday" | "kurs" | "imperium" | "extra"; key?: string | null; label: string; emoji: string; occasion?: string | null;
    /** Nur Imperium: wofür gekocht wird (Wunsch eines Viertels, Festival, Kochshow, Finale). */
    type?: "wunsch" | "festival" | "show" | "finale";
    /** Nur Kochschule (kind „kurs“): der Meister, die wievielte Station des Kurses (die letzte ist das Meisterstück) und sein Satz davor. */
    master?: string; name?: string; part?: number; parts?: number; quote?: string;
};
/** Wofür die Station gekocht wurde, als kurzer Text: „Gericht zum Nikolaus“ oder „Thema: Advent“. occasion bringt die richtige Präposition mit. */
export const specialLabel = (special: StationSpecial) => special.kind === "imperium" || special.kind === "extra" ? special.label
    : special.kind === "kurs" ? `Meisterkurs${special.name ? ` · ${special.name}` : ""}`
    : special.kind === "holiday" ? `Gericht ${special.occasion ?? `zu ${special.label}`}` : `Thema: ${special.label}`;
/** Ein Feiertag, dessen Fenster gerade offen ist und für den diese Welt noch kein Gericht hatte: Das nächste neue Gericht wird festlich. */
export type OpenHoliday = { key: string; label: string; emoji: string; until: string; occasion: string };
export type World = WorldSummary & {
    regions: Region[];
    /** Nächste, noch unentdeckte Region – liegt im Nebel. */
    upcoming: { number: number; emoji: string };
    /** Wunsch-Stationen: wie viele pro Region frei sind (0 vor der Gesellenprüfung), wie viele in der aktuellen noch
     *  frei sind und welche Station dein Wunsch würde. Darüber hinaus gibt es Extra-Wünsche im Laden. */
    wish: { allowed: number; left: number; target: string | null } | null;
    holiday: OpenHoliday | null;
    /** Der Lehrplan der Welt, so weit er sichtbar ist: abgeschlossene Teile und nach dem Lehrplan die Wege (Hauptweg und
     *  Zweige) samt Vorschlägen für neue Zweige. Kommende Etappen bleiben im Nebel. Die Karte zeigt den Weg `active`. */
    course?: Course;
    /** Extra-Stationen neben dem Pfad (offen und gekocht), jede mit ihrer Neben-Region; at: die Pfad-Station, an der sie hängt. */
    extras?: { region: Region; station: Station; at?: string | null }[];
};
export type WorldLimits = { min_kcal?: number | null; max_kcal?: number | null; min_protein_g?: number | null; max_minutes?: number | null };
/** Ein Vorschlag für eine Extra-Station: erst beim Antippen wird daraus eine Station. */
export type ExtraIdea = { title: string; teaser: string; emoji: string; direction: string; skills: string[]; focus: string };
/** Kurz, z. B. „500–700 kcal · ab 50 g Protein“. */
export function limitsLine(limits?: WorldLimits) {
    if (!limits) return "";
    const parts: string[] = [];
    if (limits.min_kcal && limits.max_kcal) parts.push(`${limits.min_kcal}–${limits.max_kcal} kcal`);
    else if (limits.max_kcal) parts.push(`bis ${limits.max_kcal} kcal`);
    else if (limits.min_kcal) parts.push(`ab ${limits.min_kcal} kcal`);
    if (limits.min_protein_g) parts.push(`ab ${limits.min_protein_g} g Protein`);
    if (limits.max_minutes) parts.push(`bis ${limits.max_minutes} Min.`);
    return parts.join(" · ");
}
export type CourseOption = { title: string; emoji: string; text: string };
/** Ein Weg der Welt nach dem Lehrplan: der Hauptweg (key null) oder ein Zweig mit eigenem Fortschritt ab der Abzweigung. */
export type CoursePath = {
    key: string | null; title: string; emoji: string; text: string;
    /** Die höchste Region des Wegs; null, solange ein neuer Zweig seine erste Region noch plant. */
    region: number | null;
    planning: boolean;
    /** Die Spezialisierung des Zweigs ist abgeschlossen; jetzt geht er in die Tiefe. */
    specialized: boolean;
};
export type Course = {
    completed: { title: string; kind: "lehrplan" | "spezialisierung"; region: number; branch: string | null; date: string }[];
    /** Die letzte Region des Lehrplans: Ab hier gibt es Zweige. null bis zum Abschluss. */
    fork: number | null;
    active: string | null;
    paths: CoursePath[];
    suggestions: CourseOption[] | null;
    /** Die KI schreibt gerade Vorschläge für Zweige. */
    suggesting: boolean;
    max_branches: number;
};

export type LessonCardKind = "warum" | "tipp" | "fehler" | "erkennen" | "wissen" | "zusatz" | "foto" | "letztes";
export type LessonCard = { kind: LessonCardKind; title?: string; text: string };
export type Lesson = {
    title: string; emoji: string; description: string; minutes: number; kcal: number; protein: number; difficulty: string;
    goals: { skill: SkillKey; text: string }[];
    servings?: number;
    /** key: die Seite im Zutatenbuch. note: kurze Erklärung in Stationen von vor dem Zutatenbuch. */
    ingredients: { name: string; amount: string; note?: string | null; key?: string | null }[];
    /** Die kurze Beschreibung des Rezepts (für die Enthüllung). */
    dish?: string;
    steps: { text: string; cards: LessonCard[] }[];
    glossary: { term: string; text: string }[];
    /** Einheiten der Zutaten: Daran erkennt der Kochmodus die Mengen in den Schritten. */
    units?: string[];
    /** Aus den Zutaten berechnet (neuere Stationen); kcal und protein oben sind dieselben Werte gerundet. */
    nutrition?: RecipeNutrition | null;
};

/** Warme Akzente, die zu Safran, Karamell und Espresso passen; jede Welt bekommt einen davon. */
export const WORLD_ACCENTS = {
    safran: "#f0b429",
    glut: "#f2884b",
    paprika: "#e8604c",
    latte: "#dcae7e",
    honig: "#e9c46a",
    salbei: "#a9b86a",
} as const;

/** Nur bewertete Versuche zählen für Bestwert und Sterne. */
const scores = (station: Station) => station.attempts.flatMap((attempt) => attempt.score === null ? [] : [attempt.score]);
export const bestScore = (station: Station) => Math.max(0, ...scores(station));
export const stationStars = (station: Station) => scores(station).length ? starsFor(bestScore(station)) : 0;
/** Der Tipp der Jury aus dem letzten bewerteten Versuch – erscheint beim Nachkochen als Lernkarte. */
export const lastTip = (station: Station) => [...station.attempts].reverse().find((attempt) => attempt.phase === "judged" && attempt.tip)?.tip ?? null;

/** Eine Theorie-Frage. Die Auflösung (answer, explanation) kommt erst mit der eigenen Antwort. */
export type ExamQuestion = { text: string; options: string[]; source: string; given: number | null; answer?: number; explanation?: string;
    /** 50:50-Joker (Phase 7): diese falschen Antworten sind weg. */
    hidden?: number[] };
/** Die Prüfung, wie die App sie zeigt. Die Musterlösung (nur Regionsprüfung) gibt es erst nach dem Bestehen. */
export type ExamInfo = {
    type: ExamType; retake: boolean; task: string; goal: string; hints: string[];
    /** Was die zwei Pflicht-Zwischenfotos zeigen sollen. */
    photos: string[];
    /** Zeitvorgabe in Minuten. */
    minutes: number | null;
    /** Regionsprüfung: die Zutaten des Gerichts. Große Prüfungen: der Warenkorb. */
    ingredients: { name: string; amount: string }[];
    /** Große Prüfungen: was zusätzlich aus dem Vorrat erlaubt ist; Meisterprüfung: die zwei Gänge. */
    pantry: string[]; courses: string[];
    questions: ExamQuestion[];
    /** Der abgegebene Plan (große Prüfungen) – danach nicht mehr änderbar. */
    plan: string | null;
    passed: boolean;
    solution: { title: string; description: string; steps: string[]; minutes: number; kcal: number; protein: number; servings: number } | null;
};

export type StageDetail = Station & { progress: string; error: string | null; focus: string; photo: string | null; lesson: Lesson | null; exam: ExamInfo | null; saved: boolean;
    /** making: woran die Küche gerade arbeitet. reveal: Enthüllung und neue Zutaten (null bei älteren Stationen und Prüfungen). */
    making?: Making | null; reveal?: Reveal | null;
    /** Der Chat der Station (Phase 7). */
    chat?: ChatMessage[] };
export type ChatMessage = { role: "user" | "chef"; text: string; photo: string | null; at: string };

/** Eine trainierte Fähigkeit: Stufe (steigt nur), XP zur nächsten Stufe und Form (Schnitt der letzten 3 Bewertungen). */
export type SkillInfo = { key: SkillKey; name: string; level: number; xp: number; floor: number; next: number | null; form: number | null; weak: boolean };

/** Gesellen- oder Meisterbrief: mit Datum, Score und dem Prüfungsfoto. Ältere Ränge ohne gespeicherte Urkunde kommen ohne Foto. */
export type Certificate = { rank: number; title: string; date: string | null; score: number | null; photo: string | null; world: string | null; region: string | null };

export type KitchenProfile = {
    xp: number; cleared: number[]; configured: boolean; allergies: string[]; dislikes: string[]; equipment: string[]; missing_equipment: string[];
    chef: Chef; skills: SkillInfo[];
    /** Verdiente Ausrüstung, älteste zuerst. */
    gear: { key: GearKey; date: string }[];
    certificates: Certificate[];
    /** Wunsch-Stationen pro Region (0 vor der Gesellenprüfung). */
    wishes: number;
    /** Bestandene Inspektionen (0–3): jede gibt einen Sterne-Rang frei. */
    inspections: number;
    /** Phase 8: die Bilanz gegen den Rivalen (null, bis er zum ersten Mal da war). figure: sein Aussehen, wächst mit deinem Rang. */
    rival?: RivalRecord & { name: string; figure: number } | null;
    /** Phase 7: Safran, die einmalige Gutschrift für alten Fortschritt (nur in der Antwort, die sie gebucht hat),
     *  gekaufte Kartenstile und ein eingeladener Gast, der zur nächsten Station kommt. */
    saffron: number; gift?: number; skins: SkinKey[]; invite: VisitKey | null;
    /** Abgeschlossene Lehrpläne und Spezialisierungen aller Welten, älteste zuerst. */
    milestones?: { world: string; emoji: string; icon: string | null; title: string; kind: "lehrplan" | "spezialisierung"; date: string }[];
    /** Muskat: die Tutorials, die schon liefen, und wie viele Tage man weg war (nur beim ersten Öffnen eines Tages, sonst 0). */
    tutorials?: string[]; away?: number;
};

/** Ausrüstung: feste Gegenstände an Meilensteinen (gleiche Schlüssel und Reihenfolge wie GEAR in backend/app/reise.py).
 *  Die Bilder liegen in public/reise/gear, einmal gemalt mit backend/scripts/reise_gear.py. */
export const GEAR = [
    { key: "schuerze", name: "Schürze", goal: "5 Gerichte gekocht", text: "Ab jetzt kochst du nicht mehr in Straßenkleidung." },
    { key: "messer", name: "Eigenes Kochmesser", goal: "Erste Prüfung bestanden", text: "Wer eine Prüfung besteht, bekommt sein eigenes Messer." },
    { key: "schneebesen", name: "Goldener Schneebesen", goal: "Erstes Gold-Siegel", text: "Für eine Prüfung mit Auszeichnung." },
    { key: "kelle", name: "Goldene Kelle", goal: "Erste perfekte Region", text: "Jede Station mit drei Sternen und das Siegel in Gold." },
    { key: "pfanne", name: "Kupferpfanne", goal: "Gesellenprüfung bestanden", text: "Das Werkzeug eines Gesellen." },
    { key: "koffer", name: "Reisekoffer", goal: "Siegel in zwei Welten", text: "Du kochst nicht nur in einer Welt zu Hause." },
    { key: "rezeptbuch", name: "Rezeptbuch", goal: "50 Gerichte gekocht", text: "Fünfzig Gerichte – dein eigenes Buch füllt sich." },
    { key: "damast", name: "Damastmesser", goal: "Meisterprüfung bestanden", text: "Ein Messer für Meister." },
] as const;
export type GearKey = (typeof GEAR)[number]["key"];
export const gearSrc = (key: GearKey) => `/reise/gear/${key}.webp`;
export const gearItem = (key: GearKey) => GEAR.find((item) => item.key === key) ?? GEAR[0];

/** Das Lexikon: alle Fachbegriffe aus den Lektionen, über alle Welten (die Zutaten stehen im Zutatenbuch). */
export type LexiconEntry = { term: string; text: string; station: string; emoji: string; world: string; stage_id: string };
export type Lexicon = { terms: LexiconEntry[] };

/** Kriterium der Jury mit Gewicht; der Score (0–100) ist der gewichtete Schnitt × 10. */
export type Criterion = { key?: string; name: string; weight: number; score: number; comment: string };
/** Was eine Prüfung entschieden hat. */
export type ExamResult = {
    type: ExamType; passed: boolean;
    /** Bestanden mit mindestens GOLD_SEAL Punkten. */
    gold: boolean; retake: boolean;
    /** Schon vorher bestanden: Nachkochen für ein besseres Siegel. */
    already_passed: boolean;
    /** XP-Faktor (×3 bei bestandener Prüfung). */
    factor: number;
    region: string; emoji: string; next_region: number;
    /** Nicht bestanden: das schwächste Kriterium – dazu gibt es eine Nachhilfe-Station, wenn nachhilfe true ist. */
    weakest: { name: string; comment: string } | null; nachhilfe: boolean;
    /** Große Prüfung bestanden: dieser Rang ist jetzt frei. */
    cleared_rank: number | null;
    /** Damit ist der Lehrplan der Welt oder eine Spezialisierung abgeschlossen. */
    milestone?: { title: string; kind: "lehrplan" | "spezialisierung" } | null;
};
export type TastingResult = {
    jury: string; criteria: Criterion[]; strong: string; next: string; xp: number;
    skills: { skill: string; from: number; to: number; rating?: number }[];
    /** Vom Backend: Score, XP vor diesem Versuch, Bestwert vorher (beim Nachkochen) und Zahl der Zwischenfotos. */
    score?: number; xp_before?: number; best_before?: number | null; step_photos?: number;
    /** Nur bei Prüfungen. */
    exam?: ExamResult | null;
    /** Ausrüstung, die mit diesem Versuch dazukam, und die Region, die damit perfekt wurde. */
    gear?: GearKey[]; perfect_region?: string | null;
    /** Wer zu Besuch war und was er sagt (Phase 5); beim Inspektor bewertet er selbst und vergibt die Sterne-Ränge. */
    visit?: VisitResult | null;
    /** Safran aus diesem Urteil (Phase 7): Posten, Summe und der Stand davor. */
    saffron?: { items: SaffronItem[]; total: number; before: number } | null;
    /** Score der Jury allein; score enthält dazu die Bonuspunkte eines Überraschungsgastes (Phase 7). */
    jury_score?: number;
    /** Phase 8: Der Rivale hat dasselbe Gericht gekocht. */
    rival?: RivalDuel | null;
    /** Phase 9: Das Gericht eines eigenen Restaurants nachgekocht (Probekochen) – oder ein Scout bietet an, damit eins zu eröffnen. */
    restaurant?: ProbeResult | null;
    scout?: ScoutOffer | null;
    /** Kochschule: Fortschritt im Kurs; beim Meisterstück Meisterbrief, Goldkarte und vielleicht das Ausrüstungsteil des Meisters. */
    school?: SchoolResult | null;
    /** Imperium: ein Wunsch, das Festival, die Kochshow oder ein Gang des Finales. */
    empire?: EmpireResult | null;
};

/* ---------------------------------------------------------------- Der Rivale (Phase 8) */

/** Aus deiner Sicht: win heißt, du hast ihn geschlagen. */
export type DuelOutcome = "win" | "loss" | "draw";
export type RivalRecord = { wins: number; losses: number; draws: number };
export type RivalDuel = {
    name: string; figure: number; level: string; intro: string; dish: string; strengths: string[]; flaws: string[];
    score: number; outcome: DuelOutcome; comparison: string; line: string;
    /** Revanche: Er war schon einmal an dieser Station. */
    rematch: boolean;
    record: RivalRecord;
    /** Sein Teller (kommt mit dem Versuch, nicht im gespeicherten Urteil). */
    image?: string | null;
};
export const RIVAL_NAME = "Günther";
/** Sein Aussehen in drei Stufen: Lehrling, Koch (ab der Gesellenprüfung), Meister (ab der Meisterprüfung). */
export const rivalSrc = (figure: number, cut = false) => `/reise/rival/${cut ? "cut/" : ""}${Math.min(3, Math.max(1, figure))}.webp`;
export const DUEL_LABELS: Record<DuelOutcome, string> = { win: "Sieg", loss: "Niederlage", draw: "Unentschieden" };
export type SaffronItem = { key: string; label: string; amount: number };
/** Einspruch gegen ein Urteil: was die Person schrieb, was die Jury antwortet, Score vorher und nachher. */
export type Objection = {
    text: string; reply: string; before: number; after: number; stars_before: number; stars_after: number; xp: number;
    saffron: { items: SaffronItem[]; total: number }; photo: boolean; price: number; date: string;
};
export type AttemptDetail = {
    id: string; stage_id: string; phase: Attempt["phase"]; error: string | null; photo: string | null; result: TastingResult | null;
    objection?: Objection | null; review?: VisitResult | null;
};

/** Wo die Punkte liegen (Dativ für „die meisten liegen …“). */
const LEVERS: Record<string, string> = { lernziel: "beim Lernziel", geschmack: "beim Geschmack", garpunkt: "beim Garpunkt", optik: "bei der Optik", sorgfalt: "bei der Sorgfalt" };

/** Der Weg zum nächsten Stern: wie viele Punkte fehlen und bei welchen zwei Kriterien die meisten liegen (Abstand zur 10 × Gewicht). */
export function nextStarHint(score: number, criteria: Criterion[]) {
    const index = STAR_THRESHOLDS.findIndex((threshold) => score < threshold);
    if (index < 0 || !criteria.length) return null;
    const total = criteria.reduce((sum, criterion) => sum + criterion.weight, 0) || 1;
    const levers = criteria.filter((criterion) => criterion.score < 10)
        .map((criterion) => ({ text: (criterion.key && LEVERS[criterion.key]) || `bei „${criterion.name}“`, gain: ((10 - criterion.score) * criterion.weight) / total }))
        .sort((a, b) => b.gain - a.gain).slice(0, 2).map((lever) => lever.text);
    return { star: ["ersten", "zweiten", "dritten"][index], points: STAR_THRESHOLDS[index] - score, levers };
}

export const weightedScore = (criteria: Criterion[]) =>
    Math.round(criteria.reduce((sum, c) => sum + c.score * c.weight, 0) / criteria.reduce((sum, c) => sum + c.weight, 0) * 10);

/** Skalen der Selbsteinschätzung je nach Format der Welt (fünf Stufen, die Mitte ist „genau richtig“). */
export type CheckScale = { label: string; values: [string, string, string, string, string] };
export function checkScales(recipeType: string): CheckScale[] {
    if (recipeType === "baking") return [
        { label: "Süße & Aroma", values: ["zu wenig", "etwas wenig", "genau richtig", "etwas zu süß", "zu süß"] },
        { label: "Backgrad", values: ["roh", "etwas zu hell", "genau richtig", "etwas zu dunkel", "verbrannt"] },
    ];
    if (recipeType === "cafe" || recipeType === "drink" || recipeType === "cocktail") return [
        { label: "Balance", values: ["zu mild", "etwas mild", "genau richtig", "etwas kräftig", "zu kräftig"] },
        { label: "Textur", values: ["zu dünn", "etwas dünn", "genau richtig", "etwas dick", "zu dick"] },
    ];
    return [
        { label: "Würzung", values: ["fad", "etwas fad", "genau richtig", "etwas salzig", "versalzen"] },
        { label: "Garpunkt", values: ["roh", "etwas zu wenig", "auf den Punkt", "etwas zu weit", "übergart"] },
    ];
}

export type WorldDraft = {
    name: string; emoji: string; meal: string; recipe_type: string; tagline: string; rules: string[];
    limits: { max_kcal?: number | null; min_protein_g?: number | null; max_minutes?: number | null }; accent: string; icon_motif: string;
};
export type WorldQuestion = { id: string; text: string; kind: "single" | "multi" | "text"; options: string[]; profile: "equipment" | null };
export type WorldCheck = { ok: boolean; problems: string[]; hints: string[]; world: WorldDraft; questions: WorldQuestion[] };

export const shortDate = (iso: string) => new Date(iso).toLocaleDateString("de-DE", { day: "numeric", month: "short" });

/** Ein Versuch der Prüfung wurde bestanden. */
export const examPassed = (station: Station) => station.attempts.some((attempt) => attempt.passed);

/** Beschriftung einer Station auf Karte und in der Station. */
export const stationLabel = (station: Station) =>
    station.role === "meisterwerk" ? "Meisterstück" : station.special?.kind === "kurs" ? `Lektion ${station.special.part ?? 1}`
    : station.special?.kind === "imperium" ? station.special.label
    : station.kind === "exam" ? station.retake ? "Nachprüfung" : EXAM_TITLES[examType(station.role)]
        : station.role === "nachhilfe" ? "Nachhilfe" : station.role === "wunsch" ? "Wunsch-Station" : station.role === "training" ? "Training" : `Station ${station.number}`;

/** Perfekte Region: jede Station mit drei Sternen und das Siegel in Gold. */
export const regionPerfect = (region: Region) =>
    (region.exam_score ?? 0) >= GOLD_SEAL && region.stations.filter((station) => station.kind === "station").every((station) => stationStars(station) === 3);

export function worldStars(world: World) {
    const stations = world.regions.flatMap((region) => region.stations.filter((station) => station.kind === "station"));
    return { earned: stations.reduce((sum, station) => sum + stationStars(station), 0), total: stations.length * 3 };
}

/* ---------------------------------------------------------------- Besuche (Phase 5) */

/** Wer zu Besuch kommen kann: gleiche Schlüssel wie VISITORS in backend/app/reise.py. Die Bilder liegen in
 *  public/reise/visitors (rund) und public/reise/visitors/cut (freigestellt, für die Auftritte im Vollbild). */
export type VisitKey =
    | "inspektor" | "ramsay" | "kritiker" | "influencerin" | "oma" | "ernaehrung" | "nonna" | "sushi" | "saucier" | "thai" | "neffe"
    | "fitness" | "wissenschaftler" | "sommelier" | "katze" | "dinner" | "lebensmittelkontrolle" | "tellerwaescher" | "stammgast"
    | "ansturm" | "frueher" | "mystery" | "stromausfall" | "kuehlschrank" | "bauer" | "schueler"
    /* Die Länder-Meister der Kochschule (backend/app/meister.py): Hüter ihrer Küche, wie Nonna. */
    | "argentinien" | "mexiko" | "peru" | "brasilien" | "usa" | "spanien" | "griechenland" | "oesterreich" | "georgien" | "tuerkei" | "libanon" | "iran" | "marokko" | "aethiopien" | "indien" | "china" | "korea" | "vietnam";
/** name, wer es ist (title), der Ausruf beim angekündigten Auftritt, die Farbe des Auftritts und was die Note misst. */
export type Visitor = { name: string; title: string; shout: string; color: string; rating: string; announced: boolean };
export const VISITORS: Record<VisitKey, Visitor> = {
    inspektor: { name: "Der Inspektor", title: "Sterne-Inspektion", shout: "INSPEKTION!", color: "#d4a72c", rating: "Urteil", announced: false },
    ramsay: { name: "Gordon Ramsay", title: "Fernsehkoch", shout: "WHAT IS THIS?!", color: "#e53935", rating: "Ramsay-Note", announced: false },
    kritiker: { name: "Der Kritiker", title: "Restaurantkritik", shout: "KRITIK!", color: "#b23a48", rating: "Kritik", announced: false },
    influencerin: { name: "Die Influencerin", title: "Food-Content", shout: "CONTENT!", color: "#ec4899", rating: "Viral-Faktor", announced: false },
    oma: { name: "Oma", title: "Familienbesuch", shout: "KIND, ESSEN!", color: "#f59e0b", rating: "Omas Note", announced: false },
    ernaehrung: { name: "Die Ernährungsberaterin", title: "Ernährungscheck", shout: "BALANCE!", color: "#22c55e", rating: "Ausgewogenheit", announced: false },
    nonna: { name: "Nonna", title: "Hüterin der italienischen Küche", shout: "MAMMA MIA!", color: "#16a34a", rating: "Echtheit", announced: false },
    sushi: { name: "Der Sushi-Meister", title: "Hüter der japanischen Küche", shout: "HALT!", color: "#dc2626", rating: "Echtheit", announced: false },
    saucier: { name: "Der Saucier", title: "Hüter der französischen Küche", shout: "SACRÉ BLEU!", color: "#3b82f6", rating: "Echtheit", announced: false },
    thai: { name: "Die Thai-Köchin", title: "Hüterin der Thai-Küche", shout: "SAWADEE!", color: "#f97316", rating: "Echtheit", announced: false },
    neffe: { name: "Dein Neffe", title: "5 Jahre, ehrlich", shout: "IGITT?!", color: "#38bdf8", rating: "Lecker-Faktor", announced: false },
    fitness: { name: "Der Fitness-Coach", title: "Makro-Check", shout: "GAINS!", color: "#ef4444", rating: "Gym-Tauglichkeit", announced: false },
    wissenschaftler: { name: "Der Food-Wissenschaftler", title: "Küchenchemie", shout: "HEUREKA!", color: "#a78bfa", rating: "Chemie", announced: false },
    sommelier: { name: "Der Sommelier", title: "Getränkebegleitung", shout: "SANTÉ!", color: "#be123c", rating: "Kombinierbarkeit", announced: false },
    katze: { name: "Die Katze", title: "wohnt hier", shout: "MIAU!", color: "#fb923c", rating: "Klau-Faktor", announced: false },
    dinner: { name: "Die Dinner-Runde", title: "Vier Gäste, vier Meinungen", shout: "WIR BEWERTEN!", color: "#eab308", rating: "Schnitt", announced: false },
    lebensmittelkontrolle: { name: "Die Lebensmittelkontrolle", title: "Vom Amt", shout: "KONTROLLE!", color: "#0ea5e9", rating: "Hygiene", announced: true },
    tellerwaescher: { name: "Der Tellerwäscher", title: "Will pünktlich Feierabend", shout: "SO VIEL ABWASCH?!", color: "#60a5fa", rating: "Abwasch", announced: true },
    stammgast: { name: "Der Stammgast", title: "Hat einen Sonderwunsch", shout: "WIE IMMER, CHEF!", color: "#d97706", rating: "Wunsch erfüllt", announced: true },
    ansturm: { name: "Mittagsansturm", title: "Der Laden ist voll", shout: "VOLLES HAUS!", color: "#f43f5e", rating: "Tempo", announced: true },
    frueher: { name: "Dein früheres Ich", title: "Ein Blick zurück", shout: "WEISST DU NOCH?", color: "#ca8a04", rating: "Fortschritt", announced: true },
    mystery: { name: "Die Mystery-Kiste", title: "Pflichtzutat", shout: "MYSTERY!", color: "#facc15", rating: "Eingebaut", announced: true },
    stromausfall: { name: "Stromausfall", title: "Nur Herd und eine Pfanne", shout: "SICHERUNG RAUS!", color: "#818cf8", rating: "Improvisation", announced: true },
    kuehlschrank: { name: "Kühlschrank-Check", title: "Gekocht wird, was da ist", shout: "KÜHLSCHRANK AUF!", color: "#22d3ee", rating: "Resteküche", announced: true },
    bauer: { name: "Der Bauer", title: "Bringt die Saisonkiste", shout: "FRISCH VOM FELD!", color: "#84cc16", rating: "Saisonzutat", announced: true },
    schueler: { name: "Der Kochschüler", title: "Hat eine Frage", shout: "DARF ICH FRAGEN?", color: "#8b5cf6", rating: "Erklärung", announced: true },
    argentinien: { name: "Der Asador", title: "Hüter der argentinischen Küche", shout: "¡VAMOS, CHE!", color: "#38bdf8", rating: "Echtheit", announced: false },
    mexiko: { name: "Die Taquera", title: "Hüterin der mexikanischen Küche", shout: "¡ÓRALE!", color: "#22c55e", rating: "Echtheit", announced: false },
    peru: { name: "Der Cevichero", title: "Hüter der peruanischen Küche", shout: "¡QUÉ RICO!", color: "#ef4444", rating: "Echtheit", announced: false },
    brasilien: { name: "Die Baiana", title: "Hüterin der brasilianischen Küche", shout: "OXENTE!", color: "#facc15", rating: "Echtheit", announced: false },
    usa: { name: "Der Creole-Koch", title: "Hüter der amerikanischen Küche", shout: "OH YEAH, CHER!", color: "#60a5fa", rating: "Echtheit", announced: false },
    spanien: { name: "Die Valenciana", title: "Hüterin der spanischen Küche", shout: "¡OLÉ!", color: "#f59e0b", rating: "Echtheit", announced: false },
    griechenland: { name: "Yiayia", title: "Hüterin der griechischen Küche", shout: "OPA!", color: "#2563eb", rating: "Echtheit", announced: false },
    oesterreich: { name: "Der Wiener Wirt", title: "Hüter der österreichischen Küche", shout: "SERVUS!", color: "#e11d48", rating: "Echtheit", announced: false },
    georgien: { name: "Der Tamada", title: "Hüter der georgischen Küche", shout: "GAUMARJOS!", color: "#b91c1c", rating: "Echtheit", announced: false },
    tuerkei: { name: "Der Usta", title: "Hüter der türkischen Küche", shout: "MAŞALLAH!", color: "#dc2626", rating: "Echtheit", announced: false },
    libanon: { name: "Teta", title: "Hüterin der libanesischen Küche", shout: "YALLA!", color: "#10b981", rating: "Echtheit", announced: false },
    iran: { name: "Khanum", title: "Hüterin der persischen Küche", shout: "BEFARMAID!", color: "#ca8a04", rating: "Echtheit", announced: false },
    marokko: { name: "Lalla", title: "Hüterin der marokkanischen Küche", shout: "MARHABA!", color: "#c2410c", rating: "Echtheit", announced: false },
    aethiopien: { name: "Emaye", title: "Hüterin der äthiopischen Küche", shout: "GURSHA!", color: "#65a30d", rating: "Echtheit", announced: false },
    indien: { name: "Der Dhaba-Koch", title: "Hüter der indischen Küche", shout: "BALLE BALLE!", color: "#ea580c", rating: "Echtheit", announced: false },
    china: { name: "Der Wok-Meister", title: "Hüter der chinesischen Küche", shout: "WOK HEI!", color: "#e11d48", rating: "Echtheit", announced: false },
    korea: { name: "Imo", title: "Hüterin der koreanischen Küche", shout: "AIGOO!", color: "#db2777", rating: "Echtheit", announced: false },
    vietnam: { name: "Der Pho-Meister", title: "Hüter der vietnamesischen Küche", shout: "ĂN ĐI!", color: "#dc2626", rating: "Echtheit", announced: false },
};
export const VISIT_KEYS = Object.keys(VISITORS) as VisitKey[];
/** Gäste, die nicht mehr kommen (Kühlschrank-Check seit 11.12.2026). Im Gästebuch zählen sie nur, wenn sie schon da waren. */
export const RETIRED_VISITORS: VisitKey[] = ["kuehlschrank"];
export const visitor = (key: string) => VISITORS[key as VisitKey] ?? VISITORS.kritiker;
export const visitorSrc = (key: string, cut = false) => `/reise/visitors/${cut ? "cut/" : ""}${key}.webp`;

/** Die Figuren der Jury (freigestellt): Ausbilder, Küchenchef, Prüfungsausschuss und der Inspektor. */
export const INSPECTOR_JURY = "Der Inspektor";
export const juryFigure = (jury: string, exam = false, master?: string | null) =>
    master ? masterFigure(master)
    : exam || jury === EXAM_JURY ? "/reise/jury/cut/ausschuss.webp"
        : jury === INSPECTOR_JURY ? visitorSrc("inspektor", true)
            : jury === "Dein Küchenchef" ? "/reise/jury/cut/kuechenchef.webp" : "/reise/jury/cut/ausbilder.webp";

/** Was ein angekündigter Besuch verlangt (das Backend schickt nur, was vor dem Kochen sichtbar sein darf). */
export type VisitTask = {
    photos?: string[]; request?: string; ingredient?: string; month?: string; minutes?: number; question?: string;
    title?: string; date?: string; photo?: string; waiting?: boolean;
};
export type StationVisit = { key: VisitKey; intro: string; task: VisitTask; invited?: boolean };
/** Das Urteil eines Besuchs in der Verkostung. Beim Inspektor: bestanden, wie viele Inspektionen, welcher Stern. */
export type VisitResult = {
    key: VisitKey; shout: string; line: string; text: string; rating: number | null; announced: boolean; bonus_xp: number;
    headline?: string; pairing?: string; guests?: { name: string; score: number; text: string }[]; likes?: number;
    badge?: "gruen" | "gelb" | "rot"; minutes?: number | null; in_time?: boolean; task?: string | null; question?: string | null;
    passed?: boolean; passes?: number; needed?: number; pass_score?: number; star_rank?: number | null;
    /** Phase 7: im Laden bestellte Kritik, eingeladener Gast, Bonuspunkte eines Überraschungsgastes auf das Jury-Urteil (0–10). */
    commissioned?: boolean; invited?: boolean; points?: number;
    /** Phase 9: Die bestellte Kritik gilt dem Gericht eines eigenen Restaurants – sie hängt dort und wirkt auf die Gäste. */
    restaurant?: { name: string; effect: string };
};
/** Ein Eintrag im Gästebuch: der Besuch mit Gericht, Foto und Datum. */
export type GuestbookEntry = VisitResult & { attempt_id: string; date: string; photo: string | null; stage_id: string; station: string; emoji: string; world: string; score: number | null;
    /** Eine im Laden bestellte Zeitungskritik (Phase 7). */
    commissioned?: boolean };

/* ---------------------------------------------------------------- Safran und Laden (Phase 7) */

/** Was Safran bringt (gleiche Werte wie SAFFRON_* in backend/app/reise.py). Sterne zählen nach dem besten Ergebnis einer Station. */
export const SAFFRON_EARN: { label: string; amount: string }[] = [
    { label: "1 / 2 / 3 Sterne", amount: "5 / 10 / 20" },
    { label: "Regionsprüfung bestanden", amount: "30" },
    { label: "Gesellen- / Meisterprüfung", amount: "100 / 200" },
    { label: "Gold-Siegel", amount: "30" },
    { label: "Perfekte Region", amount: "50" },
    { label: "Besuch (Ramsay)", amount: "10 (40)" },
    { label: "Sterne-Inspektion bestanden", amount: "100" },
    { label: "Lehrplan / Spezialisierung abgeschlossen", amount: "150 / 100" },
    { label: "Sieg gegen den Rivalen", amount: "20" },
];
/** Preise im Laden (gleiche Werte wie PRICES und SKINS in backend/app/reise.py). */
export const PRICES = {
    joker: 40, einspruch: 60, kritik: 80, icon: 100, wahrzeichen: 100, gast: 120, ramsay: 400, wunsch: 150, training: 150, tausch: 200,
} as const;
export type SkinKey = "schatzkarte" | "gewuerzroute" | "kreidetafel" | "winternacht" | "sterne";
export const SKINS: { key: SkinKey; name: string; text: string; price: number; rank?: number }[] = [
    { key: "schatzkarte", name: "Schatzkarte", text: "Vergilbtes Pergament, Tusche und ein rot gestrichelter Weg zum Schatz.", price: 300 },
    { key: "gewuerzroute", name: "Gewürzroute", text: "Eine Seekarte: Wellen, Kompass – und ein Schiff segelt deinen Weg entlang.", price: 300 },
    { key: "kreidetafel", name: "Kreidetafel", text: "Wie die Tafel im Bistro: alles mit Kreide gezeichnet.", price: 300 },
    { key: "winternacht", name: "Winternacht", text: "Schnee fällt, der Mond scheint, der Weg leuchtet wie Laternen.", price: 300 },
    { key: "sterne", name: "Sterne-Ära", text: "Schwarz und Gold, funkelnde Sterne. Erst mit dem ersten Stern.", price: 600, rank: 10 },
];

/* ---------------------------------------------------------------- Deine Straße (Phase 9) */

/** Restaurants aus Drei-Sterne-Gerichten (gleiche Werte wie backend/app/restaurant.py, siehe docs/reise.md → Dein Restaurant).
 *  Plätze in der Straße pro Rang-Index: der erste ab der Gesellenprüfung (Jungkoch). */
export const STREET_SLOTS = [0, 0, 0, 0, 1, 1, 2, 2, 3, 4, 5, 5, 5] as const;
export const STREET_LOTS = 5;
export const streetSlots = (rank: number) => STREET_SLOTS[Math.min(STREET_SLOTS.length - 1, Math.max(0, rank))];
/** Der Rang-Index, der den nächsten Platz öffnet. */
export const nextLotRank = (rank: number) => { const index = STREET_SLOTS.findIndex((slots) => slots > streetSlots(rank)); return index < 0 ? null : index; };

export type StaffRole = "koch" | "service" | "spueler";
export const STAFF_ROLES: { key: StaffRole; name: string; group: string; what: string }[] = [
    { key: "koch", name: "Koch", group: "Küche", what: "Teller pro Stunde" },
    { key: "service", name: "Service", group: "Service", what: "Gäste pro Stunde" },
    { key: "spueler", name: "Spüler", group: "Spülküche", what: "Teller pro Stunde" },
];
/** Die 30 Leute der Straße: feste Porträts, einmal gemalt mit backend/scripts/reise_staff.py (cut: freigestellt). */
export const staffSrc = (key: string, cut = false) => `/reise/staff/${cut ? "cut/" : ""}${key}.webp`;
export type StaffMember = {
    key: string; name: string; role: StaffRole; role_name: string; level: number; trait: string; trait_text: string; bio: string;
    /** Lohn pro Stunde in Euro, einmalige Gebühr fürs Einstellen. */
    wage: number; fee: number; hired_at: string | null;
    /** Phase 9d (nur im Team): Stimmung 0–100, Gehaltserhöhungen, freier Tag bis, Kündigung droht, Preis der nächsten Erhöhung. */
    mood?: number | null; raises?: number; off_until?: string | null; off?: boolean; warned?: boolean; raise_cost?: number | null;
};
export type Bottleneck = "nachfrage" | "plaetze" | "kueche" | "service" | "spuelen";
export const BOTTLENECKS: Record<Bottleneck, string> = { nachfrage: "Gäste", plaetze: "Plätze", kueche: "Küche", service: "Service", spuelen: "Spülen" };
export const PRICE_TIERS = [
    { name: "Günstig", text: "Mehr Gäste, ein freundlicherer Ruf – aber weniger pro Teller." },
    { name: "Fair", text: "Der normale Preis für dein Lokal." },
    { name: "Gehoben", text: "Mehr pro Teller, weniger Gäste. Unter 85 Punkten Qualität nehmen sie dir das übel." },
] as const;
/** Eine Bewertung ist ein simulierter Besuch: wer gekocht und bedient hat (Vornamen) und wie lange der Gast gewartet hat. */
export type Review = { name: string; text: string; stars: number; day: string; cook?: string; server?: string | null; wait?: number; ordered?: string[] };
/** Die Zeitungskritik an der Wand: Note 0–10, solange active wirkt sie auf die Gäste (factor). */
export type Press = { headline: string | null; line: string | null; text: string | null; rating: number; date: string; until: string | null; factor: number; effect: string; active: boolean };
export type Restaurant = {
    id: string; slot: number; phase: "pending" | "ready" | "failed"; name: string; style: string; slogan: string; emoji: string; dish: string;
    stage_id: string; world_id: string; image: string | null; image_pending: boolean;
    /** Phase 11: das Viertel, das Original (bei einer Filiale), das Flaggschiff und was das Imperium dazugibt. */
    district: DistrictKey; branch_of: string | null; flagship: boolean; perks: { demand?: number; kitchen?: number; ingredients?: number; revenue?: number; academy?: number };
    level: number; level_name: string; seats: number; price: 0 | 1 | 2;
    /** Kasse in Euro; sie füllt sich höchstens bis cap (acht Stunden Gewinn). */
    cash: number; cap: number; full: boolean; full_in_hours: number;
    reputation: number; quality: number; best: number;
    /** Der Standard, den das Team gerade hält, und der beim letzten Probekochen; bis holds_until hält er, dann sinkt er bis floor. */
    standard: number; standard_full: number; holds_until: string; floor: number;
    /** „Der Chef ist da“ nach einem Probekochen: mehr Gäste bis dahin. */
    boost_until: string | null;
    rates: { guests: number; demand: number; plate: number; revenue: number; ingredients: number; wages: number; profit: number; bottleneck: Bottleneck; limits: Record<Bottleneck, number> };
    hint: string; staff: StaffMember[]; slots: Record<StaffRole, number>;
    upgrade: { to: number; ready_at: string; name: string } | null;
    next_level: { level: number; name: string; seats: number; tables: number; cost: number; hours: number; slots: Record<StaffRole, number> } | null;
    earned: number; free_cook: boolean; press: Press | null;
    /** Vorübergehende Wirkungen (Ereignisse, Günther gegenüber). */
    effects: Effect[];
    /** Phase 9c: Sterne vom Inspektor (0–3), sein letzter Besuch und was der nächste Stern braucht. */
    michelin: number; inspection: Inspection | null;
    next_star: { star: number; plate: number; level: string; reputation: number; wait: number } | null;
    /** Phase 9d: Tische (Plätze), die Einrichtung, der Lieferant, Werbung und Meldungen übers Team. */
    tables: number; tables_max: number; cap_hours: number; equipment: Record<string, number>; shop: ShopItem[];
    supplier: number; ads: AdOption[]; notices: StaffNotice[]; ambience: number;
    /** Phase 9e: die Speisekarte um das Signature-Gericht. */
    menu: Menu;
};
export type CourseKey = "vorspeise" | "hauptgang" | "snack" | "dessert" | "getraenk";
export const COURSE_ORDER: CourseKey[] = ["vorspeise", "hauptgang", "snack", "dessert", "getraenk"];
export type MenuDish = { stage_id: string; title: string; emoji: string; course: CourseKey; best: number; signature?: boolean; veggie?: boolean; standard: number;
    gold?: GoldCard | null; blessed?: boolean };
export type MenuReview = {
    headline?: string; chemistry?: number | null; date?: string; pending?: boolean; failed?: boolean;
    categories?: { key: string; name: string; score: number; text: string }[]; judges?: { who: string; name: string; text: string }[];
};
/** courses: Namen der Gänge; locked: Gänge, für die noch Einrichtung fehlt (Kühltheke, Bar). */
export type Menu = { dishes: MenuDish[]; size: number; courses: Record<CourseKey, string>; locked: Partial<Record<CourseKey, string>>; review: MenuReview | null;
    /** Der Segen der Goldkarten auf dieser Karte, z. B. „Italienische Gerichte +3“. */
    blessings?: { name: string; text: string }[] };
/** Ein gekochtes Gericht als Karte der Sammlung. */
export type DishCard = {
    stage_id: string; title: string; emoji: string; image: string | null; description: string; world: string; best: number; cooked_at: string; stars: number;
    course: CourseKey; veggie: boolean; cuisine: string; on_menu: boolean; signature: boolean;
    /** Das Meisterstück eines Kurses der Kochschule (ab 70 Punkten): eine seltene Goldkarte. */
    gold?: GoldCard | null;
};
/** Eine Goldkarte: wer sie gelehrt hat; ihr Segen hebt auf derselben Karte die Gerichte seiner Küche (cuisines) oder ihres Gangs. */
export type GoldCard = { master: string; name: string; picture: string; color: string; course: string; cuisines: string[] };
export type ShopItem = { key: string; name: string; group: "raum" | "technik" | "team" | "deko"; text: string; owned: number; max: number; price: number | null };
export type AdOption = { key: string; name: string; hours: number; percent: number; cost: number; allowed: boolean; running: boolean; until: string | null };
export type StaffNotice = { date: string; kind: "warnung" | "kuendigung"; key: string; text: string };
/** Die Einrichtung als Ton-Figuren (backend/scripts/reise_interior.py, freigestellt in cut/). */
export const interiorSrc = (key: string, cut = true) => `/reise/interior/${cut ? "cut/" : ""}${key}.webp`;
/** Lieferanten (gleiche Werte wie SUPPLIERS im Backend): Anteil des Tellerpreises für die Zutaten, Punkte mehr auf dem Teller. */
export const SUPPLIERS = [
    { name: "Großhandel", share: 30, quality: 0, text: "Günstig und solide." },
    { name: "Wochenmarkt", share: 36, quality: 2, text: "Frischer – zwei Punkte mehr auf dem Teller." },
    { name: "Bio-Hof", share: 42, quality: 4, text: "Beste Zutaten vom Hof – vier Punkte mehr." },
    { name: "Spitzenlieferant", share: 50, quality: 6, text: "Was Sterneköche kaufen – sechs Punkte mehr, aber teuer." },
];
export type Inspection = { date: string; passed: boolean; before: number; after: number; plate: number; wait: number; text: string; seen: boolean };
/** Die Sterne-Ränge hängen an den Restaurants: der beste Stern-Stand (stars) und so viele gut laufende Lokale (running). */
export type StarRank = { rank: number; title: string; stars: number; running: number; best: number; count: number; done: boolean };
/** Was ein Sterne-Rang braucht, in einem Satz (gleiche Werte wie STAR_RANK_NEEDS im Backend). */
export const STAR_RANK_TEXT: Record<number, string> = {
    10: "ein Restaurant mit einem Stern vom Inspektor",
    11: "ein Restaurant mit zwei Sternen und drei gut laufende Lokale",
    12: "ein Restaurant mit drei Sternen und fünf gut laufende Lokale",
};
export type Effect = { label: string; kind: "demand" | "quality" | "kueche" | "service"; value: number; until: string | null };
/** Phase 9b: das Ereignis des Tages mit zwei Antworten. figure: ein Besucher-Bild, "staff" (person) oder "bus". */
export type StreetEvent = {
    key: string; figure: string; person: string | null; restaurant_id: string; restaurant: string; title: string; text: string;
    options: { label: string; hint: string; cost: number }[]; status: "open" | "done"; choice: number | null; outcome: string | null;
};
export type GuentherDuel = { outcome: "win" | "loss"; score: number; his_score: number; name: string; line: string; steal: number; saffron: number };
/** Ein Laden von Günther, direkt neben einem deiner Lokale (restaurant_id, against): dasselbe Gericht mit score Punkten;
 *  er klaut diesem Lokal steal der Gäste, bis du ihn im Duell schlägst. Er kann bis zu drei Läden haben. */
export type GuentherShop = {
    id: string; name: string; slogan: string; line: string; dish: string; against: string; restaurant_id: string; stage_id: string;
    score: number; steal: number; duels: number; since: string; image: string | null; image_phase: string; last: GuentherDuel | null;
};
/** Günthers Aussehen wächst mit deinem Rang (wie beim Rivalen): ab der Gesellenprüfung Koch, ab der Meisterprüfung Meister. */
export const guentherFigure = (rank: number) => rank >= 9 ? 3 : rank >= 4 ? 2 : 1;
export type RestaurantDetail = Restaurant & {
    reviews: Review[]; euro: number; candidates: StaffMember[];
    /** Der Kritiker kann kommen, solange es einen Versuch dieses Gerichts ohne Kritik gibt. */
    critic: { price: number; ready: boolean };
    /** Nur in der Antwort auf das Einsammeln: wie viel, und Safran für einen erreichten Meilenstein. */
    collected?: number; saffron_reward?: number; saffron?: number;
    hired?: string; fee?: number; spent?: number; bought?: string;
    /** Phase 9e: was die Testküche kostet; nach dem Entwickeln die neue Station (in der versteckten Testküchen-Welt). */
    lab_cost: number; lab?: { world_id: string; stage_id: string };
};
export type EligibleDish = { stage_id: string; title: string; emoji: string; image: string | null; score: number; world: string };
export type Street = {
    slots: number; next_slot: { rank: number; title: string | null } | null; euro: number; saffron: number; open_price: number;
    /** Noch nie eröffnet: Das erste Restaurant bringt Startkapital und einen Koch gratis. */
    first: boolean;
    restaurants: Restaurant[]; eligible: EligibleDish[];
    milestones: { euro: number; saffron: number; reached: boolean }[]; total: number;
    /** Nur nach dem Eröffnen: das neue Restaurant. */
    opened?: string;
    event: StreetEvent | null; guenther: GuentherShop[];
    star_ranks: StarRank[]; new_ranks: number[];
    /** Phase 11: die Viertel der Stadt und der kurze Stand des Imperiums. */
    districts: StreetDistrict[]; empire: EmpireSummary;
};
export type ProbeResult = { id: string; name: string; emoji: string; before: number; standard: number; boost_hours: number; guenther?: GuentherDuel };
export type ScoutOffer = { stage_id: string; price: number; free: number };
/** Startkapital des ersten Restaurants (START_CAPITAL im Backend). */
export const START_CAPITAL = 300;

/* ---------------------------------------------------------------- Die Kochschule (Meisterkurse) */

/** Bilder der Meister: Länder-Meister und alte Besucher liegen in visitors/, die Handwerker in meister/ (picture ist der Pfad ohne Endung). */
export const masterSrc = (picture: string, cut = false) => {
    const [folder, key] = picture.split("/");
    return `/reise/${folder}/${cut ? "cut/" : ""}${key}.webp`;
};
export const masterGearSrc = (key: string) => `/reise/meister/gear/${key}.webp`;
/** Ein Meister nach seinem Schlüssel: Besucher (auch die Länder-Meister) stehen in visitors/, die Handwerker in meister/. */
export const masterFigure = (key: string, cut = true) => masterSrc(key in VISITORS ? `visitors/${key}` : `meister/${key}`, cut);
export const SCHOOL_HOUSE = "/reise/meister/kochschule.webp";
export type SchoolStation = {
    id: string; title: string; emoji: string; teaser: string; part: number; masterpiece: boolean; state: StationState; phase: StationPhase;
    best: number | null; stars: number; image: string | null;
};
/** open: noch nicht gebucht; planning: der Meister bereitet ihn vor; failed: das ging schief (erneut versuchen); active; done: Meisterstück bestanden. */
export type SchoolCourse = {
    key: string; title: string; pitch: string; price: number; dish: boolean; format: "dessert" | "getraenk" | null; skills: string[];
    status: "open" | "planning" | "failed" | "active" | "done"; error: string | null; score: number | null; stations?: SchoolStation[];
};
export type SchoolMaster = {
    key: string; name: string; title: string; picture: string; color: string; shout: string; country: string | null;
    gear: { name: string; picture: string; owned: boolean }; done: number; courses: SchoolCourse[];
};
export type SchoolFloor = { key: "alltag" | "handwerk" | "welt" | "profi"; name: string; text: string; masters: SchoolMaster[] };
export type SchoolLetter = {
    course: string; title: string; master: string; name: string; picture: string; color: string; date: string; score: number | null; photo: string | null; stage_id: string | null;
};
export type School = {
    open: boolean; euro: number; world_id: string | null; floors: SchoolFloor[]; letters: SchoolLetter[]; pass_score: number; planning: boolean;
    gear_count: number; masters: number;
};
export type SchoolResult = {
    course: string; title: string; master: string; name: string; picture: string; color: string; part: number; parts: number;
    masterpiece?: boolean; passed?: boolean; pass_score?: number; best_before?: number | null;
    letter?: boolean; improved?: boolean; gold?: boolean; skills?: string[]; skill_bonus?: number;
    gear?: { name: string; picture: string } | null; left?: string[];
};

/* ---------------------------------------------------------------- Das Imperium (Phase 11) */

export type DistrictKey = "altstadt" | "uni" | "hafen" | "italien" | "basar" | "fernost" | "latino" | "szene" | "banken" | "villen";
export const stadtSrc = (key: string) => `/reise/stadt/${key}.webp`;
export type StreetDistrict = {
    key: DistrictKey; name: string; short: string; color: string; unlocked: boolean; lots: number; used: number; price: number;
    /** Rang, ab dem es zu kaufen ist (nur Villenviertel), solange er fehlt. */
    needs: string | null; manager: { key: string; name: string } | null; crown: "du" | "guenther" | null; flagship_lot: boolean;
};
export type EmpireSummary = {
    name: string; fame: number; fame_level: number; fame_name: string; districts: number;
    new_titles: { key: string; name: string }[]; finished: string[];
};
export type EmpireManager = { key: string; name: string; policy: "sicher" | "mutig" | "sparsam"; policy_text?: string; trait?: string; from?: string; since?: string };
export type DistrictWish = { week: string; text: string; stage_id: string | null; done: string | null };
export type EmpireDistrict = Omit<StreetDistrict, "manager"> & {
    guests: string; tip: string; profit: number; since: string | null; can_buy: boolean;
    restaurants: { id: string; name: string; emoji: string; level: string; cash: number; branch: boolean; flagship: boolean }[];
    manager: EmpireManager | null; today: { day: string; euro: number; fees: number } | null; wish: DistrictWish | null;
};
export type TruckDish = { stage_id: string; title: string; emoji: string; course: CourseKey; best: number; veggie?: boolean; cuisine?: string };
export type Truck = {
    id: string; name: string; level: number; level_name: string; max_dishes: number; dishes: TruckDish[]; route: (string | null)[]; driver: boolean;
    cash: number; log: { day: string; stop: string | null; euro: number }[]; today: { stop: string | null };
    next_level: { name: string; dishes: number; guests: number; cost: number; level: number } | null;
};
export type TruckStop = { key: string; name: string; days: number[]; months?: number[]; crowd: number; likes: string[]; text: string };
export type FestivalRival = { name: string; emoji: string; score: number; guenther?: boolean };
export type EmpireProject = { key: string; name: string; text: string; price: number; hours: number; state: "open" | "building" | "done"; ready_at: string | null; locked: string | null };
export type EmpireTitle = { key: string; name: string; text: string; earned: string | null };
export type Empire = {
    open: boolean; name: string; euro: number; total: number; rank: number; world_id: string | null;
    fame: { value: number; level: number; name: string; next: number | null; demand: number };
    titles: EmpireTitle[]; new_titles: { key: string; name: string }[]; finished: string[];
    districts: EmpireDistrict[]; district_open_price: number; branch_price: number; manager_fee: number; policies: Record<string, string>;
    staff: { key: string; name: string; role: string; trait: string; level: number; restaurant: string; aushilfe: boolean }[]; can_promote_guenther: boolean;
    waiting: number; trucks: Truck[]; truck_price: number; truck_max: number; driver_wage: number; stops: TruckStop[]; weekdays: string[];
    festival: { month: string; theme: string; entered: boolean; stage_id?: string; best?: number | null; place?: number | null; rivals?: FestivalRival[] };
    trophies: { month: string; trophy: "gold" | "silber" | "bronze"; theme: string; score: number }[];
    projects: EmpireProject[];
    show: { available: boolean; episodes: number; followers: number; peak: number; this_week: boolean; stage_id: string | null };
    cookbooks: { id: string; title: string; date: string; count: number }[]; cookbook_price: number; cookbook_recipes: number;
    guenther: {
        shops: { name: string; against: string; district: string | null }[]; crowns: number; needed: number; beaten: string | null; finale_open: boolean;
        finale: { stages: Record<string, string>; targets: Record<string, number>; scores: Record<string, number>; started: string } | null;
    };
    reports: { date: string; district: string | null; text: string }[];
};
export type EmpireStation = { world_id: string; stage_id: string };
export type ShowChat = { messages: { step: number; user: string; text: string; kind: "msg" | "sub" | "donation" }[]; viewers: number; followers: number };
export type EmpireResult = {
    type: "wunsch" | "festival" | "show" | "finale"; label: string;
    // Wunsch
    district?: string; district_name?: string; text?: string; passed?: boolean; pass_score?: number; rewarded?: boolean; days?: number;
    // Festival
    theme?: string; score?: number; best?: number; place?: number; rivals?: FestivalRival[]; euro?: number; trophy?: "gold" | "silber" | "bronze" | null;
    // Kochshow
    episode?: number; viewers?: number; followers?: number; donations?: number; reactions?: string[]; total_followers?: number;
    // Finale
    course?: string; course_name?: string; target?: number; scores?: Record<string, number>; targets?: Record<string, number>; complete?: boolean; won?: boolean;
    total?: number; his_total?: number; beaten?: boolean; closed?: number;
    fame?: number;
};
export type Cookbook = {
    title: string; date: string; group: string;
    recipes: { title: string; emoji: string; description: string; servings: number | null; minutes: number | null; kcal: number | null; protein: number | null; ingredients: string[]; steps: string[];
        score: number | null; stars: number; photo: string | null; world: string; praise: string | null; date: string | null; tips: string[] }[];
};
export const FINALE_COURSES: [string, string][] = [["vorspeise", "Vorspeise"], ["hauptgang", "Hauptgang"], ["dessert", "Dessert"]];
