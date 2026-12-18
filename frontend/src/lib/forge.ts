import { apiUrl } from "@/lib/api";
import type { TextIngredient } from "@/lib/recipe-text";

/** Forge, the training and nutrition app: a recipe sent there waits on its Home until it is tracked. */

const authHeaders = () => ({ "Content-Type": "application/json", Authorization: `Bearer ${sessionStorage.getItem("crave_access_token")}` });

let available: Promise<boolean> | null = null;

/** Whether the account has a Forge account with the same e-mail (asked once per page load). */
export function forgeAvailable(): Promise<boolean> {
    available ??= fetch(`${apiUrl}/forge/status`, { headers: authHeaders() })
        .then(async (response) => response.ok && (await response.json()).available === true)
        .catch(() => false);
    return available;
}

export async function sendToForge(recipe: { title: string; servings: number; portions: number; ingredients: TextIngredient[]; recipeId?: string }): Promise<void> {
    const response = await fetch(`${apiUrl}/forge/recipes`, {
        method: "POST",
        headers: authHeaders(),
        body: JSON.stringify({
            title: recipe.title, servings: recipe.servings, portions: recipe.portions, recipe_id: recipe.recipeId ?? null,
            // The limits of the backend: longer texts are cut, not refused.
            ingredients: recipe.ingredients.filter((item) => item.name.trim()).slice(0, 60)
                .map((item) => ({ name: item.name.trim().slice(0, 200), amount: item.amount, unit: item.unit.trim().slice(0, 30) })),
        }),
    });
    if (!response.ok) {
        const payload: unknown = await response.json().catch(() => null);
        const detail = payload && typeof payload === "object" && "detail" in payload && typeof payload.detail === "string" ? payload.detail : null;
        throw new Error(detail ?? "Senden an Forge hat nicht geklappt.");
    }
}

export type ForgeNumbers = { kcal: number; protein: number; carbs: number; fat: number };
/** Was in Forge heute noch offen ist (`remaining` ist null, solange keine Tagesziele hinterlegt sind). */
export type ForgeOpen = { date: string; time: string; remaining: ForgeNumbers | null; meals: { name: string; tracked: boolean }[] };

export async function forgeRemaining(): Promise<ForgeOpen> {
    const response = await fetch(`${apiUrl}/forge/remaining`, { headers: authHeaders() });
    const payload: unknown = await response.json().catch(() => null);
    if (!response.ok) {
        const detail = payload && typeof payload === "object" && "detail" in payload && typeof payload.detail === "string" ? payload.detail : null;
        throw new Error(detail ?? "Forge ist gerade nicht erreichbar.");
    }
    return payload as ForgeOpen;
}

/** „820 kcal · 64 g Protein · 90 g Kohlenhydrate · 25 g Fett“ – Überschrittenes als „0“. */
export function openNumbersText(numbers: ForgeNumbers) {
    const value = (amount: number) => Math.max(0, Math.round(amount)).toLocaleString("de-DE");
    return `${value(numbers.kcal)} kcal · ${value(numbers.protein)} g Protein · ${value(numbers.carbs)} g Kohlenhydrate · ${value(numbers.fat)} g Fett`;
}
