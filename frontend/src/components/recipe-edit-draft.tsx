"use client";

import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";

import { RecipeChat } from "@/components/recipe-chat";
import { apiUrl, getToken, send } from "@/lib/api";
import { formatDuration } from "@/lib/duration";

type Ingredient = { name: string; amount: number; unit: string };
type Recipe = { id?: string; title: string; description: string; image_data: string | null; servings: number; total_time_minutes: number; difficulty: string; calories: number; protein_g: number; carbs_g: number; fat_g: number; ingredients: Ingredient[]; instructions: string[]; details: Record<string, unknown>; tags: string[]; recipe_type: string; is_ai_generated: boolean };
const inputClass = "mt-2 w-full border-b border-espresso/15 bg-transparent px-1 py-3 text-sm outline-none transition focus:border-caramel";

export function RecipeEditDraft({ recipeId }: { recipeId: string }) {
    const router = useRouter();
    const [draft, setDraft] = useState<Recipe | null>(null);
    const [error, setError] = useState("");
    const [isSaving, setIsSaving] = useState(false);
    useEffect(() => { const token = getToken(); send(`${apiUrl}/recipes/${recipeId}`, { headers: { Authorization: `Bearer ${token}` } }).then(async (response) => { if (!response.ok) throw new Error("Das Rezept konnte nicht geladen werden."); return response.json(); }).then(setDraft).catch((caught) => setError(caught instanceof Error ? caught.message : "Das Rezept konnte nicht geladen werden.")); }, [recipeId]);
    function update<K extends keyof Recipe>(key: K, value: Recipe[K]) { setDraft((current) => current ? { ...current, [key]: value } : current); }
    function updateIngredient(index: number, key: keyof Ingredient, value: string) { setDraft((current) => current ? { ...current, ingredients: current.ingredients.map((ingredient, itemIndex) => itemIndex === index ? { ...ingredient, [key]: key === "amount" ? Number(value) : value } : ingredient) } : current); }
    function updateStep(index: number, value: string) { setDraft((current) => current ? { ...current, instructions: current.instructions.map((step, itemIndex) => itemIndex === index ? value : step) } : current); }
    async function save(asNew: boolean) { if (!draft) return; setError(""); setIsSaving(true); try { const token = getToken(); const response = await send(asNew ? `${apiUrl}/recipes` : `${apiUrl}/recipes/${recipeId}`, { method: asNew ? "POST" : "PUT", headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` }, body: JSON.stringify(draft) }); const result: { id?: string; detail?: string } = await response.json().catch(() => ({})); if (!response.ok || !result.id) throw new Error(result.detail ?? "Der Entwurf konnte nicht gespeichert werden."); router.replace(`/recipes/${result.id}`); } catch (caught) { setError(caught instanceof Error ? caught.message : "Der Entwurf konnte nicht gespeichert werden."); } finally { setIsSaving(false); } }
    if (error && !draft) return <main className="flex-1 bg-linen p-8 text-center text-red-800">{error}</main>;
    if (!draft) return <main className="flex-1 bg-linen p-8 text-center text-bark">Rezeptentwurf wird geladen…</main>;
    return <main className="flex-1 bg-linen px-5 py-8 pb-28 sm:px-8 sm:py-12"><div className="mx-auto max-w-5xl"><Link href={`/recipes/${recipeId}`} className="inline-flex items-center gap-1.5 text-sm font-bold text-caramel"><ArrowLeft size={16} strokeWidth={2.25} aria-hidden="true" />Zurück zum Rezept</Link><header className="mt-5 border-b border-espresso/10 pb-8"><p className="text-[11px] font-bold tracking-[0.18em] text-caramel">ENTWURF BEARBEITEN</p><h1 className="mt-2 text-4xl font-semibold tracking-[-0.06em] text-espresso">{draft.title}</h1><p className="mt-3 max-w-2xl text-sm leading-6 text-bark">Ändere die Angaben direkt oder beschreibe Crave weiter unten, was angepasst werden soll.</p></header><div className="mt-8 grid gap-10 lg:grid-cols-[minmax(0,1fr)_20rem]"><div className="space-y-10"><section><h2 className="text-xl font-semibold text-espresso">Grundlagen</h2><div className="mt-5 grid gap-5"><label className="text-sm font-semibold text-espresso">Rezeptname<input value={draft.title} onChange={(event) => update("title", event.target.value)} className={inputClass} /></label><label className="text-sm font-semibold text-espresso">Beschreibung<textarea value={draft.description} onChange={(event) => update("description", event.target.value)} className={`${inputClass} min-h-28 resize-y`} /></label><div className="grid grid-cols-2 gap-4"><label className="text-sm font-semibold text-espresso">Portionen<NumberInput value={draft.servings} onChange={(value) => update("servings", value)} className={inputClass} aria-label="Portionen" /></label><label className="text-sm font-semibold text-espresso">Dauer <span className="font-medium text-bark">({formatDuration(draft.total_time_minutes)})</span><NumberInput value={draft.total_time_minutes} onChange={(value) => update("total_time_minutes", value)} className={inputClass} aria-label="Dauer in Minuten" /></label></div></div></section><section><h2 className="text-xl font-semibold text-espresso">Zutaten</h2><div className="mt-4 space-y-3">{draft.ingredients.map((ingredient, index) => <div key={index} className="grid grid-cols-[minmax(0,1fr)_5rem_5rem] gap-2"><input value={ingredient.name} onChange={(event) => updateIngredient(index, "name", event.target.value)} className={inputClass} aria-label="Zutat" /><NumberInput decimal value={ingredient.amount} onChange={(value) => updateIngredient(index, "amount", String(value))} className={inputClass} aria-label="Menge" /><input value={ingredient.unit} onChange={(event) => updateIngredient(index, "unit", event.target.value)} className={inputClass} aria-label="Einheit" /></div>)}</div></section><section><h2 className="text-xl font-semibold text-espresso">Zubereitung</h2><div className="mt-4 space-y-3">{draft.instructions.map((step, index) => <label key={index} className="flex gap-3"><span className="mt-3 grid h-7 w-7 shrink-0 place-items-center rounded-full bg-caramel text-xs font-bold text-white">{index + 1}</span><input value={step} onChange={(event) => updateStep(index, event.target.value)} className={inputClass} /></label>)}</div></section></div><aside className="space-y-5"><section className="border-y border-espresso/10 py-5"><h2 className="text-lg font-semibold text-espresso">Entwurf speichern</h2><p className="mt-2 text-sm leading-6 text-bark">Speichere die Änderungen am bestehenden Rezept oder lege eine neue Variante an.</p><button onClick={() => save(false)} disabled={isSaving} className="mt-5 w-full rounded-full bg-caramel px-5 py-3 text-sm font-bold text-white disabled:opacity-60">{isSaving ? "Wird gespeichert…" : "Änderungen speichern"}</button><button onClick={() => save(true)} disabled={isSaving} className="mt-3 w-full rounded-full border border-caramel px-5 py-3 text-sm font-bold text-caramel disabled:opacity-60">Als Variante speichern</button></section></aside></div>{error && <p role="alert" className="mt-6 rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-medium text-red-800">{error}</p>}<RecipeChat recipe={draft} editable onDraft={(nextDraft) => setDraft(nextDraft as Recipe)} /></div></main>;
}

/**
 * A number typed as text, so the phone shows a number keyboard with a comma and "0,5" works as well
 * as "0.5" (a type="number" field drops the comma on many keyboards). Shown with a German comma.
 */
function NumberInput({ value, onChange, decimal = false, className, "aria-label": label }: {
    value: number; onChange: (value: number) => void; decimal?: boolean; className?: string; "aria-label"?: string;
}) {
    const [text, setText] = useState(() => (Number.isFinite(value) ? String(value).replace(".", ",") : ""));
    return <input type="text" inputMode={decimal ? "decimal" : "numeric"} value={text} aria-label={label} className={className}
        onChange={(event) => {
            const raw = event.target.value;
            setText(raw);
            const parsed = Number(raw.trim().replace(",", "."));
            if (raw.trim() !== "" && Number.isFinite(parsed)) onChange(parsed);
        }} />;
}
