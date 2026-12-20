"use client";
/* eslint-disable @next/next/no-img-element -- das Kühlschrankfoto ist eine Data-URL */

import { ChangeEvent, FormEvent, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Camera, ChefHat, Compass, Loader2, Pencil, RefreshCw, Sparkles, X } from "lucide-react";

import { success, tick, warn } from "@/lib/haptics";
import { compressImage } from "@/lib/image";
import { ExtraIdea, World, WorldLimits, limitsLine } from "@/lib/reise";
import { reiseApi } from "@/lib/reise-api";
import { CyclingLine } from "@/components/reise-ui";

const message = (error: unknown) => error instanceof Error ? error.message : "Das hat nicht geklappt. Bitte versuche es erneut.";

const EXTRA_LINES = [
    "Der Reiseplaner schaut, was weg muss …",
    "Was kannst du daran Neues lernen? …",
    "Er sucht drei echte Gerichte dazu …",
];
const CIRCUMSTANCE_LINES = [
    "Der Reiseplaner liest deine Umstände …",
    "Er passt die Regeln deiner Welt an …",
];

/** Kurze Beispiele, die zeigen, was alles geht: Reste, ein Rest mit Menge, Lust. */
const EXTRA_EXAMPLES = ["400 g Pute, die heute weg muss", "Ein halber Brokkoli und ein Becher Sahne", "Lust auf etwas mit Kichererbsen"];
const CIRCUMSTANCE_EXAMPLES = ["Viel Protein, wenig Kalorien", "Aufbau – gern mehr Kalorien", "Comfort Food", "Schnell, höchstens 20 Minuten"];

function Problem({ text }: { text: string | null }) {
    return <AnimatePresence>
        {text && <motion.p initial={{ opacity: 0, y: -4 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} role="alert"
            className="mt-3 rounded-2xl border border-r-exam/40 bg-r-exam/10 px-4 py-3 text-sm leading-6 text-r-ink">{text}</motion.p>}
    </AnimatePresence>;
}

function Working({ lines, icon }: { lines: string[]; icon: React.ReactNode }) {
    return <div className="mt-4 rounded-2xl border border-r-accent/40 bg-r-accent/10 px-4 py-3 text-center">
        <span className="mx-auto block w-fit animate-pulse text-r-accent">{icon}</span>
        <div className="mt-1 min-h-6"><CyclingLine lines={lines} className="text-sm text-r-ink" /></div>
    </div>;
}

/** Extra-Station: was weg muss (Text und/oder Kühlschrankfoto) → drei Vorschläge zum Durchwischen → einer wird zur Station. */
export function ExtraForm({ world, onAdded }: { world: World; onAdded: (world: World) => void }) {
    const [text, setText] = useState("");
    const [photo, setPhoto] = useState<string | null>(null);
    const [busy, setBusy] = useState<"ideas" | string | null>(null);
    const [problem, setProblem] = useState<string | null>(null);
    const [result, setResult] = useState<{ have: string; ideas: ExtraIdea[] } | null>(null);
    const [seen, setSeen] = useState<string[]>([]);
    const [active, setActive] = useState(0);
    const ready = text.trim().length >= 2 || photo !== null;

    async function pick(event: ChangeEvent<HTMLInputElement>) {
        const file = event.target.files?.[0];
        event.target.value = "";
        if (!file) return;
        try { tick(); setPhoto(await compressImage(file, 1280)); setProblem(null); } catch (error) { setProblem(message(error)); }
    }

    async function ideas(event?: FormEvent, fresh = false) {
        event?.preventDefault();
        if (!ready || busy) return;
        tick();
        setBusy("ideas");
        setProblem(null);
        const exclude = fresh ? seen : [];
        try {
            const next = await reiseApi.extraIdeas(world.id, { text: text.trim(), ...(photo ? { photo } : {}), exclude });
            success();
            setResult(next);
            setSeen([...exclude, ...next.ideas.map((idea) => idea.title)].slice(-24));
            setActive(0);
        } catch (error) {
            warn();
            setProblem(message(error));
        } finally {
            setBusy(null);
        }
    }

    async function choose(idea: ExtraIdea) {
        if (!result || busy) return;
        tick();
        setBusy(idea.title);
        setProblem(null);
        try {
            const next = await reiseApi.addExtra(world.id, result.have || text.trim(), idea);
            success();
            onAdded(next);
        } catch (error) {
            warn();
            setProblem(message(error));
            setBusy(null);
        }
    }

    if (result) return <div>
        <p className="text-sm leading-6 text-r-muted">Verbraucht: <span className="text-r-ink">{result.have}</span></p>
        <div onScroll={(event) => { const box = event.currentTarget; setActive(Math.round(box.scrollLeft / Math.max(1, box.scrollWidth / result.ideas.length))); }}
            className="-mx-5 mt-4 flex snap-x snap-mandatory gap-3 overflow-x-auto px-5 pb-1 [scrollbar-width:none]">
            {result.ideas.map((idea, index) => <motion.article key={idea.title} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: index * 0.08 }}
                className="flex w-[84%] shrink-0 snap-center flex-col rounded-3xl border border-r-line bg-r-surface p-5">
                <span className="text-5xl leading-none" aria-hidden="true">{idea.emoji}</span>
                {idea.direction && <span className="mt-4 text-xs font-semibold tracking-wide text-r-accent uppercase">{idea.direction}</span>}
                <h3 className="mt-1 text-xl leading-tight font-bold text-r-ink">{idea.title}</h3>
                <p className="mt-2 flex-1 text-sm leading-6 text-r-muted">{idea.focus}</p>
                <button type="button" onClick={() => choose(idea)} disabled={busy !== null}
                    className="mt-5 flex min-h-12 w-full items-center justify-center gap-2 rounded-full bg-r-accent text-[15px] font-bold text-r-on-accent transition active:scale-[0.98] disabled:opacity-50">
                    {busy === idea.title ? <Loader2 size={17} className="animate-spin" aria-hidden="true" /> : <ChefHat size={17} aria-hidden="true" />}Das koche ich
                </button>
            </motion.article>)}
        </div>
        <div className="mt-3 flex justify-center gap-1.5" aria-hidden="true">
            {result.ideas.map((idea, index) => <span key={idea.title} className={`h-1.5 rounded-full transition-[width,background-color] ${index === active ? "w-5 bg-r-accent" : "w-1.5 bg-r-line"}`} />)}
        </div>
        <Problem text={problem} />
        {busy === "ideas" ? <Working lines={EXTRA_LINES} icon={<Sparkles size={20} aria-hidden="true" />} />
            : <div className="mt-4 flex gap-3">
                <button type="button" onClick={() => { tick(); setResult(null); setProblem(null); }} disabled={busy !== null}
                    className="flex min-h-12 flex-1 items-center justify-center gap-2 rounded-full border border-r-line text-sm font-semibold text-r-ink transition active:scale-[0.98] disabled:opacity-50">
                    <Pencil size={15} aria-hidden="true" />Ändern
                </button>
                <button type="button" onClick={() => ideas(undefined, true)} disabled={busy !== null}
                    className="flex min-h-12 flex-1 items-center justify-center gap-2 rounded-full border border-r-accent/60 text-sm font-semibold text-r-accent transition active:scale-[0.98] disabled:opacity-50">
                    <RefreshCw size={15} aria-hidden="true" />Neue Vorschläge
                </button>
            </div>}
    </div>;

    return <form onSubmit={ideas}>
        <p className="text-sm leading-6 text-r-muted">
            Was muss weg? Schreib es auf oder fotografiere deinen Kühlschrank. Du bekommst drei Vorschläge, aus einem wird eine Station neben deinem Pfad,
            an der du auf deinem Niveau etwas Neues lernst. Der Pfad bleibt, wie er ist.
        </p>
        <textarea value={text} onChange={(event) => { setText(event.target.value); setProblem(null); }} maxLength={300} rows={3} disabled={busy !== null}
            placeholder="z. B. 400 g Pute, die heute weg muss"
            className="mt-4 block w-full resize-none rounded-2xl border border-r-line bg-r-surface px-4 py-3 text-[15px] leading-6 text-r-ink outline-none placeholder:text-r-muted/60 focus:border-r-accent disabled:opacity-60" />
        <label className="mt-3 flex min-h-14 cursor-pointer items-center gap-3 rounded-2xl border border-dashed border-r-line px-3 py-2 transition active:opacity-70">
            {photo
                ? <img src={photo} alt="Dein Kühlschrank" className="h-11 w-11 rounded-xl object-cover" />
                : <span className="grid h-11 w-11 place-items-center rounded-xl bg-r-raised text-r-accent"><Camera size={20} aria-hidden="true" /></span>}
            <span className="flex-1 text-sm">
                <span className="block font-semibold text-r-ink">{photo ? "Kühlschrankfoto dabei" : "Kühlschrank fotografieren"}</span>
                <span className="block text-xs text-r-muted">{photo ? "Tippen zum Ändern" : "Optional – auch ohne Text"}</span>
            </span>
            {photo && <button type="button" onClick={(event) => { event.preventDefault(); tick(); setPhoto(null); }} aria-label="Foto entfernen"
                className="grid h-10 w-10 place-items-center rounded-full text-r-muted active:opacity-60 relative hit"><X size={18} aria-hidden="true" /></button>}
            <input type="file" accept="image/*" onChange={pick} className="sr-only" aria-label="Foto vom Kühlschrank" disabled={busy !== null} />
        </label>
        <div className="mt-2">
            {EXTRA_EXAMPLES.map((item) => <button key={item} type="button" disabled={busy !== null} onClick={() => { tick(); setText(item); setProblem(null); }}
                className={`flex min-h-11 w-full items-center gap-2 border-b border-r-line/60 py-2 text-left text-sm transition active:opacity-60 ${text === item ? "font-semibold text-r-accent" : "text-r-ink"}`}>
                <Sparkles size={14} className={`shrink-0 ${text === item ? "text-r-accent" : "text-r-muted"}`} aria-hidden="true" />{item}
            </button>)}
        </div>
        <Problem text={problem} />
        {busy ? <Working lines={EXTRA_LINES} icon={<Sparkles size={20} aria-hidden="true" />} />
            : <button type="submit" disabled={!ready}
                className="mt-4 flex min-h-14 w-full items-center justify-center gap-2 rounded-full bg-r-accent text-[15px] font-bold text-r-on-accent shadow-[0_14px_34px_-14px_var(--r-accent)] transition active:scale-[0.98] disabled:opacity-40">
                <Sparkles size={17} aria-hidden="true" />Vorschläge holen
            </button>}
    </form>;
}

/** Umstände der Welt in eigenen Worten: Sie wirken auf die nächsten Gerichte, Lernstand und Lehrplan bleiben. */
export function CircumstancesForm({ world, onChanged }: { world: World; onChanged: (world: World, note: string) => void }) {
    const [text, setText] = useState(world.circumstances ?? "");
    const [busy, setBusy] = useState(false);
    const [problem, setProblem] = useState<string | null>(null);
    const changed = text.trim() !== (world.circumstances ?? "").trim();

    async function save(event?: FormEvent) {
        event?.preventDefault();
        if (busy || !changed) return;
        tick();
        setBusy(true);
        setProblem(null);
        try {
            const next = await reiseApi.setCircumstances(world.id, text.trim());
            success();
            onChanged(next, text.trim() ? "Umstände gelten ab der nächsten Station." : "Umstände herausgenommen.");
        } catch (error) {
            warn();
            setProblem(message(error));
            setBusy(false);
        }
    }

    return <form onSubmit={save}>
        <p className="text-sm leading-6 text-r-muted">
            Unter welchen Umständen kochst du gerade in „{world.name}“? Ein Ziel wie Cut oder Aufbau, eine Stimmung wie Comfort Food, wenig Zeit.
            Sie gelten für die nächsten Gerichte – dein Lernstand und dein Pfad bleiben, wenn sie sich ändern.
        </p>
        <textarea value={text} onChange={(event) => { setText(event.target.value); setProblem(null); }} maxLength={300} rows={2} disabled={busy}
            placeholder="z. B. Viel Protein, wenig Kalorien"
            className="mt-4 block w-full resize-none rounded-2xl border border-r-line bg-r-surface px-4 py-3 text-[15px] leading-6 text-r-ink outline-none placeholder:text-r-muted/60 focus:border-r-accent disabled:opacity-60" />
        <div className="mt-2 grid grid-cols-2 gap-x-4">
            {CIRCUMSTANCE_EXAMPLES.map((item) => <button key={item} type="button" disabled={busy} onClick={() => { tick(); setText(item); setProblem(null); }}
                className={`flex min-h-11 items-center gap-2 border-b border-r-line/60 py-2 text-left text-sm transition active:opacity-60 ${text === item ? "font-semibold text-r-accent" : "text-r-ink"}`}>
                <Compass size={14} className={`shrink-0 ${text === item ? "text-r-accent" : "text-r-muted"}`} aria-hidden="true" />{item}
            </button>)}
        </div>
        {(world.rules.length > 0 || limitsLine(world.limits)) && <p className="mt-4 text-xs leading-5 text-r-muted">Gerade gilt: {[...world.rules, limitsLine(world.limits)].filter(Boolean).join(" · ")}</p>}
        <Problem text={problem} />
        {busy ? <Working lines={CIRCUMSTANCE_LINES} icon={<Compass size={20} aria-hidden="true" />} />
            : <button type="submit" disabled={!changed}
                className="mt-4 flex min-h-14 w-full items-center justify-center gap-2 rounded-full bg-r-accent text-[15px] font-bold text-r-on-accent shadow-[0_14px_34px_-14px_var(--r-accent)] transition active:scale-[0.98] disabled:opacity-40">
                <Compass size={17} aria-hidden="true" />{text.trim() || !world.circumstances ? "Umstände übernehmen" : "Umstände herausnehmen"}
            </button>}
    </form>;
}

const LIMIT_FIELDS: { key: keyof WorldLimits; label: string; unit: string }[] = [
    { key: "min_kcal", label: "Kcal ab", unit: "kcal" },
    { key: "max_kcal", label: "Kcal bis", unit: "kcal" },
    { key: "min_protein_g", label: "Protein ab", unit: "g" },
    { key: "max_minutes", label: "Zeit bis", unit: "Min." },
];
const asText = (limits?: WorldLimits) => Object.fromEntries(LIMIT_FIELDS.map(({ key }) => [key, limits?.[key] ? String(limits[key]) : ""])) as Record<keyof WorldLimits, string>;

/** Das Ziel pro Portion als Zahlen: Forge rechnet jedes Rezept damit nach, der Koch bessert nach, wenn es nicht passt. */
export function LimitsForm({ world, onChanged }: { world: World; onChanged: (world: World, note: string) => void }) {
    const [values, setValues] = useState(() => asText(world.limits));
    const [busy, setBusy] = useState(false);
    const [problem, setProblem] = useState<string | null>(null);
    const initial = asText(world.limits);
    const changed = LIMIT_FIELDS.some(({ key }) => values[key] !== initial[key]);

    async function save(event?: FormEvent) {
        event?.preventDefault();
        if (busy || !changed) return;
        tick();
        setBusy(true);
        setProblem(null);
        const limits = Object.fromEntries(LIMIT_FIELDS.map(({ key }) => [key, values[key] ? Number(values[key]) : null])) as WorldLimits;
        try {
            const next = await reiseApi.setLimits(world.id, limits);
            success();
            onChanged(next, "Ziel gilt ab der nächsten Station.");
        } catch (error) {
            warn();
            setProblem(message(error));
            setBusy(false);
        }
    }

    return <form onSubmit={save} className="mt-9">
        <h3 className="text-base font-bold text-r-ink">Ziel pro Portion</h3>
        <p className="mt-1 text-sm leading-6 text-r-muted">Jedes Rezept wird mit einer Lebensmitteldatenbank nachgerechnet. Passt es nicht, bessert der Koch nach. Leer heißt: egal.</p>
        <div className="mt-3 grid grid-cols-2 gap-x-4">
            {LIMIT_FIELDS.map(({ key, label, unit }) => <label key={key} className="flex min-h-14 items-center justify-between gap-2 border-b border-r-line/60 py-2">
                <span className="text-sm text-r-muted">{label}</span>
                <span className="flex items-baseline gap-1">
                    <input value={values[key]} inputMode="numeric" maxLength={4} disabled={busy} aria-label={label} placeholder="–"
                        onChange={(event) => { setValues({ ...values, [key]: event.target.value.replace(/\D/g, "") }); setProblem(null); }}
                        className="w-14 bg-transparent text-right text-[17px] font-semibold text-r-ink outline-none placeholder:text-r-muted/50 focus:text-r-accent" />
                    <span className="text-xs text-r-muted">{unit}</span>
                </span>
            </label>)}
        </div>
        <Problem text={problem} />
        <button type="submit" disabled={!changed || busy}
            className="mt-4 flex min-h-12 w-full items-center justify-center gap-2 rounded-full border border-r-accent/60 text-sm font-semibold text-r-accent transition active:scale-[0.98] disabled:opacity-40">
            {busy ? <Loader2 size={16} className="animate-spin" aria-hidden="true" /> : <Compass size={16} aria-hidden="true" />}Ziel speichern
        </button>
    </form>;
}
