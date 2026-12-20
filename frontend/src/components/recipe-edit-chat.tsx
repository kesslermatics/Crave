"use client";

import { FormEvent, useEffect, useRef, useState } from "react";
import { AnimatePresence, MotionConfig, motion, useReducedMotion } from "framer-motion";
import { ArrowUp, Check, MessageCircle, Sparkles, X } from "lucide-react";

import { apiUrl, getToken, send as request } from "@/lib/api";
import { useBackDismiss } from "@/lib/back-dismiss";
import { diffRecipes, RecipeDiff, RecipeDraft } from "@/lib/recipe-diff";
import { FormattedMessage } from "@/components/formatted-message";
import { LoadingIndicator } from "@/components/loading-indicator";
import { success, tick, warn } from "@/lib/haptics";

export type ChatLine = { role: "user" | "assistant"; content: string };
// A change request Crave answered with a proposal; its text is the last chat line until the user decides.
type Proposal = { sourceMessage: string };
// A fully regenerated recipe with its computed diff, awaiting final confirmation.
type Review = { answer: string; recipe: RecipeDraft; diff: RecipeDiff };

/** Wo der Verlauf eines Chats liegt: am gespeicherten Rezept oder, für einen Vorschlag, in der Sitzung. */
export type ChatStore = { load: () => Promise<ChatLine[]>; save: (lines: ChatLine[]) => Promise<void> };

const token = () => getToken();

export function recipeChatStore(recipeId: string): ChatStore {
    return {
        async load() {
            const response = await request(`${apiUrl}/recipes/${recipeId}/chat`, { headers: { Authorization: `Bearer ${token()}` } });
            if (!response.ok) return [];
            const result: { messages?: ChatLine[] } = await response.json().catch(() => ({}));
            return result.messages ?? [];
        },
        async save(lines) {
            const messages = lines.map((line) => ({ role: line.role, content: line.content.slice(0, 8000) }));
            await request(`${apiUrl}/recipes/${recipeId}/chat`, { method: "PUT", headers: { "Content-Type": "application/json", Authorization: `Bearer ${token()}` }, body: JSON.stringify({ messages }) });
        },
    };
}

const SUGGESTION_CHAT = "crave_suggestion_chat";

export const suggestionChatStore: ChatStore = {
    async load() {
        try { return JSON.parse(sessionStorage.getItem(SUGGESTION_CHAT) ?? "[]") as ChatLine[]; } catch { return []; }
    },
    async save(lines) { sessionStorage.setItem(SUGGESTION_CHAT, JSON.stringify(lines)); },
};

/** Ein neu geöffneter Vorschlag beginnt ohne den Chat des vorigen. */
export function clearSuggestionChat() { sessionStorage.removeItem(SUGGESTION_CHAT); }

/** Wird ein Vorschlag gespeichert, zieht sein Chat mit ins neue Rezept. */
export async function carrySuggestionChat(recipeId: string) {
    const lines = await suggestionChatStore.load();
    clearSuggestionChat();
    if (lines.length) await recipeChatStore(recipeId).save(lines).catch(() => undefined);
}

const ease = [0.22, 1, 0.36, 1] as const;
const panel = { initial: { opacity: 0, y: 12 }, animate: { opacity: 1, y: 0 }, exit: { opacity: 0, y: -6, transition: { duration: 0.15 } }, transition: { duration: 0.35, ease } };
const confirmButton = "inline-flex items-center justify-center gap-1.5 rounded-full bg-caramel px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-espresso active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-caramel/40 disabled:opacity-60";
const cancelButton = "inline-flex items-center justify-center gap-1.5 rounded-full px-4 py-2.5 text-sm font-semibold text-bark transition hover:bg-espresso/[0.05] hover:text-espresso active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-caramel/40 disabled:opacity-60";

const defaultIntro = "Stell Fragen zum Rezept oder beschreibe eine Änderung. Crave zeigt dir zuerst einen Vorschlag und danach genau, was sich ändert.";
const defaultApplied = "Die Änderungen sind übernommen. Du kannst sie jetzt oben prüfen und als Änderung oder Kopie speichern.";

/** Womit man anfangen kann, wenn der Chat noch leer ist. */
const STARTERS = [
    "Was kann ich statt einer Zutat nehmen?",
    "Mach es proteinreicher",
    "Geht das auch vegetarisch?",
    "Kann ich das vorbereiten?",
];

type ChatOptions = { buildRecipe: () => RecipeDraft; onApply: (recipe: RecipeDraft) => void | Promise<void>; appliedMessage?: string; store?: ChatStore };

/** Agentischer Rezept-Chat: beantwortet Fragen oder ändert das Rezept – erst Vorschlag, dann genaue Änderungen, dann übernehmen. */
function useRecipeEditChat({ buildRecipe, onApply, appliedMessage = defaultApplied, store }: ChatOptions) {
    const [messages, setMessages] = useState<ChatLine[]>([]);
    const [ready, setReady] = useState(!store);
    const [input, setInput] = useState("");
    const [proposal, setProposal] = useState<Proposal | null>(null);
    const [review, setReview] = useState<Review | null>(null);
    const [isSending, setIsSending] = useState(false);
    const [isGenerating, setIsGenerating] = useState(false);
    const [isApplying, setIsApplying] = useState(false);
    const [error, setError] = useState("");
    // Gespeichert wird erst, wenn hier etwas Neues dazukam – nie der eben geladene Verlauf.
    const changed = useRef(false);
    const saving = useRef<Promise<void>>(Promise.resolve());

    useEffect(() => {
        if (!store) return;
        let live = true;
        store.load().then((lines) => { if (live && !changed.current) setMessages(lines); }).catch(() => undefined).finally(() => { if (live) setReady(true); });
        return () => { live = false; };
    }, [store]);

    useEffect(() => {
        if (!store || !changed.current) return;
        // Nacheinander, damit ein älterer Stand nie einen neueren überschreibt.
        saving.current = saving.current.then(() => store.save(messages)).catch(() => undefined);
    }, [messages, store]);

    function push(...lines: ChatLine[]) {
        changed.current = true;
        setMessages((items) => [...items, ...lines]);
    }

    const busy = isSending || isGenerating || isApplying;
    const locked = busy || !ready || Boolean(proposal) || Boolean(review);
    // Das Backend nimmt höchstens 12 Verlaufsnachrichten mit je 2000 Zeichen an.
    const recent = (lines: ChatLine[]) => lines.slice(-12).map((line) => ({ role: line.role, content: line.content.slice(0, 2000) }));

    // Stage 1: classify the message as a question (answer it) or a change request (propose it).
    async function send(text: string, event?: FormEvent) {
        event?.preventDefault();
        const question = text.trim();
        if (!question || locked) return;
        tick();
        const history = messages;
        push({ role: "user", content: question });
        setInput(""); setError(""); setIsSending(true);
        try {
            const response = await request(`${apiUrl}/ai/recipe-edit-intent`, { method: "POST", headers: { "Content-Type": "application/json", Authorization: `Bearer ${token()}` }, body: JSON.stringify({ recipe: buildRecipe(), message: question, history: recent(history) }) });
            const result: { is_change_request?: boolean; message?: string; detail?: string } = await response.json().catch(() => ({}));
            if (!response.ok || !result.message) throw new Error(result.detail ?? "Der Rezept-Chat ist momentan nicht verfügbar.");
            push({ role: "assistant", content: result.message });
            if (result.is_change_request) setProposal({ sourceMessage: question });
            success();
        } catch (caught) { warn(); setError(caught instanceof Error ? caught.message : "Der Rezept-Chat ist momentan nicht verfügbar."); }
        finally { setIsSending(false); }
    }

    // Stage 2: the user accepted the proposal → regenerate the full recipe and compute the diff.
    async function generate() {
        if (!proposal || busy) return;
        tick();
        setError(""); setIsGenerating(true);
        const current = buildRecipe();
        try {
            const response = await request(`${apiUrl}/ai/recipe-draft`, { method: "POST", headers: { "Content-Type": "application/json", Authorization: `Bearer ${token()}` }, body: JSON.stringify({ recipe: current, message: proposal.sourceMessage, history: recent(messages) }) });
            const result: { answer?: string; recipe?: RecipeDraft; detail?: string } = await response.json().catch(() => ({}));
            if (!response.ok || !result.recipe) throw new Error(result.detail ?? "Der Rezeptentwurf konnte nicht erstellt werden.");
            setProposal(null);
            setReview({ answer: result.answer ?? "", recipe: result.recipe, diff: diffRecipes(current, result.recipe) });
            success();
        } catch (caught) { warn(); setError(caught instanceof Error ? caught.message : "Der Rezeptentwurf konnte nicht erstellt werden."); }
        finally { setIsGenerating(false); }
    }

    function declineProposal() {
        if (!proposal) return;
        tick();
        push({ role: "assistant", content: "Alles klar, ich habe nichts geändert. Sag mir, was du stattdessen möchtest." });
        setProposal(null);
    }

    // Stage 3: the user confirmed the diff → push every field into the editor (or save it, for stored recipes).
    async function applyReview() {
        if (!review || busy) return;
        tick();
        setError(""); setIsApplying(true);
        try {
            await onApply(review.recipe);
            success();
            push({ role: "assistant", content: appliedMessage });
            setReview(null);
        } catch (caught) { warn(); setError(caught instanceof Error ? caught.message : "Die Änderungen konnten nicht übernommen werden."); }
        finally { setIsApplying(false); }
    }

    function declineReview() {
        tick();
        push({ role: "assistant", content: "Okay, ich habe die Änderungen verworfen. Dein Rezept bleibt unverändert." });
        setReview(null);
    }

    return { messages, ready, input, setInput, proposal, review, error, busy, locked, isSending, isGenerating, isApplying, send, generate, declineProposal, applyReview, declineReview };
}

type Chat = ReturnType<typeof useRecipeEditChat>;

function Bubble({ entry }: { entry: ChatLine }) {
    return <motion.div initial={{ opacity: 0, y: 10, scale: 0.97 }} animate={{ opacity: 1, y: 0, scale: 1 }} transition={{ type: "spring", stiffness: 460, damping: 32 }}
        className={`flex ${entry.role === "user" ? "origin-bottom-right justify-end" : "origin-bottom-left justify-start"}`}>
        <div className={`max-w-[85%] px-4 py-2.5 text-sm leading-6 sm:max-w-xl ${entry.role === "user" ? "rounded-[1.25rem] rounded-br-md bg-espresso whitespace-pre-line text-white" : "rounded-[1.25rem] rounded-bl-md bg-white text-espresso shadow-[0_1px_2px_rgba(66,52,33,0.06)]"}`}>
            <span className="sr-only">{entry.role === "user" ? "Du: " : "Crave: "}</span>
            {entry.role === "user" ? entry.content : <FormattedMessage text={entry.content} />}
        </div>
    </motion.div>;
}

/** Verlauf mit Vorschlag und Änderungsübersicht – gleich im Editor wie im schwebenden Chat. */
function Thread({ chat, applyLabel }: { chat: Chat; applyLabel: string }) {
    const { messages, proposal, review } = chat;
    const last = messages.length - 1;
    return <>
        <div className="space-y-3" aria-live="polite">
            {messages.map((entry, index) => proposal && index === last && entry.role === "assistant"
                // Stage 2 — what would change; the text stays in the chat, the decision only here.
                ? <motion.div key={`${entry.role}-${index}`} {...panel} className="rounded-2xl border border-caramel/25 bg-saffron/[0.12] p-5">
                    <p className="flex items-center gap-2 text-[11px] font-semibold tracking-[0.18em] text-caramel"><Sparkles size={14} strokeWidth={2.25} aria-hidden="true" />VORSCHLAG</p>
                    <div className="mt-2 text-sm leading-6 text-espresso"><FormattedMessage text={entry.content} /></div>
                    <div className="mt-4 flex flex-wrap items-center gap-2">
                        <button type="button" onClick={chat.generate} disabled={chat.busy} className={confirmButton}>{chat.isGenerating ? <LoadingIndicator label="Wird erstellt…" light /> : <><Check size={15} strokeWidth={2.5} aria-hidden="true" />Vorschlag umsetzen</>}</button>
                        <button type="button" onClick={chat.declineProposal} disabled={chat.busy} className={cancelButton}><X size={15} strokeWidth={2.5} aria-hidden="true" />Abbrechen</button>
                    </div>
                </motion.div>
                : <Bubble key={`${entry.role}-${index}`} entry={entry} />)}
            {chat.isSending && <div className="flex justify-start"><div className="rounded-[1.25rem] rounded-bl-md bg-white px-4 py-3 text-sm shadow-[0_1px_2px_rgba(66,52,33,0.06)]"><LoadingIndicator label="Crave denkt nach…" /></div></div>}
        </div>

        <AnimatePresence initial={false}>
        {/* Stage 3 — diff of the regenerated recipe */}
        {review && <motion.div key="review" {...panel} className="mt-4 rounded-2xl border border-espresso/10 bg-white p-5 shadow-[0_1px_2px_rgba(66,52,33,0.06)]">
            <p className="flex items-center gap-2 text-[11px] font-semibold tracking-[0.18em] text-caramel"><Sparkles size={14} strokeWidth={2.25} aria-hidden="true" />DAS ÄNDERT SICH</p>
            {review.answer && <div className="mt-2 text-sm leading-6 text-bark"><FormattedMessage text={review.answer} /></div>}

            {review.diff.isEmpty
                ? <p className="mt-4 text-sm leading-6 text-bark">Crave hat keine Änderungen am Rezept vorgenommen.</p>
                : <div className="mt-4 space-y-4">
                    {review.diff.fields.length > 0 && <ul className="space-y-2">
                        {review.diff.fields.map((change) => <li key={change.label} className="text-sm leading-6">
                            <span className="font-semibold text-espresso">{change.label}: </span>
                            <span className="text-red-700 line-through decoration-red-700/50">{change.before}</span>
                            <span className="px-1.5 text-bark/60" aria-hidden="true">→</span>
                            <span className="font-medium text-green-700">{change.after}</span>
                        </li>)}
                    </ul>}

                    {(review.diff.ingredients.removed.length > 0 || review.diff.ingredients.added.length > 0 || review.diff.ingredients.changed.length > 0) && <div>
                        <p className="text-[13px] font-semibold text-espresso">Zutaten</p>
                        <ul className="mt-1.5 space-y-1 text-sm leading-6">
                            {review.diff.ingredients.removed.map((item) => <li key={`r-${item}`} className="text-red-700 line-through decoration-red-700/50">{item}</li>)}
                            {review.diff.ingredients.added.map((item) => <li key={`a-${item}`} className="text-green-700">{item}</li>)}
                            {review.diff.ingredients.changed.map((item) => <li key={`c-${item.name}`}>
                                <span className="font-medium text-espresso">{item.name}: </span>
                                <span className="text-red-700 line-through decoration-red-700/50">{item.before}</span>
                                <span className="px-1.5 text-bark/60" aria-hidden="true">→</span>
                                <span className="font-medium text-green-700">{item.after}</span>
                            </li>)}
                        </ul>
                    </div>}

                    {review.diff.steps.length > 0 && <div>
                        <p className="text-[13px] font-semibold text-espresso">Zubereitung</p>
                        <ul className="mt-1.5 space-y-2 text-sm leading-6">
                            {review.diff.steps.map((change) => <li key={`s-${change.index}`}>
                                <span className="font-medium text-espresso">Schritt {change.index + 1}</span>
                                {change.before && <span className="mt-0.5 block text-red-700 line-through decoration-red-700/50">{change.before}</span>}
                                {change.after && <span className="mt-0.5 block text-green-700">{change.after}</span>}
                            </li>)}
                        </ul>
                    </div>}
                </div>}

            <div className="mt-5 flex flex-wrap items-center gap-2">
                <button type="button" onClick={chat.applyReview} disabled={chat.busy} className={confirmButton}>{chat.isApplying ? <LoadingIndicator label="Wird gespeichert…" light /> : <><Check size={15} strokeWidth={2.5} aria-hidden="true" />{applyLabel}</>}</button>
                <button type="button" onClick={chat.declineReview} disabled={chat.busy} className={cancelButton}><X size={15} strokeWidth={2.5} aria-hidden="true" />Verwerfen</button>
            </div>
        </motion.div>}
        </AnimatePresence>

        {chat.error && <p role="alert" className="mt-4 rounded-2xl bg-red-50 px-4 py-3 text-sm font-medium text-red-800">{chat.error}</p>}
    </>;
}

function Composer({ chat, className = "" }: { chat: Chat; className?: string }) {
    return <form onSubmit={(event) => chat.send(chat.input, event)} className={`flex items-center gap-2 rounded-full border border-espresso/10 bg-white py-1.5 pr-1.5 pl-5 shadow-[0_1px_2px_rgba(66,52,33,0.05)] transition focus-within:border-caramel/50 focus-within:ring-4 focus-within:ring-caramel/10 ${className}`}>
        <input value={chat.input} onChange={(event) => chat.setInput(event.target.value)} placeholder={chat.proposal ? "Erst den Vorschlag entscheiden" : chat.review ? "Erst die Änderungen entscheiden" : "z. B. Ersetze Zucker durch Erythrit"} enterKeyHint="send" aria-label="Frage oder Änderungswunsch an Crave" disabled={chat.locked} className="min-w-0 flex-1 bg-transparent py-2 text-base text-espresso outline-none placeholder:text-bark/50 disabled:opacity-60 sm:text-sm" />
        <button disabled={chat.locked || !chat.input.trim()} aria-label="Senden" className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-caramel text-white transition hover:bg-espresso active:scale-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-caramel/40 disabled:bg-espresso/15 disabled:text-espresso/40 relative hit">
            <ArrowUp size={17} strokeWidth={2.5} aria-hidden="true" />
        </button>
    </form>;
}

/** Der Chat als Abschnitt im Rezept-Editor. */
export function RecipeEditChat({ buildRecipe, onApply, intro = defaultIntro, appliedMessage, applyLabel = "Übernehmen" }: { buildRecipe: () => RecipeDraft; onApply: (recipe: RecipeDraft) => void | Promise<void>; intro?: string; appliedMessage?: string; applyLabel?: string }) {
    const chat = useRecipeEditChat({ buildRecipe, onApply, appliedMessage });
    return <MotionConfig reducedMotion="user"><section className="mt-20 border-t border-espresso/10 pt-12" aria-labelledby="recipe-edit-chat-title">
        <div className="flex items-start gap-3">
            <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-saffron/40 text-espresso" aria-hidden="true"><Sparkles size={16} strokeWidth={2.25} /></span>
            <div>
                <h2 id="recipe-edit-chat-title" className="text-xl font-semibold tracking-[-0.03em] text-espresso sm:text-2xl">Mit Crave anpassen</h2>
                <p className="mt-1 max-w-xl text-sm leading-6 text-bark">{intro}</p>
            </div>
        </div>
        <div className="mt-8"><Thread chat={chat} applyLabel={applyLabel} /></div>
        <Composer chat={chat} className="mt-6" />
    </section></MotionConfig>;
}

/**
 * Schwebender Knopf, der den Rezept-Chat als Blatt öffnet. Der Verlauf bleibt im `store` – am gespeicherten Rezept oder,
 * für einen Vorschlag, in der Sitzung – und ist beim nächsten Öffnen wieder da.
 */
export function RecipeChatLauncher({ title, store, buildRecipe, onApply, intro = defaultIntro, appliedMessage, applyLabel = "Übernehmen" }: {
    title: string; store: ChatStore; buildRecipe: () => RecipeDraft; onApply: (recipe: RecipeDraft) => void | Promise<void>;
    intro?: string; appliedMessage?: string; applyLabel?: string;
}) {
    const chat = useRecipeEditChat({ buildRecipe, onApply, appliedMessage, store });
    const [open, setOpen] = useState(false);
    const count = chat.messages.length;
    // Wartet Crave auf eine Entscheidung, zeigt der Knopf das statt der Zahl.
    const waiting = Boolean(chat.proposal || chat.review);

    return <MotionConfig reducedMotion="user">
        <button type="button" onClick={() => { tick(); setOpen(true); }} aria-haspopup="dialog"
            aria-label={waiting ? "Chat mit Crave – wartet auf deine Entscheidung" : count ? `Chat mit Crave, ${count} Nachrichten` : "Mit Crave über das Rezept sprechen"}
            className="fixed right-4 bottom-[calc(5.5rem+env(safe-area-inset-bottom))] z-30 grid h-14 w-14 place-items-center rounded-full bg-espresso text-white shadow-[0_14px_30px_-10px_rgba(66,52,33,0.7)] transition active:scale-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-caramel/50 focus-visible:ring-offset-2 focus-visible:ring-offset-linen md:right-8 md:bottom-8">
            <MessageCircle size={22} strokeWidth={2} aria-hidden="true" />
            {waiting
                ? <span className="absolute top-0.5 right-0.5 h-3.5 w-3.5 rounded-full border-2 border-espresso bg-saffron" aria-hidden="true" />
                : count > 0 && <span className="absolute -top-1 -right-1 grid h-5 min-w-5 place-items-center rounded-full bg-caramel px-1 text-[10px] font-bold text-white tabular-nums" aria-hidden="true">{count}</span>}
        </button>
        <AnimatePresence>{open && <ChatSheet chat={chat} title={title} intro={intro} applyLabel={applyLabel} onClose={() => setOpen(false)} />}</AnimatePresence>
    </MotionConfig>;
}

function ChatSheet({ chat, title, intro, applyLabel, onClose }: { chat: Chat; title: string; intro: string; applyLabel: string; onClose: () => void }) {
    const reduceMotion = useReducedMotion();
    const list = useRef<HTMLDivElement>(null);
    const { messages, isSending, error } = chat;
    const deciding = chat.proposal ? "proposal" : chat.review ? "review" : "";

    // Immer beim Neuesten: neue Nachrichten, der Vorschlag, die Änderungsübersicht.
    useEffect(() => {
        const element = list.current;
        if (element) element.scrollTo({ top: element.scrollHeight, behavior: reduceMotion ? "auto" : "smooth" });
    }, [messages.length, isSending, deciding, error, reduceMotion]);

    // Die Zurück-Taste des Handys schließt den Chat, statt die Rezeptseite zu verlassen.
    useBackDismiss(onClose);

    useEffect(() => {
        const close = (event: KeyboardEvent) => { if (event.key === "Escape") onClose(); };
        const overflow = document.body.style.overflow;
        document.body.style.overflow = "hidden";
        window.addEventListener("keydown", close);
        return () => { window.removeEventListener("keydown", close); document.body.style.overflow = overflow; };
    }, [onClose]);

    return <motion.div className="fixed inset-0 z-[60] flex items-end md:justify-end md:p-8" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
        <button type="button" aria-label="Chat schließen" onClick={onClose} className="absolute inset-0 bg-espresso/40 backdrop-blur-[2px]" />
        <motion.div role="dialog" aria-modal="true" aria-labelledby="recipe-chat-title"
            className="relative mx-auto flex h-[85dvh] w-full max-w-xl flex-col overflow-hidden rounded-t-[2rem] bg-linen shadow-2xl md:mx-0 md:h-[min(44rem,calc(100dvh-4rem))] md:w-[26rem] md:rounded-[1.75rem]"
            initial={{ y: "100%" }} animate={{ y: 0 }} exit={{ y: "100%" }} transition={{ type: "spring", stiffness: 380, damping: 36 }}>
            <div className="flex items-center gap-3 border-b border-espresso/10 px-5 pt-4 pb-3">
                <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-saffron/40 text-espresso" aria-hidden="true"><Sparkles size={17} strokeWidth={2.25} /></span>
                <span className="min-w-0 flex-1">
                    <span id="recipe-chat-title" className="block font-display text-lg leading-tight font-semibold text-espresso">Mit Crave anpassen</span>
                    <span className="block truncate text-xs text-bark">„{title}“</span>
                </span>
                <button type="button" onClick={onClose} aria-label="Schließen" className="-mr-2 grid h-10 w-10 place-items-center rounded-full text-bark transition hover:bg-espresso/[0.05] hover:text-espresso active:scale-90 relative hit"><X size={18} strokeWidth={2.25} aria-hidden="true" /></button>
            </div>

            <div ref={list} className="flex-1 overflow-y-auto overscroll-contain px-4 py-5">
                {!chat.ready
                    ? <div className="grid h-full place-items-center"><LoadingIndicator label="Chat wird geladen…" /></div>
                    : messages.length === 0 && !isSending
                        ? <div className="px-1">
                            <p className="text-sm leading-6 text-bark">{intro}</p>
                            <ul className="mt-5">
                                {STARTERS.map((starter) => <li key={starter}><button type="button" onClick={() => chat.send(starter)}
                                    className="flex w-full items-center gap-3 border-b border-espresso/[0.08] py-3.5 text-left text-[15px] text-espresso transition active:opacity-60">
                                    <MessageCircle size={16} className="shrink-0 text-caramel" aria-hidden="true" /><span className="min-w-0 flex-1">{starter}</span>
                                </button></li>)}
                            </ul>
                        </div>
                        : <Thread chat={chat} applyLabel={applyLabel} />}
            </div>

            <div className="border-t border-espresso/10 px-3 pt-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))]">
                <Composer chat={chat} />
            </div>
        </motion.div>
    </motion.div>;
}
