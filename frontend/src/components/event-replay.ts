"use client";

import { useEffect, useMemo, useRef, useState } from "react";

import { SceneKey } from "@/lib/enthuellung";
import { Drop, EventActions, EventDetail, EventRecipe, EventSubmission, EventSummary, JudgedDish, eventApi } from "@/lib/events";
import { reiseApi } from "@/lib/reise-api";

/** Für die Vorschau: ein fertiges Event noch einmal von vorn, nur auf diesem Gerät. Kein Aufruf ändert etwas, keine Frage geht an die KI. */

const DAY_MS = 86_400_000;
const isoDay = (offset: number) => new Date(Date.now() + offset * DAY_MS).toISOString().slice(0, 10);

/** Alte Events kennen noch keine Szene; hier reicht die Art des Gerichts. */
function sceneOf(category: string, title: string): SceneKey {
    const text = `${category} ${title}`.toLowerCase();
    if (/getränk|cocktail|drink/.test(text)) return "shaker";
    if (/suppe|eintopf|risotto|curry|pasta|gulasch/.test(text)) return "pot";
    if (/kuchen|gebäck|plätzchen|tarte|auflauf|gratin|brot|pizza|strudel/.test(text)) return "oven";
    if (/salat|eis|mousse|creme|tiramisu|panna/.test(text)) return "fridge";
    return "cloche";
}

const SAMPLE_VERDICT: JudgedDish = { recipe_id: "", title: "", penalty: 3, verdict: "Mutig gewürzt und fast punktgenau. Beim Anrichten war die Uhr schneller als ihr.", categories: [
    { name: "Nähe zum Original", penalty: 1, comment: "Man erkennt das Gericht sofort, nur die Kruste fehlt." },
    { name: "Handwerk", penalty: 0, comment: "Gleichmäßig geschnitten, sauber gegart." },
    { name: "Anrichten", penalty: 2, comment: "Die Sauce hat den ganzen Teller erobert." },
] };

/** Das letzte abgeschlossene Event, sonst ein Beispiel aus dem Zutatenbuch der Reise. */
export async function loadReplay(): Promise<{ source: EventDetail; past: EventSummary[] } | null> {
    const events = await eventApi<EventSummary[]>("/events");
    const past = events.filter((event) => event.phase === "finished").sort((a, b) => b.cook_date.localeCompare(a.cook_date));
    for (const event of past.slice(0, 3)) {
        const source = await eventApi<EventDetail>(`/events/${event.id}`);
        if (source.recipes.length && source.drops.some((drop) => drop.items?.length)) return { source, past };
    }
    const source = await fromPantry();
    return source && { source, past };
}

async function fromPantry(): Promise<EventDetail | null> {
    const pantry = await reiseApi.pantry();
    const known = pantry.ingredients.filter((item) => item.image).slice(0, 9);
    if (known.length < 3) return null;
    const pages = await Promise.all(known.map((item) => reiseApi.ingredient(item.key)));
    const cooked = [...new Map(pages.flatMap((page) => page.dishes).map((dish) => [dish.stage_id, dish])).values()].slice(0, 3);
    if (!cooked.length) return null;
    const item = (index: number) => ({ name: pages[index % pages.length].name, amount: 100 + (index % 4) * 50, unit: "g", image_data: pages[index % pages.length].image, handicap: null });
    const recipes = cooked.map((dish, index): EventRecipe => ({
        id: dish.stage_id, category: ["Vorspeise", "Abendessen", "Dessert"][index], title: dish.title, description: "", image_data: dish.image, servings: 2, total_time_minutes: 45, difficulty: "mittel", instructions: [],
        ingredients: pages.slice(index * 2, index * 2 + 5).map((page, position) => ({ name: page.name, amount: 100 + position * 40, unit: "g", image_data: page.image })), jury: { phase: "judged", error: null, verdict: null },
    }));
    return {
        id: "beispiel", title: "Ein Beispiel-Abend", theme: "", status: "active", progress: "", images_pending: false, is_creator: true, server_now: "", guessing: null, handicap_count: 0, penalty_spent: 0, handicaps: [], effects: [], mixed_ingredients: null,
        game: { blind_revealed: true, memory_phase: null, memory_started_at: null, memory_seconds: 180, role: "A", can_ask: true, asker_email: "" }, phase: "finished", verdict: null, jury_error: null, submissions: [], penalty_earned: 0, participant_count: 2, categories: [],
        start_date: "", cook_date: "", today: "", days_total: 6, is_cook_day: true, pantry: ["Salz", "Pfeffer", "Olivenöl"],
        drops: Array.from({ length: 6 }, (_, index): Drop => ({ day_index: index, date: "", state: "revealed", items: index === 3 ? [item(3), item(4)] : [item(index)], teaser: null })),
        stats: [{ email: "du@beispiel", is_me: true, revealed: 6, tips: 0 }, { email: "lena@beispiel", is_me: false, revealed: 6, tips: 0 }], tip_count: 0, recipes, tips: [],
    };
}

/** Welcher Tag beim Auspacken am meisten zeigt: mehrere Zutaten, am besten mit Handicap, und möglichst nicht der erste. */
function bestDay(drops: Drop[]) {
    const score = (drop: Drop, index: number) => !drop.items?.length ? -1 : Math.min(drop.items.length, 3) * 2 + (drop.items.some((item) => item.handicap) ? 3 : 0) + (index >= 2 ? 2 : 0) + (index < drops.length - 1 ? 1 : 0);
    return drops.reduce((best, drop, index) => score(drop, index) > score(drops[best], best) ? index : best, 0);
}

/** done: So bleibt ein Event nach dem Abschluss stehen. */
export type Part = "days" | "kitchen" | "done";

function replay(source: EventDetail, part: Part): EventDetail {
    const total = source.drops.length;
    const today = bestDay(source.drops);
    const first = part === "days" ? -today : -total;
    const known = new Map(source.drops.flatMap((drop) => drop.items ?? []).filter((item) => item.image_data).map((item) => [item.name.toLowerCase(), item.image_data]));
    const withPictures = (recipe: EventRecipe): EventRecipe => ({
        ...recipe, scene: recipe.scene ?? sceneOf(recipe.category, recipe.title), ingredients: recipe.ingredients.map((item) => ({ ...item, image_data: item.image_data ?? known.get(item.name.toLowerCase()) ?? null })),
    });
    if (part === "done") return { ...source, recipes: source.recipes.map(withPictures) };
    const base: EventDetail = {
        ...source, status: "active", images_pending: false, is_creator: true, phase: "cooking", clock_offset: 0, verdict: null, submissions: [], tips: [], tip_count: 0, penalty_earned: 0, effects: [], mixed_ingredients: null,
        game: { ...source.game, blind_revealed: true, memory_phase: null, can_ask: true }, start_date: isoDay(first), cook_date: isoDay(first + total), today: isoDay(0), days_total: total, is_cook_day: part === "kitchen", guessing: null, recipes: [],
    };
    if (part === "days") return {
        ...base,
        drops: source.drops.map((drop, index): Drop => index < today ? { ...drop, date: isoDay(first + index), state: "revealed" } : { day_index: drop.day_index, date: isoDay(first + index), state: index === today ? "available" : "locked" }),
        stats: source.stats.map((player) => ({ ...player, tips: 0, revealed: player.is_me ? today : today + 1 })),
    };
    return {
        ...base,
        drops: source.drops.map((drop, index) => ({ ...drop, date: isoDay(first + index) })), stats: source.stats.map((player) => ({ ...player, tips: 0 })),
        guessing: { open: true, done: false, judging: false, judging_since: null, error: null, reveal_at: null, mine: {}, submitted: [], complete: [], results: [], bonus: 0 },
        recipes: source.recipes.map((recipe): EventRecipe => ({ ...withPictures(recipe), instructions: [], jury: { phase: "cooking", error: null, verdict: null } })),
    };
}

const pause = (ms: number) => new Promise<void>((resolve) => { window.setTimeout(resolve, ms); });

/** Spielt Server, Mitspieler und Jury. Jede Runde (key an der Komponente) beginnt von vorn. */
export function useReplay(source: EventDetail, part: Part): { event: EventDetail; actions: EventActions } {
    const [event, setEvent] = useState(() => replay(source, part));
    const alive = useRef(true);
    useEffect(() => {
        alive.current = true;
        // Die Vorschau soll jedes Mal alles zeigen, was die echte Seite nur einmal zeigt.
        return () => { alive.current = false; };
    }, []);
    const actions = useMemo((): EventActions => {
        const change = (update: (before: EventDetail) => EventDetail) => { if (alive.current) setEvent(update); };
        const later = (ms: number, update: (before: EventDetail) => EventDetail) => { window.setTimeout(() => change(update), ms); };
        const me = source.stats.find((player) => player.is_me)?.email ?? "du";
        const others = source.stats.filter((player) => !player.is_me).map((player) => player.email);
        const close = (title: string, guess: string) => guess.length > 2 && title.toLowerCase().split(/[\s-]+/).some((word) => word.length > 3 && guess.toLowerCase().includes(word));
        return {
            refresh: async () => undefined,
            reveal: async (dayIndex) => {
                await pause(350);
                const drop = source.drops.find((entry) => entry.day_index === dayIndex);
                const content = { day_index: dayIndex, items: drop?.items ?? [], teaser: drop?.teaser ?? null };
                change((before) => ({ ...before, drops: before.drops.map((entry) => entry.day_index === dayIndex ? { ...entry, state: "revealed", items: content.items, teaser: content.teaser } : entry), stats: before.stats.map((player) => player.is_me ? { ...player, revealed: player.revealed + 1 } : player) }));
                return content;
            },
            guess: async (guesses) => {
                await pause(500);
                const guessing = (before: EventDetail, next: Partial<NonNullable<EventDetail["guessing"]>>): EventDetail => ({ ...before, guessing: { ...before.guessing!, ...next } });
                change((before) => guessing(before, { mine: guesses, complete: [me] }));
                const results = source.recipes.flatMap((recipe) => [{ recipe_id: recipe.id, email: me, is_me: true, guess: guesses[recipe.id] ?? "", correct: close(recipe.title, guesses[recipe.id] ?? ""), reason: null },
                    ...others.map((email) => { const real = source.guessing?.results.find((result) => result.recipe_id === recipe.id && result.email === email); return { recipe_id: recipe.id, email, is_me: false, guess: real?.guess ?? recipe.title, correct: real?.correct ?? true, reason: real?.reason ?? null }; })]);
                const thinking = others.length ? 3500 : 0;
                later(thinking, (before) => guessing(before, { complete: [me, ...others], judging: true, judging_since: new Date().toISOString() }));
                later(thinking + 3000, (before) => guessing(before, { open: false, done: true, judging: false, results, bonus: 3 * results.filter((result) => result.correct).length, reveal_at: new Date(Date.now() + 3200).toISOString() }));
            },
            judgeGuesses: async () => undefined,
            game: async () => undefined,
            ask: async (recipeId, question) => {
                await pause(1600);
                change((before) => ({ ...before, tip_count: before.tip_count + 1, tips: [...before.tips, { email: me, recipe_id: recipeId, question, answer: "In der Vorschau antwortet hier niemand wirklich. Im echten Event kommt an dieser Stelle der Hinweis zu genau diesem Gericht.", truth: null, created_at: new Date().toISOString() }] }));
            },
            handIn: async (recipeId, photo, taste) => {
                await pause(500);
                const jury = (before: EventDetail, next: EventRecipe["jury"]): EventDetail => ({ ...before, recipes: before.recipes.map((recipe) => recipe.id === recipeId ? { ...recipe, jury: next } : recipe) });
                const kept = (before: EventDetail) => before.submissions.filter((entry) => entry.recipe_id !== recipeId);
                const mine: EventSubmission = { email: me, is_me: true, recipe_id: recipeId, taste_rating: taste, image_data: photo };
                const real = source.submissions.filter((entry) => entry.recipe_id === recipeId && !entry.is_me);
                change((before) => ({ ...before, submissions: [...kept(before), mine] }));
                const cooking = real.length ? 3000 : 0;
                later(cooking, (before) => jury({ ...before, submissions: [...kept(before), mine, ...real] }, { phase: "judging", error: null, verdict: null }));
                later(cooking + 3500, (before) => {
                    const found = source.recipes.find((recipe) => recipe.id === recipeId)!;
                    const next = jury(before, { phase: "judged", error: null, verdict: { ...(found.jury.verdict ?? { ...SAMPLE_VERDICT, recipe_id: recipeId, title: found.title }), reveal_at: new Date(Date.now() + 3500).toISOString() } });
                    if (!next.recipes.every((recipe) => recipe.jury.phase === "judged")) return next;
                    return { ...next, phase: "judged", recipes: next.recipes.map((recipe) => ({ ...recipe, instructions: source.recipes.find((entry) => entry.id === recipe.id)?.instructions ?? [] })) };
                });
            },
            judge: async () => undefined,
            finish: async () => {
                await pause(500);
                change((before) => ({ ...before, phase: "finished", penalty_earned: before.recipes.reduce((sum, recipe) => sum + (recipe.jury.verdict?.penalty ?? 0), 0) + before.tip_count - (before.guessing?.bonus ?? 0) }));
            },
            save: async () => { await pause(500); throw new Error("In der Vorschau wird nichts gespeichert."); },
            debrief: async () => { await pause(1600); return "In der Vorschau antwortet hier niemand wirklich. Im echten Event kennt der Koch eure Gerichte, Fotos und Fragen."; },
            remove: async () => undefined,
        };
    }, [source]);
    return { event, actions };
}
