"use client";

import Image from "next/image";
import { ChangeEvent, FocusEvent, FormEvent, KeyboardEvent, RefObject, useEffect, useRef, useState } from "react";
import { AnimatePresence, motion, useAnimate, useReducedMotion } from "framer-motion";
import { Camera, Sparkles, X } from "lucide-react";

import { LoadingIndicator } from "@/components/loading-indicator";
import { pop, tick, warn } from "@/lib/haptics";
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
    /** Beispiele, die sich ins leere Feld tippen; beim Antippen des Felds lässt sich das gezeigte übernehmen. */
    examples?: readonly string[];
    /** Das Textfeld, etwa damit der Wunsch nach dem Absenden von dort aus in die Überschrift fliegen kann. */
    fieldRef?: RefObject<HTMLTextAreaElement | null>;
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

type Typing = { index: number; length: number; deleting: boolean };

/** Tippt die Beispiele nacheinander ein und löscht sie wieder. `hold`: ganz zeigen und stehen bleiben (Feld hat den Fokus). */
function useTypedExample(examples: readonly string[] | undefined, active: boolean, hold: boolean) {
    const reduceMotion = useReducedMotion();
    const [typing, setTyping] = useState<Typing>({ index: 0, length: 0, deleting: false });
    const example = examples?.length ? examples[typing.index % examples.length] : "";
    useEffect(() => {
        if (!examples?.length || !active) return;
        const full = example.length;
        const following: Typing = { index: typing.index + 1, length: reduceMotion ? examples[(typing.index + 1) % examples.length].length : 0, deleting: false };
        const [next, delay]: [Typing, number] = hold || reduceMotion
            ? typing.length < full || typing.deleting ? [{ ...typing, length: full, deleting: false }, 0] : hold ? [typing, -1] : [following, 3400]
            : !typing.deleting ? typing.length < full ? [{ ...typing, length: typing.length + 1 }, typing.length === 0 ? 420 : 46] : [{ ...typing, deleting: true }, 2300]
                : typing.length > 0 ? [{ ...typing, length: typing.length - 1 }, 18] : [following, 260];
        if (delay < 0) return;
        const timer = window.setTimeout(() => setTyping(next), delay);
        return () => window.clearTimeout(timer);
    }, [active, example, examples, hold, reduceMotion, typing]);
    return { example, typed: example.slice(0, typing.length) };
}

/** Eingabefeld für Wünsche mit optionalen Fotos von Zutaten oder dem Kühlschrank. */
export function SuggestionComposer({ value, onChange, images, onImagesChange, onSubmit, onError, isLoading, placeholder, submitLabel, loadingLabel, size = "hero", label, disabled = false, allowEmpty = false, examples, fieldRef }: ComposerProps) {
    const fileRef = useRef<HTMLInputElement>(null);
    const ownFieldRef = useRef<HTMLTextAreaElement>(null);
    const field = fieldRef ?? ownFieldRef;
    const submitRef = useRef<HTMLButtonElement>(null);
    const [focused, setFocused] = useState(false);
    const [scope, animate] = useAnimate<HTMLFormElement>();
    const reduceMotion = useReducedMotion();
    const [isProcessing, setIsProcessing] = useState(false);
    const isHero = size === "hero";
    const isReady = value.trim().length >= MIN_PROMPT_LENGTH || images.length > 0 || allowEmpty;
    const isBusy = isLoading || isProcessing || disabled;
    const keys = photoKeys(images);
    const showExample = Boolean(examples?.length) && value === "";
    const { example, typed } = useTypedExample(examples, showExample, focused);

    // Sobald genug dasteht, ploppt der Knopf einmal: Jetzt kann es losgehen.
    const wasReady = useRef(isReady);
    useEffect(() => {
        if (isReady && !wasReady.current && !reduceMotion && submitRef.current) animate(submitRef.current, { scale: [1, 1.07, 1] }, { duration: 0.34, ease: "easeOut" });
        wasReady.current = isReady;
    }, [animate, isReady, reduceMotion]);

    function adoptExample() {
        tick();
        onChange(example);
        window.requestAnimationFrame(() => {
            const element = field.current;
            if (!element) return;
            element.focus();
            element.setSelectionRange(example.length, example.length);
        });
    }

    /** Fokus im Feld oder auf „übernehmen“ – wechselt der Fokus nur dazwischen, bleibt das Beispiel stehen. */
    function onFocusChange(event: FocusEvent<HTMLDivElement>) {
        setFocused(event.type === "focus" || event.currentTarget.contains(event.relatedTarget as Node | null));
    }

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
            pop();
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
                            <button type="button" onClick={() => removePhoto(index)} className="absolute top-1 right-1 grid h-6 w-6 place-items-center rounded-full bg-espresso/75 text-white backdrop-blur transition hover:bg-espresso active:scale-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white hit" aria-label={`Foto ${index + 1} entfernen`}>
                                <X size={13} strokeWidth={2.5} aria-hidden="true" />
                            </button>
                        </motion.li>)}
                        {isProcessing && <motion.li key="processing" layout initial={{ opacity: 0, scale: 0.6 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0 }} transition={thumbSpring}
                            className="h-16 w-16 rounded-xl bg-espresso/[0.06] motion-safe:animate-shimmer" aria-label="Foto wird verarbeitet" />}
                    </AnimatePresence>
                </ul>
            </motion.div>}
        </AnimatePresence>

        <div className="relative" onFocus={onFocusChange} onBlur={onFocusChange}>
            <textarea ref={field} value={value} onChange={(event) => onChange(event.target.value)} onKeyDown={onKeyDown} placeholder={showExample ? "" : placeholder} aria-label={label} rows={isHero ? 3 : 1}
                enterKeyHint={isHero ? undefined : "send"}
                className={`block w-full resize-none bg-transparent px-5 text-espresso outline-none placeholder:text-bark/45 ${isHero ? "min-h-24 pt-5 text-base leading-7" : "min-h-12 pt-4 text-[15px] leading-6"}`} />
            {showExample && <p className={`pointer-events-none absolute inset-x-0 top-0 px-5 text-bark/45 ${isHero ? "pt-5 text-base leading-7" : "pt-4 text-[15px] leading-6"}`}>
                <span aria-hidden="true">{typed}</span>
                {!focused && <span aria-hidden="true" className="ml-px inline-block h-[1.1em] w-[1.5px] translate-y-[0.2em] bg-caramel/70 motion-safe:animate-caret" />}
                {focused && <>{" "}<button type="button" onPointerDown={(event) => event.preventDefault()} onClick={adoptExample} aria-label={`Beispiel übernehmen: ${example}`}
                    className="pointer-events-auto rounded-md text-sm font-semibold text-caramel underline decoration-caramel/30 underline-offset-4 transition-colors hover:decoration-caramel focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-caramel/40">übernehmen</button></>}
            </p>}
        </div>

        <div className="flex items-center justify-between gap-2 px-3 pt-1 pb-3">
            <button type="button" onClick={() => { tick(); fileRef.current?.click(); }} disabled={images.length >= MAX_PHOTOS || isProcessing} title="Foto von Zutaten oder Kühlschrank hinzufügen"
                className="inline-flex min-h-10 items-center gap-2 rounded-full px-3 py-2 text-sm font-medium text-bark transition hover:bg-linen hover:text-espresso active:scale-95 active:bg-espresso/[0.06] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-caramel/40 disabled:opacity-50 relative hit">
                <Camera size={18} strokeWidth={2} aria-hidden="true" />
                <span className="tabular-nums">{images.length ? `${images.length}/${MAX_PHOTOS} Fotos` : "Foto"}</span>
                <span className="sr-only">von Zutaten oder Kühlschrank hinzufügen</span>
            </button>
            {/* Ohne capture-Attribut bieten Handys Kamera und Galerie zur Auswahl an. */}
            <input ref={fileRef} type="file" accept="image/*" multiple onChange={addPhotos} className="hidden" tabIndex={-1} aria-hidden="true" />
            {/* Nicht „disabled“, solange nur Text fehlt: Ein Tipp erklärt dann, was noch fehlt. */}
            <motion.button ref={submitRef} type="submit" disabled={isBusy} aria-disabled={!isReady || undefined} whileTap={isBusy ? undefined : { scale: 0.95 }}
                className={`inline-flex min-h-10 items-center justify-center gap-2 rounded-full px-5 py-2.5 text-sm font-semibold transition-[background-color,color,box-shadow] duration-300 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-caramel/40 focus-visible:ring-offset-2 relative hit ${isLoading
                    ? "bg-caramel text-white"
                    : isReady && !disabled ? "bg-caramel text-white shadow-[0_8px_22px_-8px_rgba(153,97,48,0.7),0_0_0_4px_rgba(240,180,41,0.18)] hover:bg-espresso" : "bg-espresso/[0.08] text-espresso/45"}`}>
                <AnimatePresence mode="wait" initial={false}>
                    {isLoading
                        ? <motion.span key="loading" initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -6 }} transition={{ duration: 0.16 }}><LoadingIndicator label={loadingLabel} light /></motion.span>
                        : <motion.span key="idle" initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -6 }} transition={{ duration: 0.16 }} className="inline-flex items-center gap-2"><Sparkles size={15} strokeWidth={2.25} aria-hidden="true" />{submitLabel}</motion.span>}
                </AnimatePresence>
            </motion.button>
        </div>
    </form>;
}
