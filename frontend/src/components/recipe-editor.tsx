"use client";

import Image from "next/image";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { FormEvent, KeyboardEvent, ReactNode, useEffect, useRef, useState } from "react";
import { AnimatePresence, MotionConfig, Reorder, motion, useDragControls } from "framer-motion";
import { ChevronDown, ChevronLeft, Copy, GripVertical, ImagePlus, Info, Link2, Plus, Sparkles, X } from "lucide-react";

import { apiUrl } from "@/lib/api";
import { recipeListHref } from "@/lib/recipe-filter";
import { RecipeDraft } from "@/lib/recipe-diff";
import type { RecipeNutrition } from "@/lib/nutrition";
import { LoadingIndicator } from "@/components/loading-indicator";
import { RecipeEditChat } from "@/components/recipe-edit-chat";
import { Toast, toastActionClass, useToast } from "@/components/toast";
import { ENUM_LABELS, FLAVOR_NOTES, SPICINESS_LABELS, SWEETNESS_LABELS, formatBrewTime, parseBrewTime } from "@/lib/recipe-details";
import { RECIPE_TYPES, recipeTypeInfo } from "@/lib/recipe-types";
import { success, tick, warn } from "@/lib/haptics";

// recipe_type-Werte aus lib/recipe-types (meal, bowl, baking, cafe, drink, cocktail, basic).
type RecipeType = string;
type Ingredient = { id: number; name: string; amount: string; unit: string };
type Step = { id: number; text: string };

// Stabile IDs je Zeile: Beim Entfernen und Verschieben animiert die richtige Zeile, und der Fokus landet richtig.
let lastRowId = 0;
const rowId = () => ++lastRowId;
const blankIngredient = (): Ingredient => ({ id: rowId(), name: "", amount: "", unit: "g" });
const blankStep = (text = ""): Step => ({ id: rowId(), text });

const ease = [0.22, 1, 0.36, 1] as const;
const rise = (step: number) => ({ initial: { opacity: 0, y: 12 }, animate: { opacity: 1, y: 0 }, transition: { duration: 0.45, ease, delay: 0.04 + step * 0.06 } });
// Neue Zeilen klappen auf, entfernte zu. Während der Animation abgeschnitten, danach sichtbar (Fokusring).
const rowMotion = {
	initial: { opacity: 0, height: 0, overflow: "hidden" },
	animate: { opacity: 1, height: "auto", transitionEnd: { overflow: "visible" } },
	exit: { opacity: 0, height: 0, overflow: "hidden" },
	transition: { duration: 0.22, ease },
};

// Einheitliche, ruhige Eingabefelder
const fieldBase = "w-full rounded-xl border border-espresso/10 bg-white px-3.5 py-2.5 text-sm text-espresso outline-none transition placeholder:text-bark/45 hover:border-espresso/20 focus:border-caramel/60 focus:ring-4 focus:ring-caramel/10";
const inputClass = `mt-1.5 ${fieldBase}`;
const labelClass = "block text-[13px] font-medium text-bark";
const ghostAdd = "mt-3 inline-flex items-center gap-1.5 rounded-full px-3 py-2 text-sm font-semibold text-caramel transition hover:bg-caramel/10 active:scale-95 active:bg-caramel/15 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-caramel/40";
const removeButton = "grid h-[2.625rem] w-9 shrink-0 place-items-center rounded-xl text-bark/45 transition hover:bg-red-50 hover:text-red-700 active:scale-90 active:bg-red-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-300";
const darkButton = "inline-flex items-center justify-center gap-2 rounded-full bg-espresso px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-caramel active:scale-[0.97] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-caramel/40 disabled:opacity-60 disabled:active:scale-100";
const spicinessLabels = Object.fromEntries(SPICINESS_LABELS.map((label, index) => [String(index + 1), `${index + 1} – ${label}`]));
const sweetnessLabels = Object.fromEntries(SWEETNESS_LABELS.map((label, index) => [String(index + 1), `${index + 1} – ${label}`]));
const MAX_FLAVOR_NOTES = 4;

/** Liest eine Zahl aus einem FormData-Feld; normalisiert deutsches Komma zu Punkt ("0,25" = "0.25"). */
const number = (form: FormData, name: string) => { const raw = String(form.get(name) ?? "").trim().replace(",", "."); return Number(raw) || 0; };
const value = (form: FormData, name: string) => String(form.get(name) ?? "").trim();
const parseAmount = (raw: string) => { const n = Number(raw.trim().replace(",", ".")); return Number.isFinite(n) ? n : 0; };
const split = (entry: FormDataEntryValue | null) => String(entry ?? "").split(/[,;]/).map((item) => item.trim()).filter(Boolean);
const isEnter = (event: KeyboardEvent) => event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing;
const focusById = (id: string) => document.getElementById(id)?.focus();

function Field({ name, label, type = "text", required = false, defaultValue, step, placeholder, suffix }: { name: string; label: string; type?: string; required?: boolean; defaultValue?: string | number; step?: string; placeholder?: string; suffix?: string }) {
	// Numeric fields use text+inputMode so users can type "0,25" or "0.25" freely.
	const isNum = type === "number";
	const input = <input name={name} type={isNum ? "text" : type} inputMode={isNum ? "decimal" : undefined} required={required} defaultValue={defaultValue} placeholder={placeholder} className={suffix ? `${fieldBase} pr-14 tabular-nums` : isNum ? `${inputClass} tabular-nums` : inputClass} />;
	return <label className={labelClass}>{label}{suffix ? <span className="relative mt-1.5 block">{input}<span className="pointer-events-none absolute inset-y-0 right-3.5 flex items-center text-sm text-bark/55">{suffix}</span></span> : input}</label>;
}

function Select({ name, label, values, defaultValue, labels = ENUM_LABELS }: { name: string; label: string; values: string[]; defaultValue?: string; labels?: Record<string, string> }) {
	return <label className={labelClass}>{label}<span className="relative mt-1.5 block"><select name={name} defaultValue={defaultValue} onChange={tick} className={`${fieldBase} cursor-pointer appearance-none pr-10`}>{values.map((item) => <option key={item} value={item}>{labels[item] ?? item}</option>)}</select><ChevronDown size={16} strokeWidth={2} className="pointer-events-none absolute top-1/2 right-3.5 -translate-y-1/2 text-bark/60" aria-hidden="true" /></span></label>;
}

function Section({ id, title, hint, children }: { id?: string; title: string; hint?: string; children: ReactNode }) {
	return <section id={id} className="grid scroll-mt-24 gap-5 border-t border-espresso/10 py-10 lg:grid-cols-[13rem_minmax(0,1fr)] lg:gap-12">
		<div><h2 className="text-lg font-semibold tracking-[-0.03em] text-espresso">{title}</h2>{hint && <p className="mt-1 text-sm leading-6 text-bark/85">{hint}</p>}</div>
		<div className="min-w-0">{children}</div>
	</section>;
}

function Check({ name, label, checked = false }: { name: string; label: string; checked?: boolean }) {
	return <label className="flex cursor-pointer items-center justify-between gap-4 self-end rounded-xl py-2.5 text-sm font-medium text-espresso select-none">
		<span>{label}</span>
		<input name={name} type="checkbox" defaultChecked={checked} onChange={tick} className="peer sr-only" />
		<span aria-hidden="true" className="relative h-6 w-10 shrink-0 rounded-full bg-espresso/15 transition-colors duration-200 peer-checked:bg-caramel peer-focus-visible:ring-4 peer-focus-visible:ring-caramel/20 after:absolute after:top-0.5 after:left-0.5 after:h-5 after:w-5 after:rounded-full after:bg-white after:shadow-sm after:transition-transform after:duration-200 after:ease-[cubic-bezier(0.22,1,0.36,1)] peer-checked:after:translate-x-4" />
	</label>;
}

function EditorSkeleton() {
	const bar = "rounded-full bg-espresso/[0.06] motion-safe:animate-shimmer";
	return <main className="flex-1 bg-linen pb-28" aria-busy="true" aria-label="Rezept wird geladen">
		<div className="mx-auto max-w-4xl animate-fade-in px-5 pt-8 [animation-delay:150ms] sm:px-8 sm:pt-11">
			<div className={`${bar} h-4 w-28`} />
			<div className={`${bar} mt-12 h-3 w-36`} />
			<div className={`${bar} mt-5 h-10 w-2/3`} />
			<div className="mt-14 space-y-4 border-t border-espresso/10 pt-10">{[0, 1, 2].map((item) => <div key={item} className="h-11 rounded-xl bg-espresso/[0.05] motion-safe:animate-shimmer" />)}</div>
		</div>
	</main>;
}

const isRecipeType = (candidate: unknown): candidate is RecipeType => typeof candidate === "string" && RECIPE_TYPES.some((item) => item.type === candidate);

export function RecipeEditor({ initialType, recipeId }: { initialType?: string; recipeId?: string }) {
	const [type, setType] = useState<RecipeType>(isRecipeType(initialType) ? initialType : "meal");
	const router = useRouter();
	const searchParams = useSearchParams();
	const editId = recipeId ?? searchParams.get("edit");
	const formRef = useRef<HTMLFormElement>(null);
	const { toast, show: showToast, hide: hideToast } = useToast();
	const [description, setDescription] = useState("");
	const [imageData, setImageData] = useState("");
	const [ingredients, setIngredients] = useState<Ingredient[]>(() => [blankIngredient()]);
	const [steps, setSteps] = useState<Step[]>(() => [blankStep()]);
	const [isWriting, setIsWriting] = useState(false);
	const [isImaging, setIsImaging] = useState(false);
	const [isSaving, setIsSaving] = useState(false);
	const [isLoadingRecipe, setIsLoadingRecipe] = useState(Boolean(editId));
	const [importText, setImportText] = useState("");
	const [importNotice, setImportNotice] = useState("");
	// Steht nur ein Link im Importfeld, wird die Seite ausgelesen statt Text übernommen.
	const importUrl = /^https?:\/\/\S+$/i.test(importText.trim()) ? importText.trim() : null;
	const [isImporting, setIsImporting] = useState(false);
	const [prefillValues, setPrefillValues] = useState<Record<string, unknown> | null>(null);
	// True when the user deliberately picked a category (via "+" in a category or the selector below).
	// The import then keeps this category instead of letting the AI guess.
	const [isTypeChosen, setIsTypeChosen] = useState(isRecipeType(initialType));
	const saveAsDuplicateRef = useRef(false);
	const pendingFocus = useRef<string | null>(null);
	const pendingScroll = useRef<string | null>(null);
	const lastInvalid = useRef(0);
	const [error, setError] = useState("");

	// Fokus (neue Zeile) und Scrollziel (nach dem Import) erst anwenden, wenn das Formular neu gerendert ist.
	useEffect(() => {
		if (pendingFocus.current) { focusById(pendingFocus.current); pendingFocus.current = null; }
		if (pendingScroll.current) {
			const target = pendingScroll.current;
			pendingScroll.current = null;
			// Erst nach dem Aufklappen der neuen Zeilen – laufende Höhenanimationen brechen sanftes Scrollen sonst ab.
			window.setTimeout(() => document.getElementById(target)?.scrollIntoView({ behavior: "smooth", block: "start" }), 300);
		}
	});

	function applyRecipe(recipe: Record<string, unknown>) {
		setType(isRecipeType(recipe.recipe_type) ? recipe.recipe_type : "meal");
		setDescription(String(recipe.description ?? "")); setImageData(String(recipe.image_data ?? ""));
		setIngredients(Array.isArray(recipe.ingredients) && recipe.ingredients.length ? recipe.ingredients.map((ingredient) => { const item = ingredient as { name?: string; amount?: number; unit?: string }; return { id: rowId(), name: item.name ?? "", amount: String(item.amount ?? ""), unit: item.unit ?? "g" }; }) : [blankIngredient()]);
		setSteps(Array.isArray(recipe.instructions) && recipe.instructions.length ? recipe.instructions.map((text) => blankStep(String(text))) : [blankStep()]);
		const details = (recipe.details as Record<string, unknown> | undefined) ?? {};
		setPrefillValues({
			...recipe, ...details, tags: Array.isArray(recipe.tags) ? recipe.tags.join(", ") : "",
			// Die Brühzeit steht im Formular lesbar („4 Min.“), gespeichert wird sie in Sekunden.
			...(details.brew_time_seconds !== undefined ? { brew_time: formatBrewTime(Number(details.brew_time_seconds) || 0) } : {}),
		});
	}

	useEffect(() => {
		if (!editId) return;
		const controller = new AbortController();
		const token = sessionStorage.getItem("crave_access_token");
		fetch(`${apiUrl}/recipes/${editId}`, { headers: { Authorization: `Bearer ${token}` }, signal: controller.signal })
			.then(async (response) => { if (!response.ok) throw new Error("Das Rezept konnte nicht geladen werden."); return response.json(); })
			.then((recipe) => applyRecipe(recipe))
			.catch((caught) => { if ((caught as Error).name !== "AbortError") setError(caught instanceof Error ? caught.message : "Das Rezept konnte nicht geladen werden."); })
			.finally(() => { if (!controller.signal.aborted) setIsLoadingRecipe(false); });
		return () => controller.abort();
	}, [editId]);

	useEffect(() => {
		if (!prefillValues || isLoadingRecipe) return;
		const applyPrefill = window.setTimeout(() => {
			Object.entries(prefillValues).forEach(([name, fieldValue]) => {
				const field = formRef.current?.elements.namedItem(name) as HTMLInputElement | HTMLSelectElement | RadioNodeList | null;
				if (!field) return;
				// Mehrfachauswahl (z. B. Geschmack beim Cocktail): mehrere Checkboxen mit demselben Namen.
				if (field instanceof RadioNodeList) {
					const selected = Array.isArray(fieldValue) ? fieldValue.map(String) : [];
					field.forEach((node) => { if (node instanceof HTMLInputElement) node.checked = selected.includes(node.value); });
					return;
				}
				if (field instanceof HTMLInputElement && field.type === "checkbox") {
					field.checked = Boolean(fieldValue);
				} else if (field instanceof HTMLSelectElement) {
					const val = String(fieldValue ?? "");
					field.value = val;
					if (!field.value && val) {
						const fallbackMap: Record<string, string> = {
							cold: "chilled",
							kalt: "chilled",
							gekuehlt: "chilled",
							gekühlt: "chilled",
							eiskalt: "iced",
							wuerfel: "cubes",
							würfel: "cubes",
							ohne: "none",
							kein: "none",
							viel: "high",
							hoch: "high",
							stark: "high",
							wenig: "low",
							gering: "low",
							heiss: "hot",
							heiß: "hot",
							zimmertemperatur: "room_temperature",
							ober_unterhitze: "conventional",
							umluft: "fan",
							heissluft: "hot_air",
							heißluft: "hot_air",
							mittel: "medium",
							kuehlschrank: "fridge",
							kühlschrank: "fridge",
							vorratsschrank: "pantry",
							tiefkuehler: "freezer",
							tiefkühler: "freezer",
						};
						const fallback = fallbackMap[val.toLowerCase()];
						if (fallback) field.value = fallback;
					}
				} else {
					field.value = Array.isArray(fieldValue) ? fieldValue.join(", ") : String(fieldValue ?? "");
				}
			});
		}, 0);
		return () => window.clearTimeout(applyPrefill);
	}, [isLoadingRecipe, prefillValues, type]);

	/** Meldung in der Aktionsleiste; optional das betroffene Feld anspringen. */
	function fail(message: string, focusId?: string) {
		warn();
		setError(message);
		const field = focusId ? document.getElementById(focusId) : null;
		if (field) { field.scrollIntoView({ behavior: "smooth", block: "center" }); field.focus({ preventScroll: true }); }
	}

	function recipeIngredients() { return ingredients.filter((item) => item.name.trim()).map((item) => ({ name: item.name.trim(), amount: parseAmount(item.amount), unit: item.unit.trim() })); }
	function recipeSteps() { return steps.map((step) => step.text.trim()).filter(Boolean); }

	async function importRecipe() {
		tick();
		if (!importUrl && importText.trim().length < 20) { fail("Füge bitte einen vollständigen Rezepttext oder einen Link ein.", "recipe-import"); return; }
		setError(""); setIsImporting(true);
		try {
			const token = sessionStorage.getItem("crave_access_token");
			// Nur ein Link im Feld → das Backend liest die Seite aus; sonst wird der Text übernommen.
			const source = importUrl ? { source_url: importUrl } : { source_text: importText };
			const response = await fetch(`${apiUrl}/ai/recipe-import`, { method: "POST", headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` }, body: JSON.stringify({ ...source, recipe_type: isTypeChosen ? type : null }) });
			const result: { recipe?: Record<string, unknown>; detail?: unknown; warnings?: string[] } = await response.json().catch(() => ({}));
			setImportNotice(Array.isArray(result.warnings) ? result.warnings.join(" ") : "");
			if (!response.ok || !result.recipe) {
				const detail = result.detail;
				const message = typeof detail === "string" ? detail : Array.isArray(detail) ? (detail as { msg?: string }[]).map((e) => e.msg?.replace(/^Value error, /, "") ?? "").join(" ").trim() || (importUrl ? "Das Rezept unter diesem Link konnte nicht übernommen werden." : "Der Rezepttext konnte nicht übernommen werden.") : importUrl ? "Das Rezept unter diesem Link konnte nicht übernommen werden." : "Der Rezepttext konnte nicht übernommen werden.";
				throw new Error(message);
			}
			applyRecipe(result.recipe); setImportText("");
			success();
			showToast("Rezept übernommen – prüf kurz die Felder");
			// Zu den ausgefüllten Feldern springen, sonst merkt man vom Import kaum etwas.
			pendingScroll.current = "basics";
		} catch (caught) { fail(caught instanceof Error ? caught.message : "Der Rezepttext konnte nicht übernommen werden."); }
		finally { setIsImporting(false); }
	}

	// ── Zutaten ──
	function updateIngredient(id: number, key: "name" | "amount" | "unit", itemValue: string) { setIngredients((items) => items.map((item) => item.id === id ? { ...item, [key]: itemValue } : item)); }
	function addIngredient() {
		tick();
		const item = blankIngredient();
		setIngredients((items) => [...items, item]);
		pendingFocus.current = `ingredient-name-${item.id}`;
	}
	function removeIngredient(id: number) {
		tick();
		const index = ingredients.findIndex((item) => item.id === id);
		const removed = ingredients[index];
		setIngredients((items) => items.length === 1 ? [blankIngredient()] : items.filter((item) => item.id !== id));
		if (!removed?.name.trim()) return;
		showToast(`„${removed.name.trim()}“ entfernt`, <button type="button" className={toastActionClass} onClick={() => {
			tick();
			// War es die letzte Zeile, steht dort jetzt eine leere – die wird ersetzt.
			setIngredients((items) => { const list = items.length === 1 && !items[0].name.trim() && !items[0].amount.trim() ? [] : items; return [...list.slice(0, index), removed, ...list.slice(index)]; });
			hideToast();
		}}>Rückgängig</button>);
	}
	/** Enter springt Zutat → Menge → Einheit → nächste Zeile (und legt am Ende eine neue an). */
	function onIngredientKey(event: KeyboardEvent<HTMLElement>, item: Ingredient, field: "name" | "amount" | "unit") {
		if (!isEnter(event)) return;
		event.preventDefault();
		if (field === "name") { focusById(`ingredient-amount-${item.id}`); return; }
		if (field === "amount") { focusById(`ingredient-unit-${item.id}`); return; }
		const next = ingredients[ingredients.findIndex((entry) => entry.id === item.id) + 1];
		if (next) focusById(`ingredient-name-${next.id}`);
		else if (item.name.trim()) addIngredient();
	}

	// ── Schritte ──
	function updateStep(id: number, text: string) { setSteps((items) => items.map((item) => item.id === id ? { ...item, text } : item)); }
	function addStep(afterIndex?: number) {
		tick();
		const item = blankStep();
		setSteps((items) => { const at = afterIndex === undefined ? items.length : afterIndex + 1; return [...items.slice(0, at), item, ...items.slice(at)]; });
		pendingFocus.current = `step-${item.id}`;
	}
	function removeStep(id: number) {
		tick();
		const index = steps.findIndex((item) => item.id === id);
		const removed = steps[index];
		setSteps((items) => items.length === 1 ? [blankStep()] : items.filter((item) => item.id !== id));
		if (!removed?.text.trim()) return;
		showToast(`Schritt ${index + 1} entfernt`, <button type="button" className={toastActionClass} onClick={() => {
			tick();
			setSteps((items) => { const list = items.length === 1 && !items[0].text.trim() ? [] : items; return [...list.slice(0, index), removed, ...list.slice(index)]; });
			hideToast();
		}}>Rückgängig</button>);
	}
	function moveStep(id: number, delta: -1 | 1) {
		const index = steps.findIndex((item) => item.id === id);
		const target = index + delta;
		if (target < 0 || target >= steps.length) return;
		tick();
		setSteps((items) => { const next = [...items]; [next[index], next[target]] = [next[target], next[index]]; return next; });
		pendingFocus.current = `step-handle-${id}`;
	}
	/** Enter legt direkt darunter einen neuen Schritt an, Shift+Enter macht einen Zeilenumbruch. */
	function onStepKey(event: KeyboardEvent<HTMLTextAreaElement>, item: Step) {
		if (!isEnter(event)) return;
		event.preventDefault();
		if (item.text.trim()) addStep(steps.findIndex((entry) => entry.id === item.id));
	}

	function details(form: FormData) {
		const check = (name: string) => form.get(name) === "on";
		if (type === "meal") return { cooking_method: value(form, "cooking_method"), required_equipment: split(form.get("required_equipment")), prep_time_minutes: number(form, "prep_time_minutes"), cook_time_minutes: number(form, "cook_time_minutes"), meal_prep_friendly: check("meal_prep_friendly"), fridge_life_days: number(form, "fridge_life_days"), freezable: check("freezable"), spiciness_level: number(form, "spiciness_level"), volume_index: value(form, "volume_index"), served_temperature: value(form, "served_temperature") };
		if (type === "baking") return { oven_temperature_c: number(form, "oven_temperature_c"), oven_mode: value(form, "oven_mode"), preheat_required: check("preheat_required"), pan_type: value(form, "pan_type"), pan_size_cm: number(form, "pan_size_cm"), resting_time_minutes: number(form, "resting_time_minutes"), cooling_time_minutes: number(form, "cooling_time_minutes"), dough_type: value(form, "dough_type"), special_techniques: split(form.get("special_techniques")) };
		if (type === "cafe") return { brew_method: value(form, "brew_method"), coffee_g: number(form, "coffee_g"), grind_size: value(form, "grind_size"), water_temperature_c: number(form, "water_temperature_c"), brew_time_seconds: parseBrewTime(value(form, "brew_time")), shots: number(form, "shots"), milk_style: value(form, "milk_style"), served_temperature: value(form, "served_temperature"), ice_type: value(form, "ice_type"), glass_type: value(form, "glass_type"), volume_ml: number(form, "volume_ml"), required_equipment: split(form.get("required_equipment")) };
		if (type === "bowl") return { prep_style: value(form, "prep_style"), base: value(form, "base"), liquid: value(form, "liquid"), soak_time_minutes: number(form, "soak_time_minutes"), cook_time_minutes: number(form, "cook_time_minutes"), oven_temperature_c: number(form, "oven_temperature_c"), sweetness_level: number(form, "sweetness_level"), served_temperature: value(form, "served_temperature"), toppings: split(form.get("toppings")), container: value(form, "container"), meal_prep_friendly: check("meal_prep_friendly"), fridge_life_days: number(form, "fridge_life_days") };
		if (type === "cocktail") return { technique: value(form, "technique"), base_spirit: value(form, "base_spirit"), abv_percent: number(form, "abv_percent"), glass_type: value(form, "glass_type"), volume_ml: number(form, "volume_ml"), ice_type: value(form, "ice_type"), chill_glass: check("chill_glass"), garnish: split(form.get("garnish")), flavor_notes: form.getAll("flavor_notes").map(String), required_equipment: split(form.get("required_equipment")) };
		if (type === "drink") return { prep_method: value(form, "prep_method"), required_equipment: split(form.get("required_equipment")), served_temperature: value(form, "served_temperature"), ice_type: value(form, "ice_type"), abv_percent: number(form, "abv_percent"), caffeine_level: value(form, "caffeine_level"), glass_type: value(form, "glass_type"), volume_ml: number(form, "volume_ml") };
		return { yield_amount: number(form, "yield_amount"), yield_unit: value(form, "yield_unit"), serving_size_amount: number(form, "serving_size_amount"), serving_size_unit: value(form, "serving_size_unit"), storage_method: value(form, "storage_method"), shelf_life_days: number(form, "shelf_life_days"), storage_tips: split(form.get("storage_tips")), component_type: value(form, "component_type"), pairs_well_with: split(form.get("pairs_well_with")), resting_time_minutes: number(form, "resting_time_minutes") };
	}

	function buildContext() {
		const form = new FormData(formRef.current!);
		return { title: value(form, "title"), recipe_type: type, ingredients: recipeIngredients(), instructions: recipeSteps(), total_time_minutes: number(form, "total_time_minutes"), calories: number(form, "calories"), protein_g: number(form, "protein_g"), carbs_g: number(form, "carbs_g"), fat_g: number(form, "fat_g"), details: details(form), tags: split(form.get("tags")) };
	}

	// Full snapshot of the live editor state for the AI edit chat (context + fields read from the form).
	function currentRecipe(): RecipeDraft {
		const form = new FormData(formRef.current!);
		return { ...buildContext(), description, image_data: imageData || null, servings: number(form, "servings"), difficulty: value(form, "difficulty"), is_ai_generated: Boolean(prefillValues?.is_ai_generated), appliance: value(form, "appliance") || "none", nutrition: (prefillValues?.nutrition ?? null) as RecipeNutrition | null };
	}

	async function generate(kind: "description" | "image") {
		tick();
		const context = buildContext();
		if (!context.title) { fail("Bitte gib zuerst einen Rezeptnamen ein.", "recipe-title"); return; }
		setError("");
		if (kind === "description") setIsWriting(true); else setIsImaging(true);
		try {
			const token = sessionStorage.getItem("crave_access_token");
			const response = await fetch(`${apiUrl}/ai/recipe-${kind}`, { method: "POST", headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` }, body: JSON.stringify(context) });
			const result: { detail?: string; description?: string; image_data?: string } = await response.json().catch(() => ({}));
			if (!response.ok) throw new Error(result.detail ?? "Die KI ist gerade nicht verfügbar.");
			if (kind === "description" && result.description) setDescription(result.description);
			if (kind === "image" && result.image_data) setImageData(result.image_data);
			success();
		} catch (caught) { fail(caught instanceof Error ? caught.message : "Die KI ist gerade nicht verfügbar."); }
		finally { if (kind === "description") setIsWriting(false); else setIsImaging(false); }
	}

	async function submit(event: FormEvent<HTMLFormElement>) {
		event.preventDefault();
		tick();
		if (!description.trim()) { fail("Bitte erstelle oder schreibe eine Beschreibung.", "recipe-description"); return; }
		if (!recipeIngredients().length) { fail("Bitte füge mindestens eine Zutat hinzu.", `ingredient-name-${ingredients[0]?.id}`); return; }
		if (!recipeSteps().length) { fail("Bitte füge mindestens einen Zubereitungsschritt hinzu.", `step-${steps[0]?.id}`); return; }
		setError(""); setIsSaving(true);
		const form = new FormData(event.currentTarget);
		const payload = { ...buildContext(), description, image_data: imageData || null, servings: number(form, "servings"), difficulty: value(form, "difficulty"), is_ai_generated: Boolean(prefillValues?.is_ai_generated), appliance: value(form, "appliance") || "none", nutrition: (prefillValues?.nutrition ?? null) as RecipeNutrition | null };
		try {
			const token = sessionStorage.getItem("crave_access_token");
			const shouldOverwrite = Boolean(editId) && !saveAsDuplicateRef.current;
			const response = await fetch(shouldOverwrite ? `${apiUrl}/recipes/${editId}` : `${apiUrl}/recipes`, { method: shouldOverwrite ? "PUT" : "POST", headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` }, body: JSON.stringify(payload) });
			const result: { id?: string; detail?: string } = await response.json().catch(() => ({}));
			if (!response.ok) throw new Error(result.detail ?? "Das Rezept konnte nicht gespeichert werden.");
			success();
			router.push(result.id ? `/recipes/${result.id}` : recipeListHref());
		} catch (caught) { fail(caught instanceof Error ? caught.message : "Das Rezept konnte nicht gespeichert werden."); }
		finally { saveAsDuplicateRef.current = false; setIsSaving(false); }
	}

	if (isLoadingRecipe) return <EditorSkeleton />;
	const title = editId ? "Rezept bearbeiten" : "Rezept hinzufügen";
	return <MotionConfig reducedMotion="user"><main className="flex-1 bg-linen pb-[calc(7rem+env(safe-area-inset-bottom))]">
		<form ref={formRef} onSubmit={submit}
			// Enter in einem einzeiligen Feld soll nicht das ganze Formular abschicken.
			onKeyDown={(event) => { if (event.key === "Enter" && event.target instanceof HTMLInputElement) event.preventDefault(); }}
			// Browser-Pflichtfeldprüfung: einmal kurz vibrieren, nicht für jedes leere Feld.
			onInvalidCapture={() => { const now = performance.now(); if (now - lastInvalid.current > 600) warn(); lastInvalid.current = now; }}
			className="mx-auto max-w-4xl px-5 pt-3 sm:px-8 sm:pt-8">
			<Link href={editId ? `/recipes/${editId}` : recipeListHref()} onClick={tick} className="-ml-2 flex h-10 w-fit items-center gap-0.5 rounded-full pr-3 pl-1 text-sm font-semibold text-caramel transition active:scale-95 active:bg-caramel/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-caramel/40">
				<ChevronLeft size={20} strokeWidth={2.25} aria-hidden="true" />{editId ? "Zum Rezept" : "Rezepte"}
			</Link>

			<header className="mt-6 pb-10 sm:mt-10">
				<motion.p {...rise(0)} className="text-[11px] font-semibold tracking-[0.2em] text-caramel">{editId ? "BEARBEITEN" : "NEUES REZEPT"}</motion.p>
				<motion.h1 {...rise(1)} className="mt-2 text-[2.5rem] leading-[1.05] font-semibold tracking-[-0.05em] text-espresso sm:text-5xl">{title}</motion.h1>
				<motion.p {...rise(2)} className="mt-3 max-w-xl text-sm leading-6 text-bark">{editId ? "Passe Angaben an und speichere sie, oder lege eine Kopie als neue Variante an." : "Fülle die Felder aus oder lass Crave einen Rezepttext oder Link übernehmen."}</motion.p>
			</header>

			<Section title="Kategorie" hint="Bestimmt, wo das Rezept in deinem Kochbuch landet.">
				<fieldset>
					<legend className="sr-only">Kategorie wählen</legend>
					<div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
						{RECIPE_TYPES.map(({ type: item, label, icon: Icon }) => {
							const active = type === item;
							return <label key={item} className="relative cursor-pointer select-none">
								<input type="radio" name="category_choice" value={item} checked={active} onChange={() => { tick(); setType(item); setIsTypeChosen(true); }} className="peer sr-only" />
								{active && <motion.span layoutId="editor-category" className="absolute inset-0 rounded-2xl bg-white shadow-[0_10px_24px_-16px_rgba(153,97,48,0.7)] ring-2 ring-caramel" transition={{ type: "spring", stiffness: 500, damping: 38 }} aria-hidden="true" />}
								<span className={`relative flex h-full items-center gap-2.5 rounded-2xl px-3 py-2.5 text-sm font-medium transition peer-focus-visible:ring-4 peer-focus-visible:ring-caramel/20 active:scale-[0.97] ${active ? "text-espresso" : "bg-white/60 text-bark ring-1 ring-espresso/[0.08] hover:bg-white hover:text-espresso"}`}>
									<span className={`grid h-9 w-9 shrink-0 place-items-center rounded-xl transition-colors duration-200 ${active ? "bg-caramel text-white" : "bg-cream/80 text-caramel"}`}><Icon size={17} strokeWidth={2} aria-hidden="true" /></span>
									<span className="leading-snug">{label}</span>
								</span>
							</label>;
						})}
					</div>
				</fieldset>
			</Section>

			{!editId && <Section title="Text oder Link übernehmen" hint="Rezepttext einfügen oder einen geteilten Link, z. B. aus Cookidoo, Monsieur Cuisine oder von einer Rezeptseite. Crave füllt das Formular aus.">
				<textarea id="recipe-import" value={importText} onChange={(event) => setImportText(event.target.value)} placeholder="https://… oder Titel, Zutaten, Mengen, Zubereitung…" className={`${fieldBase} min-h-36 resize-none leading-6`} aria-label="Rezepttext oder Link einfügen" />
				<AnimatePresence initial={false}>
					{importUrl && <motion.p key="link" initial={{ opacity: 0, y: -4 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -4 }} transition={{ duration: 0.18 }} className="mt-2 inline-flex max-w-full items-center gap-1.5 rounded-full bg-cream/80 px-3 py-1 text-xs font-medium text-espresso">
						<Link2 size={13} strokeWidth={2.25} className="shrink-0 text-caramel" aria-hidden="true" /><span className="truncate">Link erkannt – Crave liest die Seite aus</span>
					</motion.p>}
				</AnimatePresence>
				<div><button type="button" onClick={importRecipe} disabled={isImporting} className={`${darkButton} mt-3 min-w-52`}>{isImporting ? <LoadingIndicator label={importUrl ? "Seite wird gelesen…" : "Wird übernommen…"} light /> : <><Sparkles size={15} strokeWidth={2.25} aria-hidden="true" />{importUrl ? "Link übernehmen" : "Mit KI übernehmen"}</>}</button></div>
				<AnimatePresence initial={false}>
					{importNotice && <motion.p key="notice" role="status" initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={{ duration: 0.25, ease }} className="mt-3 flex gap-2 rounded-2xl bg-saffron/20 px-4 py-3 text-sm leading-6 text-espresso">
						<Info size={16} strokeWidth={2.25} className="mt-1 shrink-0 text-caramel" aria-hidden="true" />{importNotice}
					</motion.p>}
				</AnimatePresence>
			</Section>}

			<Section id="basics" title="Grundlagen">
				<div className="grid gap-5 sm:grid-cols-2">
					<div className="sm:col-span-2">
						<label className={labelClass}>Rezeptname<input id="recipe-title" name="title" required placeholder="z. B. Cremige Zitronenpasta" className={inputClass} /></label>
					</div>
					<div className="sm:col-span-2">
						<label htmlFor="recipe-description" className={labelClass}>Beschreibung</label>
						<div className="relative mt-1.5">
							<textarea id="recipe-description" value={description} onChange={(event) => setDescription(event.target.value)} required placeholder="Was macht dieses Rezept besonders?" className={`${fieldBase} min-h-32 resize-none pb-12 leading-6`} />
							<motion.button type="button" onClick={() => generate("description")} disabled={isWriting} whileTap={isWriting ? undefined : { scale: 0.94 }} className="absolute right-2 bottom-2 inline-flex items-center gap-1.5 rounded-full bg-saffron/35 px-3 py-1.5 text-xs font-semibold text-espresso transition-colors hover:bg-saffron/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-caramel/40 disabled:opacity-60">
								{isWriting ? <LoadingIndicator label="Schreibt…" /> : <><Sparkles size={13} strokeWidth={2.25} aria-hidden="true" />Mit KI schreiben</>}
							</motion.button>
						</div>
					</div>
					<Field name="tags" label="Tags" placeholder="z. B. schnell, vegetarisch" />
					<Select name="difficulty" label="Schwierigkeit" defaultValue="easy" values={["easy", "medium", "hard"]} />
					<Field name="servings" label="Portionen" type="number" required defaultValue={2} />
					<Field name="total_time_minutes" label="Gesamtzeit" type="number" required defaultValue={20} suffix="Min" />
					<Select name="appliance" label="Küchenmaschine" defaultValue="none" values={["none", "thermomix", "monsieur_cuisine"]} labels={{ none: "Keine – klassisch gekocht", thermomix: "Thermomix", monsieur_cuisine: "Monsieur Cuisine" }} />
				</div>
			</Section>

			<Section title="Zutaten" hint="Eine Zutat pro Zeile. Enter springt zum nächsten Feld.">
				<div className="mb-1.5 grid grid-cols-[minmax(0,1fr)_4.75rem_4.75rem_2.25rem] gap-2 px-1 text-xs font-medium text-bark/70 sm:grid-cols-[minmax(0,1fr)_6rem_6rem_2.25rem]" aria-hidden="true"><span>Zutat</span><span>Menge</span><span>Einheit</span></div>
				<ul>
					<AnimatePresence initial={false}>
						{ingredients.map((ingredient, index) => <motion.li key={ingredient.id} {...rowMotion}>
							<div className="grid grid-cols-[minmax(0,1fr)_4.75rem_4.75rem_2.25rem] items-start gap-2 pb-2 sm:grid-cols-[minmax(0,1fr)_6rem_6rem_2.25rem]">
								<textarea id={`ingredient-name-${ingredient.id}`} value={ingredient.name} onChange={(event) => updateIngredient(ingredient.id, "name", event.target.value)} onKeyDown={(event) => onIngredientKey(event, ingredient, "name")}
									required placeholder="Zutat" rows={1} enterKeyHint="next" aria-label={`Zutat ${index + 1}`} className={`${fieldBase} min-h-[2.625rem] resize-none`} />
								<input id={`ingredient-amount-${ingredient.id}`} value={ingredient.amount} onChange={(event) => updateIngredient(ingredient.id, "amount", event.target.value)} onKeyDown={(event) => onIngredientKey(event, ingredient, "amount")}
									required type="text" inputMode="decimal" enterKeyHint="next" placeholder="0" aria-label={`Menge für Zutat ${index + 1}`} className={`${fieldBase} px-2.5 tabular-nums sm:px-3`} />
								<input id={`ingredient-unit-${ingredient.id}`} value={ingredient.unit} onChange={(event) => updateIngredient(ingredient.id, "unit", event.target.value)} onKeyDown={(event) => onIngredientKey(event, ingredient, "unit")}
									required enterKeyHint="next" placeholder="Einheit" aria-label={`Einheit für Zutat ${index + 1}`} className={`${fieldBase} px-2.5 sm:px-3`} />
								<button type="button" onClick={() => removeIngredient(ingredient.id)} className={removeButton} aria-label={`Zutat ${index + 1} entfernen`}><X size={16} strokeWidth={2.25} aria-hidden="true" /></button>
							</div>
						</motion.li>)}
					</AnimatePresence>
				</ul>
				<button type="button" onClick={addIngredient} className={`${ghostAdd} -ml-3`}><Plus size={16} strokeWidth={2.5} aria-hidden="true" />Zutat hinzufügen</button>
			</Section>

			<Section title="Zubereitung" hint="Ein Schritt pro Eintrag. Am Griff ziehen, um die Reihenfolge zu ändern.">
				<Reorder.Group as="ol" axis="y" values={steps} onReorder={(next) => { tick(); setSteps(next); }}>
					<AnimatePresence initial={false}>
						{steps.map((step, index) => <StepRow key={step.id} step={step} index={index} count={steps.length}
							onChange={(text) => updateStep(step.id, text)} onKeyDown={(event) => onStepKey(event, step)} onRemove={() => removeStep(step.id)} onMove={(delta) => moveStep(step.id, delta)} />)}
					</AnimatePresence>
				</Reorder.Group>
				<button type="button" onClick={() => addStep()} className={`${ghostAdd} ml-7`}><Plus size={16} strokeWidth={2.5} aria-hidden="true" />Schritt hinzufügen</button>
			</Section>

			<Section title="Nährwerte" hint="Angaben pro Portion.">
				<div className="grid grid-cols-2 gap-5 sm:grid-cols-4">
					<Field name="calories" label="Kalorien" type="number" required defaultValue={0} suffix="kcal" />
					<Field name="protein_g" label="Protein" type="number" step="0.1" required defaultValue={0} suffix="g" />
					<Field name="carbs_g" label="Kohlenhydrate" type="number" step="0.1" required defaultValue={0} suffix="g" />
					<Field name="fat_g" label="Fett" type="number" step="0.1" required defaultValue={0} suffix="g" />
				</div>
			</Section>

			<DetailFields type={type} />

			<Section title="Bild" hint="Crave erstellt ein passendes Foto aus deinen Angaben.">
				<div className="relative aspect-[16/9] overflow-hidden rounded-2xl bg-cream/70">
					<AnimatePresence initial={false}>
						{imageData
							? <motion.div key={`${imageData.length}:${imageData.slice(-24)}`} initial={{ opacity: 0, scale: 1.03 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.5, ease }} className="absolute inset-0">
								<Image src={imageData} alt="KI-Vorschau des Rezepts" fill unoptimized className="object-cover" />
							</motion.div>
							: <motion.div key="empty" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="absolute inset-0 grid place-items-center text-bark/50"><ImagePlus size={28} strokeWidth={1.75} aria-hidden="true" /></motion.div>}
					</AnimatePresence>
					{isImaging && <div className="absolute inset-0 bg-cream/40 motion-safe:animate-shimmer" aria-hidden="true" />}
					<button type="button" onClick={() => generate("image")} disabled={isImaging} className={`${darkButton} absolute right-3 bottom-3 min-w-44 shadow-lg`}>{isImaging ? <LoadingIndicator label="Bild entsteht…" light /> : <><Sparkles size={15} strokeWidth={2.25} aria-hidden="true" />{imageData ? "Neu erstellen" : "Bild erstellen"}</>}</button>
				</div>
			</Section>

			{/* Schwebende Aktionsleiste – bleibt beim Scrollen erreichbar, Meldungen erscheinen direkt darüber. */}
			<div className="sticky bottom-[calc(4.5rem+env(safe-area-inset-bottom))] z-30 mt-2 md:bottom-6">
				<AnimatePresence initial={false}>
					{error && <motion.div key="error" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: 8, transition: { duration: 0.15 } }} transition={{ duration: 0.25, ease }}
						role="alert" className="mb-2 flex items-start gap-3 rounded-2xl bg-red-50 py-3 pr-2 pl-4 text-sm font-medium text-red-800 shadow-[0_12px_30px_-16px_rgba(153,27,27,0.45)] ring-1 ring-red-100">
						<p className="flex-1 py-0.5">{error}</p>
						<button type="button" onClick={() => setError("")} className="grid h-7 w-7 shrink-0 place-items-center rounded-full text-red-800/70 transition hover:bg-red-100 active:scale-90" aria-label="Meldung schließen"><X size={15} strokeWidth={2.25} aria-hidden="true" /></button>
					</motion.div>}
				</AnimatePresence>
				<div className="flex items-center justify-end gap-2 rounded-full border border-espresso/10 bg-white/85 p-1.5 shadow-[0_16px_40px_-16px_rgba(66,52,33,0.4)] backdrop-blur-md">
					<p className="mr-auto hidden pl-4 text-xs text-bark sm:block">{editId ? "Änderungen werden erst beim Speichern übernommen." : "Alles bereit? Dann speichern."}</p>
					{editId && <button type="submit" onClick={() => { saveAsDuplicateRef.current = true; }} disabled={isSaving} className="inline-flex items-center gap-1.5 rounded-full px-4 py-2.5 text-sm font-semibold text-bark transition hover:bg-espresso/[0.05] hover:text-espresso active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-caramel/40 disabled:opacity-60"><Copy size={15} strokeWidth={2.25} aria-hidden="true" />Als Kopie</button>}
					<button type="submit" onClick={() => { saveAsDuplicateRef.current = false; }} disabled={isSaving} className="inline-flex flex-1 items-center justify-center rounded-full bg-caramel px-6 py-2.5 text-sm font-semibold text-white shadow-[0_8px_20px_-8px_rgba(153,97,48,0.6)] transition hover:bg-espresso active:scale-[0.97] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-caramel/40 disabled:opacity-60 sm:flex-none">{isSaving ? <LoadingIndicator label="Wird gespeichert…" light /> : editId ? "Änderungen speichern" : "Rezept speichern"}</button>
				</div>
			</div>
		</form>
		{editId && <div className="mx-auto max-w-4xl px-5 sm:px-8"><RecipeEditChat buildRecipe={currentRecipe} onApply={applyRecipe} /></div>}
		<Toast toast={toast} onDismiss={hideToast} lifted />
	</main></MotionConfig>;
}

/** Ein Zubereitungsschritt. Die Nummer ist zugleich der Griff zum Verschieben (Ziehen oder Pfeiltasten). */
function StepRow({ step, index, count, onChange, onKeyDown, onRemove, onMove }: {
	step: Step; index: number; count: number; onChange: (text: string) => void; onKeyDown: (event: KeyboardEvent<HTMLTextAreaElement>) => void; onRemove: () => void; onMove: (delta: -1 | 1) => void;
}) {
	const controls = useDragControls();
	return <Reorder.Item value={step} as="li" dragListener={false} dragControls={controls} {...rowMotion}
		whileDrag={{ scale: 1.02, zIndex: 10 }} className="relative">
		<div className="grid grid-cols-[2rem_minmax(0,1fr)_2.25rem] items-start gap-2 pb-2">
			<button type="button" id={`step-handle-${step.id}`} aria-label={`Schritt ${index + 1} verschieben – Pfeiltasten hoch und runter`} title="Ziehen zum Verschieben"
				onPointerDown={(event) => { if (count < 2) return; tick(); controls.start(event); }}
				onKeyDown={(event) => { if (event.key === "ArrowUp") { event.preventDefault(); onMove(-1); } if (event.key === "ArrowDown") { event.preventDefault(); onMove(1); } }}
				className={`flex h-[2.625rem] flex-col items-center justify-center rounded-lg text-caramel focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-caramel/40 ${count > 1 ? "cursor-grab touch-none active:cursor-grabbing active:bg-caramel/10" : "cursor-default"}`}>
				<span className="text-sm leading-none font-semibold tabular-nums">{String(index + 1).padStart(2, "0")}</span>
				{count > 1 && <GripVertical size={13} strokeWidth={2.25} className="mt-0.5 text-bark/35" aria-hidden="true" />}
			</button>
			<textarea id={`step-${step.id}`} value={step.text} onChange={(event) => onChange(event.target.value)} onKeyDown={onKeyDown} required placeholder={`Schritt ${index + 1} beschreiben`} rows={1} aria-label={`Schritt ${index + 1}`}
				className={`${fieldBase} min-h-[2.625rem] resize-none leading-6`} />
			<button type="button" onClick={onRemove} className={removeButton} aria-label={`Schritt ${index + 1} entfernen`}><X size={16} strokeWidth={2.25} aria-hidden="true" /></button>
		</div>
	</Reorder.Item>;
}

function DetailFields({ type }: { type: RecipeType }) {
	let fields: ReactNode;
	if (type === "meal") fields = <><Field name="cooking_method" label="Kochmethode" required /><Field name="required_equipment" label="Benötigte Geräte" placeholder="z. B. Pfanne, Topf" /><Field name="prep_time_minutes" label="Vorbereitung" type="number" required defaultValue={0} suffix="Min" /><Field name="cook_time_minutes" label="Kochzeit" type="number" required defaultValue={0} suffix="Min" /><Field name="fridge_life_days" label="Haltbarkeit im Kühlschrank" type="number" required defaultValue={0} suffix="Tage" /><Select name="spiciness_level" label="Schärfe" defaultValue="1" values={["1", "2", "3", "4", "5"]} labels={spicinessLabels} /><Select name="volume_index" label="Sättigung" defaultValue="medium" values={["low", "medium", "high"]} /><Select name="served_temperature" label="Serviertemperatur" defaultValue="hot" values={["hot", "warm", "cold"]} /><Check name="meal_prep_friendly" label="Für Meal Prep geeignet" /><Check name="freezable" label="Einfrierbar" /></>;
	else if (type === "baking") fields = <><Field name="oven_temperature_c" label="Ofentemperatur (0 = ohne Ofen)" type="number" required defaultValue={180} suffix="°C" /><Select name="oven_mode" label="Ofenmodus" defaultValue="conventional" values={["conventional", "fan", "hot_air"]} /><Field name="pan_type" label="Form" required placeholder="z. B. Springform, Auflaufform" /><Field name="pan_size_cm" label="Formgröße" type="number" step="0.1" required suffix="cm" /><Field name="resting_time_minutes" label="Ruhezeit" type="number" required defaultValue={0} suffix="Min" /><Field name="cooling_time_minutes" label="Abkühlzeit" type="number" required defaultValue={0} suffix="Min" /><Field name="dough_type" label="Teig / Basis" required placeholder="z. B. Rührteig, Löffelbiskuit" /><Field name="special_techniques" label="Besondere Techniken" placeholder="z. B. Unterheben, Blindbacken" /><Check name="preheat_required" label="Vorheizen erforderlich" checked /></>;
	else if (type === "drink") fields = <><Select name="prep_method" label="Zubereitungsart" defaultValue="blended" values={["blended", "shaken", "stirred", "brewed", "steeped", "built_in_glass"]} /><Field name="required_equipment" label="Benötigte Geräte" placeholder="z. B. Shaker, Mixer" /><Select name="served_temperature" label="Serviertemperatur" defaultValue="iced" values={["hot", "iced", "chilled", "room_temperature"]} /><Select name="ice_type" label="Eis" defaultValue="none" values={["none", "cubes", "crushed"]} /><Field name="abv_percent" label="Alkoholgehalt" type="number" step="0.1" required defaultValue={0} suffix="%" /><Select name="caffeine_level" label="Koffein" defaultValue="none" values={["none", "low", "high"]} /><Field name="glass_type" label="Glasart" required placeholder="z. B. Highball" /><Field name="volume_ml" label="Menge pro Glas" type="number" required suffix="ml" /></>;
	else if (type === "cafe") fields = <><Select name="brew_method" label="Zubereitung" defaultValue="espresso" values={["espresso", "fully_automatic", "filter", "french_press", "aeropress", "moka", "cold_brew", "instant"]} /><Field name="coffee_g" label="Kaffeemenge" type="number" required defaultValue={18} suffix="g" /><Select name="grind_size" label="Mahlgrad" defaultValue="fine" values={["none", "extra_fine", "fine", "medium", "coarse"]} labels={{ ...ENUM_LABELS, none: "Egal (Vollautomat, Kapsel, Instant)" }} /><Field name="water_temperature_c" label="Wassertemperatur (0 = egal)" type="number" required defaultValue={93} suffix="°C" /><Field name="brew_time" label="Brühzeit" defaultValue="28 Sek." placeholder="z. B. 28 s, 4 min, 14 h" /><Field name="shots" label="Espresso-Shots" type="number" required defaultValue={1} /><Select name="milk_style" label="Milch" defaultValue="none" values={["none", "warm", "foamed", "cold_foam", "cold"]} labels={{ ...ENUM_LABELS, none: "Ohne Milch", warm: "Warme Milch", cold: "Kalte Milch" }} /><Select name="served_temperature" label="Serviert" defaultValue="hot" values={["hot", "iced", "chilled"]} /><Select name="ice_type" label="Eis" defaultValue="none" values={["none", "cubes", "crushed"]} /><Field name="glass_type" label="Tasse / Glas" required defaultValue="Tasse" placeholder="z. B. Cappuccinotasse" /><Field name="volume_ml" label="Menge pro Getränk" type="number" required defaultValue={200} suffix="ml" /><Field name="required_equipment" label="Benötigte Geräte" placeholder="z. B. Siebträger, Milchaufschäumer" /></>;
	else if (type === "bowl") fields = <><Select name="prep_style" label="Zubereitung" defaultValue="cooked" values={["cooked", "overnight", "baked", "blended", "raw"]} labels={{ cooked: "Gekocht (Porridge)", overnight: "Über Nacht (Overnight Oats)", baked: "Gebacken (Baked Oats)", blended: "Gemixt (Smoothie-Bowl)", raw: "Ohne Kochen (Bircher, Joghurt-Bowl)" }} /><Field name="base" label="Basis" required placeholder="z. B. Haferflocken, Chiasamen, Skyr" /><Field name="liquid" label="Flüssigkeit" placeholder="z. B. Hafermilch" /><Field name="soak_time_minutes" label="Einweichzeit (über Nacht = 480)" type="number" required defaultValue={0} suffix="Min" /><Field name="cook_time_minutes" label="Koch- / Backzeit" type="number" required defaultValue={0} suffix="Min" /><Field name="oven_temperature_c" label="Ofentemperatur (0 = ohne Ofen)" type="number" required defaultValue={0} suffix="°C" /><Select name="sweetness_level" label="Süße" defaultValue="2" values={["1", "2", "3"]} labels={sweetnessLabels} /><Select name="served_temperature" label="Serviert" defaultValue="cold" values={["warm", "cold"]} /><Field name="toppings" label="Toppings" placeholder="z. B. Beeren, Nüsse, Honig" /><Field name="container" label="Behälter" placeholder="z. B. Schraubglas (400 ml)" /><Field name="fridge_life_days" label="Haltbarkeit im Kühlschrank" type="number" required defaultValue={0} suffix="Tage" /><Check name="meal_prep_friendly" label="Für Meal Prep geeignet" /></>;
	else if (type === "cocktail") fields = <><Select name="technique" label="Technik" defaultValue="shaken" values={["shaken", "stirred", "built", "blended", "layered"]} /><Field name="base_spirit" label="Basis-Spirituose" placeholder="z. B. Gin – leer bei Mocktails" /><Field name="abv_percent" label="Alkoholgehalt (0 = alkoholfrei)" type="number" required defaultValue={0} suffix="%" /><Field name="glass_type" label="Glas" required placeholder="z. B. Coupette, Highball" /><Field name="volume_ml" label="Menge pro Drink" type="number" required defaultValue={200} suffix="ml" /><Select name="ice_type" label="Eis" defaultValue="cubes" values={["none", "cubes", "crushed", "large_cube"]} /><Field name="garnish" label="Garnitur" placeholder="z. B. Limettenzeste, Minze" /><Field name="required_equipment" label="Benötigte Geräte" placeholder="z. B. Shaker, Barsieb, Jigger" /><FlavorPicker /><Check name="chill_glass" label="Glas vorkühlen" /></>;
	else fields = <><Field name="yield_amount" label="Ergibt (Menge)" type="number" step="0.1" required /><Field name="yield_unit" label="Ergibt (Einheit)" required placeholder="z. B. g, ml, Stück" /><Field name="serving_size_amount" label="Portionsgröße" type="number" step="0.1" required /><Field name="serving_size_unit" label="Portionseinheit" required placeholder="z. B. g, EL" /><Select name="storage_method" label="Aufbewahrung" defaultValue="fridge" values={["fridge", "pantry", "freezer"]} /><Field name="shelf_life_days" label="Haltbarkeit" type="number" required suffix="Tage" /><Field name="component_type" label="Art" required placeholder="z. B. Soße, Dressing, Teig" /><Field name="resting_time_minutes" label="Ruhezeit" type="number" required defaultValue={0} suffix="Min" /><Field name="storage_tips" label="Aufbewahrungstipps" placeholder="Mit Komma trennen" /><Field name="pairs_well_with" label="Passt gut zu" placeholder="z. B. Pasta, Bruschetta" /></>;
	const hints: Record<string, string> = { meal: "Mahlzeiten", bowl: "Oats & Bowls", baking: "Backrezepte und Desserts", cafe: "Café-Getränke", drink: "Getränke", cocktail: "Cocktails und Mocktails", basic: "Grundrezepte" };
	// Neuer Key je Kategorie: Felder werden frisch angelegt (keine Werte vom vorigen Typ) und blenden sanft ein.
	return <Section title="Details" hint={`Spezifische Angaben für ${hints[type] ?? recipeTypeInfo(type).plural}. Sie erscheinen im Rezept unter „Bevor du loslegst“ und „Eigenschaften“.`}>
		<motion.div key={type} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.3, ease }} className="grid gap-5 sm:grid-cols-2">{fields}</motion.div>
	</Section>;
}

/** Geschmacksnoten beim Cocktail: Chips zum Antippen, höchstens vier. */
function FlavorPicker() {
	return <fieldset className="sm:col-span-2">
		<legend className={labelClass}>Geschmack <span className="font-normal text-bark/60">(bis zu {MAX_FLAVOR_NOTES})</span></legend>
		<div className="mt-2 flex flex-wrap gap-2">
			{FLAVOR_NOTES.map((note) => <label key={note} className="cursor-pointer select-none">
				<input type="checkbox" name="flavor_notes" value={note} className="peer sr-only" onChange={(event) => {
					const checked = event.currentTarget.form?.querySelectorAll('input[name="flavor_notes"]:checked').length ?? 0;
					if (checked > MAX_FLAVOR_NOTES) { event.currentTarget.checked = false; warn(); return; }
					tick();
				}} />
				<span className="inline-flex h-9 items-center rounded-full bg-white px-3.5 text-sm font-medium text-bark ring-1 ring-espresso/10 transition peer-checked:bg-espresso peer-checked:text-white peer-checked:ring-espresso peer-focus-visible:ring-4 peer-focus-visible:ring-caramel/20 active:scale-95">{ENUM_LABELS[note]}</span>
			</label>)}
		</div>
	</fieldset>;
}
