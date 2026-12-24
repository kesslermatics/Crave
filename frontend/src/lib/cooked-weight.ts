import { apiUrl, getToken, send } from "@/lib/api";
import type { TextIngredient } from "@/lib/recipe-text";

/*
 * What a whole recipe weighs when it is cooked, so 300 g on the plate can be turned into portions. The raw weights would be
 * far off (rice triples, a sauce boils down), so the backend estimates it once per recipe; the device keeps the answer.
 * Whoever puts the full pot on the scale can replace the estimate, and that is kept as well.
 */

export type WeighedDish = { title: string; servings: number; ingredients: TextIngredient[]; steps?: string[] };
/** Grams of the whole recipe in its original amount: the estimate, and what the user weighed. */
export type KnownWeight = { estimate?: number; own?: number };

const CACHE_KEY = "crave_cooked_weights";
const CACHE_MAX = 200;
const running = new Map<string, Promise<number>>();

/** Short, stable key (djb2): the same recipe with other amounts or steps is weighed anew. */
export function weightKey(dish: WeighedDish) {
    const text = JSON.stringify([dish.title, dish.servings, dish.ingredients.map((item) => [item.name, item.amount, item.unit]), dish.steps ?? []]);
    let value = 5381;
    for (let index = 0; index < text.length; index++) value = ((value << 5) + value + text.charCodeAt(index)) | 0;
    return (value >>> 0).toString(36);
}

function readAll(): Record<string, KnownWeight> {
    try { return JSON.parse(localStorage.getItem(CACHE_KEY) ?? "{}") as Record<string, KnownWeight>; } catch { return {}; }
}

export const knownWeight = (key: string): KnownWeight => readAll()[key] ?? {};

export function keepWeight(key: string, change: KnownWeight): KnownWeight {
    const { [key]: before, ...others } = readAll();
    const next = { ...before, ...change };
    try { localStorage.setItem(CACHE_KEY, JSON.stringify(Object.fromEntries([...Object.entries(others).slice(1 - CACHE_MAX), [key, next]]))); } catch { /* full or blocked: ask again next time */ }
    return next;
}

/** Asks the backend; the answer is kept even when the sheet is closed before it arrives. */
export function estimateWeight(dish: WeighedDish): Promise<number> {
    const key = weightKey(dish);
    const known = running.get(key);
    if (known) return known;
    const request = send(`${apiUrl}/ai/cooked-weight`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${getToken()}` },
        body: JSON.stringify({
            title: dish.title.slice(0, 200), servings: dish.servings, steps: dish.steps ?? [],
            ingredients: dish.ingredients.filter((item) => item.name.trim()).slice(0, 60)
                .map((item) => ({ name: item.name.trim().slice(0, 200), amount: item.amount, unit: item.unit.trim().slice(0, 30) })),
        }),
    }).then(async (response) => {
        const grams = response.ok ? Number((await response.json()).grams) : 0;
        if (!(grams > 0)) throw new Error("Das Gewicht lässt sich gerade nicht schätzen.");
        keepWeight(key, { estimate: grams });
        return grams;
    }).finally(() => running.delete(key));
    running.set(key, request);
    return request;
}
