"use client";

import Image from "next/image";
import Link from "next/link";
import { KeyboardEvent, useEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, MotionConfig, motion } from "framer-motion";
import { Check, ChevronDown, Clock3, LayoutGrid, LucideIcon, Plus, Search, X } from "lucide-react";

import { ApplianceBadge } from "@/components/appliance-badge";
import { NutritionLine } from "@/components/nutrition-panel";
import { OvernightBadge } from "@/components/recipe-details";
import { apiUrl, getToken, send } from "@/lib/api";
import { formatDuration } from "@/lib/duration";
import { tick } from "@/lib/haptics";
import { DIFFICULTY_LABELS } from "@/lib/recipe-details";
import { rememberedRecipeFilter, rememberRecipeFilter } from "@/lib/recipe-filter";
import { RECIPE_TYPES } from "@/lib/recipe-types";

type FilterOption = { type: string; label: string; short: string; single: string; icon: LucideIcon };

const allOption: FilterOption = { type: "all", label: "Alle Rezepte", short: "Alle", single: "Rezept", icon: LayoutGrid };
const categories: FilterOption[] = RECIPE_TYPES.map((item) => ({ type: item.type, label: item.plural, short: item.short, single: item.label, icon: item.icon }));
const options = [allOption, ...categories];

type Recipe = {
    id: string;
    title: string;
    description: string;
    recipe_type: string;
    difficulty: string;
    total_time_minutes: number;
    calories: number;
    protein_g: number;
    tags: string[];
    thumbnail_data: string | null;
    appliance?: string;
    details?: Record<string, unknown>;
};
type Loaded = { recipes: Recipe[]; query: string };

const ease = [0.22, 1, 0.36, 1] as const;
const gradients = ["from-saffron via-caramel to-espresso", "from-cream via-saffron to-caramel", "from-caramel via-bark to-espresso", "from-cream via-saffron to-bark"];
// Deutsche Sortierung: Umlaute korrekt, Groß-/Kleinschreibung egal, Zahlen natürlich.
const collator = new Intl.Collator("de", { sensitivity: "base", numeric: true });
const categoryFor = (type: string) => categories.find((item) => item.type === type) ?? allOption;
/** Platzhalter-Farbverlauf hängt am Rezept, nicht an der Position – beim Filtern bleibt jede Karte, wie sie ist. */
const gradientFor = (id: string) => gradients[[...id].reduce((sum, char) => sum + char.charCodeAt(0), 0) % gradients.length];

export function RecipeExplorer({ initialType }: { initialType?: string }) {
    // Ohne Kategorie in der URL (z. B. Tab „Rezepte“ oder App neu geöffnet) gilt der zuletzt gewählte Filter.
    const [filter, setFilter] = useState<FilterOption>(() => categories.find((item) => item.type === (initialType ?? rememberedRecipeFilter())) ?? allOption);
    const [search, setSearch] = useState("");
    const [data, setData] = useState<Loaded | null>(null);
    const [isSearching, setIsSearching] = useState(false);
    const [error, setError] = useState("");
    const [attempt, setAttempt] = useState(0);
    const query = search.trim();
    const isAll = filter.type === allOption.type;

    // Alle Rezepte werden geladen; Kategorie-Wechsel filtert sofort im Browser.
    const counts = useMemo(() => {
        const result: Record<string, number> = { [allOption.type]: data?.recipes.length ?? 0 };
        for (const recipe of data?.recipes ?? []) result[recipe.recipe_type] = (result[recipe.recipe_type] ?? 0) + 1;
        return result;
    }, [data]);
    const visible = useMemo(() => (data?.recipes ?? [])
        .filter((recipe) => isAll || recipe.recipe_type === filter.type)
        .sort((a, b) => collator.compare(a.title, b.title)), [data, filter.type, isAll]);

    // Merkt sich den Filter, damit Übersicht und „Zurück“ aus Rezept und Editor wieder hier landen – auch nach dem Schließen der App.
    useEffect(() => {
        rememberRecipeFilter(isAll ? null : filter.type);
        const href = isAll ? "/recipes" : `/recipes?type=${filter.type}`;
        if (window.location.pathname + window.location.search !== href) window.history.replaceState(null, "", href);
    }, [filter.type, isAll]);

    // Bei der Suche bleibt die bisherige Liste stehen, bis die neue da ist – kein Flackern bei jedem Tastendruck.
    useEffect(() => {
        const controller = new AbortController();
        const timer = window.setTimeout(async () => {
            const token = getToken();
            if (!token) return;
            setIsSearching(true);
            try {
                const params = query ? `?${new URLSearchParams({ search: query })}` : "";
                const response = await send(`${apiUrl}/recipes${params}`, { headers: { Authorization: `Bearer ${token}` }, signal: controller.signal });
                if (!response.ok) throw new Error("Rezepte konnten nicht geladen werden.");
                setData({ recipes: await response.json(), query });
                setError("");
            } catch (caught) {
                if ((caught as Error).name !== "AbortError") setError(caught instanceof Error ? caught.message : "Rezepte konnten nicht geladen werden.");
            } finally {
                if (!controller.signal.aborted) setIsSearching(false);
            }
        }, query ? 220 : 0);
        return () => { window.clearTimeout(timer); controller.abort(); };
    }, [query, attempt]);

    function selectFilter(option: FilterOption) {
        if (option.type !== filter.type) tick();
        setFilter(option);
    }

    function retry() { tick(); setError(""); setAttempt((value) => value + 1); }

    const newRecipeHref = isAll ? "/recipes/new" : `/recipes/new?type=${filter.type}`;
    // Bezieht sich auf die geladene Suche – während eine neue läuft, stehen noch die alten Treffer da.
    const summary = !data ? "" : `${visible.length} ${visible.length === 1 ? "Rezept" : "Rezepte"}${isAll ? "" : ` in ${filter.label}`}${data.query ? ` für „${data.query}“` : ""}`;

    return <MotionConfig reducedMotion="user">
        <div className="mx-auto w-full max-w-5xl px-5 pt-6 pb-[calc(8rem+env(safe-area-inset-bottom))] sm:px-8 sm:pt-12">
            <header className="motion-safe:animate-page-in">
                <div className="flex h-10 items-center justify-between">
                    <p className="text-[11px] font-semibold tracking-[0.2em] text-caramel">DEIN KOCHBUCH</p>
                    <Link href={newRecipeHref} onClick={tick} aria-label={isAll ? "Neues Rezept" : `Neues Rezept in ${filter.label}`}
                        className="flex h-10 items-center gap-1.5 rounded-full bg-caramel pr-4 pl-3 text-sm font-semibold text-white shadow-[0_8px_20px_-8px_rgba(153,97,48,0.6)] transition hover:bg-espresso active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-caramel/40 focus-visible:ring-offset-2 focus-visible:ring-offset-linen">
                        <Plus size={17} strokeWidth={2.5} aria-hidden="true" />Neues Rezept
                    </Link>
                </div>
                <h1 className="mt-1 text-[2.5rem] leading-none font-semibold tracking-[-0.05em] text-espresso sm:text-5xl">Rezepte</h1>
                <p className="mt-3 h-5 text-sm text-bark" aria-live="polite">{summary}</p>
            </header>

            <div className="sticky top-16 z-30 -mx-5 mt-4 flex items-center gap-2 bg-linen/90 px-5 py-3 backdrop-blur-md sm:-mx-8 sm:px-8">
                <label className="relative block min-w-0 flex-1">
                    <span className="sr-only">Rezepte durchsuchen</span>
                    <span className="pointer-events-none absolute top-1/2 left-4 grid -translate-y-1/2 text-bark/60" aria-hidden="true">
                        <AnimatePresence mode="wait" initial={false}>
                            {isSearching && data
                                ? <motion.span key="busy" initial={{ opacity: 0, scale: 0.6 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.6 }} transition={{ duration: 0.12 }} className="block h-[18px] w-[18px] rounded-full border-2 border-caramel/25 border-t-caramel motion-safe:animate-spin" />
                                : <motion.span key="idle" initial={{ opacity: 0, scale: 0.6 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.6 }} transition={{ duration: 0.12 }} className="block"><Search size={18} strokeWidth={2.25} /></motion.span>}
                        </AnimatePresence>
                    </span>
                    <input value={search} onChange={(event) => setSearch(event.target.value)} type="search" enterKeyHint="search" autoComplete="off" placeholder="Titel, Zutaten oder Tags suchen"
                        className="h-12 w-full rounded-full bg-white pr-11 pl-11 text-sm text-espresso shadow-[0_1px_2px_rgba(66,52,33,0.05),0_12px_30px_-22px_rgba(66,52,33,0.35)] ring-1 ring-espresso/[0.08] outline-none transition placeholder:text-bark/50 focus:ring-2 focus:ring-caramel/40 [&::-webkit-search-cancel-button]:hidden" />
                    <AnimatePresence>
                        {search && <motion.button key="clear" type="button" onClick={() => { tick(); setSearch(""); }} initial={{ opacity: 0, scale: 0.7 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.7 }} transition={{ duration: 0.14 }}
                            className="absolute top-1/2 right-2 grid h-8 w-8 -translate-y-1/2 place-items-center rounded-full text-bark/60 transition-colors hover:bg-espresso/[0.05] hover:text-espresso active:bg-espresso/[0.08] hit" aria-label="Suche leeren">
                            <X size={16} strokeWidth={2.25} aria-hidden="true" />
                        </motion.button>}
                    </AnimatePresence>
                </label>
                <CategoryFilter value={filter} counts={data ? counts : null} onChange={selectFilter} />
            </div>

            <AnimatePresence initial={false}>
                {error && data && <motion.div key="error" initial={{ height: 0, opacity: 0 }} animate={{ height: "auto", opacity: 1 }} exit={{ height: 0, opacity: 0 }} transition={{ duration: 0.25, ease }} className="overflow-hidden">
                    <div role="alert" className="mt-4 flex items-center justify-between gap-3 rounded-2xl bg-red-50 py-2.5 pr-2.5 pl-4 text-sm font-medium text-red-800">
                        {error}
                        <button type="button" onClick={retry} className="shrink-0 rounded-full bg-white px-3.5 py-2 text-xs font-semibold text-red-800 ring-1 ring-red-200 transition active:scale-95 relative hit">Erneut versuchen</button>
                    </div>
                </motion.div>}
            </AnimatePresence>

            {!data
                ? error ? <ErrorState message={error} onRetry={retry} /> : <GridSkeleton />
                : visible.length === 0
                    ? <EmptyState key={`${filter.type}-${data.query}`} filter={filter} query={data.query} newRecipeHref={newRecipeHref} onShowAll={() => selectFilter(allOption)} />
                    : <ul className="mt-6 grid grid-cols-2 gap-x-4 gap-y-7 lg:grid-cols-3 lg:gap-x-6">
                        <AnimatePresence mode="popLayout">
                            {visible.map((recipe, index) => <motion.li key={recipe.id} layout
                                initial={{ opacity: 0, y: 14, scale: 0.97 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, scale: 0.94, transition: { duration: 0.15 } }}
                                transition={{ layout: { type: "spring", stiffness: 420, damping: 40 }, default: { duration: 0.4, ease, delay: Math.min(index, 9) * 0.035 } }}>
                                <RecipeCard recipe={recipe} showCategory={isAll} />
                            </motion.li>)}
                        </AnimatePresence>
                    </ul>}
        </div>
    </MotionConfig>;
}

/** Kategorie-Auswahl als Dropdown neben der Suche – mit Anzahl je Kategorie und Tastatursteuerung. */
function CategoryFilter({ value, counts, onChange }: { value: FilterOption; counts: Record<string, number> | null; onChange: (option: FilterOption) => void }) {
    const [isOpen, setIsOpen] = useState(false);
    const rootRef = useRef<HTMLDivElement>(null);
    const triggerRef = useRef<HTMLButtonElement>(null);
    const optionRefs = useRef<(HTMLButtonElement | null)[]>([]);
    const isFiltered = value.type !== allOption.type;
    const TriggerIcon = value.icon;

    function close(returnFocus = true) {
        setIsOpen(false);
        if (returnFocus) triggerRef.current?.focus();
    }

    // Beim Öffnen die aktive Option fokussieren; Klick außerhalb schließt das Menü.
    useEffect(() => {
        if (!isOpen) return;
        optionRefs.current[options.findIndex((option) => option.type === value.type)]?.focus({ preventScroll: true });
        const onPointerDown = (event: PointerEvent) => { if (!rootRef.current?.contains(event.target as Node)) setIsOpen(false); };
        document.addEventListener("pointerdown", onPointerDown);
        return () => document.removeEventListener("pointerdown", onPointerDown);
    }, [isOpen, value.type]);

    function onListKeyDown(event: KeyboardEvent<HTMLDivElement>) {
        const current = optionRefs.current.findIndex((element) => element === document.activeElement);
        const focusAt = (index: number) => optionRefs.current[(index + options.length) % options.length]?.focus();
        if (event.key === "ArrowDown") { event.preventDefault(); focusAt(current + 1); }
        else if (event.key === "ArrowUp") { event.preventDefault(); focusAt(current - 1); }
        else if (event.key === "Home") { event.preventDefault(); focusAt(0); }
        else if (event.key === "End") { event.preventDefault(); focusAt(options.length - 1); }
        else if (event.key === "Escape") { event.preventDefault(); close(); }
        else if (event.key === "Tab") setIsOpen(false);
    }

    return <div ref={rootRef} className="relative shrink-0">
        <button ref={triggerRef} type="button" onClick={() => { tick(); setIsOpen((open) => !open); }} onKeyDown={(event) => { if (event.key === "ArrowDown") { event.preventDefault(); setIsOpen(true); } }}
            aria-haspopup="listbox" aria-expanded={isOpen} aria-label={`Kategorie filtern, aktuell: ${value.label}`}
            className={`inline-flex h-12 items-center gap-2 rounded-full px-4 text-sm font-medium shadow-[0_1px_2px_rgba(66,52,33,0.05),0_12px_30px_-22px_rgba(66,52,33,0.35)] transition active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-caramel/40 ${isFiltered ? "bg-espresso text-white" : "bg-white text-bark ring-1 ring-espresso/[0.08] hover:text-espresso"}`}>
            <TriggerIcon size={17} strokeWidth={2} className={isFiltered ? "text-saffron" : "text-caramel"} aria-hidden="true" />
            <span className="hidden max-w-40 truncate sm:inline">{isFiltered ? value.label : "Alle"}</span>
            <ChevronDown size={16} strokeWidth={2.25} className={`transition-transform duration-200 ${isFiltered ? "text-white/60" : "text-bark/60"} ${isOpen ? "rotate-180" : ""}`} aria-hidden="true" />
        </button>

        <AnimatePresence>
            {isOpen && <motion.div key="menu" role="listbox" aria-label="Kategorie" onKeyDown={onListKeyDown}
                initial={{ opacity: 0, y: -6, scale: 0.96 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: -4, scale: 0.97, transition: { duration: 0.12 } }} transition={{ type: "spring", stiffness: 520, damping: 34 }}
                className="absolute top-full right-0 z-40 mt-2 w-[min(18rem,calc(100vw-2.5rem))] origin-top-right rounded-2xl bg-white p-1.5 shadow-[0_20px_50px_-12px_rgba(66,52,33,0.3)] ring-1 ring-espresso/[0.08]">
                <p className="px-3 pt-2 pb-1.5 text-[11px] font-semibold tracking-[0.14em] text-bark/60">KATEGORIE</p>
                {options.map((option, index) => {
                    const isActive = option.type === value.type;
                    return <div key={option.type}>
                        {index === 1 && <div className="mx-3 my-1 h-px bg-espresso/[0.07]" aria-hidden="true" />}
                        <button ref={(element) => { optionRefs.current[index] = element; }} type="button" role="option" aria-selected={isActive}
                            onClick={() => { onChange(option); close(); }}
                            className={`flex w-full items-center gap-3 rounded-xl px-2.5 py-2 text-left text-sm transition outline-none select-none focus-visible:bg-linen active:scale-[0.98] active:bg-linen relative hit ${isActive ? "text-espresso" : "text-bark hover:bg-linen hover:text-espresso"}`}>
                            <span className={`grid h-9 w-9 shrink-0 place-items-center rounded-xl transition-colors ${isActive ? "bg-caramel text-white" : "bg-cream/80 text-caramel"}`}><option.icon size={17} strokeWidth={2} aria-hidden="true" /></span>
                            <span className={`flex-1 ${isActive ? "font-semibold" : "font-medium"}`}>{option.label}</span>
                            {counts && <span className="text-xs text-bark/60 tabular-nums">{counts[option.type] ?? 0}</span>}
                            <Check size={16} strokeWidth={2.5} className={`text-caramel transition-opacity ${isActive ? "opacity-100" : "opacity-0"}`} aria-hidden="true" />
                        </button>
                    </div>;
                })}
            </motion.div>}
        </AnimatePresence>
    </div>;
}

function RecipeCard({ recipe, showCategory }: { recipe: Recipe; showCategory: boolean }) {
    const category = categoryFor(recipe.recipe_type);
    const Icon = category.icon;
    return <Link href={`/recipes/${recipe.id}`} onClick={tick}
        className="group block rounded-2xl transition-transform duration-200 select-none [-webkit-touch-callout:none] active:scale-[0.97] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-caramel/50 focus-visible:ring-offset-4 focus-visible:ring-offset-linen">
        <div className={`relative aspect-[4/5] overflow-hidden rounded-2xl bg-gradient-to-br shadow-[0_14px_30px_-22px_rgba(66,52,33,0.6)] ${gradientFor(recipe.id)}`}>
            {recipe.thumbnail_data
                ? <Image src={recipe.thumbnail_data} alt="" fill unoptimized sizes="(min-width: 1024px) 33vw, 50vw" className="object-cover transition duration-700 ease-out group-hover:scale-[1.04]" />
                : <div className="grid h-full place-items-center text-white/70"><Icon size={36} strokeWidth={1.5} aria-hidden="true" /></div>}
            {/* Untereinander statt nebeneinander: Auf schmalen Karten würden sich die Badges sonst überdecken. */}
            <span className="absolute top-2.5 left-2.5 flex flex-col items-start gap-1.5">
                <span className="inline-flex items-center gap-1 rounded-full bg-white/90 px-2.5 py-1 text-[11px] font-semibold text-espresso shadow-sm backdrop-blur">
                    <Clock3 size={12} strokeWidth={2.5} aria-hidden="true" />{formatDuration(recipe.total_time_minutes)}
                </span>
                <OvernightBadge details={recipe.details} />
            </span>
            <ApplianceBadge appliance={recipe.appliance} size="sm" className="absolute bottom-2.5 left-2.5" />
        </div>
        <p className="mt-3 flex items-center gap-1 text-[11px] text-bark/75">
            {showCategory && <><span className="inline-flex min-w-0 items-center gap-1 font-medium text-caramel"><Icon size={12} strokeWidth={2.25} className="shrink-0" aria-hidden="true" /><span className="truncate">{category.single}</span></span><span aria-hidden="true">·</span></>}
            {DIFFICULTY_LABELS[recipe.difficulty] ?? recipe.difficulty}
        </p>
        <h2 className="mt-1 line-clamp-2 text-[15px] leading-snug font-semibold tracking-[-0.02em] text-espresso transition-colors group-hover:text-caramel">{recipe.title}</h2>
        <NutritionLine calories={recipe.calories} protein={recipe.protein_g} className="mt-1.5 text-xs" />
    </Link>;
}

function EmptyState({ filter, query, newRecipeHref, onShowAll }: { filter: FilterOption; query: string; newRecipeHref: string; onShowAll: () => void }) {
    const isAll = filter.type === allOption.type;
    return <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.4, ease }} className="mx-auto mt-16 max-w-sm text-center">
        <span className="mx-auto grid h-14 w-14 place-items-center rounded-full bg-cream text-caramel">{query ? <Search size={24} strokeWidth={1.75} aria-hidden="true" /> : <filter.icon size={26} strokeWidth={1.75} aria-hidden="true" />}</span>
        <h2 className="mt-5 text-xl font-semibold tracking-[-0.03em] text-espresso">{query ? "Nichts gefunden" : isAll ? "Noch keine Rezepte" : `Noch keine ${filter.label}`}</h2>
        <p className="mt-2 text-sm leading-6 text-bark">{query ? `Für „${query}“ gibt es ${isAll ? "" : `in ${filter.label} `}noch kein Rezept.` : "Lege dein erstes Rezept an oder übernimm eins per Link – dann erscheint es hier."}</p>
        {!query && <Link href={newRecipeHref} onClick={tick} className="mt-6 inline-flex items-center gap-1.5 rounded-full bg-caramel px-5 py-2.5 text-sm font-semibold text-white shadow-[0_8px_20px_-8px_rgba(153,97,48,0.6)] transition hover:bg-espresso active:scale-95"><Plus size={16} strokeWidth={2.5} aria-hidden="true" />Rezept hinzufügen</Link>}
        {!isAll && <button type="button" onClick={onShowAll} className="mx-auto mt-3 flex rounded-full px-4 py-2 text-sm font-semibold text-caramel transition hover:bg-caramel/10 active:scale-95 active:bg-caramel/15 relative hit">Alle Rezepte zeigen</button>}
    </motion.div>;
}

function ErrorState({ message, onRetry }: { message: string; onRetry: () => void }) {
    return <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.3, ease }} role="alert" className="mt-6 rounded-[1.75rem] bg-red-50 px-5 py-5 text-sm text-red-800">
        <p className="font-medium">{message}</p>
        <button type="button" onClick={onRetry} className="mt-3 rounded-full bg-white px-4 py-2 text-sm font-semibold text-red-800 ring-1 ring-red-200 transition active:scale-95 relative hit">Erneut versuchen</button>
    </motion.div>;
}

function GridSkeleton() {
    return <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 0.3, delay: 0.15 }} className="mt-6 grid grid-cols-2 gap-x-4 gap-y-7 lg:grid-cols-3 lg:gap-x-6" role="status" aria-label="Rezepte werden geladen…">
        {[0, 1, 2, 3, 4, 5].map((item) => <div key={item} className="motion-safe:animate-shimmer" style={{ animationDelay: `${item * 0.1}s` }} aria-hidden="true">
            <div className="aspect-[4/5] rounded-2xl bg-espresso/[0.06]" />
            <div className="mt-3 h-3.5 w-3/4 rounded-full bg-espresso/[0.06]" />
            <div className="mt-2 h-3 w-1/3 rounded-full bg-espresso/[0.05]" />
        </div>)}
    </motion.div>;
}
