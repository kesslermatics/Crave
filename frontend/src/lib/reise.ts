/**
 * „Reise“: Kochen lernen als Spiel. Welten (Themen) bestehen aus Regionen, Regionen aus Stationen (je ein Gericht
 * mit Lernziel) und enden mit einer Prüfung. Ränge hängen nur an den XP – Gesellen-, Meister- und Sterne-Rang
 * brauchen zusätzlich eine bestandene große Prüfung.
 */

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
export const avatarSrc = (rankIndex: number, chef: Chef = "m") =>
    `/reise/avatars/${chef === "f" ? "f" : "m"}/rank-${Math.min(RANKS.length - 1, Math.max(0, rankIndex))}.webp`;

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
export const STAR_THRESHOLDS = [50, 70, 88] as const;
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
    /** Prüfung: region, geselle oder meister (bei noch nicht vorbereiteten Prüfungen die erwartete).
     *  Station: null, „nachhilfe“ (nach einer nicht bestandenen Prüfung) oder „wunsch“ (selbst gewähltes Gericht). */
    role: ExamType | "nachhilfe" | "wunsch" | null;
    /** Nachprüfung nach einer nicht bestandenen Prüfung. */
    retake: boolean;
};
export type Region = {
    id: string; number: number; name: string; theme: string; emoji: string; tone: string; decor: string[]; exam_quote: string; stations: Station[];
    /** Prüfung bestanden: Siegel der Region, das Tor zur nächsten ist offen. exam_score ist der Bestwert (Gold ab GOLD_SEAL). */
    exam_passed: boolean; exam_score: number | null;
    /** Das Wahrzeichen: ein Ton-Diorama auf dem Banner der Region. pending, solange es gemalt wird. */
    landmark: { name: string; image: string | null; pending: boolean };
};
export type WorldSummary = {
    id: string; name: string; emoji: string; icon: string | null; icon_pending: boolean;
    /** Was jede Station liefert, z. B. „Mittagessen“: immer eine ganze Mahlzeit, nie nur eine Sauce. */
    meal: string; tagline: string; rules: string[];
    /** meal, bowl, baking, cafe, drink oder cocktail – bestimmt die Skalen der Selbsteinschätzung. */
    recipe_type: string;
    /** Akzentfarbe aus der warmen Crave-Palette (WORLD_ACCENTS). */
    accent: string;
    started: string; planning: boolean; plan_error: string | null;
    region?: { number: number; name: string } | null; done?: number;
};
export type World = WorldSummary & {
    regions: Region[];
    /** Nächste, noch unentdeckte Region – liegt im Nebel. */
    upcoming: { number: number; emoji: string };
    /** Wunsch-Stationen (ab der Gesellenprüfung): wie viele pro Region, wie viele in der aktuellen noch frei sind und
     *  welche Station dein Wunsch würde. null vor der Gesellenprüfung. */
    wish: { allowed: number; left: number; target: string | null } | null;
};

export type LessonCardKind = "warum" | "tipp" | "fehler" | "erkennen" | "wissen" | "zusatz" | "foto" | "letztes";
export type LessonCard = { kind: LessonCardKind; title?: string; text: string };
export type Lesson = {
    title: string; emoji: string; description: string; minutes: number; kcal: number; protein: number; difficulty: string;
    goals: { skill: SkillKey; text: string }[];
    servings?: number;
    ingredients: { name: string; amount: string; isNew?: boolean; note?: string | null }[];
    steps: { text: string; cards: LessonCard[] }[];
    glossary: { term: string; text: string }[];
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
export type ExamQuestion = { text: string; options: string[]; source: string; given: number | null; answer?: number; explanation?: string };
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

export type StageDetail = Station & { progress: string; error: string | null; focus: string; photo: string | null; lesson: Lesson | null; exam: ExamInfo | null; saved: boolean };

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

/** Das Lexikon: alle Begriffe und neuen Zutaten aus den Lektionen, über alle Welten. */
export type LexiconEntry = { term: string; text: string; station: string; emoji: string; world: string; stage_id: string };
export type Lexicon = { terms: LexiconEntry[]; ingredients: LexiconEntry[] };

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
};
export type AttemptDetail = { id: string; stage_id: string; phase: Attempt["phase"]; error: string | null; photo: string | null; result: TastingResult | null };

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
    station.kind === "exam" ? station.retake ? "Nachprüfung" : EXAM_TITLES[examType(station.role)]
        : station.role === "nachhilfe" ? "Nachhilfe" : station.role === "wunsch" ? "Wunsch-Station" : `Station ${station.number}`;

/** Perfekte Region: jede Station mit drei Sternen und das Siegel in Gold. */
export const regionPerfect = (region: Region) =>
    (region.exam_score ?? 0) >= GOLD_SEAL && region.stations.filter((station) => station.kind === "station").every((station) => stationStars(station) === 3);

export function worldStars(world: World) {
    const stations = world.regions.flatMap((region) => region.stations.filter((station) => station.kind === "station"));
    return { earned: stations.reduce((sum, station) => sum + stationStars(station), 0), total: stations.length * 3 };
}
