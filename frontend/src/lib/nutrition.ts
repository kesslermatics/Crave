/** Nährwerte, die Forge aus den Zutaten berechnet hat (Backend: app/nutrition.py). Ohne sie sind die Zahlen geschätzt oder selbst eingetragen. */
export type NutritionItem = {
    name: string; food: string | null;
    /** bls/off: Lebensmittel aus der Datenbank, estimate: geschätzt, none: ohne Energie (Wasser, Salz) */
    source: string;
    amount: number; unit: string; kcal: number; protein: number; carbs: number; fat: number;
};

/** Werte pro Portion; `items` gelten für das ganze Rezept in seiner Originalmenge. */
export type RecipeNutrition = {
    basis: string; kcal: number; protein: number; carbs: number; fat: number;
    sugar: number | null; fiber: number | null; saturated: number | null; salt: number | null;
    items: NutritionItem[];
};
