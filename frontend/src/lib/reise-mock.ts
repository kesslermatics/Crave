/**
 * Vorschau-Daten für Verkostung und Prüfung (✨-Menü), bis die Jury (Phase 2) und die Prüfungen (Phase 3)
 * echte Ergebnisse liefern. Welten, Stationen und Lektionen kommen seit Phase 1 aus dem Backend.
 */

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
    xp: 98,
    skills: [{ skill: "Fisch", from: 1, to: 2 }, { skill: "Messertechnik", from: 2, to: 2 }, { skill: "Säure & Balance", from: 1, to: 2 }],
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
    xp: passed ? 221 : 0,
    skills: passed ? [{ skill: "Hitze & Anbraten", from: 3, to: 4 }, { skill: "Würzen & Abschmecken", from: 2, to: 3 }] : [],
});
