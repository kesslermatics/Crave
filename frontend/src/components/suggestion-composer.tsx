"use client";

import Image from "next/image";
import { ChangeEvent, FormEvent, KeyboardEvent, useRef, useState } from "react";
import { AnimatePresence, motion, useAnimate, useReducedMotion } from "framer-motion";
import { Camera, Sparkles, X } from "lucide-react";

import { LoadingIndicator } from "@/components/loading-indicator";
import { tick, warn } from "@/lib/haptics";
import { compressImage } from "@/lib/image";

export const MAX_PHOTOS = 4;
/** Ab so vielen Zeichen ist ein Wunsch konkret genug für Crave. */
export const MIN_PROMPT_LENGTH = 8;

type ComposerProps = {
    value: string;
    onChange: (value: string) => void;
    images: string[];
    onImagesChange: (images: string[]) => void;
    onSubmit: () => void;
    /** `hint`: nur ein freundlicher Hinweis, kein Fehler. */
    onError: (message: string, tone?: "error" | "hint") => void;
    isLoading: boolean;
    placeholder: string;
    submitLabel: string;
    loadingLabel: string;
    size?: "hero" | "compact";
    label: string;
    /** Gerade läuft eine andere Anfrage – Absenden ist kurz gesperrt. */
    disabled?: boolean;
    /** Auch ohne Text und Fotos bereit, etwa wenn Crave nach den offenen Nährwerten aus Forge sucht. */
    allowEmpty?: boolean;
};

const thumbSpring = { type: "spring", stiffness: 520, damping: 34 } as const;

/** Stabile Keys für Fotos (Daten-URLs), damit beim Entfernen das richtige Vorschaubild hinausanimiert. */
function photoKeys(images: string[]) {
    const seen = new Map<string, number>();
    return images.map((image) => {
        const base = `${image.length}:${image.slice(-24)}`;
        const count = seen.get(base) ?? 0;
        seen.set(base, count + 1);
        return `${base}#${count}`;
    });
}

/** Eingabefeld für Wünsche mit optionalen Fotos von Zutaten oder dem Kühlschrank. */
export function SuggestionComposer({ value, onChange, images, onImagesChange, onSubmit, onError, isLoading, placeholder, submitLabel, loadingLabel, size = "hero", label, disabled = false, allowEmpty = false }: ComposerProps) {
    const fileRef = useRef<HTMLInputElement>(null);
    const [scope, animate] = useAnimate<HTMLFormElement>();
    const reduceMotion = useReducedMotion();
    const [isProcessing, setIsProcessing] = useState(false);
    const isHero = size === "hero";
    const isReady = value.trim().length >= MIN_PROMPT_LENGTH || images.length > 0 || allowEmpty;
    const isBusy = isLoading || isProcessing || disabled;
    const keys = photoKeys(images);

    async function addPhotos(event: ChangeEvent<HTMLInputElement>) {
        const files = Array.from(event.target.files ?? []);
        event.target.value = "";
        if (!files.length) return;
        const free = MAX_PHOTOS - images.length;
        if (free <= 0) { warn(); onError(`Du kannst höchstens ${MAX_PHOTOS} Fotos hinzufügen.`); return; }
        setIsProcessing(true);
        try {
            const compressed = await Promise.all(files.slice(0, free).map((file) => compressImage(file)));
            onImagesChange([...images, ...compressed]);
            tick();
            if (files.length > free) onError(`Es wurden nur ${free} Foto${free === 1 ? "" : "s"} übernommen – maximal ${MAX_PHOTOS} sind möglich.`);
        } catch (caught) {
            warn();
            onError(caught instanceof Error ? caught.message : "Das Foto konnte nicht verarbeitet werden.");
        } finally {
            setIsProcessing(false);
        }
    }

    function removePhoto(index: number) {
        tick();
        onImagesChange(images.filter((_, itemIndex) => itemIndex !== index));
    }

    function submit(event: FormEvent<HTMLFormElement>) {
        event.preventDefault();
        if (isBusy) return;
        if (!isReady) {
            // Statt eines stummen grauen Buttons: kurz wackeln und sagen, was fehlt.
            warn();
            if (!reduceMotion && scope.current) animate(scope.current, { x: [0, -7, 6, -4, 3, 0] }, { duration: 0.42, ease: "easeOut" });
            onError(value.trim()
                ? "Noch ein paar Wörter mehr, dann legt Crave los."
                : "Beschreibe kurz, worauf du Lust hast – oder füge ein Foto deiner Zutaten hinzu.", "hint");
            return;
        }
        onSubmit();
    }

    // Enter sendet im kompakten Feld; im großen Feld Strg/⌘ + Enter (Enter macht dort einen Zeilenumbruch).
    function onKeyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
        if (event.key !== "Enter" || event.nativeEvent.isComposing) return;
        if (isHero ? event.metaKey || event.ctrlKey : !event.shiftKey) {
            event.preventDefault();
            event.currentTarget.form?.requestSubmit();
        }
    }

    return <form ref={scope} onSubmit={submit} className="rounded-[1.75rem] bg-white text-left shadow-[0_1px_2px_rgba(66,52,33,0.05),0_20px_44px_-24px_rgba(66,52,33,0.35)] ring-1 ring-espresso/[0.08] transition-shadow duration-200 focus-within:shadow-[0_1px_2px_rgba(66,52,33,0.05),0_22px_48px_-22px_rgba(153,97,48,0.45)] focus-within:ring-2 focus-within:ring-caramel/40">
        <AnimatePresence initial={false}>
            {(images.length > 0 || isProcessing) && <motion.div key="photos" initial={{ height: 0, opacity: 0 }} animate={{ height: "auto", opacity: 1 }} exit={{ height: 0, opacity: 0 }} transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }} className="overflow-hidden">
                <ul className="flex flex-wrap gap-2 px-4 pt-4" aria-label="Angehängte Fotos">
                    <AnimatePresence initial={false} mode="popLayout">
                        {images.map((image, index) => <motion.li key={keys[index]} layout initial={{ opacity: 0, scale: 0.6 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.6 }} transition={thumbSpring}
                            className="relative h-16 w-16 overflow-hidden rounded-xl bg-cream ring-1 ring-espresso/10">
                            <Image src={image} alt={`Foto ${index + 1}`} fill unoptimized className="object-cover" />
                            <button type="button" onClick={() => removePhoto(index)} className="absolute top-1 right-1 grid h-6 w-6 place-items-center rounded-full bg-espresso/75 text-white backdrop-blur transition hover:bg-espresso active:scale-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white" aria-label={`Foto ${index + 1} entfernen`}>
                                <X size={13} strokeWidth={2.5} aria-hidden="true" />
                            </button>
                        </motion.li>)}
                        {isProcessing && <motion.li key="processing" layout initial={{ opacity: 0, scale: 0.6 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0 }} transition={thumbSpring}
                            className="h-16 w-16 rounded-xl bg-espresso/[0.06] motion-safe:animate-shimmer" aria-label="Foto wird verarbeitet" />}
                    </AnimatePresence>
                </ul>
            </motion.div>}
        </AnimatePresence>

        <textarea value={value} onChange={(event) => onChange(event.target.value)} onKeyDown={onKeyDown} placeholder={placeholder} aria-label={label} rows={isHero ? 3 : 1}
            enterKeyHint={isHero ? undefined : "send"}
            className={`block w-full resize-none bg-transparent px-5 text-espresso outline-none placeholder:text-bark/45 ${isHero ? "min-h-24 pt-5 text-base leading-7" : "min-h-12 pt-4 text-[15px] leading-6"}`} />

        <div className="flex items-center justify-between gap-2 px-3 pt-1 pb-3">
            <button type="button" onClick={() => { tick(); fileRef.current?.click(); }} disabled={images.length >= MAX_PHOTOS || isProcessing} title="Foto von Zutaten oder Kühlschrank hinzufügen"
                className="inline-flex min-h-10 items-center gap-2 rounded-full px-3 py-2 text-sm font-medium text-bark transition hover:bg-linen hover:text-espresso active:scale-95 active:bg-espresso/[0.06] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-caramel/40 disabled:opacity-50">
                <Camera size={18} strokeWidth={2} aria-hidden="true" />
                <span className="tabular-nums">{images.length ? `${images.length}/${MAX_PHOTOS} Fotos` : "Foto"}</span>
                <span className="sr-only">von Zutaten oder Kühlschrank hinzufügen</span>
            </button>
            {/* Ohne capture-Attribut bieten Handys Kamera und Galerie zur Auswahl an. */}
            <input ref={fileRef} type="file" accept="image/*" multiple onChange={addPhotos} className="hidden" tabIndex={-1} aria-hidden="true" />
            {/* Nicht „disabled“, solange nur Text fehlt: Ein Tipp erklärt dann, was noch fehlt. */}
            <motion.button type="submit" disabled={isBusy} aria-disabled={!isReady || undefined} whileTap={isBusy ? undefined : { scale: 0.95 }}
                className={`inline-flex min-h-10 items-center justify-center gap-2 rounded-full px-5 py-2.5 text-sm font-semibold transition-colors duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-caramel/40 focus-visible:ring-offset-2 ${isLoading
                    ? "bg-caramel text-white"
                    : isReady && !disabled ? "bg-caramel text-white shadow-[0_8px_20px_-8px_rgba(153,97,48,0.6)] hover:bg-espresso" : "bg-espresso/[0.08] text-espresso/45"}`}>
                <AnimatePresence mode="wait" initial={false}>
                    {isLoading
                        ? <motion.span key="loading" initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -6 }} transition={{ duration: 0.16 }}><LoadingIndicator label={loadingLabel} light /></motion.span>
                        : <motion.span key="idle" initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -6 }} transition={{ duration: 0.16 }} className="inline-flex items-center gap-2"><Sparkles size={15} strokeWidth={2.25} aria-hidden="true" />{submitLabel}</motion.span>}
                </AnimatePresence>
            </motion.button>
        </div>
    </form>;
}
