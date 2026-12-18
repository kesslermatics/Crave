"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { ReactNode, useEffect, useRef, useState } from "react";
import { AnimatePresence, MotionConfig, motion, useReducedMotion, type Transition } from "framer-motion";
import { ArrowUpRight, Camera, Check, ChevronDown, Clock3, History, Plus, RotateCcw, Scale } from "lucide-react";

import { ApplianceBadge } from "@/components/appliance-badge";
import { LoadingIndicator } from "@/components/loading-indicator";
import { NutritionLine } from "@/components/nutrition-panel";
import { OvernightBadge } from "@/components/recipe-details";
import { MIN_PROMPT_LENGTH, SuggestionComposer } from "@/components/suggestion-composer";
import { Toast, toastActionClass, useToast } from "@/components/toast";
import { apiUrl } from "@/lib/api";
import { formatDuration } from "@/lib/duration";
import { forgeAvailable, forgeRemaining, openNumbersText, type ForgeOpen } from "@/lib/forge";
import { success, tick, warn } from "@/lib/haptics";
import { DIFFICULTY_LABELS } from "@/lib/recipe-details";
import { recipeTypeInfo } from "@/lib/recipe-types";

type Suggestion = { title: string; description: string; recipe_type: string; total_time_minutes: number; calories: number; protein_g: number; carbs_g: number; fat_g: number; tags: string[]; servings: number; difficulty: string; ingredients: { name: string; amount: number; unit: string }[]; instructions: string[]; details: Record<string, unknown>; is_ai_generated: boolean; image_data: string | null; appliance?: string };
type Iteration = { prompt: string; recipes: Suggestion[]; detected_ingredients?: string[]; photo_count?: number; forge?: ForgeOpen | null };
type SearchHistory = { id: string; title: string; created_at: string; updated_at: string; iteration_count: number };
type SearchHistoryDetail = SearchHistory & { iterations: Iteration[] };
type StoredSuggestionSession = { history: Iteration[]; activeIteration: number; currentSessionId: string | null };
type RequestKind = "new" | "refine" | "more";
type Pending = { kind: RequestKind; prompt: string; photoCount: number; forge: boolean };
/** Die Checkbox „Passend zu meinen offenen Nährwerten“: Was Forge gerade als offen meldet. */
type ForgeFit = { state: "off" } | { state: "loading" } | { state: "on"; open: ForgeOpen } | { state: "error"; message: string };
/** `at`: wo die Meldung erscheint – direkt bei der Aktion, die sie ausgelöst hat. */
type Notice = { message: string; at: "composer" | "more" | "history"; tone: "error" | "hint"; retryable?: boolean };

const suggestionSessionKey = "crave_suggestion_session";
const examplePrompts = ["Schnell & proteinreich", "Etwas Cremiges mit Pasta", "Gemütliches Sonntagsessen", "Leichtes Abendessen unter 30 Minuten"];

/** Was Crave gerade tut – wechselt alle paar Sekunden, damit sich das Warten nicht wie Stillstand anfühlt. */
const thinkingSteps = {
    text: ["Crave liest deinen Wunsch…", "Stöbert durch passende Gerichte…", "Rechnet die Nährwerte durch…", "Feilt an den Details…"],
    photos: ["Crave schaut sich deine Fotos an…", "Erkennt die Zutaten…", "Überlegt, was daraus werden kann…", "Feilt an den Details…"],
    refine: ["Crave liest deinen neuen Wunsch…", "Gleicht ihn mit den bisherigen Runden ab…", "Stöbert durch passende Gerichte…", "Feilt an den Details…"],
    forge: ["Crave schaut in Forge, was heute noch offen ist…", "Sucht Gerichte, die in den Rest passen…", "Rechnet die Nährwerte durch…", "Feilt an den Details…"],
};
const THINKING_STEP_MS = 2400;
/** So lange klappt eine Runde zu – erst danach stimmt die Scrollposition der nächsten. */
const COLLAPSE_MS = 320;

const ease = [0.22, 1, 0.36, 1] as const;
const collapse: Transition = { duration: COLLAPSE_MS / 1000, ease };
const grow = { initial: { height: 0, opacity: 0 }, animate: { height: "auto", opacity: 1 }, exit: { height: 0, opacity: 0 }, transition: collapse };
const rise = (step: number) => ({ initial: { opacity: 0, y: 12 }, animate: { opacity: 1, y: 0 }, transition: { duration: 0.45, ease, delay: 0.04 + step * 0.06 } });
const leave = { opacity: 0, y: -8, transition: { duration: 0.16 } };

const headerAction = "flex h-10 items-center gap-1.5 rounded-full px-3 text-sm font-semibold text-bark transition hover:bg-espresso/[0.05] hover:text-espresso active:scale-95 active:bg-espresso/[0.07] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-caramel/40 disabled:opacity-40";
const eyebrow = "text-[11px] font-semibold tracking-[0.2em] text-caramel";

function roundTitle(iteration: Pick<Iteration, "prompt" | "photo_count" | "forge">) {
    return iteration.prompt || (iteration.photo_count ? "Aus deinen Fotos" : iteration.forge ? "Passend zu deinen offenen Nährwerten" : "Ohne Beschreibung");
}

const plural = (count: number, one: string, many: string) => `${count} ${count === 1 ? one : many}`;

export function HomeSuggestions() {
    const router = useRouter();
    const searchParams = useSearchParams();
    const reduceMotion = useReducedMotion();
    const { toast, show: showToast, hide: hideToast } = useToast();
    const [prompt, setPrompt] = useState("");
    const [images, setImages] = useState<string[]>([]);
    const [history, setHistory] = useState<Iteration[]>([]);
    const [activeIteration, setActiveIteration] = useState(-1);
    const [currentSessionId, setCurrentSessionId] = useState<string | null>(null);
    const [pending, setPending] = useState<Pending | null>(null);
    const [hasRestoredSession, setHasRestoredSession] = useState(false);
    const [notice, setNotice] = useState<Notice | null>(null);
    const [historyAttempt, setHistoryAttempt] = useState(0);
    const [hasForge, setHasForge] = useState(false);
    const [forgeFit, setForgeFit] = useState<ForgeFit>({ state: "off" });
    const scrollTimer = useRef<number | null>(null);
    const historyToLoad = searchParams.get("history");

    useEffect(() => () => { if (scrollTimer.current) window.clearTimeout(scrollTimer.current); }, []);

    useEffect(() => {
        let active = true;
        forgeAvailable().then((available) => { if (active) setHasForge(available); });
        return () => { active = false; };
    }, []);

    useEffect(() => {
        let saved: StoredSuggestionSession | null = null;
        try {
            const savedSession = sessionStorage.getItem(suggestionSessionKey);
            if (savedSession) {
                saved = JSON.parse(savedSession) as StoredSuggestionSession;
            }
        } catch {
            sessionStorage.removeItem(suggestionSessionKey);
        }
        const restoreTimer = window.setTimeout(() => {
            if (saved && Array.isArray(saved.history) && saved.history.length > 0) {
                setHistory(saved.history);
                setActiveIteration(Math.min(Math.max(saved.activeIteration, 0), saved.history.length - 1));
                setCurrentSessionId(saved.currentSessionId);
            }
            setHasRestoredSession(true);
        }, 0);
        return () => window.clearTimeout(restoreTimer);
    }, []);

    useEffect(() => {
        if (!hasRestoredSession) return;
        if (history.length === 0) {
            sessionStorage.removeItem(suggestionSessionKey);
            return;
        }
        sessionStorage.setItem(suggestionSessionKey, JSON.stringify({ history, activeIteration, currentSessionId } satisfies StoredSuggestionSession));
    }, [activeIteration, currentSessionId, hasRestoredSession, history]);

    // Wird von der Verlaufsseite (/history) mit ?history=<id> geöffnet.
    useEffect(() => {
        if (!historyToLoad) return;
        const controller = new AbortController();
        const token = sessionStorage.getItem("crave_access_token");
        fetch(`${apiUrl}/ai/suggestion-history/${historyToLoad}`, { headers: { Authorization: `Bearer ${token}` }, signal: controller.signal })
            .then(async (response) => { if (!response.ok) throw new Error("Diese Suche konnte nicht geladen werden."); return response.json(); })
            .then((result: SearchHistoryDetail) => { setHistory(result.iterations); setActiveIteration(result.iterations.length - 1); setCurrentSessionId(result.id); setNotice(null); router.replace("/"); })
            .catch((caught) => {
                if ((caught as Error).name === "AbortError") return;
                setNotice({ message: caught instanceof Error ? caught.message : "Diese Suche konnte nicht geladen werden.", at: "history", tone: "error", retryable: true });
            });
        return () => controller.abort();
    }, [historyToLoad, historyAttempt, router]);

    /** Scrollt zu einer Runde – erst wenn die vorige zugeklappt ist, sonst landet man daneben. */
    function scrollToRound(index: number, onlyIfOutOfView = false) {
        if (scrollTimer.current) window.clearTimeout(scrollTimer.current);
        scrollTimer.current = window.setTimeout(() => {
            const element = document.getElementById(`round-${index}`);
            if (!element) return;
            const top = element.getBoundingClientRect().top;
            if (onlyIfOutOfView && top >= 72 && top < window.innerHeight * 0.55) return;
            element.scrollIntoView({ behavior: reduceMotion ? "auto" : "smooth", block: "start" });
        }, reduceMotion ? 0 : COLLAPSE_MS);
    }

    async function submit(kind: RequestKind) {
        if (pending) return;
        const lastRound = history[history.length - 1];
        const text = kind === "more" ? lastRound?.prompt ?? "" : prompt.trim();
        const photos = kind === "more" ? [] : images;
        const fitForge = kind === "new" && forgeFit.state === "on";
        if (kind === "new" && forgeFit.state === "loading") return;
        if (kind !== "more" && !fitForge && text.length < MIN_PROMPT_LENGTH && photos.length === 0) {
            warn();
            setNotice({ message: "Beschreibe kurz, worauf du Lust hast – oder füge ein Foto deiner Zutaten hinzu.", at: "composer", tone: "hint" });
            return;
        }
        tick();
        hideToast();
        setNotice(null);
        setPending({ kind, prompt: text, photoCount: photos.length, forge: fitForge || (kind !== "new" && history.some((round) => round.forge)) });
        // Tastatur schließen: Dann sieht man, wie die Ideen entstehen.
        if (kind !== "more" && document.activeElement instanceof HTMLElement) document.activeElement.blur();
        if (kind === "refine") { setActiveIteration(history.length); scrollToRound(history.length); }
        try {
            const token = sessionStorage.getItem("crave_access_token");
            const response = await fetch(`${apiUrl}/ai/recipe-suggestions`, {
                method: "POST",
                headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
                body: JSON.stringify({ prompt: text, history_id: kind === "new" ? null : currentSessionId, load_more: kind === "more", exclude_titles: kind === "more" ? lastRound?.recipes.map((recipe) => recipe.title) ?? [] : [], images: photos, fit_forge: fitForge }),
            });
            const result: { history_id?: string; recipes?: Suggestion[]; detected_ingredients?: string[]; forge?: ForgeOpen | null; detail?: unknown } = await response.json().catch(() => ({}));
            if (!response.ok || !result.history_id || !result.recipes || result.recipes.length < 1) throw new Error(typeof result.detail === "string" ? result.detail : "Die Rezeptideen konnten nicht erstellt werden.");
            const round: Iteration = { prompt: text, recipes: result.recipes, detected_ingredients: result.detected_ingredients ?? [], photo_count: photos.length, forge: result.forge ?? null };
            // „Weitere Ideen“ ergänzt im Backend immer die letzte Runde.
            const nextIterations = kind === "more" ? history.map((entry, index) => index === history.length - 1 ? { ...entry, recipes: [...entry.recipes, ...result.recipes!] } : entry) : kind === "new" ? [round] : [...history, round];
            setHistory(nextIterations);
            setCurrentSessionId(result.history_id);
            success();
            if (kind === "new") {
                setActiveIteration(0);
                window.scrollTo({ top: 0, behavior: reduceMotion ? "auto" : "smooth" });
            }
            if (kind === "refine") {
                // Wer beim Warten eine ältere Runde aufgeklappt hat, wird zur neuen zurückgebracht.
                setActiveIteration(nextIterations.length - 1);
                scrollToRound(nextIterations.length - 1, true);
            }
            if (kind !== "more") { setPrompt(""); setImages([]); }
            if (kind === "new") setForgeFit({ state: "off" });
        } catch (caught) {
            warn();
            // Alles zugeklappt lassen: So rücken Eingabefeld und Meldung genau dorthin, wo die Runde entstehen sollte.
            if (kind === "refine") setActiveIteration(-1);
            setNotice({ message: caught instanceof Error ? caught.message : "Die Rezeptideen konnten nicht erstellt werden.", at: kind === "more" ? "more" : "composer", tone: "error", retryable: true });
        } finally {
            setPending(null);
        }
    }

    /** Die Suche liegt schon im Verlauf – deshalb ohne Rückfrage, aber mit „Zurück“ für Fehltipper. */
    function startOver() {
        tick();
        const snapshot = { history, activeIteration, currentSessionId };
        setHistory([]); setActiveIteration(-1); setCurrentSessionId(null); setNotice(null);
        window.scrollTo({ top: 0, behavior: reduceMotion ? "auto" : "smooth" });
        showToast("Suche im Verlauf gespeichert", <button type="button" className={toastActionClass} onClick={() => {
            tick();
            setHistory(snapshot.history); setActiveIteration(snapshot.activeIteration); setCurrentSessionId(snapshot.currentSessionId);
            hideToast();
        }}>Zurück</button>);
    }

    function toggleRound(index: number) {
        tick();
        const opening = index !== activeIteration;
        setActiveIteration(opening ? index : -1);
        if (opening) scrollToRound(index, true);
    }

    function openSuggestion(iteration: Iteration, index: number) {
        tick();
        sessionStorage.setItem("crave_selected_suggestion", JSON.stringify(iteration.recipes[index]));
        router.push("/suggestions/auswahl");
    }

    /** Beim Ankreuzen fragt Crave Forge sofort: So sieht man, wonach gesucht wird, bevor es losgeht. */
    async function toggleForgeFit() {
        tick();
        if (notice?.at === "composer") setNotice(null);
        if (forgeFit.state === "on" || forgeFit.state === "loading") { setForgeFit({ state: "off" }); return; }
        setForgeFit({ state: "loading" });
        try {
            const open = await forgeRemaining();
            setForgeFit((current) => current.state !== "loading" ? current
                : open.remaining ? { state: "on", open } : { state: "error", message: "In Forge sind noch keine Tagesziele hinterlegt." });
        } catch (caught) {
            warn();
            setForgeFit((current) => current.state !== "loading" ? current : { state: "error", message: caught instanceof Error ? caught.message : "Forge ist gerade nicht erreichbar." });
        }
    }

    function changePrompt(value: string) {
        setPrompt(value);
        if (notice?.at === "composer") setNotice(null);
    }

    function applyExample(example: string) {
        tick();
        changePrompt(example);
    }

    const composerProps = {
        value: prompt, onChange: changePrompt, images, onImagesChange: setImages,
        onError: (message: string, tone: Notice["tone"] = "error") => setNotice({ message, at: "composer", tone }),
    };

    const view = !hasRestoredSession ? "boot"
        : historyToLoad ? (notice?.at === "history" ? "history-error" : "loading")
            : history.length === 0 ? "start" : "results";
    const ideaCount = history.reduce((sum, round) => sum + round.recipes.length, 0);
    const rounds = pending?.kind === "refine" ? [...history.map((round, index) => ({ index, round })), { index: history.length, round: null }] : history.map((round, index) => ({ index, round }));

    return <MotionConfig reducedMotion="user">
        <main className="flex-1 bg-linen">
            <div className="mx-auto w-full max-w-2xl px-5 pt-6 pb-[calc(8rem+env(safe-area-inset-bottom))] sm:px-8 sm:pt-12">
                <div className="flex h-10 items-center justify-between">
                    <AnimatePresence mode="wait" initial={false}>
                        <motion.p key={view === "start" ? "start" : "search"} initial={{ opacity: 0, y: 4 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -4 }} transition={{ duration: 0.18 }} className={eyebrow}>
                            {view === "boot" ? "" : view === "start" ? "WORAUF HAST DU LUST?" : "DEINE SUCHE"}
                        </motion.p>
                    </AnimatePresence>
                    <div className="-mr-2 flex items-center gap-0.5">
                        <AnimatePresence initial={false}>
                            {view === "results" && <motion.button key="restart" type="button" onClick={startOver} disabled={pending !== null}
                                initial={{ opacity: 0, scale: 0.9 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.9 }} transition={{ duration: 0.18 }} className={headerAction}>
                                <RotateCcw size={16} strokeWidth={2} aria-hidden="true" />Neue Suche
                            </motion.button>}
                        </AnimatePresence>
                        <Link href="/history" onClick={tick} className={headerAction}><History size={16} strokeWidth={2} aria-hidden="true" />Verlauf</Link>
                    </div>
                </div>

                <AnimatePresence mode="wait">
                    {view === "start" && <motion.section key="start" exit={leave}>
                        <motion.h1 {...rise(0)} className="mt-1 text-[2.5rem] leading-[1.04] font-semibold tracking-[-0.05em] text-balance text-espresso sm:text-5xl">Sag Crave, wie sich dein Essen anfühlen soll.</motion.h1>
                        <motion.p {...rise(1)} className="mt-3 max-w-md text-sm leading-6 text-bark sm:text-base sm:leading-7">Beschreibe deinen Wunsch oder fotografiere, was du im Kühlschrank hast.</motion.p>
                        <motion.div {...rise(2)} className="mt-7">
                            <SuggestionComposer {...composerProps} onSubmit={() => submit("new")} isLoading={pending?.kind === "new"} allowEmpty={forgeFit.state === "on"} disabled={forgeFit.state === "loading"}
                                placeholder={forgeFit.state === "on" ? "Optional genauer: z. B. warm, schnell, mit Reis…" : "z. B. etwas Warmes, Cremiges mit viel Gemüse…"}
                                submitLabel="2 Ideen finden" loadingLabel="Ideen entstehen…" label="Deinen Essenswunsch beschreiben" />
                        </motion.div>
                        <AnimatePresence initial={false}>
                            {hasForge && <motion.div key="forge-fit" {...grow} className="overflow-hidden">
                                <ForgeFitCheck fit={forgeFit} onToggle={toggleForgeFit} disabled={pending !== null} />
                            </motion.div>}
                        </AnimatePresence>
                        <NoticeSlot notice={notice} at="composer" onRetry={() => submit("new")} />
                        <AnimatePresence initial={false}>
                            {pending?.kind === "new"
                                ? <motion.div key="thinking" {...grow} className="-mx-3 overflow-hidden px-3">
                                    <div className="pt-8 pb-4">
                                        <ThinkingStatus steps={pending.photoCount ? thinkingSteps.photos : pending.forge ? thinkingSteps.forge : thinkingSteps.text} />
                                        <div className="mt-4 grid gap-3 sm:grid-cols-2"><CardSkeletons /></div>
                                    </div>
                                </motion.div>
                                : <motion.div key="examples" {...grow} className="-mx-1 overflow-hidden px-1">
                                    <ul className="flex flex-wrap gap-2 pt-5 pb-1" aria-label="Beispiele">
                                        {examplePrompts.map((example, index) => <motion.li key={example} initial={{ opacity: 0, scale: 0.9 }} animate={{ opacity: 1, scale: 1 }} transition={{ type: "spring", stiffness: 480, damping: 30, delay: 0.22 + index * 0.04 }}>
                                            <button type="button" onClick={() => applyExample(example)} aria-pressed={prompt === example}
                                                className={`min-h-9 rounded-full px-3.5 py-1.5 text-xs font-medium ring-1 transition select-none active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-caramel/40 ${prompt === example ? "bg-caramel/10 text-espresso ring-caramel/40" : "bg-white/60 text-bark ring-espresso/[0.08] hover:bg-white hover:text-espresso"}`}>
                                                {example}
                                            </button>
                                        </motion.li>)}
                                    </ul>
                                </motion.div>}
                        </AnimatePresence>
                    </motion.section>}

                    {view === "results" && <motion.section key="results" initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} exit={leave} transition={{ duration: 0.45, ease }}>
                        <h1 className="mt-1 text-[2rem] leading-[1.1] font-semibold tracking-[-0.045em] text-balance text-espresso sm:text-4xl">{roundTitle(history[0])}</h1>
                        <p className="mt-3 h-5 text-sm text-bark" aria-live="polite">{plural(history.length, "Runde", "Runden")} · {plural(ideaCount, "Idee", "Ideen")}</p>

                        <ol className="mt-8">
                            {rounds.map(({ index, round }) => {
                                const isLast = index === history.length - 1;
                                return <RoundEntry key={index} index={index} round={round} pending={round ? null : pending} isOpen={index === activeIteration}
                                    onToggle={() => toggleRound(index)} onOpenRecipe={(recipeIndex) => round && openSuggestion(round, recipeIndex)}>
                                    {round && isLast && <>
                                        {pending?.kind === "more" && <div className="mt-3 grid gap-3 sm:grid-cols-2"><CardSkeletons /></div>}
                                        <motion.button type="button" onClick={() => submit("more")} disabled={pending !== null} whileTap={pending ? undefined : { scale: 0.95 }}
                                            className="mt-4 -ml-3 inline-flex min-h-10 items-center gap-1.5 rounded-full px-3 py-2 text-sm font-semibold text-caramel transition-colors hover:bg-caramel/10 active:bg-caramel/15 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-caramel/40 disabled:opacity-50">
                                            {pending?.kind === "more" ? <LoadingIndicator label="Weitere Ideen entstehen…" /> : <><Plus size={16} strokeWidth={2.5} aria-hidden="true" />2 weitere Ideen</>}
                                        </motion.button>
                                        <NoticeSlot notice={notice} at="more" onRetry={() => submit("more")} />
                                    </>}
                                </RoundEntry>;
                            })}

                            <motion.li {...rise(Math.min(rounds.length, 4))} className="relative pl-10">
                                <span className="absolute top-0.5 left-0 grid h-7 w-7 place-items-center rounded-full bg-white text-caramel ring-1 ring-caramel/40" aria-hidden="true"><Plus size={14} strokeWidth={2.5} /></span>
                                <p className="pt-1.5 text-[11px] font-semibold tracking-[0.14em] text-bark/70">NÄCHSTE RUNDE</p>
                                <p className="mt-1 text-sm leading-6 text-bark">Verfeinere die Suche – Crave berücksichtigt alle bisherigen Wünsche.</p>
                                <div className="mt-4">
                                    <SuggestionComposer {...composerProps} size="compact" onSubmit={() => submit("refine")} isLoading={pending?.kind === "refine"} disabled={pending?.kind === "more"}
                                        placeholder="z. B. aber bitte High Protein" submitLabel="Neue Runde" loadingLabel="Entsteht…" label="Wunsch für die nächste Runde" />
                                </div>
                                <NoticeSlot notice={notice} at="composer" onRetry={() => submit("refine")} />
                            </motion.li>
                        </ol>
                    </motion.section>}

                    {view === "loading" && <ResultsSkeleton key="loading" />}

                    {view === "history-error" && <motion.section key="history-error" initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} exit={leave} transition={{ duration: 0.4, ease }}>
                        <NoticeSlot notice={notice} at="history" onRetry={() => { setNotice(null); setHistoryAttempt((attempt) => attempt + 1); }} />
                        <Link href="/" onClick={tick} className="mt-4 inline-flex rounded-full px-4 py-2 text-sm font-semibold text-caramel transition hover:bg-caramel/10 active:scale-95 active:bg-caramel/15">Stattdessen neu suchen</Link>
                    </motion.section>}
                </AnimatePresence>
            </div>
            <Toast toast={toast} onDismiss={hideToast} />
        </main>
    </MotionConfig>;
}

/** Eine Runde auf der Zeitleiste. Ohne `round` entsteht sie gerade noch – gleicher Key, damit sie an Ort und Stelle fertig wird. */
function RoundEntry({ index, round, pending, isOpen, onToggle, onOpenRecipe, children }: {
    index: number; round: Iteration | null; pending: Pending | null; isOpen: boolean; onToggle: () => void; onOpenRecipe: (recipeIndex: number) => void; children?: ReactNode;
}) {
    const title = round ? (round.prompt ? `„${round.prompt}“` : roundTitle(round)) : pending?.prompt ? `„${pending.prompt}“` : pending?.photoCount ? "Aus deinen Fotos" : "Passend zu deinen offenen Nährwerten";
    const withPhotos = round ? Boolean(round.photo_count) : Boolean(pending?.photoCount);
    return <motion.li id={`round-${index}`} {...rise(Math.min(index, 4))} className="relative scroll-mt-24 pb-9 pl-10">
        <span className="absolute top-9 bottom-0 left-[13.5px] w-px bg-espresso/10" aria-hidden="true" />
        <RoundDot number={index + 1} state={!round ? "pending" : isOpen ? "active" : "idle"} />

        <button type="button" onClick={onToggle} disabled={!round} aria-expanded={isOpen} aria-controls={`round-panel-${index}`}
            className="group flex w-full items-start justify-between gap-4 rounded-2xl text-left transition-transform select-none [-webkit-touch-callout:none] active:scale-[0.99] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-caramel/40 disabled:active:scale-100">
            <span className="min-w-0">
                <span className="block pt-1.5 text-[11px] font-semibold tracking-[0.14em] text-bark/70">RUNDE {index + 1}{round && ` · ${plural(round.recipes.length, "IDEE", "IDEEN")}`}</span>
                <span className={`mt-1 flex items-center gap-2 text-lg leading-snug font-semibold tracking-[-0.02em] transition-colors duration-200 ${isOpen ? "text-espresso" : "text-bark group-hover:text-espresso"}`}>
                    {withPhotos && <Camera size={17} strokeWidth={2} className="shrink-0 text-caramel" aria-label="Mit Fotos" />}
                    <span className="truncate">{title}</span>
                </span>
            </span>
            {round && <ChevronDown size={18} strokeWidth={2.25} className={`mt-6 shrink-0 text-bark/60 transition-transform duration-300 ${isOpen ? "rotate-180" : ""}`} aria-hidden="true" />}
        </button>

        <AnimatePresence initial={false}>
            {isOpen && <motion.div key="panel" id={`round-panel-${index}`} {...grow} className="-mx-3 -mb-6 overflow-hidden px-3 pb-6">
                {round ? <>
                    <DetectedIngredients items={round.detected_ingredients ?? []} />
                    {round.forge?.remaining && <p className="mt-3 flex items-start gap-1.5 text-xs leading-5 text-bark">
                        <Scale size={13} strokeWidth={2.25} className="mt-1 shrink-0 text-caramel" aria-hidden="true" />
                        <span>Um {round.forge.time} Uhr laut Forge noch offen: <span className="text-espresso tabular-nums">{openNumbersText(round.forge.remaining)}</span></span>
                    </p>}
                    <ul className="mt-4 grid gap-3 sm:grid-cols-2">
                        {round.recipes.map((recipe, recipeIndex) => <motion.li key={`${recipe.title}-${recipeIndex}`} initial={{ opacity: 0, y: 16, scale: 0.98 }} animate={{ opacity: 1, y: 0, scale: 1 }} transition={{ duration: 0.5, ease, delay: 0.06 + (recipeIndex % 2) * 0.08 }}>
                            <SuggestionCard recipe={recipe} onOpen={() => onOpenRecipe(recipeIndex)} />
                        </motion.li>)}
                    </ul>
                    {children}
                </> : <>
                    <div className="mt-4"><ThinkingStatus steps={pending?.photoCount ? thinkingSteps.photos : pending?.forge ? thinkingSteps.forge : thinkingSteps.refine} /></div>
                    <div className="mt-4 grid gap-3 sm:grid-cols-2"><CardSkeletons /></div>
                </>}
            </motion.div>}
        </AnimatePresence>
    </motion.li>;
}

function RoundDot({ number, state }: { number: number; state: "pending" | "active" | "idle" }) {
    const look = state === "active" ? "bg-caramel text-white shadow-[0_6px_14px_-6px_rgba(153,97,48,0.8)]"
        : state === "pending" ? "bg-cream text-caramel ring-1 ring-caramel/40"
            : "bg-white text-bark ring-1 ring-espresso/15";
    return <span className="absolute top-0.5 left-0 grid h-7 w-7 place-items-center" aria-hidden="true">
        {state === "pending" && <span className="absolute inset-0 rounded-full bg-caramel/25 motion-safe:animate-ping" />}
        {/* Neuer Key, sobald die Runde fertig ist: Der Punkt „ploppt“ einmal. */}
        <motion.span key={state === "pending" ? "pending" : "done"} initial={{ scale: state === "pending" ? 0.5 : 0.7 }} animate={{ scale: 1 }} transition={{ type: "spring", stiffness: 520, damping: 16 }}
            className={`relative grid h-7 w-7 place-items-center rounded-full text-xs font-semibold tabular-nums transition-colors duration-300 ${look}`}>{number}</motion.span>
    </span>;
}

function SuggestionCard({ recipe, onOpen }: { recipe: Suggestion; onOpen: () => void }) {
    const type = recipeTypeInfo(recipe.recipe_type);
    const Icon = type.icon;
    return <button type="button" onClick={onOpen}
        className="group flex h-full w-full flex-col rounded-[1.5rem] bg-white p-5 text-left shadow-[0_1px_2px_rgba(66,52,33,0.05),0_14px_36px_-24px_rgba(66,52,33,0.4)] ring-1 ring-espresso/[0.06] transition duration-200 select-none [-webkit-touch-callout:none] hover:-translate-y-0.5 hover:shadow-[0_1px_2px_rgba(66,52,33,0.05),0_22px_40px_-22px_rgba(66,52,33,0.45)] hover:ring-caramel/30 active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-caramel/50">
        <div className="flex items-center justify-between gap-3">
            <span className="flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-caramel"><Icon size={13} strokeWidth={2.25} aria-hidden="true" />{type.label}</span>
                <ApplianceBadge appliance={recipe.appliance} size="sm" />
                <OvernightBadge details={recipe.details} className="py-0.5 text-[10px]" />
            </span>
            <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-linen text-bark transition-colors group-hover:bg-caramel group-hover:text-white group-active:bg-caramel group-active:text-white" aria-hidden="true"><ArrowUpRight size={15} strokeWidth={2.25} /></span>
        </div>
        <h3 className="mt-3 text-lg leading-snug font-semibold tracking-[-0.03em] text-balance text-espresso">{recipe.title}</h3>
        <p className="mt-2 line-clamp-2 text-sm leading-6 text-bark">{recipe.description}</p>
        <div className="mt-auto pt-5">
            <NutritionLine calories={recipe.calories} protein={recipe.protein_g} className="border-t border-espresso/[0.07] pt-4 text-[15px]" />
            <dl className="mt-2 flex flex-wrap gap-x-4 gap-y-1.5 text-xs text-bark">
                <div className="inline-flex items-center gap-1"><dt className="sr-only">Zeit</dt><Clock3 size={13} strokeWidth={2.25} className="text-caramel" aria-hidden="true" /><dd className="font-medium text-espresso">{formatDuration(recipe.total_time_minutes)}</dd></div>
                <div><dt className="sr-only">Schwierigkeit</dt><dd>{DIFFICULTY_LABELS[recipe.difficulty] ?? recipe.difficulty}</dd></div>
            </dl>
        </div>
    </button>;
}

function CardSkeletons() {
    return <>{[0, 1].map((item) => <motion.div key={item} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.35, ease, delay: item * 0.08 }}
        className="flex min-h-52 flex-col rounded-[1.5rem] bg-white/70 p-5 ring-1 ring-espresso/[0.06]" aria-hidden="true">
        <div className="flex flex-1 flex-col motion-safe:animate-shimmer" style={{ animationDelay: `${item * 0.2}s` }}>
            <div className="h-3 w-20 rounded-full bg-espresso/[0.07]" />
            <div className="mt-4 h-5 w-4/5 rounded-full bg-espresso/[0.07]" />
            <div className="mt-3 h-3 w-full rounded-full bg-espresso/[0.05]" />
            <div className="mt-2 h-3 w-2/3 rounded-full bg-espresso/[0.05]" />
            <div className="mt-auto h-3 w-1/2 rounded-full bg-espresso/[0.05]" />
        </div>
    </motion.div>)}</>;
}

/** Wechselnder Status statt drei Punkten, die sich ewig drehen. Bleibt am Ende auf dem letzten Schritt stehen. */
function ThinkingStatus({ steps }: { steps: string[] }) {
    const [step, setStep] = useState(0);
    useEffect(() => {
        if (step >= steps.length - 1) return;
        const timer = window.setTimeout(() => setStep(step + 1), THINKING_STEP_MS);
        return () => window.clearTimeout(timer);
    }, [step, steps.length]);
    return <p className="flex items-center gap-2.5 text-sm font-medium text-bark" role="status">
        <span className="flex items-end gap-1" aria-hidden="true">
            {[0, 1, 2].map((dot) => <motion.span key={dot} className="h-1.5 w-1.5 rounded-full bg-caramel" animate={{ y: [0, -4, 0], opacity: [0.45, 1, 0.45] }} transition={{ duration: 0.72, repeat: Infinity, delay: dot * 0.12, ease: "easeInOut" }} />)}
        </span>
        <span className="sr-only">Crave sucht Ideen für dich…</span>
        <span className="relative block h-5 min-w-0 flex-1 overflow-hidden" aria-hidden="true">
            <AnimatePresence mode="wait" initial={false}>
                <motion.span key={step} initial={{ y: 12, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: -12, opacity: 0 }} transition={{ duration: 0.26, ease }} className="block truncate">{steps[step]}</motion.span>
            </AnimatePresence>
        </span>
    </p>;
}

/** Eine echte Checkbox: Crave holt sich aus Forge, was heute noch offen ist, und schlägt Passendes vor. Der Text darüber konkretisiert. */
function ForgeFitCheck({ fit, onToggle, disabled }: { fit: ForgeFit; onToggle: () => void; disabled: boolean }) {
    const checked = fit.state === "on" || fit.state === "loading";
    const detail = fit.state === "on" && fit.open.remaining ? `Heute noch offen: ${openNumbersText(fit.open.remaining)}`
        : fit.state === "loading" ? "Fragt Forge…" : fit.state === "error" ? fit.message : "Crave holt sich kcal und Makros, die heute in Forge noch offen sind.";
    return <label className={`mt-4 flex cursor-pointer items-start gap-3 rounded-2xl px-1 py-1 select-none ${disabled ? "pointer-events-none opacity-60" : ""}`}>
        <input type="checkbox" checked={checked} onChange={onToggle} disabled={disabled} className="peer sr-only" />
        <span aria-hidden="true" className={`mt-0.5 grid h-5 w-5 shrink-0 place-items-center rounded-md ring-1 transition-colors duration-200 peer-focus-visible:ring-4 peer-focus-visible:ring-caramel/25 ${checked ? "bg-caramel text-white ring-caramel" : "bg-white text-transparent ring-espresso/20"}`}>
            <Check size={14} strokeWidth={3} />
        </span>
        <span className="min-w-0">
            <span className="block text-sm font-semibold text-espresso">Passend zu meinen offenen Nährwerten</span>
            <span className={`mt-0.5 block text-xs leading-5 ${fit.state === "error" ? "text-red-700" : "text-bark"} ${fit.state === "on" ? "tabular-nums" : ""}`} aria-live="polite">{detail}</span>
        </span>
    </label>;
}

function DetectedIngredients({ items }: { items: string[] }) {
    if (!items.length) return null;
    return <ul className="mt-3 flex flex-wrap items-center gap-1.5" aria-label="Auf deinen Fotos erkannt">
        <li className="mr-1 inline-flex items-center gap-1 text-xs font-medium text-bark" aria-hidden="true"><Camera size={13} strokeWidth={2.25} />Erkannt:</li>
        {items.map((item, index) => <motion.li key={item} initial={{ opacity: 0, scale: 0.7 }} animate={{ opacity: 1, scale: 1 }} transition={{ type: "spring", stiffness: 520, damping: 26, delay: 0.05 + Math.min(index, 12) * 0.035 }}
            className="rounded-full bg-cream/80 px-2.5 py-0.5 text-xs text-espresso">{item}</motion.li>)}
    </ul>;
}

/** Meldung an der Stelle `at`. „Erneut versuchen“ ruft die Aktion erst beim Tippen auf – mit dem dann aktuellen Stand. */
function NoticeSlot({ notice, at, onRetry }: { notice: Notice | null; at: Notice["at"]; onRetry: () => void }) {
    return <AnimatePresence initial={false}>
        {notice?.at === at && <NoticeBox key="notice" notice={notice} onRetry={notice.retryable ? onRetry : undefined} />}
    </AnimatePresence>;
}

function NoticeBox({ notice, onRetry }: { notice: Notice; onRetry?: () => void }) {
    const isHint = notice.tone === "hint";
    return <motion.div {...grow} className="overflow-hidden">
        <div role={isHint ? "status" : "alert"} className={`mt-4 flex items-center justify-between gap-3 rounded-2xl py-2.5 pr-2.5 pl-4 text-sm ${isHint ? "bg-cream/80 text-bark" : "bg-red-50 text-red-800"}`}>
            <p className="py-1 font-medium">{notice.message}</p>
            {onRetry && <button type="button" onClick={() => { tick(); onRetry(); }}
                className="shrink-0 rounded-full bg-white px-3.5 py-2 text-xs font-semibold text-red-800 ring-1 ring-red-200 transition active:scale-95">Erneut versuchen</button>}
        </div>
    </motion.div>;
}

function ResultsSkeleton() {
    return <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0, transition: { duration: 0.15 } }} transition={{ duration: 0.3, delay: 0.15 }} role="status" aria-label="Suche wird geladen…">
        <div className="motion-safe:animate-shimmer" aria-hidden="true">
            <div className="mt-2 h-8 w-4/5 rounded-full bg-espresso/[0.08]" />
            <div className="mt-4 h-3 w-1/3 rounded-full bg-espresso/[0.06]" />
            <div className="mt-10 flex items-start gap-3">
                <span className="h-7 w-7 shrink-0 rounded-full bg-espresso/[0.08]" />
                <div className="flex-1 pt-1.5">
                    <div className="h-2.5 w-28 rounded-full bg-espresso/[0.07]" />
                    <div className="mt-2.5 h-5 w-3/5 rounded-full bg-espresso/[0.08]" />
                </div>
            </div>
            <div className="mt-5 ml-10 grid gap-3 sm:grid-cols-2">
                {[0, 1].map((item) => <div key={item} className="h-52 rounded-[1.5rem] bg-white ring-1 ring-espresso/[0.06]" />)}
            </div>
        </div>
    </motion.div>;
}
