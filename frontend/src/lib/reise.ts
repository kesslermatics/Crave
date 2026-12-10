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

export const RANKS: Rank[] = [
    { title: "Küchenhilfe", xp: 0, hat: 0 },
    { title: "Lehrling", sub: "1. Lehrjahr", xp: 150, hat: 1, stripes: 1 },
    { title: "Lehrling", sub: "2. Lehrjahr", xp: 500, hat: 1, stripes: 2 },
    { title: "Lehrling", sub: "3. Lehrjahr", xp: 1_000, hat: 1, stripes: 3 },
    { title: "Jungkoch", sub: "Commis", xp: 1_800, exam: "Gesellenprüfung", hat: 2 },
    { title: "Demi-Chef de Partie", xp: 3_000, hat: 2 },
    { title: "Chef de Partie", xp: 4_500, hat: 2 },
    { title: "Sous-Chef", xp: 7_000, hat: 3 },
    { title: "Küchenchef", xp: 10_000, hat: 3 },
    { title: "Küchenmeister", xp: 14_000, exam: "Meisterprüfung", hat: 3 },
    { title: "Ein Stern", xp: 20_000, exam: "Inspektor", hat: 4, stars: 1 },
    { title: "Zwei Sterne", xp: 28_000, exam: "Inspektor", hat: 4, stars: 2 },
    { title: "Drei Sterne", xp: 40_000, exam: "Inspektor", hat: 4, stars: 3 },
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

export type Attempt = { id: string; date: string; score: number; emoji: string; note: string };
export type StationState = "done" | "current" | "locked";
export type Station = {
    id: string; kind: "station" | "exam"; number: number; title: string; teaser: string; emoji: string;
    state: StationState; skills: SkillKey[]; attempts: Attempt[];
    /** Schlüssel in LESSONS (nur im Mockup); fehlt er, zeigt die Station nur Kopf und Versuche. */
    lesson?: string;
};
export type Region = { id: string; number: number; name: string; theme: string; emoji: string; tone: string; decor: string[]; stations: Station[] };
export type World = {
    id: string; name: string; emoji: string; tagline: string; rules: string[];
    accent: { dark: string; light: string }; started: string;
    regions: Region[];
    /** Nächste, noch unentdeckte Region – liegt im Nebel. */
    upcoming: { number: number; emoji: string };
};

export type LessonCardKind = "warum" | "tipp" | "fehler" | "erkennen" | "wissen" | "zusatz" | "foto" | "letztes";
export type LessonCard = { kind: LessonCardKind; title?: string; text: string };
export type Lesson = {
    title: string; emoji: string; description: string; minutes: number; kcal: number; protein: number; difficulty: string;
    goals: { skill: SkillKey; text: string }[];
    ingredients: { name: string; amount: string; isNew?: boolean; note?: string }[];
    steps: { text: string; cards: LessonCard[] }[];
    glossary: { term: string; text: string }[];
};

export const bestScore = (station: Station) => station.attempts.reduce((best, attempt) => Math.max(best, attempt.score), 0);
export const stationStars = (station: Station) => station.attempts.length ? starsFor(bestScore(station)) : 0;

export function worldStars(world: World) {
    const stations = world.regions.flatMap((region) => region.stations.filter((station) => station.kind === "station"));
    return { earned: stations.reduce((sum, station) => sum + stationStars(station), 0), total: stations.length * 3 };
}
