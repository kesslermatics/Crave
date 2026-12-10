"use client";
/* eslint-disable @next/next/no-img-element -- Fotos sind lokale Data-URLs */

import { ChangeEvent, useState } from "react";
import { motion } from "framer-motion";
import { Camera, ChefHat, ImagePlus, LoaderCircle, X } from "lucide-react";

import { tick, warn } from "@/lib/haptics";
import { compressImage } from "@/lib/image";
import { Lesson, checkScales } from "@/lib/reise";
import { SubmissionInput } from "@/lib/reise-api";
import { ease } from "@/components/reise-ui";

const TASTE = ["", "ungenießbar", "schlecht", "mäßig", "geht so", "okay", "ordentlich", "gut", "sehr gut", "hervorragend", "grandios"];
const MAX_STEP_PHOTOS = 2;

/**
 * Die Abgabe: Foto vom fertigen Gericht (Pflicht), bis zu zwei Zwischenfotos (je +10 % XP) und die
 * Selbsteinschätzung. Die Jury kann nicht probieren – Geschmack und Skalen sind ihre Zunge.
 */
export function Submit({ lesson, recipeType, onClose, onSubmit }: {
    lesson: Lesson; recipeType: string; onClose: () => void; onSubmit: (input: SubmissionInput) => Promise<void>;
}) {
    const scales = checkScales(recipeType);
    const [photo, setPhoto] = useState<string | null>(null);
    const [stepPhotos, setStepPhotos] = useState<string[]>([]);
    const [taste, setTaste] = useState(0);
    const [picked, setPicked] = useState<number[]>(scales.map(() => 2));
    const [minutes, setMinutes] = useState("");
    const [issue, setIssue] = useState("");
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState("");
    const photoHints = lesson.steps.flatMap((step) => step.cards.filter((card) => card.kind === "foto").map((card) => card.text));

    async function pick(event: ChangeEvent<HTMLInputElement>, step: boolean) {
        const file = event.target.files?.[0];
        event.target.value = "";
        if (!file) return;
        try {
            const image = await compressImage(file, step ? 1024 : 1280);
            tick();
            if (step) setStepPhotos((current) => [...current, image].slice(0, MAX_STEP_PHOTOS));
            else setPhoto(image);
            setError("");
        } catch (caught) {
            setError((caught as Error).message);
        }
    }

    async function submit() {
        if (!photo || !taste || busy) return;
        setBusy(true);
        setError("");
        const parsed = Number.parseInt(minutes, 10);
        try {
            await onSubmit({
                photo, step_photos: stepPhotos,
                check: {
                    taste, scales: scales.map((scale, index) => ({ label: scale.label, value: scale.values[picked[index]] })),
                    minutes: Number.isFinite(parsed) && parsed > 0 ? parsed : null, issue: issue.trim(),
                },
            });
        } catch (caught) {
            warn();
            setError(caught instanceof Error ? caught.message : "Die Abgabe hat nicht geklappt. Bitte versuche es erneut.");
            setBusy(false);
        }
    }

    const ready = Boolean(photo && taste);
    return <motion.div className="fixed inset-0 z-[66] overflow-y-auto overscroll-contain bg-r-bg" role="dialog" aria-modal="true" aria-label="Abgabe"
        initial={{ y: "100%" }} animate={{ y: 0 }} exit={{ y: "100%" }} transition={{ duration: 0.45, ease }}>
        <div className="sticky top-0 z-10 border-b border-r-line bg-r-bg/85 backdrop-blur-xl">
            <div className="mx-auto flex max-w-xl items-center gap-3 px-5 pt-[calc(0.75rem+env(safe-area-inset-top))] pb-3">
                <button type="button" onClick={onClose} aria-label="Abgabe schließen" className="grid h-11 w-11 shrink-0 place-items-center rounded-full border border-r-line bg-r-raised text-r-ink transition active:scale-90">
                    <X size={20} aria-hidden="true" />
                </button>
                <div className="min-w-0">
                    <p className="text-[11px] font-semibold tracking-[0.2em] text-r-accent uppercase">Abgabe</p>
                    <p className="truncate text-sm font-semibold text-r-ink">{lesson.title}</p>
                </div>
            </div>
        </div>

        <div className="mx-auto max-w-xl px-5 pt-5 pb-36">
            <h2 className="font-display text-2xl font-semibold text-r-ink">Dein Gericht</h2>
            <p className="mt-1 text-sm leading-6 text-r-muted">Ein Foto von oben oder schräg, bei gutem Licht. Zeig auch den Anschnitt, wenn es um den Garpunkt geht.</p>
            {/* Ohne capture-Attribut bieten Android und iOS Kamera, Galerie und Dateien zur Auswahl an. */}
            <label className="relative mt-3 flex aspect-[4/3] w-full cursor-pointer items-center justify-center overflow-hidden rounded-[1.75rem] border-2 border-dashed border-r-line bg-r-surface text-sm font-semibold text-r-muted transition active:scale-[0.99] focus-within:ring-4 focus-within:ring-r-accent/30">
                {photo
                    ? <>
                        <img src={photo} alt="Dein Gericht" className="absolute inset-0 h-full w-full object-cover" />
                        <span className="absolute right-3 bottom-3 flex items-center gap-1.5 rounded-full bg-black/60 px-3 py-1.5 text-xs font-semibold text-white backdrop-blur"><Camera size={13} aria-hidden="true" />Foto ändern</span>
                    </>
                    : <span className="flex flex-col items-center gap-3">
                        <span className="grid h-16 w-16 place-items-center rounded-full bg-r-accent text-r-on-accent shadow-[0_12px_28px_-10px_var(--r-accent)]"><Camera size={28} aria-hidden="true" /></span>
                        Foto aufnehmen oder auswählen
                    </span>}
                <input type="file" accept="image/*" onChange={(event) => pick(event, false)} className="sr-only" aria-label="Foto vom fertigen Gericht" />
            </label>

            <div className="mt-7 flex items-baseline justify-between gap-3">
                <h3 className="text-sm font-semibold text-r-ink">Zwischenfotos</h3>
                <span className="rounded-full bg-r-accent/15 px-2.5 py-1 text-[11px] font-bold text-r-accent">+10 % XP je Foto</span>
            </div>
            {photoHints.length > 0
                ? <ul className="mt-1.5 space-y-1 text-xs leading-5 text-r-muted">{photoHints.map((hint) => <li key={hint}>📸 {hint}</li>)}</ul>
                : <p className="mt-1 text-xs leading-5 text-r-muted">Zeig der Jury einen wichtigen Moment, z. B. die Kruste nach dem Wenden.</p>}
            <div className="mt-3 grid grid-cols-2 gap-3">
                {Array.from({ length: MAX_STEP_PHOTOS }, (_, index) => {
                    const image = stepPhotos[index];
                    if (image) return <div key={index} className="relative aspect-square overflow-hidden rounded-[1.4rem] border border-r-line">
                        <img src={image} alt={`Zwischenfoto ${index + 1}`} className="h-full w-full object-cover" />
                        <button type="button" onClick={() => { tick(); setStepPhotos((current) => current.filter((_, position) => position !== index)); }} aria-label={`Zwischenfoto ${index + 1} entfernen`}
                            className="absolute top-2 right-2 grid h-9 w-9 place-items-center rounded-full bg-black/60 text-white backdrop-blur transition active:scale-90"><X size={16} aria-hidden="true" /></button>
                    </div>;
                    const next = index === stepPhotos.length;
                    return <label key={index} className={`flex aspect-square flex-col items-center justify-center gap-2 rounded-[1.4rem] border-2 border-dashed border-r-line text-xs font-semibold transition ${next ? "cursor-pointer bg-r-surface text-r-muted active:scale-[0.98]" : "text-r-muted/40"}`}>
                        <ImagePlus size={22} aria-hidden="true" />Zwischenfoto
                        {next && <input type="file" accept="image/*" onChange={(event) => pick(event, true)} className="sr-only" aria-label={`Zwischenfoto ${index + 1}`} />}
                    </label>;
                })}
            </div>

            <h2 className="mt-9 font-display text-2xl font-semibold text-r-ink">Deine Einschätzung</h2>
            <p className="mt-1 text-sm leading-6 text-r-muted">Die Jury kann nicht probieren. Sei ehrlich – das bringt dich weiter als ein geschönter Score.</p>

            <div className="mt-5" role="group" aria-labelledby="reise-taste">
                <div className="flex items-baseline justify-between gap-3">
                    <p id="reise-taste" className="text-sm font-semibold text-r-ink">Wie hat es geschmeckt?</p>
                    <p className="text-sm font-semibold text-r-accent" aria-live="polite">{taste ? TASTE[taste] : ""}</p>
                </div>
                <div className="mt-2.5 grid grid-cols-5 gap-1.5">
                    {Array.from({ length: 10 }, (_, index) => {
                        const value = index + 1;
                        return <button key={value} type="button" onClick={() => { tick(); setTaste(value); }} aria-pressed={taste === value} aria-label={`${value} – ${TASTE[value]}`}
                            className={`h-11 rounded-xl text-sm font-bold tabular-nums transition active:scale-95 ${taste === value ? "bg-r-accent text-r-on-accent" : value < taste ? "bg-r-accent/20 text-r-ink" : "border border-r-line bg-r-surface text-r-ink"}`}>{value}</button>;
                    })}
                </div>
            </div>

            {scales.map((scale, scaleIndex) => <div key={scale.label} className="mt-6" role="radiogroup" aria-label={scale.label}>
                <div className="flex items-baseline justify-between gap-3">
                    <p className="text-sm font-semibold text-r-ink">{scale.label}</p>
                    <p className="text-sm font-semibold text-r-accent">{scale.values[picked[scaleIndex]]}</p>
                </div>
                <div className="mt-2.5 flex gap-1.5">
                    {scale.values.map((value, index) => {
                        const on = picked[scaleIndex] === index;
                        return <button key={value} type="button" role="radio" aria-checked={on} aria-label={value} onClick={() => { tick(); setPicked((current) => current.map((item, position) => position === scaleIndex ? index : item)); }}
                            className={`h-11 flex-1 rounded-xl transition active:scale-95 ${on ? "bg-r-accent" : "border border-r-line bg-r-surface"}`}>
                            <span className={`mx-auto block rounded-full ${index === 2 ? "h-2.5 w-2.5" : "h-1.5 w-1.5"} ${on ? "bg-r-on-accent" : "bg-r-muted/50"}`} aria-hidden="true" />
                        </button>;
                    })}
                </div>
                <div className="mt-1.5 flex justify-between text-[11px] text-r-muted"><span>{scale.values[0]}</span><span>{scale.values[4]}</span></div>
            </div>)}

            <label className="mt-6 block">
                <span className="text-sm font-semibold text-r-ink">Wie lange hast du gebraucht?</span>
                <span className="mt-2.5 flex items-center gap-2">
                    <input type="number" inputMode="numeric" min={1} max={1440} value={minutes} onChange={(event) => setMinutes(event.target.value)} placeholder={String(lesson.minutes)}
                        className="h-12 w-28 rounded-2xl border border-r-line bg-r-surface px-4 text-base text-r-ink outline-none placeholder:text-r-muted/60 focus:border-r-accent" />
                    <span className="text-sm text-r-muted">Minuten · optional</span>
                </span>
            </label>

            <label className="mt-6 block">
                <span className="text-sm font-semibold text-r-ink">Was lief schief?</span>
                <textarea value={issue} onChange={(event) => setIssue(event.target.value.slice(0, 500))} rows={3} placeholder="Optional – z. B. „Die Sauce ist nicht eingedickt.“"
                    className="mt-2.5 w-full resize-none rounded-2xl border border-r-line bg-r-surface px-4 py-3 text-base leading-6 text-r-ink outline-none placeholder:text-r-muted/60 focus:border-r-accent" />
            </label>
            {error && <p role="alert" className="mt-4 rounded-2xl border border-r-exam/40 bg-r-exam/10 px-4 py-3 text-sm text-r-ink">{error}</p>}
        </div>

        <div className="fixed inset-x-0 bottom-0 z-20 bg-[linear-gradient(to_top,var(--r-bg)_60%,transparent)] px-5 pt-8 pb-[calc(1rem+env(safe-area-inset-bottom))]">
            <div className="mx-auto max-w-xl">
                <motion.button type="button" whileTap={ready ? { scale: 0.97 } : undefined} onClick={submit} disabled={!ready || busy}
                    className="flex min-h-14 w-full items-center justify-center gap-2 rounded-full bg-r-accent px-6 text-[15px] font-bold text-r-on-accent shadow-[0_14px_34px_-12px_var(--r-accent)] transition disabled:bg-r-raised disabled:text-r-muted disabled:shadow-none">
                    {busy ? <><LoaderCircle size={19} className="animate-spin" aria-hidden="true" />Wird hochgeladen …</> : <><ChefHat size={19} aria-hidden="true" />{!photo ? "Erst ein Foto" : !taste ? "Noch: Wie hat es geschmeckt?" : "Zur Verkostung"}</>}
                </motion.button>
            </div>
        </div>
    </motion.div>;
}
