/**
 * Vorschau-Daten für die Prüfung (✨-Menü), bis die Prüfungen (Phase 3) echte Ergebnisse liefern. Welten, Stationen,
 * Lektionen und die Verkostung kommen seit Phase 1 und 2 aus dem Backend.
 */
import { TastingResult } from "@/lib/reise";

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
