"use client";
/* eslint-disable @next/next/no-img-element -- Fotos sind lokale Data-URLs */

import { ChangeEvent, useState } from "react";
import { motion } from "framer-motion";
import { Camera, ChefHat, ImagePlus, LoaderCircle, ScrollText, Timer, X } from "lucide-react";

import { tick, warn } from "@/lib/haptics";
import { compressImage } from "@/lib/image";
import { StationVisit, checkScales, visitor } from "@/lib/reise";
import { SubmissionInput } from "@/lib/reise-api";
import { ease } from "@/components/reise-ui";
import { VisitorIcon } from "@/components/reise-visit";

const TASTE = ["", "ungenießbar", "schlecht", "mäßig", "geht so", "okay", "ordentlich", "gut", "sehr gut", "hervorragend", "grandios"];
const MAX_STEP_PHOTOS = 2;

/** Prüfung: Zwischenfotos und Zeit sind Pflicht, die Meisterprüfung braucht ein Foto pro Gang. */
export type ExamSubmit = { limit: number | null; elapsed: number | null; courses: string[] };

/**
 * Die Abgabe: Foto vom fertigen Gericht (Pflicht), bis zu zwei Zwischenfotos (je +10 % XP) und die
 * Selbsteinschätzung. Die Jury kann nicht probieren – Geschmack und Skalen sind ihre Zunge.
 */
export function Submit({ title, photoHints, minutesHint, recipeType, exam = null, visit = null, onClose, onSubmit }: {
    title: string; photoHints: string[]; minutesHint: number | null; recipeType: string; exam?: ExamSubmit | null;
    /** Ein angekündigter Besuch: Kontrollfotos (Lebensmittelkontrolle, Tellerwäscher), Erklärung (Kochschüler), Zeit (Mittagsansturm). */
    visit?: StationVisit | null;
    onClose: () => void; onSubmit: (input: SubmissionInput) => Promise<void>;
}) {
    const scales = checkScales(recipeType);
    const courses = exam?.courses.length === 2 ? exam.courses : null;
    const [photo, setPhoto] = useState<string | null>(null);
    const [secondPhoto, setSecondPhoto] = useState<string | null>(null);
    const [stepPhotos, setStepPhotos] = useState<string[]>([]);
    const [taste, setTaste] = useState(0);
    const [picked, setPicked] = useState<number[]>(scales.map(() => 2));
    const [minutes, setMinutes] = useState(exam?.elapsed ? String(exam.elapsed) : "");
    const [issue, setIssue] = useState("");
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState("");
    const visitLabels = visit?.task.photos ?? [];
    const [visitPhotos, setVisitPhotos] = useState<(string | null)[]>(visitLabels.map(() => null));
    const [explanation, setExplanation] = useState("");
    const student = visit?.key === "schueler";
    const rush = visit?.key === "ansturm" ? visit.task.minutes ?? null : null;
    const limit = exam?.limit ?? rush;
    const parsed = Number.parseInt(minutes, 10);
    const minutesValue = Number.isFinite(parsed) && parsed > 0 ? parsed : null;
    const overTime = Boolean(limit && minutesValue && minutesValue > limit);
    const missingVisitPhoto = visitLabels.findIndex((_, index) => !visitPhotos[index]);

    async function pick(event: ChangeEvent<HTMLInputElement>, target: "photo" | "second" | "step" | number) {
        const file = event.target.files?.[0];
        event.target.value = "";
        if (!file) return;
        try {
            const image = await compressImage(file, target === "photo" || target === "second" ? 1280 : 1024);
            tick();
            if (typeof target === "number") setVisitPhotos((current) => current.map((item, index) => index === target ? image : item));
            else if (target === "step") setStepPhotos((current) => [...current, image].slice(0, MAX_STEP_PHOTOS));
            else if (target === "second") setSecondPhoto(image);
            else setPhoto(image);
            setError("");
        } catch (caught) {
            setError((caught as Error).message);
        }
    }

    // Was noch fehlt, in der Reihenfolge der Seite. Leer: bereit zur Abgabe.
    const missing = !photo ? (courses ? `Noch: Foto von „${courses[0]}“` : "Erst ein Foto")
        : courses && !secondPhoto ? `Noch: Foto von „${courses[1]}“`
            : exam && stepPhotos.length < MAX_STEP_PHOTOS ? `Noch: ${MAX_STEP_PHOTOS - stepPhotos.length === 1 ? "1 Zwischenfoto" : `${MAX_STEP_PHOTOS} Zwischenfotos`}`
                : missingVisitPhoto >= 0 ? `Noch: ${visitLabels.length > 1 ? `Kontrollfoto ${missingVisitPhoto + 1}` : "Foto für den Besuch"}`
                    : student && explanation.trim().length < 15 ? "Noch: Deine Erklärung für den Schüler"
                        : !taste ? "Noch: Wie hat es geschmeckt?"
                            : (exam || rush) && !minutesValue ? "Noch: Wie lange hast du gebraucht?" : "";

    async function submit() {
        if (!photo || missing || busy) return;
        setBusy(true);
        setError("");
        try {
            await onSubmit({
                photo, step_photos: stepPhotos, second_photo: courses ? secondPhoto : null,
                visit_photos: visitPhotos.filter((item): item is string => Boolean(item)), explanation: student ? explanation.trim() : "",
                check: {
                    taste, scales: scales.map((scale, index) => ({ label: scale.label, value: scale.values[picked[index]] })),
                    minutes: minutesValue, issue: issue.trim(),
                },
            });
        } catch (caught) {
            warn();
            setError(caught instanceof Error ? caught.message : "Die Abgabe hat nicht geklappt. Bitte versuche es erneut.");
            setBusy(false);
        }
    }

    const ready = !missing;
    return <motion.div className="fixed inset-0 z-[66] overflow-y-auto overscroll-contain bg-r-bg" role="dialog" aria-modal="true" aria-label="Abgabe"
        initial={{ y: "100%" }} animate={{ y: 0 }} exit={{ y: "100%" }} transition={{ duration: 0.45, ease }}>
        <div className="sticky top-0 z-10 border-b border-r-line bg-r-bg/85 backdrop-blur-xl">
            <div className="mx-auto flex max-w-xl items-center gap-3 px-5 pt-[calc(0.75rem+env(safe-area-inset-top))] pb-3">
                <button type="button" onClick={onClose} aria-label="Abgabe schließen" className="grid h-11 w-11 shrink-0 place-items-center rounded-full border border-r-line bg-r-raised text-r-ink transition active:scale-90">
                    <X size={20} aria-hidden="true" />
                </button>
                <div className="min-w-0">
                    <p className={`text-sm font-semibold ${exam ? "text-r-exam" : "text-r-accent"}`}>{exam ? "Prüfungsabgabe" : "Abgabe"}</p>
                    <p className="truncate text-sm font-semibold text-r-ink">{title}</p>
                </div>
            </div>
        </div>

        <div className="mx-auto max-w-xl px-5 pt-5 pb-36">
            <h2 className="font-display text-2xl font-semibold text-r-ink">{courses ? "Deine Gänge" : "Dein Gericht"}</h2>
            <p className="mt-1 text-sm leading-6 text-r-muted">Ein Foto von oben oder schräg, bei gutem Licht. Zeig auch den Anschnitt, wenn es um den Garpunkt geht.</p>
            <div data-tut="abgabe-foto">{courses
                ? <>
                    <DishPhoto photo={photo} label={`Gang 1 · ${courses[0]}`} prompt={`Gang 1 · ${courses[0]}`} onPick={(event) => pick(event, "photo")} />
                    <DishPhoto photo={secondPhoto} label={`Gang 2 · ${courses[1]}`} prompt={`Gang 2 · ${courses[1]}`} onPick={(event) => pick(event, "second")} />
                </>
                : <DishPhoto photo={photo} label="Foto vom fertigen Gericht" prompt="Foto aufnehmen oder auswählen" onPick={(event) => pick(event, "photo")} />}</div>

            <div data-tut="abgabe-zwischenfotos"><div className="mt-7 flex items-baseline justify-between gap-3">
                <h3 className="text-sm font-semibold text-r-ink">Zwischenfotos</h3>
                {exam
                    ? <span className="flex items-center gap-1 text-sm font-semibold text-r-exam"><ScrollText size={14} aria-hidden="true" />Pflicht · je +10 % XP</span>
                    : <span className="text-sm font-semibold text-r-accent">+10 % XP je Foto</span>}
            </div>
            {photoHints.length > 0
                ? <ul className="mt-1.5 space-y-1 text-sm leading-6 text-r-muted">{photoHints.map((hint) => <li key={hint} className="flex gap-2"><Camera size={15} className="mt-1 shrink-0 text-r-accent" aria-hidden="true" />{hint}</li>)}</ul>
                : <p className="mt-1 text-sm leading-6 text-r-muted">Zeig der Jury einen wichtigen Moment, z. B. die Kruste nach dem Wenden.</p>}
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
                        {next && <input type="file" accept="image/*" onChange={(event) => pick(event, "step")} className="sr-only" aria-label={`Zwischenfoto ${index + 1}`} />}
                    </label>;
                })}
            </div></div>

            {visit && (visitLabels.length > 0 || student) && <section className="mt-9 rounded-[1.75rem] border-2 p-4" style={{ borderColor: `color-mix(in oklab, ${visitor(visit.key).color} 55%, transparent)` }}>
                <div className="flex items-center gap-3">
                    <VisitorIcon visitKey={visit.key} size={44} />
                    <div>
                        <p className="text-sm text-r-muted">Pflicht für deinen Besuch</p>
                        <p className="font-display text-lg leading-tight font-semibold text-r-ink">{visitor(visit.key).name}</p>
                    </div>
                </div>
                {visitLabels.length > 0 && <div className={`mt-3 grid gap-3 ${visitLabels.length > 1 ? "grid-cols-2" : "grid-cols-1"}`}>
                    {visitLabels.map((label, index) => {
                        const image = visitPhotos[index];
                        return <label key={label} className="relative flex aspect-square cursor-pointer flex-col items-center justify-center gap-2 overflow-hidden rounded-[1.4rem] border-2 border-dashed border-r-line bg-r-surface p-3 text-center text-xs leading-4 font-semibold text-r-muted transition active:scale-[0.98]">
                            {image
                                ? <><img src={image} alt={label} className="absolute inset-0 h-full w-full object-cover" /><span className="absolute inset-x-0 bottom-0 bg-[linear-gradient(to_top,rgba(0,0,0,0.7),transparent)] px-2 pt-6 pb-2 text-xs text-white">Foto ändern</span></>
                                : <><Camera size={22} aria-hidden="true" />{label}</>}
                            <input type="file" accept="image/*" onChange={(event) => pick(event, index)} className="sr-only" aria-label={label} />
                        </label>;
                    })}
                </div>}
                {student && <label className="mt-3 block">
                    <span className="block text-sm leading-6 text-r-ink">{visit.task.question}</span>
                    <textarea value={explanation} onChange={(event) => setExplanation(event.target.value.slice(0, 1000))} rows={4} placeholder="Erklär es in deinen Worten – so, dass der Schüler es versteht."
                        className="mt-2.5 w-full resize-none rounded-2xl border border-r-line bg-r-surface px-4 py-3 text-base leading-6 text-r-ink outline-none placeholder:text-r-muted/60 focus:border-r-accent" />
                </label>}
            </section>}

            <h2 className="mt-9 font-display text-2xl font-semibold text-r-ink" data-tut="abgabe-einschaetzung">Deine Einschätzung</h2>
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
                    <input type="number" inputMode="numeric" min={1} max={1440} value={minutes} onChange={(event) => setMinutes(event.target.value)} placeholder={minutesHint ? String(minutesHint) : ""}
                        className={`h-12 w-28 rounded-2xl border bg-r-surface px-4 text-base text-r-ink outline-none placeholder:text-r-muted/60 focus:border-r-accent ${overTime ? "border-r-exam" : "border-r-line"}`} />
                    <span className="text-sm text-r-muted">{exam ? `Minuten · Vorgabe ${exam.limit ?? "–"} Min.` : rush ? `Minuten · Ansturm: ${rush} Min.` : "Minuten · optional"}</span>
                </span>
                {exam && <span className={`mt-1.5 flex items-center gap-1.5 text-xs leading-5 ${overTime ? "text-r-exam" : "text-r-muted"}`}>
                    <Timer size={13} aria-hidden="true" />{overTime ? "Über der Zeitvorgabe – das kostet Punkte bei „Zeit & Sorgfalt“. Bleib ehrlich." : exam.elapsed ? "Von deiner Uhr übernommen. Stimmt das?" : "Pflicht in der Prüfung – ehrlich bleiben."}
                </span>}
                {!exam && rush && <span className={`mt-1.5 flex items-center gap-1.5 text-xs leading-5 ${overTime ? "text-r-exam" : "text-r-muted"}`}>
                    <Timer size={13} aria-hidden="true" />{overTime ? "Über der Zeit – kein Bonus vom Ansturm. Bleib trotzdem ehrlich." : "Pflicht beim Mittagsansturm – in der Zeit gibt es +30 Bonus-XP."}
                </span>}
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
                    className={`flex min-h-14 w-full items-center justify-center gap-2 rounded-full px-6 text-[15px] font-bold transition disabled:bg-r-raised disabled:text-r-muted disabled:shadow-none ${exam ? "bg-r-exam text-white shadow-[0_14px_34px_-12px_var(--r-exam)]" : "bg-r-accent text-r-on-accent shadow-[0_14px_34px_-12px_var(--r-accent)]"}`}>
                    {busy ? <><LoaderCircle size={19} className="animate-spin" aria-hidden="true" />Wird hochgeladen …</> : <><ChefHat size={19} aria-hidden="true" />{missing || (exam ? "Dem Prüfungsausschuss abgeben" : "Zur Verkostung")}</>}
                </motion.button>
            </div>
        </div>
    </motion.div>;
}

/** Foto eines fertigen Gerichts (oder Gangs). Ohne capture-Attribut bieten Android und iOS Kamera, Galerie und Dateien zur Auswahl an. */
function DishPhoto({ photo, label, prompt, onPick }: { photo: string | null; label: string; prompt: string; onPick: (event: ChangeEvent<HTMLInputElement>) => void }) {
    return <label className="relative mt-3 flex aspect-[4/3] w-full cursor-pointer items-center justify-center overflow-hidden rounded-[1.75rem] border-2 border-dashed border-r-line bg-r-surface text-sm font-semibold text-r-muted transition active:scale-[0.99] focus-within:ring-4 focus-within:ring-r-accent/30">
        {photo
            ? <>
                <img src={photo} alt={label} className="absolute inset-0 h-full w-full object-cover" />
                <span className="absolute inset-x-0 bottom-0 flex items-center justify-end gap-1.5 bg-[linear-gradient(to_top,rgba(0,0,0,0.7),transparent)] px-4 pt-10 pb-3 text-sm font-semibold text-white"><Camera size={15} aria-hidden="true" />Foto ändern</span>
            </>
            : <span className="flex flex-col items-center gap-3 px-4 text-center">
                <span className="grid h-16 w-16 place-items-center rounded-full bg-r-accent text-r-on-accent shadow-[0_12px_28px_-10px_var(--r-accent)]"><Camera size={28} aria-hidden="true" /></span>
                {prompt}
            </span>}
        <input type="file" accept="image/*" onChange={onPick} className="sr-only" aria-label={label} />
    </label>;
}
