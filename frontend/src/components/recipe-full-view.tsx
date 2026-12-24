"use client";

import Image from "next/image";
import Link from "next/link";
import { BookmarkPlus, ChevronLeft, Clock3, Flame, Gauge, Minus, Pencil, Plus, RotateCcw, Share2, ShoppingBasket, Trash2, Users } from "lucide-react";
import { useRouter } from "next/navigation";
import { ReactNode, useEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, MotionConfig, motion, useInView } from "framer-motion";

import { ApplianceBadge } from "@/components/appliance-badge";
import { LoadingIndicator } from "@/components/loading-indicator";
import { ConfirmPanel } from "@/components/event-stage";
import { carrySuggestionChat, recipeChatStore, RecipeChatLauncher, suggestionChatStore } from "@/components/recipe-edit-chat";
import type { RecipeDraft } from "@/lib/recipe-diff";
import { IngredientChecklist, StepChecklist, useCookingProgress, useWakeLock } from "@/components/recipe-cooking";
import { useStepTips } from "@/components/recipe-step-tips";
import { OvernightBadge, PrepCard, RecipeFacts } from "@/components/recipe-details";
import { Roll } from "@/components/roll";
import { Toast, toastActionClass, useToast } from "@/components/toast";
import { apiUrl, getToken, send } from "@/lib/api";
import { addShoppingItems, parseShoppingInput, shareText, syncShoppingList, type ShoppingDraft } from "@/lib/shopping-list";
import { recipeShareText } from "@/lib/recipe-text";
import { CopyIngredients } from "@/components/copy-ingredients";
import { NutritionPanel } from "@/components/nutrition-panel";
import type { CookedWeight } from "@/lib/cooked-weight";
import type { RecipeNutrition } from "@/lib/nutrition";
import { useIngredientCart } from "@/components/ingredient-cart";
import { formatDuration } from "@/lib/duration";
import { recipeListHref } from "@/lib/recipe-filter";
import { success, tick, warn } from "@/lib/haptics";
import { DIFFICULTY_LABELS } from "@/lib/recipe-details";

type Ingredient = { name: string; amount: number; unit: string };
type Recipe = {
    id?: string; title: string; description: string; image_data: string | null;
    servings: number; total_time_minutes: number; difficulty: string;
    calories: number; protein_g: number; carbs_g: number; fat_g: number;
    ingredients: Ingredient[]; instructions: string[]; details: Record<string, unknown>;
    tags: string[]; recipe_type: string; is_ai_generated: boolean; appliance?: string; nutrition?: RecipeNutrition | null; cooked_weight?: CookedWeight | null;
};

const pillGhost = "inline-flex h-10 items-center gap-1.5 rounded-full px-3 text-sm font-semibold text-bark transition hover:bg-espresso/[0.05] hover:text-espresso active:scale-95 active:bg-espresso/[0.07] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-caramel/40";
const pillPrimary = "inline-flex items-center justify-center gap-2 rounded-full bg-caramel px-5 py-2.5 text-sm font-semibold text-white shadow-[0_8px_20px_-8px_rgba(153,97,48,0.6)] transition hover:bg-espresso active:scale-[0.97] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-caramel/40 focus-visible:ring-offset-2 focus-visible:ring-offset-linen disabled:opacity-60 disabled:active:scale-100";
const ease = [0.22, 1, 0.36, 1] as const;
const rise = (step: number) => ({ initial: { opacity: 0, y: 12 }, animate: { opacity: 1, y: 0 }, transition: { duration: 0.45, ease, delay: 0.04 + step * 0.06 } });

function SectionTitle({ children, aside }: { children: ReactNode; aside?: ReactNode }) {
    return <div className="flex items-baseline justify-between gap-4">
        <h2 className="text-xl font-semibold tracking-[-0.03em] text-espresso sm:text-2xl">{children}</h2>
        {aside && <span className="text-xs font-medium text-bark/80">{aside}</span>}
    </div>;
}

function RecipeHero({ recipe, proposal, servings }: { recipe: Recipe; proposal: boolean; servings: number }) {
    const meta: { icon: typeof Clock3; label: string; value: ReactNode }[] = [
        { icon: Clock3, label: "Zeit", value: formatDuration(recipe.total_time_minutes) },
        { icon: Users, label: "Portionen", value: <Roll value={servings} from="above" /> },
        { icon: Gauge, label: "Niveau", value: DIFFICULTY_LABELS[recipe.difficulty] ?? recipe.difficulty },
        { icon: Flame, label: "Pro Portion", value: <>{recipe.calories.toLocaleString("de-DE")} kcal<span className="block font-normal text-bark sm:ml-2 sm:inline">{Math.round(recipe.protein_g)} g Protein</span></> },
    ];
    return <header className="mt-6 sm:mt-10">
        <motion.div {...rise(0)} className="flex flex-wrap items-center gap-3">
            <p className="text-[11px] font-semibold tracking-[0.2em] text-caramel">{proposal ? "DEIN VORSCHLAG" : "DEIN REZEPT"}</p>
            <ApplianceBadge appliance={recipe.appliance} />
            <OvernightBadge details={recipe.details} className="px-3 text-xs" />
        </motion.div>
        <motion.h1 {...rise(1)} className="mt-3 max-w-3xl font-display text-[2.5rem] leading-[1.05] font-semibold tracking-[-0.02em] text-balance text-espresso sm:text-6xl">{recipe.title}</motion.h1>
        {recipe.description && <motion.p {...rise(2)} className="mt-5 max-w-2xl text-base leading-7 text-pretty text-bark sm:text-lg sm:leading-8">{recipe.description}</motion.p>}

        <motion.dl {...rise(3)} className="mt-8 grid grid-cols-2 gap-x-6 gap-y-5 border-t border-espresso/10 pt-6 sm:flex sm:flex-wrap sm:gap-x-12">
            {meta.map(({ icon: Icon, label, value }) => <div key={label} className="flex items-center gap-3">
                <Icon size={18} strokeWidth={2} className="shrink-0 text-caramel" aria-hidden="true" />
                <div>
                    <dt className="text-[11px] font-medium tracking-wide text-bark/75">{label}</dt>
                    <dd className="text-sm font-semibold text-espresso">{value}</dd>
                </div>
            </div>)}
        </motion.dl>

        {recipe.tags.length > 0 && <ul className="mt-6 flex flex-wrap gap-2" aria-label="Tags">
            {recipe.tags.map((tag, index) => <motion.li key={tag} initial={{ opacity: 0, scale: 0.85 }} animate={{ opacity: 1, scale: 1 }} transition={{ type: "spring", stiffness: 480, damping: 28, delay: 0.25 + Math.min(index, 8) * 0.035 }}
                className="rounded-full bg-cream/80 px-3 py-1 text-xs font-medium text-bark">#{tag}</motion.li>)}
        </ul>}

        {recipe.image_data && <motion.div initial={{ opacity: 0, scale: 0.98 }} animate={{ opacity: 1, scale: 1 }} transition={{ duration: 0.6, ease, delay: 0.2 }} className="relative mt-10 aspect-[4/3] overflow-hidden rounded-3xl bg-cream sm:aspect-[16/9]">
            <Image src={recipe.image_data} alt={recipe.title} fill unoptimized loading="eager" fetchPriority="high" className="object-cover" />
        </motion.div>}
    </header>;
}

const MAX_SERVINGS = 100;
const stepButton = "grid h-9 w-9 place-items-center rounded-full text-espresso transition hover:bg-white active:scale-90 active:bg-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-caramel/40 disabled:opacity-35 disabled:hover:bg-transparent disabled:active:scale-100";

/** + / – Schalter für die Portionenzahl. */
function ServingStepper({ servings, original, onChange }: { servings: number; original: number; onChange: (value: number) => void }) {
    return <div className="mt-4 flex items-center justify-between gap-3">
        <div className="inline-flex items-center rounded-full bg-cream/70 p-1" role="group" aria-label="Portionen anpassen">
            <button type="button" onClick={() => { tick(); onChange(servings - 1); }} disabled={servings <= 1} className={stepButton} aria-label="Eine Portion weniger"><Minus size={15} strokeWidth={2.5} aria-hidden="true" /></button>
            <output className="min-w-24 text-center text-sm font-semibold text-espresso tabular-nums" aria-live="polite"><Roll value={servings} from={servings > original ? "below" : "above"} /> {servings === 1 ? "Portion" : "Portionen"}</output>
            <button type="button" onClick={() => { tick(); onChange(servings + 1); }} disabled={servings >= MAX_SERVINGS} className={stepButton} aria-label="Eine Portion mehr"><Plus size={15} strokeWidth={2.5} aria-hidden="true" /></button>
        </div>
        <AnimatePresence initial={false}>
            {servings !== original && <motion.button key="reset" type="button" onClick={() => { tick(); onChange(original); }} initial={{ opacity: 0, scale: 0.9 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.9 }} transition={{ duration: 0.16 }}
                className="inline-flex items-center gap-1 rounded-full px-2.5 py-1.5 text-xs font-medium text-bark transition-colors hover:bg-espresso/[0.05] hover:text-espresso active:bg-espresso/[0.07] relative hit">
                <RotateCcw size={12} strokeWidth={2.25} aria-hidden="true" />Original ({original})
            </motion.button>}
        </AnimatePresence>
    </div>;
}

function RecipeBody({ recipe, servings, onServingsChange, ingredients, shoppingActions, cart, onCalculate }: {
    recipe: Recipe; servings: number; onServingsChange: (value: number) => void; ingredients: Ingredient[]; shoppingActions: ReactNode;
    cart: { has: (index: number) => boolean; add: (index: number) => void };
    onCalculate?: () => Promise<void>;
}) {
    const cooking = useCookingProgress(recipe.id ?? recipe.title, recipe.instructions.length);
    useWakeLock(cooking.started && !cooking.finished);
    const tips = useStepTips(recipe);
    const stepCount = recipe.instructions.length;

    return <div className="mt-12 grid gap-14 sm:mt-16 lg:grid-cols-[19rem_minmax(0,1fr)] lg:gap-16">
        <aside className="space-y-12 lg:sticky lg:top-24 lg:self-start">
            <section>
                <SectionTitle>Zutaten</SectionTitle>
                <ServingStepper servings={servings} original={recipe.servings} onChange={onServingsChange} />
                <IngredientChecklist ingredients={ingredients} checked={cooking.checkedIngredients} onToggle={cooking.toggleIngredient} cart={cart} />
                {shoppingActions}
            </section>
            <NutritionPanel values={{ kcal: recipe.calories, protein: recipe.protein_g, carbs: recipe.carbs_g, fat: recipe.fat_g }} nutrition={recipe.nutrition}
                servings={servings} recipeServings={recipe.servings} onCalculate={onCalculate} />
        </aside>

        <div className="space-y-12">
            <PrepCard recipe={recipe} />
            <section>
                <SectionTitle aside={cooking.started
                    ? <><Roll value={cooking.doneSteps.size} from="below" /> von {stepCount} erledigt</>
                    : `${stepCount} ${stepCount === 1 ? "Schritt" : "Schritte"}`}>Zubereitung</SectionTitle>
                <StepChecklist steps={recipe.instructions} factor={servings / Math.max(1, recipe.servings || 1)} units={recipe.ingredients.map((ingredient) => ingredient.unit)} done={cooking.doneSteps} current={cooking.current} started={cooking.started} finished={cooking.finished}
                    onToggle={cooking.toggleStep} onReset={cooking.reset} aside={tips.aside} below={tips.below} />
            </section>
            <RecipeFacts recipe={recipe} />
        </div>
    </div>;
}

type SavePhase = "idle" | "image" | "saving";

const savePhaseLabel: Record<Exclude<SavePhase, "idle">, string> = {
    image: "Bild wird erstellt…",
    saving: "Rezept wird gespeichert…",
};

/** Same request the editor's "Bild erstellen" sends; returns null if the image AI is unavailable. */
async function generateRecipeImage(recipe: Recipe, token: string | null): Promise<string | null> {
    const context = {
        title: recipe.title, recipe_type: recipe.recipe_type, ingredients: recipe.ingredients, instructions: recipe.instructions,
        total_time_minutes: recipe.total_time_minutes, calories: recipe.calories, protein_g: recipe.protein_g, carbs_g: recipe.carbs_g, fat_g: recipe.fat_g,
        details: recipe.details, tags: recipe.tags,
    };
    try {
        const response = await send(`${apiUrl}/ai/recipe-image`, { method: "POST", headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` }, body: JSON.stringify(context) });
        const result: { image_data?: string } = await response.json().catch(() => ({}));
        return response.ok && result.image_data ? result.image_data : null;
    } catch {
        return null;
    }
}

function FullView({ recipe, proposal, onCalculate, children }: { recipe: Recipe; proposal: boolean; onCalculate?: () => Promise<void>; children?: ReactNode }) {
    const router = useRouter();
    const [savePhase, setSavePhase] = useState<SavePhase>("idle");
    const [error, setError] = useState("");
    const isSaving = savePhase !== "idle";

    async function save() {
        tick();
        setError("");
        try {
            const token = getToken();
            let imageData = recipe.image_data;
            if (!imageData) {
                setSavePhase("image");
                // A failed image must not cost the user the recipe: save without it, an image can be added later in the editor.
                imageData = await generateRecipeImage(recipe, token);
            }
            setSavePhase("saving");
            const response = await send(`${apiUrl}/recipes`, { method: "POST", headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` }, body: JSON.stringify({ ...recipe, image_data: imageData }) });
            const result: { id?: string; detail?: string } = await response.json().catch(() => ({}));
            if (!response.ok || !result.id) throw new Error(result.detail ?? "Das Rezept konnte nicht gespeichert werden.");
            sessionStorage.removeItem("crave_selected_suggestion");
            await carrySuggestionChat(result.id);
            success();
            router.replace(`/recipes/${result.id}`);
        } catch (caught) {
            warn();
            setError(caught instanceof Error ? caught.message : "Das Rezept konnte nicht gespeichert werden.");
            setSavePhase("idle");
        }
    }

    const saveButton = (className = "") => <button type="button" onClick={save} disabled={isSaving} aria-busy={isSaving} className={`${pillPrimary} ${className}`}>
        {savePhase !== "idle" ? <LoadingIndicator label={savePhaseLabel[savePhase]} light /> : <><BookmarkPlus size={16} strokeWidth={2.25} aria-hidden="true" />In meine Rezepte</>}
    </button>;

    // Portionen skalieren: alle Mengen rechnen sich relativ zur Originalportionenzahl um.
    const originalServings = Math.max(1, recipe.servings || 1);
    const [servingState, setServingState] = useState({ base: originalServings, value: originalServings });
    // Ändert der Chat die Portionenzahl des Rezepts, startet die Anzeige wieder bei der neuen Grundmenge.
    if (servingState.base !== originalServings) setServingState({ base: originalServings, value: originalServings });
    const servings = servingState.base === originalServings ? servingState.value : originalServings;
    const setServings = (value: number) => setServingState({ base: originalServings, value });
    const factor = servings / originalServings;
    const scaledIngredients = recipe.ingredients.map((ingredient) => ({ ...ingredient, amount: ingredient.amount * factor }));
    const changeServings = (value: number) => setServings(Math.min(MAX_SERVINGS, Math.max(1, value)));

    const { toast, show: showToast, hide: hideToast } = useToast();
    // Unten steht der große Speichern-Button. Solange er nicht zu sehen ist, schwebt am Handy eine kleine Version.
    const bottomSaveRef = useRef<HTMLDivElement>(null);
    const bottomSaveVisible = useInView(bottomSaveRef, { margin: "0px 0px -24px 0px" });
    const [isAddingToList, setIsAddingToList] = useState(false);
    const listSource = servings === originalServings ? recipe.title : `${recipe.title} (${servings} P.)`;
    // Einzelne Zutaten über das Wagen-Symbol: sofort und ohne KI. Nach „Zur Einkaufsliste“ (mit KI, die Namen vereinheitlicht) zeigen alle Zeilen den Haken.
    const cart = useIngredientCart(recipe.title, showToast);
    const [allCarted, setAllCarted] = useState(false);
    const ingredientCart = {
        has: (index: number) => allCarted || cart.has(scaledIngredients[index]?.name ?? ""),
        add: (index: number) => {
            const item = scaledIngredients[index];
            if (item) cart.add([{ name: item.name, amount: item.amount > 0 ? Math.round(item.amount * 100) / 100 : null, unit: item.unit }], listSource);
        },
    };

    async function addToShoppingList() {
        tick();
        setIsAddingToList(true);
        const ingredients = scaledIngredients.map((item) => ({ name: item.name, amount: item.amount > 0 ? Math.round(item.amount * 100) / 100 : null, unit: item.unit }));
        let offline = false;
        let drafts: ShoppingDraft[];
        try {
            // KI vereinheitlicht Namen („Zwiebel, gewürfelt“ → „Zwiebeln“) und ordnet Abteilungen zu.
            // Parallel den aktuellen Listenstand holen, damit gleiche Zutaten mit bestehenden Einträgen zusammengefasst werden.
            [drafts] = await Promise.all([parseShoppingInput({ ingredients }), syncShoppingList().catch(() => undefined)]);
        } catch {
            offline = true;
            drafts = ingredients;
        }
        const { added, merged } = addShoppingItems(drafts, listSource);
        setIsAddingToList(false);
        setAllCarted(true);
        success();
        const count = added + merged;
        showToast(`${count} ${count === 1 ? "Zutat" : "Zutaten"} auf der Liste${merged ? ` · ${merged} zusammengefasst` : ""}${offline ? " (ohne KI sortiert)" : ""}`, <Link href="/einkaufsliste" className={toastActionClass}>Ansehen</Link>);
    }

    /** Whole recipe (title, description, ingredients for the chosen portions, steps) – share sheet on phones, clipboard elsewhere. */
    async function shareRecipe() {
        tick();
        try {
            const result = await shareText(recipeShareText(recipe, servings), recipe.title);
            if (result === "copied") showToast("Rezept in die Zwischenablage kopiert");
        } catch {
            showToast("Teilen hat nicht geklappt");
        }
    }

    const shoppingActions = <div className="mt-5 flex flex-wrap gap-2">
        <button type="button" onClick={addToShoppingList} disabled={isAddingToList} className="inline-flex min-h-10 flex-1 items-center justify-center gap-2 rounded-full bg-espresso px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-caramel active:scale-[0.97] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-caramel/40 disabled:opacity-80 relative hit">
            {isAddingToList ? <LoadingIndicator label="Wird hinzugefügt…" light /> : <><ShoppingBasket size={16} strokeWidth={2.25} aria-hidden="true" />Zur Einkaufsliste</>}
        </button>
        <button type="button" onClick={shareRecipe} className="inline-flex min-h-10 items-center justify-center gap-2 rounded-full px-4 py-2.5 text-sm font-semibold text-bark ring-1 ring-espresso/10 transition hover:bg-white hover:text-espresso active:scale-[0.97] active:bg-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-caramel/40 relative hit" aria-label="Ganzes Rezept teilen oder kopieren">
            <Share2 size={16} strokeWidth={2.25} aria-hidden="true" />Rezept teilen
        </button>
        <CopyIngredients className="max-sm:flex-1" title={recipe.title} ingredients={recipe.ingredients} baseServings={originalServings} cookedServings={servings} cookedGrams={recipe.cooked_weight?.grams} recipeId={recipe.id ?? undefined} />
    </div>;

    return <MotionConfig reducedMotion="user"><main className="flex-1 bg-linen">
        <article className="mx-auto w-full max-w-5xl px-5 pt-3 pb-[calc(8rem+env(safe-area-inset-bottom))] sm:px-8 sm:pt-8">
            <div className="flex items-center justify-between gap-3">
                <Link href={proposal ? "/" : recipeListHref()} onClick={tick} className="-ml-2 flex h-10 w-fit items-center gap-0.5 rounded-full pr-3 pl-1 text-sm font-semibold text-caramel transition active:scale-95 active:bg-caramel/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-caramel/40">
                    <ChevronLeft size={20} strokeWidth={2.25} aria-hidden="true" />{proposal ? "Vorschläge" : "Rezepte"}
                </Link>
                {proposal ? saveButton("max-sm:hidden") : <Link href={`/recipes/${recipe.id}/edit`} onClick={tick} className={`-mr-3 ${pillGhost}`}><Pencil size={15} strokeWidth={2.25} aria-hidden="true" />Bearbeiten</Link>}
            </div>

            <RecipeHero recipe={recipe} proposal={proposal} servings={servings} />
            <RecipeBody recipe={recipe} servings={servings} onServingsChange={changeServings} ingredients={scaledIngredients} shoppingActions={shoppingActions} cart={ingredientCart} onCalculate={onCalculate} />

            <AnimatePresence initial={false}>
                {error && <motion.p key="error" role="alert" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={{ duration: 0.25, ease }} className="mt-10 rounded-2xl bg-red-50 px-4 py-3 text-sm font-medium text-red-800">{error}</motion.p>}
            </AnimatePresence>
            {proposal && <div ref={bottomSaveRef} className="mt-14 flex justify-center">{saveButton("w-full py-3.5 sm:w-auto sm:px-8")}</div>}

            {children}
        </article>
        {proposal && <AnimatePresence>
            {!bottomSaveVisible && !toast && <motion.button key="save-fab" type="button" onClick={save} disabled={isSaving} aria-busy={isSaving}
                initial={{ opacity: 0, y: 16, scale: 0.9 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: 16, scale: 0.9 }} transition={{ type: "spring", stiffness: 500, damping: 32 }}
                className="fixed right-[5.25rem] bottom-[calc(5.75rem+env(safe-area-inset-bottom))] z-30 flex h-12 items-center gap-2 rounded-full bg-caramel pr-5 pl-4 text-sm font-semibold text-white shadow-[0_14px_30px_-10px_rgba(153,97,48,0.75)] active:scale-95 disabled:opacity-90 sm:hidden">
                {isSaving ? <LoadingIndicator label={savePhaseLabel[savePhase as Exclude<SavePhase, "idle">]} light /> : <><BookmarkPlus size={18} strokeWidth={2.25} aria-hidden="true" />In meine Rezepte</>}
            </motion.button>}
        </AnimatePresence>}
        <Toast toast={toast} onDismiss={hideToast} lifted />
    </main></MotionConfig>;
}

function RecipeSkeleton() {
    const bar = "rounded-full bg-espresso/[0.06] motion-safe:animate-shimmer";
    return <main className="flex-1 bg-linen pb-32" aria-busy="true" aria-label="Rezept wird geladen">
        <div className="mx-auto max-w-5xl animate-fade-in px-5 pt-8 [animation-delay:150ms] sm:px-8 sm:pt-11">
            <div className={`${bar} h-4 w-24`} />
            <div className={`${bar} mt-12 h-3 w-28`} />
            <div className={`${bar} mt-5 h-10 w-4/5 sm:h-14`} />
            <div className={`${bar} mt-6 h-4 w-3/5`} />
            <div className="mt-10 flex gap-10 border-t border-espresso/10 pt-6">{[0, 1, 2, 3].map((item) => <div key={item} className={`${bar} h-8 w-20`} />)}</div>
            <div className="mt-10 aspect-[16/9] rounded-3xl bg-espresso/[0.05] motion-safe:animate-shimmer" />
        </div>
    </main>;
}

function Notice({ children, action }: { children: ReactNode; action?: ReactNode }) {
    return <main className="grid flex-1 place-items-center bg-linen px-5 pb-32 text-center">
        <div className="motion-safe:animate-page-in"><p className="text-sm text-bark">{children}</p>{action}</div>
    </main>;
}

export function SuggestionDetail() {
    const [recipe, setRecipe] = useState<Recipe | null>(null);
    const [isRestoring, setIsRestoring] = useState(true);
    useEffect(() => { const restore = window.setTimeout(() => { const stored = sessionStorage.getItem("crave_selected_suggestion"); if (stored) setRecipe(JSON.parse(stored)); setIsRestoring(false); }, 0); return () => window.clearTimeout(restore); }, []);
    if (isRestoring) return <RecipeSkeleton />;
    if (!recipe) return <Notice action={<Link href="/" className="mt-4 inline-block text-sm font-semibold text-caramel hover:text-espresso">Neue Ideen finden</Link>}>Dieser Vorschlag ist nicht mehr verfügbar.</Notice>;

    // Änderungen aus dem Chat gelten sofort für die Vorschau – und überleben ein Neuladen bis zum Speichern.
    function applyEdit(next: RecipeDraft) {
        if (!recipe) return;
        const updated: Recipe = { ...recipe, ...next, image_data: recipe.image_data };
        setRecipe(updated);
        sessionStorage.setItem("crave_selected_suggestion", JSON.stringify(updated));
    }

    return <FullView recipe={recipe} proposal>
        <RecipeChatLauncher title={recipe.title} store={suggestionChatStore} buildRecipe={() => ({ ...recipe, appliance: recipe.appliance ?? "none" })} onApply={applyEdit}
            intro="Frag nach Alternativen oder sag, was anders sein soll – z. B. „mehr Protein“ oder „ohne Laktose“. Crave zeigt dir genau, was sich ändert, bevor du den Vorschlag speicherst."
            appliedMessage="Erledigt – der Vorschlag ist angepasst. Mit „In meine Rezepte“ speicherst du ihn so." />
    </FullView>;
}

/** Löschen erst nach einem zweiten, erklärten Schritt – ohne Browser-Dialog. */
function DeleteRecipeButton({ recipeId, title }: { recipeId: string; title: string }) {
    const router = useRouter();
    const [confirming, setConfirming] = useState(false);
    const [isDeleting, setIsDeleting] = useState(false);
    const [error, setError] = useState("");

    async function remove() {
        tick();
        setError("");
        setIsDeleting(true);
        try {
            const token = getToken();
            const response = await send(`${apiUrl}/recipes/${recipeId}`, { method: "DELETE", headers: { Authorization: `Bearer ${token}` } });
            if (!response.ok) {
                const result: { detail?: string } = await response.json().catch(() => ({}));
                throw new Error(result.detail ?? "Das Rezept konnte nicht gelöscht werden.");
            }
            success();
            router.replace(recipeListHref());
        } catch (caught) {
            warn();
            setError(caught instanceof Error ? caught.message : "Das Rezept konnte nicht gelöscht werden.");
            setIsDeleting(false);
        }
    }

    return <div className="mx-auto mt-16 max-w-md">
        <AnimatePresence mode="wait" initial={false}>
            {confirming
                ? <ConfirmPanel key="confirm" title="Rezept löschen?" confirmLabel="Löschen" busyLabel="Wird gelöscht…" busy={isDeleting} onConfirm={remove} onCancel={() => { tick(); setConfirming(false); setError(""); }}>
                    „{title}“ verschwindet dauerhaft aus deinen Rezepten. Das lässt sich nicht rückgängig machen.
                </ConfirmPanel>
                : <motion.div key="button" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0, transition: { duration: 0.1 } }} className="flex justify-center">
                    <button type="button" onClick={() => { tick(); setConfirming(true); }}
                        className="inline-flex items-center gap-2 rounded-full px-4 py-2 text-sm font-medium text-bark/70 transition hover:bg-red-50 hover:text-red-700 active:scale-95 active:bg-red-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-300 relative hit">
                        <Trash2 size={15} strokeWidth={2} aria-hidden="true" />Rezept löschen
                    </button>
                </motion.div>}
        </AnimatePresence>
        {error && <p role="alert" className="mt-3 text-center text-sm font-medium text-red-700">{error}</p>}
    </div>;
}

export function StoredRecipeDetail({ recipeId }: { recipeId: string }) {
    const [recipe, setRecipe] = useState<Recipe | null>(null);
    const chatStore = useMemo(() => recipeChatStore(recipeId), [recipeId]);
    const [error, setError] = useState("");
    useEffect(() => { const token = getToken(); send(`${apiUrl}/recipes/${recipeId}`, { headers: { Authorization: `Bearer ${token}` } }).then(async (response) => { if (!response.ok) throw new Error("Das Rezept konnte nicht geladen werden."); return response.json(); }).then(setRecipe).catch((caught) => setError(caught instanceof Error ? caught.message : "Das Rezept konnte nicht geladen werden.")); }, [recipeId]);
    if (error) return <Notice action={<Link href="/recipes" className="mt-4 inline-block text-sm font-semibold text-caramel hover:text-espresso">Zu deinen Rezepten</Link>}><span className="text-red-800">{error}</span></Notice>;
    if (!recipe) return <RecipeSkeleton />;

    // Bestätigte Chat-Änderungen werden direkt gespeichert; das Bild bleibt, wie es ist.
    async function saveEdit(next: RecipeDraft) {
        if (!recipe) return;
        const token = getToken();
        const payload = { ...recipe, ...next, image_data: recipe.image_data, appliance: next.appliance ?? recipe.appliance ?? "none" };
        const response = await send(`${apiUrl}/recipes/${recipeId}`, { method: "PUT", headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` }, body: JSON.stringify(payload) });
        const result: Recipe & { detail?: string } = await response.json().catch(() => ({}));
        if (!response.ok || !result.id) throw new Error(result.detail ?? "Die Änderungen konnten nicht gespeichert werden.");
        setRecipe(result);
    }

    async function calculateNutrition() {
        const token = getToken();
        const response = await send(`${apiUrl}/recipes/${recipeId}/nutrition`, { method: "POST", headers: { Authorization: `Bearer ${token}` } });
        const result: Recipe & { detail?: string } = await response.json().catch(() => ({}));
        if (!response.ok || !result.id) throw new Error(result.detail ?? "Die Nährwerte konnten gerade nicht berechnet werden.");
        setRecipe(result);
    }

    return <FullView recipe={recipe} proposal={false} onCalculate={calculateNutrition}>
        <RecipeChatLauncher title={recipe.title} store={chatStore} buildRecipe={() => ({ ...recipe, appliance: recipe.appliance ?? "none" })} onApply={saveEdit} applyLabel="Übernehmen & speichern"
            intro="Frag nach Alternativen, Mengen oder einzelnen Schritten. Wenn du etwas ändern möchtest, sag es – Crave zeigt dir vorher genau, was sich ändert, und speichert erst nach deinem OK."
            appliedMessage="Gespeichert – das Rezept ist aktualisiert." />
        <DeleteRecipeButton recipeId={recipeId} title={recipe.title} />
    </FullView>;
}
