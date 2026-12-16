/** Enthüllung und Zutatenbuch der Reise (backend/app/reise.py → reveal, backend/app/zutaten.py; docs/reise.md). */

/** Wohinter sich das Gericht versteckt. golden: die seltene goldene Glocke. */
export type SceneKey = "cloche" | "oven" | "wok" | "pot" | "shaker" | "grill" | "steamer" | "fridge" | "golden";
export type StepKey = "recipe" | "ingredients" | "lesson" | "photo";
export type MakingStep = { key: StepKey; state: "waiting" | "active" | "done"; seconds: number };
/** Solange die Station entsteht. scene ist ein, zwei Sekunden lang noch offen. */
export type Making = { scene: SceneKey | null; steps: MakingStep[] };

export type NewIngredient = {
    key: string; name: string; description: string; why: string; fact: string;
    /** Was sie in diesem Gericht tut. */
    role: string;
    image: string | null; painting: boolean;
    /** Schon vorgestellt (die Vorstellung wurde unterbrochen). */
    learned: boolean;
};
/** opened: Das Gericht ist enthüllt. done: Auch die Zutaten sind durch. Ältere Stationen haben keine Enthüllung (null). */
export type Reveal = { scene: SceneKey; opened: boolean; done: boolean; new: NewIngredient[] };

export type PantryItem = { key: string; name: string; group: string; image: string | null };
export type Pantry = { groups: { key: string; name: string }[]; ingredients: PantryItem[] };
export type IngredientPage = {
    key: string; name: string; description: string; why: string; fact: string; image: string | null;
    dishes: { stage_id: string; title: string; emoji: string; image: string | null; world: string; role: string }[];
};

/** Wie lange ein Schritt ungefähr dauert (Sekunden) – nur für den Balken zwischen zwei echten Meldungen. */
const EXPECTED: Record<StepKey, number> = { recipe: 38, ingredients: 20, lesson: 26, photo: 14 };
const WEIGHT: Record<StepKey, number> = { recipe: 36, ingredients: 8, lesson: 14, photo: 6 };

/** Fortschritt 0–1 aus den echten Schritten: Fertige zählen voll, laufende nähern sich ihrem Ende, ohne es zu erreichen. */
export function makingProgress(steps: MakingStep[], extraSeconds: number): number {
    const total = steps.reduce((sum, step) => sum + WEIGHT[step.key], 0);
    const done = steps.reduce((sum, step) => sum + WEIGHT[step.key] * (step.state === "done" ? 1 : step.state === "waiting" ? 0
        : 0.95 * (1 - Math.exp(-1.6 * (step.seconds + extraSeconds) / EXPECTED[step.key]))), 0);
    return total ? done / total : 0;
}
