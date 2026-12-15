"use client";

import { FormEvent, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Compass, Sparkles } from "lucide-react";

import { success, tick, warn } from "@/lib/haptics";
import { World } from "@/lib/reise";
import { reiseApi } from "@/lib/reise-api";
import { CyclingLine } from "@/components/reise-ui";

const message = (error: unknown) => error instanceof Error ? error.message : "Das hat nicht geklappt. Bitte versuche es erneut.";

const EXTRA_LINES = [
    "Der Reiseplaner liest deinen Wunsch …",
    "Was kannst du daran Neues lernen? …",
    "Er sucht ein echtes Gericht dazu …",
];
const CIRCUMSTANCE_LINES = [
    "Der Reiseplaner liest deine Umstände …",
    "Er passt die Regeln deiner Welt an …",
];

/** Kurze Beispiele, die zeigen, was alles geht: Reste, Lust, Anlass. */
const EXTRA_EXAMPLES = ["Ich hab noch 200 g Pute und einen Brokkoli", "Lust auf etwas mit Kichererbsen", "Etwas, das ich morgen mitnehmen kann"];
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

/** Extra-Station: ein Wunsch neben dem Pfad (Reste, Lust, Anlass). Kostenlos und so oft man will. */
export function ExtraForm({ world, onAdded }: { world: World; onAdded: (world: World) => void }) {
    const [text, setText] = useState("");
    const [busy, setBusy] = useState(false);
    const [problem, setProblem] = useState<string | null>(null);

    async function submit(event?: FormEvent) {
        event?.preventDefault();
        if (text.trim().length < 2 || busy) return;
        tick();
        setBusy(true);
        setProblem(null);
        try {
            const next = await reiseApi.addExtra(world.id, text.trim());
            success();
            onAdded(next);
        } catch (error) {
            warn();
            setProblem(message(error));
            setBusy(false);
        }
    }

    return <form onSubmit={submit}>
        <p className="text-sm leading-6 text-r-muted">
            Was willst du als Nächstes kochen? Reste im Kühlschrank, Lust auf etwas Bestimmtes, ein Anlass – daraus wird eine eigene Station neben deinem Pfad,
            an der du auf deinem Niveau etwas Neues lernst. Der Pfad bleibt, wie er ist.
        </p>
        <textarea value={text} onChange={(event) => { setText(event.target.value); setProblem(null); }} maxLength={300} rows={3} disabled={busy}
            placeholder="z. B. Ich hab noch 200 g Pute und einen Brokkoli"
            className="mt-4 block w-full resize-none rounded-2xl border border-r-line bg-r-surface px-4 py-3 text-[15px] leading-6 text-r-ink outline-none placeholder:text-r-muted/60 focus:border-r-accent disabled:opacity-60" />
        <div className="mt-2">
            {EXTRA_EXAMPLES.map((item) => <button key={item} type="button" disabled={busy} onClick={() => { tick(); setText(item); setProblem(null); }}
                className={`flex min-h-11 w-full items-center gap-2 border-b border-r-line/60 py-2 text-left text-sm transition active:opacity-60 ${text === item ? "font-semibold text-r-accent" : "text-r-ink"}`}>
                <Sparkles size={14} className={`shrink-0 ${text === item ? "text-r-accent" : "text-r-muted"}`} aria-hidden="true" />{item}
            </button>)}
        </div>
        <Problem text={problem} />
        {busy ? <Working lines={EXTRA_LINES} icon={<Sparkles size={20} aria-hidden="true" />} />
            : <button type="submit" disabled={text.trim().length < 2}
                className="mt-4 flex min-h-14 w-full items-center justify-center gap-2 rounded-full bg-r-accent text-[15px] font-bold text-r-on-accent shadow-[0_14px_34px_-14px_var(--r-accent)] transition active:scale-[0.98] disabled:opacity-40">
                <Sparkles size={17} aria-hidden="true" />Extra-Station planen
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
        {world.rules.length > 0 && <p className="mt-4 text-xs leading-5 text-r-muted">Gerade gilt: {world.rules.join(" · ")}</p>}
        <Problem text={problem} />
        {busy ? <Working lines={CIRCUMSTANCE_LINES} icon={<Compass size={20} aria-hidden="true" />} />
            : <button type="submit" disabled={!changed}
                className="mt-4 flex min-h-14 w-full items-center justify-center gap-2 rounded-full bg-r-accent text-[15px] font-bold text-r-on-accent shadow-[0_14px_34px_-14px_var(--r-accent)] transition active:scale-[0.98] disabled:opacity-40">
                <Compass size={17} aria-hidden="true" />{text.trim() || !world.circumstances ? "Umstände übernehmen" : "Umstände herausnehmen"}
            </button>}
    </form>;
}
