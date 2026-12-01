// Merkt sich den zuletzt gewählten Kategorie-Filter der Rezeptübersicht – auch über das Schließen der App hinaus –,
// damit die Übersicht und „Zurück“-Links aus Rezept und Editor wieder dort landen.
const filterKey = "crave_recipe_filter";

export function rememberRecipeFilter(type: string | null) {
    try {
        if (type) localStorage.setItem(filterKey, type);
        else localStorage.removeItem(filterKey);
    } catch {
        // Privater Modus oder blockierter Speicher: dann eben ohne Erinnerung.
    }
}

export function rememberedRecipeFilter(): string | null {
    if (typeof window === "undefined") return null;
    try {
        return localStorage.getItem(filterKey);
    } catch {
        return null;
    }
}

export function recipeListHref() {
    const type = rememberedRecipeFilter();
    return type ? `/recipes?type=${encodeURIComponent(type)}` : "/recipes";
}
