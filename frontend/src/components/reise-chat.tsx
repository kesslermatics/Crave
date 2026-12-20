"use client";
/* eslint-disable @next/next/no-img-element -- Fotos sind Data-URLs */

import { ChangeEvent, FormEvent, useEffect, useRef, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { Camera, LoaderCircle, MessageCircle, SendHorizontal, X } from "lucide-react";

import { success, tick, warn } from "@/lib/haptics";
import { compressImage } from "@/lib/image";
import { ChatMessage, juryFigure } from "@/lib/reise";
import { reiseApi } from "@/lib/reise-api";

/** Fragen, mit denen man anfangen kann. */
const STARTERS = [
    "Was kann ich statt einer Zutat nehmen?",
    "Woran erkenne ich, dass es fertig ist?",
    "Kann ich das vorbereiten?",
    "Mir ist etwas schiefgegangen – was jetzt?",
];

/** Knopf für den Chat in der unteren Leiste der Station; zeigt, wie viele Nachrichten schon da sind. */
export function ChatButton({ count, onClick }: { count: number; onClick: () => void }) {
    return <button type="button" data-tut="chat" onClick={() => { tick(); onClick(); }} aria-label={count ? `Chat mit deinem Ausbilder, ${count} Nachrichten` : "Frag deinen Ausbilder"}
        className="relative grid h-14 w-14 shrink-0 place-items-center rounded-full border border-r-line bg-r-raised text-r-ink transition active:scale-90">
        <MessageCircle size={20} aria-hidden="true" />
        {count > 0 && <span className="absolute -top-1 -right-1 grid h-5 min-w-5 place-items-center rounded-full bg-r-accent px-1 text-[10px] font-bold text-r-on-accent tabular-nums">{count}</span>}
    </button>;
}

/**
 * Der Chat der Station: Fragen zu diesem Gericht an den Ausbilder (später den Küchenchef), gern mit Foto. Kostenlos;
 * in einer Prüfung erst nach der Abgabe. Der Verlauf bleibt an der Station gespeichert.
 */
export function ChatSheet({ stageId, jury, master = null, dish, messages, onMessages, onClose }: {
    stageId: string; jury: string; master?: string | null; dish: string; messages: ChatMessage[];
    onMessages: (messages: ChatMessage[]) => void; onClose: () => void;
}) {
    const reduceMotion = useReducedMotion();
    const [text, setText] = useState("");
    const [photo, setPhoto] = useState<string | null>(null);
    const [pending, setPending] = useState<ChatMessage | null>(null);
    const [error, setError] = useState("");
    const list = useRef<HTMLDivElement>(null);
    const shown = pending ? [...messages, pending] : messages;

    useEffect(() => {
        const element = list.current;
        if (element) element.scrollTo({ top: element.scrollHeight, behavior: reduceMotion ? "auto" : "smooth" });
    }, [shown.length, reduceMotion]);

    async function pick(event: ChangeEvent<HTMLInputElement>) {
        const file = event.target.files?.[0];
        event.target.value = "";
        if (!file) return;
        try { tick(); setPhoto(await compressImage(file, 1024)); } catch (caught) { setError(caught instanceof Error ? caught.message : "Das Foto ging nicht."); }
    }

    async function send(question: string, event?: FormEvent) {
        event?.preventDefault();
        const value = question.trim();
        if (!value || pending) return;
        tick();
        setError("");
        setPending({ role: "user", text: value, photo, at: new Date().toISOString() });
        setText("");
        const sentPhoto = photo;
        setPhoto(null);
        try {
            const out = await reiseApi.chat(stageId, value, sentPhoto);
            success();
            onMessages(out.chat);
        } catch (caught) {
            warn();
            setError(caught instanceof Error ? caught.message : "Gerade antwortet niemand.");
            setText(value);
            setPhoto(sentPhoto);
        } finally {
            setPending(null);
        }
    }

    return <motion.div className="fixed inset-0 z-[66] flex items-end" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
        <button type="button" aria-label="Schließen" onClick={onClose} className="absolute inset-0 bg-black/50 backdrop-blur-[2px]" />
        <motion.div role="dialog" aria-modal="true" aria-label={`Chat mit ${jury}`}
            className="relative mx-auto flex h-[82vh] w-full max-w-xl flex-col overflow-hidden rounded-t-[2rem] border border-b-0 border-r-line bg-r-raised shadow-2xl"
            initial={{ y: "100%" }} animate={{ y: 0 }} exit={{ y: "100%" }} transition={{ type: "spring", stiffness: 380, damping: 36 }}>
            <div className="flex items-center gap-3 border-b border-r-line px-4 pt-3 pb-3">
                <span className="relative grid h-12 w-12 shrink-0 place-items-end overflow-hidden rounded-full bg-[radial-gradient(circle_at_50%_35%,color-mix(in_oklab,var(--r-accent)_70%,white),var(--r-accent))]">
                    <img src={juryFigure(jury, false, master)} alt="" className="h-11 w-11 object-contain object-bottom" />
                </span>
                <span className="min-w-0 flex-1">
                    <span className="block font-display text-lg leading-tight font-semibold text-r-ink">{jury}</span>
                    <span className="block truncate text-xs text-r-muted">Fragen zu „{dish}“</span>
                </span>
                <button type="button" onClick={onClose} aria-label="Schließen" className="grid h-10 w-10 place-items-center rounded-full text-r-muted relative hit"><X size={18} aria-hidden="true" /></button>
            </div>

            <div ref={list} className="flex-1 space-y-3 overflow-y-auto overscroll-contain px-4 py-4">
                {shown.length === 0 && <div className="py-4 text-center">
                    <p className="text-sm leading-6 text-r-muted">Frag alles zu diesem Gericht – Ersatz, Mengen, Technik oder was gerade schiefgeht. Ein Foto hilft, wenn du unsicher bist.</p>
                    <ul className="mt-4 text-left">
                        {STARTERS.map((starter) => <li key={starter}><button type="button" onClick={() => send(starter)}
                            className="flex w-full items-center gap-2 border-b border-r-line/60 py-3 text-left text-[15px] text-r-ink transition active:opacity-60">
                            <MessageCircle size={16} className="shrink-0 text-r-accent" aria-hidden="true" /><span className="min-w-0 flex-1">{starter}</span>
                        </button></li>)}
                    </ul>
                </div>}
                {shown.map((entry, index) => <motion.div key={`${entry.at}-${index}`} initial={reduceMotion ? false : { opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }}
                    className={`flex ${entry.role === "user" ? "justify-end" : "justify-start"}`}>
                    <div className={`max-w-[84%] rounded-[1.3rem] px-4 py-2.5 text-[15px] leading-6 ${entry.role === "user" ? "rounded-br-md bg-r-accent text-r-on-accent" : "rounded-bl-md border border-r-line bg-r-surface text-r-ink"}`}>
                        {entry.photo && <img src={entry.photo} alt="Dein Foto" className="mb-2 max-h-48 rounded-xl object-cover" />}
                        <p className="whitespace-pre-line">{entry.text}</p>
                    </div>
                </motion.div>)}
                {pending && <div className="flex justify-start" aria-live="polite">
                    <span className="flex items-center gap-1.5 rounded-[1.3rem] rounded-bl-md border border-r-line bg-r-surface px-4 py-3 text-xs text-r-muted">
                        {[0, 1, 2].map((dot) => <motion.span key={dot} className="h-1.5 w-1.5 rounded-full bg-current" animate={reduceMotion ? undefined : { y: [0, -3, 0] }} transition={{ duration: 0.7, repeat: Infinity, delay: dot * 0.15 }} />)}
                        <span className="sr-only">{jury} schreibt</span>
                    </span>
                </div>}
            </div>

            {error && <p role="alert" className="mx-4 mb-2 rounded-2xl border border-r-exam/40 bg-r-exam/10 px-4 py-2.5 text-sm text-r-ink">{error}</p>}
            <AnimatePresence>
                {photo && <motion.div initial={{ height: 0 }} animate={{ height: "auto" }} exit={{ height: 0 }} className="overflow-hidden px-4">
                    <span className="relative mb-2 inline-block">
                        <img src={photo} alt="Foto für die Frage" className="h-16 w-16 rounded-xl object-cover" />
                        <button type="button" onClick={() => setPhoto(null)} aria-label="Foto entfernen" className="absolute -top-2 -right-2 grid h-6 w-6 place-items-center rounded-full bg-r-bg text-r-ink shadow hit"><X size={13} aria-hidden="true" /></button>
                    </span>
                </motion.div>}
            </AnimatePresence>
            <form onSubmit={(event) => send(text, event)} className="flex items-end gap-2 border-t border-r-line px-3 pt-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))]">
                <label className="grid h-12 w-12 shrink-0 cursor-pointer place-items-center rounded-full border border-r-line bg-r-surface text-r-muted transition active:scale-90" aria-label="Foto anhängen">
                    <Camera size={19} aria-hidden="true" />
                    <input type="file" accept="image/*" onChange={pick} className="sr-only" />
                </label>
                <textarea value={text} onChange={(event) => setText(event.target.value)} maxLength={600} rows={1} placeholder="Deine Frage …"
                    onKeyDown={(event) => { if (event.key === "Enter" && !event.shiftKey) { event.preventDefault(); send(text); } }}
                    className="max-h-32 min-h-12 flex-1 resize-none rounded-[1.4rem] border border-r-line bg-r-surface px-4 py-3 text-[15px] leading-6 text-r-ink outline-none placeholder:text-r-muted/60 focus:border-r-accent" />
                <button type="submit" disabled={!text.trim() || pending !== null} aria-label="Senden"
                    className="grid h-12 w-12 shrink-0 place-items-center rounded-full bg-r-accent text-r-on-accent transition active:scale-90 disabled:opacity-40">
                    {pending ? <LoaderCircle size={18} className="animate-spin" aria-hidden="true" /> : <SendHorizontal size={18} aria-hidden="true" />}
                </button>
            </form>
        </motion.div>
    </motion.div>;
}
