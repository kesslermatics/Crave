import { eventApi as api } from "@/lib/events";

/** Datenform der Vorschau (backend/app/vorschau.py). */
export type SceneKey = "cloche" | "oven" | "wok" | "pot" | "shaker";
export type StepKey = "recipe" | "match" | "texts" | "photo" | "pictures";
export type RunStep = { key: StepKey; state: "waiting" | "active" | "done"; seconds: number; detail: string };
export type NewIngredient = { key: string; name: string; description: string; why: string; fact: string; role: string; image: string | null; painting: boolean };
export type RevealRecipe = {
    title: string; description: string; minutes: number; servings: number; kcal: number; image: string | null;
    /** match: der Name im Katalog. later: auch neu, in der Vorschau aber nicht vorgestellt. */
    ingredients: { name: string; amount: string; match: string; state: "known" | "new" | "later" }[];
};
export type Run = {
    id: string; dish: string; scene: SceneKey; phase: "generating" | "ready" | "failed"; complete: boolean;
    steps: RunStep[]; recipe: RevealRecipe | null; new: NewIngredient[];
};

export const vorschauApi = {
    start: (dish: string, known: string[]) => api<Run>("/reise/vorschau", { method: "POST", body: { dish, known } }),
    read: () => api<Run | null>("/reise/vorschau"),
};

/** Wie lange ein Schritt ungefähr dauert (Sekunden) – nur für den Balken zwischen zwei echten Meldungen. */
const EXPECTED: Record<StepKey, number> = { recipe: 34, match: 2, texts: 12, photo: 12, pictures: 14 };

/** Fortschritt 0–1 aus den echten Schritten: Fertige zählen voll, laufende nähern sich ihrem Ende, ohne es zu erreichen. */
export function runProgress(steps: RunStep[], extraSeconds: number): number {
    const part = (key: StepKey) => {
        const step = steps.find((item) => item.key === key);
        if (!step || step.state === "waiting") return 0;
        return step.state === "done" ? 1 : 0.95 * (1 - Math.exp(-1.6 * (step.seconds + extraSeconds) / EXPECTED[key]));
    };
    // Texte und Foto laufen nebeneinander; die Zutatenbilder halten die Enthüllung nicht auf.
    return (part("recipe") * 34 + part("match") * 3 + (part("texts") + part("photo")) * 7) / 51;
}
