/**
 * „Reise“: Kochen lernen als Spiel. Welten (Themen) bestehen aus Regionen, Regionen aus Stationen (je ein Gericht
 * mit Lernziel) und enden mit einer Prüfung. Ränge hängen nur an den XP – Gesellen-, Meister- und Sterne-Rang
 * brauchen zusätzlich eine bestandene große Prüfung.
 */

export type Rank = {
    title: string; sub?: string; xp: number; exam?: string;
    /** Mützenstufe des Avatars (0–4); Lehrjahre zeigen Streifen am Band, Sterne-Ränge Sterne. */
    hat: number; stripes?: number; stars?: number;
};

/** Schwellen für grob 500 Gerichte bis drei Sterne (im Schnitt ~165 XP pro Gericht, siehe docs/reise.md). */
export const RANKS: Rank[] = [
    { title: "Küchenhilfe", xp: 0, hat: 0 },
    { title: "Lehrling", sub: "1. Lehrjahr", xp: 150, hat: 1, stripes: 1 },
    { title: "Lehrling", sub: "2. Lehrjahr", xp: 500, hat: 1, stripes: 2 },
    { title: "Lehrling", sub: "3. Lehrjahr", xp: 1_000, hat: 1, stripes: 3 },
    { title: "Jungkoch", sub: "Commis", xp: 3_000, exam: "Gesellenprüfung", hat: 2 },
    { title: "Demi-Chef de Partie", xp: 7_000, hat: 2 },
    { title: "Chef de Partie", xp: 12_000, hat: 2 },
    { title: "Sous-Chef", xp: 18_000, hat: 3 },
    { title: "Küchenchef", xp: 25_000, hat: 3 },
    { title: "Küchenmeister", xp: 35_000, exam: "Meisterprüfung", hat: 3 },
    { title: "Ein Stern", xp: 50_000, exam: "Inspektor", hat: 4, stars: 1 },
    { title: "Zwei Sterne", xp: 65_000, exam: "Inspektor", hat: 4, stars: 2 },
    { title: "Drei Sterne", xp: 80_000, exam: "Inspektor", hat: 4, stars: 3 },
];

export function rankIndex(xp: number) {
    let index = 0;
    RANKS.forEach((rank, position) => { if (xp >= rank.xp) index = position; });
    return index;
}

/** Fortschritt zum nächsten Rang; nach drei Sternen gibt es keinen nächsten mehr (später: Legende I, II …). */
export function xpProgress(xp: number) {
    const index = rankIndex(xp);
    const rank = RANKS[index];
    const next = RANKS[index + 1] ?? null;
    const ratio = next ? (xp - rank.xp) / (next.xp - rank.xp) : 1;
    return { index, rank, next, ratio: Math.min(1, Math.max(0, ratio)) };
}

export const rankLabel = (rank: Rank) => rank.sub ? `${rank.title} · ${rank.sub}` : rank.title;

/** Wie der Avatar bei diesem Rang aussieht. */
export const avatarProps = (rank: Rank) => ({ hat: rank.hat, stripes: rank.stripes ?? 0, stars: rank.stars ?? 0 });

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

export type Attempt = { id: string; date: string; score: number | null; note: string };
export type StationState = "done" | "current" | "locked";
/** planned → generating → ready (oder failed): Die KI erzeugt eine Station erst, wenn man sie öffnet. */
export type StationPhase = "planned" | "generating" | "ready" | "failed";
export type Station = {
    id: string; kind: "station" | "exam"; number: number; title: string; teaser: string; emoji: string;
    state: StationState; phase: StationPhase; skills: SkillKey[]; attempts: Attempt[];
    /** Schlüsselzutaten als Emoji – schweben auf der Karte neben der Station. */
    float: string[];
    /** Vorschaubild des generierten Gerichts (Teller auf der Karte). */
    image: string | null;
};
export type Region = { id: string; number: number; name: string; theme: string; emoji: string; tone: string; decor: string[]; exam_quote: string; stations: Station[] };
export type WorldSummary = {
    id: string; name: string; emoji: string; icon: string | null; icon_pending: boolean;
    /** Was jede Station liefert, z. B. „Mittagessen“: immer eine ganze Mahlzeit, nie nur eine Sauce. */
    meal: string; tagline: string; rules: string[];
    /** Akzentfarbe aus der warmen Crave-Palette (WORLD_ACCENTS). */
    accent: string;
    started: string; planning: boolean; plan_error: string | null;
    region?: { number: number; name: string } | null; done?: number;
};
export type World = WorldSummary & {
    regions: Region[];
    /** Nächste, noch unentdeckte Region – liegt im Nebel. */
    upcoming: { number: number; emoji: string };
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

/** Bewertete Versuche (die Jury kommt mit Phase 2; vorher hat ein Versuch noch keinen Score). */
const scores = (station: Station) => station.attempts.flatMap((attempt) => attempt.score === null ? [] : [attempt.score]);
export const bestScore = (station: Station) => Math.max(0, ...scores(station));
export const stationStars = (station: Station) => scores(station).length ? starsFor(bestScore(station)) : 0;

export type StageDetail = Station & { progress: string; error: string | null; focus: string; photo: string | null; lesson: Lesson | null; saved: boolean };

export type KitchenProfile = {
    xp: number; configured: boolean; allergies: string[]; dislikes: string[]; equipment: string[]; missing_equipment: string[];
    avatar: string | null; avatar_pending: boolean;
};

export type WorldDraft = {
    name: string; emoji: string; meal: string; recipe_type: string; tagline: string; rules: string[];
    limits: { max_kcal?: number | null; min_protein_g?: number | null; max_minutes?: number | null }; accent: string; icon_motif: string;
};
export type WorldQuestion = { id: string; text: string; kind: "single" | "multi" | "text"; options: string[]; profile: "equipment" | null };
export type WorldCheck = { ok: boolean; problems: string[]; hints: string[]; world: WorldDraft; questions: WorldQuestion[] };

export const shortDate = (iso: string) => new Date(iso).toLocaleDateString("de-DE", { day: "numeric", month: "short" });

export function worldStars(world: World) {
    const stations = world.regions.flatMap((region) => region.stations.filter((station) => station.kind === "station"));
    return { earned: stations.reduce((sum, station) => sum + stationStars(station), 0), total: stations.length * 3 };
}
