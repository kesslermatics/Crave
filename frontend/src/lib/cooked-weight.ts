import type { TextIngredient } from "@/lib/recipe-text";

/*
 * What a whole recipe weighs when it is cooked, so 300 g on the plate can be turned into portions. The backend estimates it
 * when the dish is written or edited, and it is part of the dish (app/cooked_weight.py). Whoever puts the full pot on the
 * scale replaces the estimate; that is about their pot, so it stays on their device.
 */

export type CookedWeight = { basis: string; grams: number };

const CACHE_KEY = "crave_cooked_weights";
const CACHE_MAX = 200;

/** Short, stable key (djb2): a dish with other ingredients or amounts has to be weighed again. */
export function weightKey(dish: { title: string; servings: number; ingredients: TextIngredient[] }) {
    const text = JSON.stringify([dish.title, dish.servings, dish.ingredients.map((item) => [item.name, item.amount, item.unit])]);
    let value = 5381;
    for (let index = 0; index < text.length; index++) value = ((value << 5) + value + text.charCodeAt(index)) | 0;
    return (value >>> 0).toString(36);
}

function readAll(): Record<string, { own?: number }> {
    try { return JSON.parse(localStorage.getItem(CACHE_KEY) ?? "{}") as Record<string, { own?: number }>; } catch { return {}; }
}

/** Grams of the whole recipe in its original amount, as the user weighed it. */
export const ownWeight = (key: string): number | null => readAll()[key]?.own ?? null;

export function keepOwnWeight(key: string, own: number | null) {
    const others = Object.entries(readAll()).filter(([other]) => other !== key).slice(1 - CACHE_MAX);
    try { localStorage.setItem(CACHE_KEY, JSON.stringify(Object.fromEntries(own === null ? others : [...others, [key, { own }]]))); } catch { /* full or blocked: only until the sheet closes */ }
}
