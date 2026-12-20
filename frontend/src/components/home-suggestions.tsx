"use client";

import Image from "next/image";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { MouseEvent, ReactNode, useEffect, useLayoutEffect, useRef, useState } from "react";
import { AnimatePresence, MotionConfig, animate, motion, useReducedMotion, type Transition } from "framer-motion";
import { ArrowUpRight, Camera, Check, ChevronDown, Clock3, History, Moon, Plus, RotateCcw, Scale, type LucideIcon } from "lucide-react";

import { applianceLabels } from "@/components/appliance-badge";
import { LoadingIndicator } from "@/components/loading-indicator";
import { NutritionLine } from "@/components/nutrition-panel";
import { MIN_PROMPT_LENGTH, SuggestionComposer } from "@/components/suggestion-composer";
import { Toast, toastActionClass, useToast } from "@/components/toast";
import { apiUrl } from "@/lib/api";
import { formatDuration } from "@/lib/duration";
import { forgeAvailable, forgeRemaining, openNumbersText, type ForgeOpen } from "@/lib/forge";
import { dive, pop, success, tick, warn } from "@/lib/haptics";
import { DIFFICULTY_LABELS, needsOvernight } from "@/lib/recipe-details";
import { recipeTypeInfo } from "@/lib/recipe-types";
import { clearSuggestionChat } from "@/components/recipe-edit-chat";

type Suggestion = { title: string; description: string; recipe_type: string; total_time_minutes: number; calories: number; protein_g: number; carbs_g: number; fat_g: number; tags: string[]; servings: number; difficulty: string; ingredients: { name: string; amount: number; unit: string }[]; instructions: string[]; details: Record<string, unknown>; is_ai_generated: boolean; image_data: string | null; appliance?: string; emoji?: string | null };
type Iteration = { prompt: string; recipes: Suggestion[]; detected_ingredients?: string[]; photo_count?: number; forge?: ForgeOpen | null };
type SearchHistory = { id: string; title: string; created_at: string; updated_at: string; iteration_count: number };
type SearchHistoryDetail = SearchHistory & { iterations: Iteration[] };
type StoredSuggestionSession = { history: Iteration[]; activeIteration: number; currentSessionId: string | null };
type RequestKind = "new" | "refine" | "more";
type Pending = { kind: RequestKind; prompt: string; photos: string[]; forge: boolean };
/** Die Checkbox „Passend zu meinen offenen Nährwerten“: Was Forge gerade als offen meldet. */
type ForgeFit = { state: "off" } | { state: "loading" } | { state: "on"; open: ForgeOpen } | { state: "error"; message: string };
/** `at`: wo die Meldung erscheint – direkt bei der Aktion, die sie ausgelöst hat. */
type Notice = { message: string; at: "composer" | "more" | "history"; tone: "error" | "hint"; retryable?: boolean };
type Point = { x: number; y: number };
/** Wo der Wunsch im Eingabefeld stand – in Seitenkoordinaten, damit Scrollen dazwischen nichts verschiebt. */
type Flight = { x: number; y: number; size: number; lineHeight: number };

const suggestionSessionKey = "crave_suggestion_session";
const examplePrompts = ["Etwas Warmes für einen kalten Abend", "Schnell & proteinreich", "Etwas Cremiges mit Pasta", "Gemütliches Sonntagsessen", "Leichtes Abendessen unter 30 Minuten", "Was Knuspriges mit Kichererbsen"];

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
/** Abstand, mit dem die zweite Karte nach der ersten auf den Tisch kommt (Sekunden). */
const CARD_STAGGER = 0.14;
/** Der Teller ploppt kurz nach seiner Karte – die Haptik tickt im selben Moment. */
const PLATE_DELAY = 0.12;
/** So lange läuft die Welle vom Finger aus, bevor die Rezeptseite übernimmt. */
const DIVE_MS = 420;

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

function pendingTitle(pending: Pending) {
    return pending.prompt || (pending.photos.length ? "Aus deinen Fotos" : "Passend zu deinen offenen Nährwerten");
}

const plural = (count: number, one: string, many: string) => `${count} ${count === 1 ? one : many}`;

function measureField(field: HTMLTextAreaElement | null): Flight | null {
    if (!field) return null;
    const rect = field.getBoundingClientRect();
    const style = window.getComputedStyle(field);
    const size = parseFloat(style.fontSize);
    return { x: rect.left + parseFloat(style.paddingLeft) + window.scrollX, y: rect.top + parseFloat(style.paddingTop) + window.scrollY, size, lineHeight: parseFloat(style.lineHeight) || size * 1.5 };
}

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
    const [flight, setFlight] = useState<Flight | null>(null);
    const [diveFrom, setDiveFrom] = useState<Point | null>(null);
    const fieldRef = useRef<HTMLTextAreaElement>(null);
    const scrollTimer = useRef<number | null>(null);
    const timers = useRef<number[]>([]);
    const historyToLoad = searchParams.get("history");

    useEffect(() => {
        const scheduled = timers.current;
        return () => {
            if (scrollTimer.current) window.clearTimeout(scrollTimer.current);
            scheduled.forEach((timer) => window.clearTimeout(timer));
        };
    }, []);

    // Die Rezeptseite liegt schon bereit, wenn die Welle sie aufdeckt.
    useEffect(() => { router.prefetch("/suggestions/auswahl"); }, [router]);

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

    function later(run: () => void, ms: number) {
        timers.current.push(window.setTimeout(run, ms));
    }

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
        // Gemessen wird, bevor das Feld verschwindet: Von dort fliegt der Wunsch in die Überschrift.
        if (kind === "new") setFlight(text && !reduceMotion ? measureField(fieldRef.current) : null);
        setPending({ kind, prompt: text, photos, forge: fitForge || (kind !== "new" && history.some((round) => round.forge)) });
        // Tastatur schließen: Dann sieht man, wie die Ideen entstehen.
        if (kind !== "more" && document.activeElement instanceof HTMLElement) document.activeElement.blur();
        // Die Suche beginnt sofort als Runde 1 – die Ideen entstehen dort, wo sie gleich liegen werden.
        if (kind === "new") { setActiveIteration(0); window.scrollTo({ top: 0, behavior: reduceMotion ? "auto" : "smooth" }); }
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
            // Wie Teller, die nacheinander auf den Tisch kommen: ein Puls, wenn jeder Teller ploppt.
            result.recipes.forEach((_, index) => later(pop, (PLATE_DELAY + index * CARD_STAGGER) * 1000));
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
            // Bei einer neuen Suche geht es zurück zum Start – Text und Fotos stehen noch im Feld.
            if (kind !== "more") setActiveIteration(-1);
            if (kind === "new") setFlight(null);
            setNotice({ message: caught instanceof Error ? caught.message : "Die Rezeptideen konnten nicht erstellt werden.", at: kind === "more" ? "more" : "composer", tone: "error", retryable: true });
        } finally {
            setPending(null);
        }
    }

    /** Die Suche liegt schon im Verlauf – deshalb ohne Rückfrage, aber mit „Zurück“ für Fehltipper. */
    function startOver() {
        tick();
        const snapshot = { history, activeIteration, currentSessionId };
        setHistory([]); setActiveIteration(-1); setCurrentSessionId(null); setNotice(null); setFlight(null);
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

    /** Eine warme Welle läuft vom Finger aus über die Seite, dann übernimmt das Rezept. */
    function openSuggestion(recipe: Suggestion, from: Point) {
        if (diveFrom) return;
        dive();
        sessionStorage.setItem("crave_selected_suggestion", JSON.stringify(recipe));
        clearSuggestionChat();
        if (reduceMotion) { router.push("/suggestions/auswahl"); return; }
        setDiveFrom(from);
        later(() => router.push("/suggestions/auswahl"), DIVE_MS);
        // Bleibt die Seite doch stehen (etwa offline), gibt die Welle sie wieder frei.
        later(() => setDiveFrom(null), 2400);
    }

    /** Beim Ankreuzen fragt Crave Forge sofort: So sieht man, wonach gesucht wird, bevor es losgeht. */
    async function toggleForgeFit() {
        tick();
        if (notice?.at === "composer") setNotice(null);
        if (forgeFit.state === "on" || forgeFit.state === "loading") { setForgeFit({ state: "off" }); return; }
        setForgeFit({ state: "loading" });
        try {
            const open = await forgeRemaining();
            if (open.remaining) success(); else warn();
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

    const composerProps = {
        value: prompt, onChange: changePrompt, images, onImagesChange: setImages,
        onError: (message: string, tone: Notice["tone"] = "error") => setNotice({ message, at: "composer", tone }),
    };

    const view = !hasRestoredSession ? "boot"
        : historyToLoad ? (notice?.at === "history" ? "history-error" : "loading")
            : history.length === 0 && pending?.kind !== "new" ? "start" : "results";
    const ideaCount = history.reduce((sum, round) => sum + round.recipes.length, 0);
    const summary = history.length ? `${plural(history.length, "Runde", "Runden")} · ${plural(ideaCount, "Idee", "Ideen")}` : "";
    const heading = history[0] ? roundTitle(history[0]) : pending ? pendingTitle(pending) : "";
    const rounds: { index: number; round: Iteration | null }[] = history.map((round, index) => ({ index, round }));
    if (pending && pending.kind !== "more") rounds.push({ index: history.length, round: null });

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
                            {view === "results" && history.length > 0 && <motion.button key="restart" type="button" onClick={startOver} disabled={pending !== null}
                                initial={{ opacity: 0, scale: 0.9 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.9 }} transition={{ duration: 0.18 }} className={headerAction}>
                                <RotateCcw size={16} strokeWidth={2} aria-hidden="true" />Neue Suche
                            </motion.button>}
                        </AnimatePresence>
                        <Link href="/history" onClick={tick} className={headerAction}><History size={16} strokeWidth={2} aria-hidden="true" />Verlauf</Link>
                    </div>
                </div>

                <AnimatePresence mode="wait">
                    {view === "start" && <motion.section key="start" exit={leave}>
                        <motion.h1 {...rise(0)} className="mt-1 font-display text-[2.6rem] leading-[1.04] font-semibold tracking-[-0.02em] text-balance text-espresso sm:text-5xl">Sag Crave, wie sich dein Essen anfühlen soll.</motion.h1>
                        <motion.p {...rise(1)} className="mt-3 max-w-md text-sm leading-6 text-bark sm:text-base sm:leading-7">Beschreibe deinen Wunsch oder fotografiere, was du im Kühlschrank hast.</motion.p>
                        <motion.div {...rise(2)} className="mt-7">
                            <SuggestionComposer {...composerProps} fieldRef={fieldRef} examples={forgeFit.state === "on" ? undefined : examplePrompts}
                                onSubmit={() => submit("new")} isLoading={pending?.kind === "new"} allowEmpty={forgeFit.state === "on"} disabled={forgeFit.state === "loading"}
                                placeholder="Optional genauer: z. B. warm, schnell, mit Reis…"
                                submitLabel="2 Ideen finden" loadingLabel="Ideen entstehen…" label="Deinen Essenswunsch beschreiben" />
                        </motion.div>
                        <AnimatePresence initial={false}>
                            {hasForge && <motion.div key="forge-fit" {...grow} className="overflow-hidden">
                                <ForgeFitCheck fit={forgeFit} onToggle={toggleForgeFit} disabled={pending !== null} />
                            </motion.div>}
                        </AnimatePresence>
                        <NoticeSlot notice={notice} at="composer" onRetry={() => submit("new")} />
                    </motion.section>}

                    {view === "results" && <motion.section key="results" exit={leave}>
                        <WishTitle from={flight} onLanded={setFlight}>{heading}</WishTitle>
                        <motion.p {...rise(1)} className="mt-3 h-5 text-sm text-bark" aria-live="polite">
                            <AnimatePresence mode="wait" initial={false}>
                                <motion.span key={summary} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -6 }} transition={{ duration: 0.22, ease }} className="block">{summary}</motion.span>
                            </AnimatePresence>
                        </motion.p>

                        <ol className="mt-8">
                            {rounds.map(({ index, round }) => {
                                const isLast = index === history.length - 1;
                                return <RoundEntry key={index} index={index} round={round} pending={round ? null : pending} isOpen={index === activeIteration}
                                    extraSlots={isLast && pending?.kind === "more" ? 2 : 0} onToggle={() => toggleRound(index)} onOpenRecipe={openSuggestion}>
                                    {round && isLast && <>
                                        <motion.button type="button" onClick={() => submit("more")} disabled={pending !== null} whileTap={pending ? undefined : { scale: 0.95 }}
                                            className="mt-4 -ml-3 inline-flex min-h-10 items-center gap-1.5 rounded-full px-3 py-2 text-sm font-semibold text-caramel transition-colors hover:bg-caramel/10 active:bg-caramel/15 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-caramel/40 disabled:opacity-50">
                                            {pending?.kind === "more" ? <LoadingIndicator label="Weitere Ideen entstehen…" /> : <><Plus size={16} strokeWidth={2.5} aria-hidden="true" />2 weitere Ideen</>}
                                        </motion.button>
                                        <NoticeSlot notice={notice} at="more" onRetry={() => submit("more")} />
                                    </>}
                                </RoundEntry>;
                            })}

                            {history.length > 0 && <motion.li key="next" {...rise(Math.min(rounds.length, 4) + 2)} className="relative pl-10">
                                <span className="absolute top-0.5 left-0 grid h-7 w-7 place-items-center rounded-full bg-white text-caramel ring-1 ring-caramel/40" aria-hidden="true"><Plus size={14} strokeWidth={2.5} /></span>
                                <p className="pt-1.5 text-[11px] font-semibold tracking-[0.14em] text-bark/70">NÄCHSTE RUNDE</p>
                                <p className="mt-1 text-sm leading-6 text-bark">Verfeinere die Suche – Crave berücksichtigt alle bisherigen Wünsche.</p>
                                <div className="mt-4">
                                    <SuggestionComposer {...composerProps} size="compact" onSubmit={() => submit("refine")} isLoading={pending?.kind === "refine"} disabled={pending?.kind === "more"}
                                        placeholder="z. B. aber bitte High Protein" submitLabel="Neue Runde" loadingLabel="Entsteht…" label="Wunsch für die nächste Runde" />
                                </div>
                                <NoticeSlot notice={notice} at="composer" onRetry={() => submit("refine")} />
                            </motion.li>}
                        </ol>
                    </motion.section>}

                    {view === "loading" && <ResultsSkeleton key="loading" />}

                    {view === "history-error" && <motion.section key="history-error" initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} exit={leave} transition={{ duration: 0.4, ease }}>
                        <NoticeSlot notice={notice} at="history" onRetry={() => { setNotice(null); setHistoryAttempt((attempt) => attempt + 1); }} />
                        <Link href="/" onClick={tick} className="mt-4 inline-flex rounded-full px-4 py-2 text-sm font-semibold text-caramel transition hover:bg-caramel/10 active:scale-95 active:bg-caramel/15">Stattdessen neu suchen</Link>
                    </motion.section>}
                </AnimatePresence>
            </div>
            <AnimatePresence>{diveFrom && <DiveWave key="dive" from={diveFrom} />}</AnimatePresence>
            <Toast toast={toast} onDismiss={hideToast} />
        </main>
    </MotionConfig>;
}

const titleClass = "mt-1 font-display text-[2.1rem] leading-[1.12] font-semibold tracking-[-0.015em] text-balance text-espresso sm:text-4xl";

/** Die Überschrift der Suche. Mit `from` fliegt der Wunsch aus dem Eingabefeld hierher und wächst dabei auf Titelgröße. */
function WishTitle({ from, onLanded, children }: { from: Flight | null; onLanded: (flight: null) => void; children: ReactNode }) {
    const ref = useRef<HTMLHeadingElement>(null);
    // Nur beim Erscheinen zählt, woher der Wunsch kommt – danach bleibt der Titel einfach stehen.
    const [flight] = useState(from);
    useLayoutEffect(() => {
        const element = ref.current;
        if (!flight || !element) return;
        const rect = element.getBoundingClientRect();
        const style = window.getComputedStyle(element);
        const scale = flight.size / parseFloat(style.fontSize);
        const lineHeight = parseFloat(style.lineHeight) || parseFloat(style.fontSize) * 1.12;
        const x = flight.x - (rect.left + window.scrollX);
        // Mitte der ersten Zeile auf Mitte der Feldzeile – so wirkt es, als hebe sich genau dieser Text ab.
        const y = flight.y + flight.lineHeight / 2 - (rect.top + window.scrollY + (lineHeight * scale) / 2);
        element.style.transformOrigin = "0 0";
        element.style.transform = `translate(${x}px, ${y}px) scale(${scale})`;
        const animation = animate(element, { x: [x, 0], y: [y, 0], scale: [scale, 1], opacity: [0.55, 1] }, { duration: 0.62, ease });
        animation.then(() => onLanded(null));
        return () => animation.stop();
    }, [flight, onLanded]);
    return flight
        ? <h1 ref={ref} className={titleClass}>{children}</h1>
        : <motion.h1 {...rise(0)} className={titleClass}>{children}</motion.h1>;
}

/** Eine Runde auf der Zeitleiste. Ohne `round` entsteht sie gerade – gleicher Key, damit die Platzhalter an Ort und Stelle zu Karten werden. */
function RoundEntry({ index, round, pending, isOpen, extraSlots, onToggle, onOpenRecipe, children }: {
    index: number; round: Iteration | null; pending: Pending | null; isOpen: boolean; extraSlots: number; onToggle: () => void; onOpenRecipe: (recipe: Suggestion, from: Point) => void; children?: ReactNode;
}) {
    const title = round ? (round.prompt ? `„${round.prompt}“` : roundTitle(round)) : pending ? (pending.prompt ? `„${pending.prompt}“` : pendingTitle(pending)) : "";
    const withPhotos = round ? Boolean(round.photo_count) : Boolean(pending?.photos.length);
    // Jeder Platz bleibt derselbe: erst Platzhalter, dann Karte. „Weitere Ideen“ hängt zwei Plätze an.
    const slots: (Suggestion | null)[] = round ? [...round.recipes, ...Array<null>(extraSlots).fill(null)] : [null, null];
    const steps = pending?.photos.length ? thinkingSteps.photos : pending?.forge ? thinkingSteps.forge : pending?.kind === "refine" ? thinkingSteps.refine : thinkingSteps.text;
    return <motion.li id={`round-${index}`} {...rise(Math.min(index, 4) + 2)} className="relative scroll-mt-24 pb-9 pl-10">
        <span className="absolute top-9 bottom-0 left-[13.5px] w-px bg-espresso/10" aria-hidden="true" />
        <RoundDot number={index + 1} state={!round ? "pending" : isOpen ? "active" : "idle"} />

        <button type="button" onClick={onToggle} disabled={!round} aria-expanded={isOpen} aria-controls={`round-panel-${index}`}
            className="group flex w-full items-start justify-between gap-4 rounded-2xl text-left transition-transform select-none [-webkit-touch-callout:none] active:scale-[0.99] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-caramel/40 disabled:active:scale-100">
            <span className="min-w-0">
                <span className="block pt-1.5 text-[11px] font-semibold tracking-[0.14em] text-bark/70">RUNDE {index + 1}{round && ` · ${plural(round.recipes.length, "IDEE", "IDEEN")}`}</span>
                <span className={`mt-1 flex items-center gap-2 font-display text-xl leading-snug font-semibold transition-colors duration-200 ${isOpen ? "text-espresso" : "text-bark group-hover:text-espresso"}`}>
                    {withPhotos && <Camera size={17} strokeWidth={2} className="shrink-0 text-caramel" aria-label="Mit Fotos" />}
                    <span className="truncate">{title}</span>
                </span>
            </span>
            {round && <ChevronDown size={18} strokeWidth={2.25} className={`mt-6 shrink-0 text-bark/60 transition-transform duration-300 ${isOpen ? "rotate-180" : ""}`} aria-hidden="true" />}
        </button>

        <AnimatePresence initial={false}>
            {isOpen && <motion.div key="panel" id={`round-panel-${index}`} {...grow} className="-mx-3 -mb-6 overflow-hidden px-3 pb-6">
                <AnimatePresence initial={false}>
                    {!round && <motion.div key="thinking" {...grow} className="overflow-hidden">
                        {pending && pending.photos.length > 0 && <PhotoScan photos={pending.photos} />}
                        <div className="pt-4"><ThinkingStatus steps={steps} /></div>
                    </motion.div>}
                </AnimatePresence>
                {round && <DetectedIngredients items={round.detected_ingredients ?? []} />}
                {round?.forge?.remaining && <p className="mt-3 flex items-start gap-1.5 text-xs leading-5 text-bark">
                    <Scale size={13} strokeWidth={2.25} className="mt-1 shrink-0 text-caramel" aria-hidden="true" />
                    <span>Um {round.forge.time} Uhr laut Forge noch offen: <span className="text-espresso tabular-nums">{openNumbersText(round.forge.remaining)}</span></span>
                </p>}
                <ul className="mt-4 grid gap-3 sm:grid-cols-2">
                    <AnimatePresence initial={false}>
                        {slots.map((recipe, slot) => {
                            const delay = (slot % 2) * CARD_STAGGER;
                            return <motion.li key={slot} className="grid" initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, transition: { duration: 0.18 } }} transition={{ duration: 0.35, ease, delay: (slot % 2) * 0.08 }}>
                                <AnimatePresence initial={false}>
                                    {recipe
                                        ? <motion.div key="card" className="[grid-area:1/1]" initial={{ opacity: 0, y: 12, scale: 0.96 }} animate={{ opacity: 1, y: 0, scale: 1 }} transition={{ type: "spring", stiffness: 340, damping: 28, delay }}>
                                            <SuggestionCard recipe={recipe} plateDelay={delay + PLATE_DELAY} onOpen={(from) => onOpenRecipe(recipe, from)} />
                                        </motion.div>
                                        : <motion.div key="skeleton" className="[grid-area:1/1]" exit={{ opacity: 0, scale: 0.98, transition: { duration: 0.2 } }}>
                                            <CardSkeleton offset={slot % 2} />
                                        </motion.div>}
                                </AnimatePresence>
                            </motion.li>;
                        })}
                    </AnimatePresence>
                </ul>
                {children}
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

function SuggestionCard({ recipe, plateDelay, onOpen }: { recipe: Suggestion; plateDelay: number; onOpen: (from: Point) => void }) {
    const type = recipeTypeInfo(recipe.recipe_type);
    const appliance = recipe.appliance && recipe.appliance in applianceLabels ? applianceLabels[recipe.appliance as keyof typeof applianceLabels].label : null;
    function open(event: MouseEvent<HTMLButtonElement>) {
        const rect = event.currentTarget.getBoundingClientRect();
        // Per Tastatur ausgelöst, gibt es keinen Finger: Dann beginnt die Welle in der Kartenmitte.
        onOpen(event.detail > 0 ? { x: event.clientX, y: event.clientY } : { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 });
    }
    return <button type="button" onClick={open}
        className="group flex h-full w-full flex-col rounded-[1.5rem] bg-white p-5 text-left shadow-[0_1px_2px_rgba(66,52,33,0.05),0_14px_36px_-24px_rgba(66,52,33,0.4)] ring-1 ring-espresso/[0.06] transition duration-200 select-none [-webkit-touch-callout:none] hover:-translate-y-0.5 hover:shadow-[0_1px_2px_rgba(66,52,33,0.05),0_22px_40px_-22px_rgba(66,52,33,0.45)] hover:ring-caramel/30 active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-caramel/50">
        <div className="flex items-center justify-between gap-3">
            <span className="flex min-w-0 items-center gap-3">
                <DishPlate emoji={recipe.emoji} icon={type.icon} delay={plateDelay} />
                <span className="min-w-0 text-[11px] leading-4 font-semibold text-caramel">
                    {type.label}
                    {appliance && <span className="text-bark"> · {appliance}</span>}
                    {needsOvernight(recipe.details) && <span className="text-espresso" title="Am Vortag beginnen"> · <Moon size={11} strokeWidth={2.5} className="inline -translate-y-px text-caramel" aria-hidden="true" /> Über Nacht</span>}
                </span>
            </span>
            <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-linen text-bark transition-colors group-hover:bg-caramel group-hover:text-white group-active:bg-caramel group-active:text-white" aria-hidden="true"><ArrowUpRight size={15} strokeWidth={2.25} /></span>
        </div>
        <h3 className="mt-3.5 font-display text-xl leading-[1.25] font-semibold text-balance text-espresso">{recipe.title}</h3>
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

/** Ein kleiner Teller, auf dem das Gericht liegt – keine Emoji-Kachel. Ältere Suchen ohne Emoji legen das Typ-Symbol darauf. */
function DishPlate({ emoji, icon: Icon, delay }: { emoji?: string | null; icon: LucideIcon; delay: number }) {
    return <motion.span initial={{ scale: 0.55, rotate: -14 }} animate={{ scale: 1, rotate: 0 }} transition={{ type: "spring", stiffness: 460, damping: 17, delay }} aria-hidden="true"
        className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-[radial-gradient(circle_at_50%_40%,#ffffff_0%,#f8f4eb_56%,#e9dfcc_100%)] shadow-[inset_0_0_0_1px_rgba(66,52,33,0.06),0_3px_8px_-4px_rgba(66,52,33,0.4)]">
        {emoji ? <span className="text-[19px] leading-none drop-shadow-[0_2px_1.5px_rgba(66,52,33,0.22)]">{emoji}</span> : <Icon size={17} strokeWidth={2.25} className="text-caramel" />}
    </motion.span>;
}

/** Gleicher Aufbau wie die Karte (Teller, Titel, Text, Nährwerte), damit der Wechsel nicht springt. */
function CardSkeleton({ offset }: { offset: number }) {
    return <div className="flex h-full min-h-64 flex-col rounded-[1.5rem] bg-white/70 p-5 ring-1 ring-espresso/[0.06]" aria-hidden="true">
        <div className="flex flex-1 flex-col motion-safe:animate-shimmer" style={{ animationDelay: `${offset * 0.2}s` }}>
            <div className="flex items-center gap-3">
                <span className="h-10 w-10 rounded-full bg-espresso/[0.06]" />
                <span className="h-2.5 w-20 rounded-full bg-espresso/[0.07]" />
            </div>
            <div className="mt-4 h-5 w-4/5 rounded-full bg-espresso/[0.07]" />
            <div className="mt-3 h-3 w-full rounded-full bg-espresso/[0.05]" />
            <div className="mt-2 h-3 w-2/3 rounded-full bg-espresso/[0.05]" />
            <div className="mt-auto h-3 w-1/2 rounded-full bg-espresso/[0.05]" />
        </div>
    </div>;
}

/** Die eigenen Fotos, über die ein warmes Licht streicht, solange Crave die Zutaten erkennt. */
function PhotoScan({ photos }: { photos: string[] }) {
    return <ul className="flex gap-2 pt-4" aria-hidden="true">
        {photos.map((photo, index) => <li key={index} className="relative h-14 w-14 overflow-hidden rounded-xl bg-cream ring-1 ring-espresso/10">
            <Image src={photo} alt="" fill unoptimized className="object-cover" />
            <motion.span className="absolute inset-x-0 top-0 h-1/2 bg-[linear-gradient(to_bottom,transparent,rgba(240,180,41,0.5),transparent)]"
                initial={{ y: "-100%" }} animate={{ y: ["-100%", "200%"] }} transition={{ duration: 1.4, ease: "easeInOut", repeat: Infinity, repeatDelay: 0.35, delay: index * 0.18 }} />
        </li>)}
    </ul>;
}

/** Wechselnder Status statt drei Punkten, die sich ewig drehen. Bleibt am Ende auf dem letzten Schritt stehen. */
function ThinkingStatus({ steps }: { steps: string[] }) {
    const [step, setStep] = useState(0);
    useEffect(() => {
        if (step >= steps.length - 1) return;
        const timer = window.setTimeout(() => setStep(step + 1), THINKING_STEP_MS);
        return () => window.clearTimeout(timer);
    }, [step, steps.length]);
    return <p className="text-sm font-medium text-bark" role="status">
        <span className="sr-only">Crave sucht Ideen für dich…</span>
        <span className="relative block h-5 overflow-hidden" aria-hidden="true">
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

/** Was auf den Fotos erkannt wurde – als Satz, Wort für Wort. */
function DetectedIngredients({ items }: { items: string[] }) {
    if (!items.length) return null;
    return <motion.div {...grow} className="overflow-hidden">
        <p className="pt-3 text-sm leading-6 text-bark">
            <span className="sr-only">Auf deinen Fotos erkannt: {items.join(", ")}</span>
            <span aria-hidden="true">
                <Camera size={14} strokeWidth={2.25} className="mr-1.5 inline -translate-y-px text-caramel" />Erkannt:{" "}
                {items.map((item, index) => <motion.span key={`${item}-${index}`} initial={{ opacity: 0, filter: "blur(4px)" }} animate={{ opacity: 1, filter: "blur(0px)" }} transition={{ duration: 0.4, delay: 0.15 + Math.min(index, 14) * 0.06 }}>
                    <span className="font-medium text-espresso">{item}</span>{index < items.length - 2 ? ", " : index === items.length - 2 ? " und " : "."}
                </motion.span>)}
            </span>
        </p>
    </motion.div>;
}

/** Warme Welle vom Finger aus: erst Creme, dann Leinen – darunter wartet die Rezeptseite im selben Ton. Kopfzeile und Navigation bleiben stehen. */
function DiveWave({ from }: { from: Point }) {
    const radius = Math.hypot(Math.max(from.x, window.innerWidth - from.x), Math.max(from.y, window.innerHeight - from.y));
    const at = `at ${from.x}px ${from.y}px`;
    return <motion.div aria-hidden="true" className="fixed inset-0 z-30" exit={{ opacity: 0, transition: { duration: 0.25 } }}>
        {["bg-cream", "bg-linen"].map((tone, layer) => <motion.div key={tone} className={`absolute inset-0 ${tone}`}
            initial={{ clipPath: `circle(0px ${at})` }} animate={{ clipPath: `circle(${radius}px ${at})` }} transition={{ duration: 0.5, ease, delay: layer * 0.07 }} />)}
    </motion.div>;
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
                {[0, 1].map((item) => <div key={item} className="h-64 rounded-[1.5rem] bg-white ring-1 ring-espresso/[0.06]" />)}
            </div>
        </div>
    </motion.div>;
}
