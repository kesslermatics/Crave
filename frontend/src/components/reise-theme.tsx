"use client";

import { FormEvent, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { LoaderCircle, Palette, X } from "lucide-react";

import { success, tick, warn } from "@/lib/haptics";
import { World } from "@/lib/reise";
import { reiseApi } from "@/lib/reise-api";
import { CyclingLine } from "@/components/reise-ui";

const message = (error: unknown) => error instanceof Error ? error.message : "Das hat nicht geklappt. Bitte versuche es erneut.";

const THEME_LINES = [
    "Der Reiseplaner liest dein Thema …",
    "Passt es zu deiner Welt? …",
    "Er prüft deine Regeln und dein Küchenprofil …",
    "Wie werden deine Gerichte dazu? …",
];

/** Vorschläge passend zur Jahreszeit, dazu zwei, die immer gehen. */
function suggestions(month: number) {
    const season = month === 11 ? ["Advent", "Winterküche", "Comfort Food"]
        : month <= 1 ? ["Winterküche", "Comfort Food", "Leicht ins neue Jahr"]
            : month <= 4 ? ["Frühlingsküche", month >= 3 ? "Spargelzeit" : "Bärlauch", "Leicht & frisch"]
                : month <= 7 ? ["Sommer & Grill", "Mediterraner Sommer", "Picknick"]
                    : ["Herbstküche", "Kürbiszeit", "Pilzsaison"];
    return [...season, "Streetfood", "Omas Küche"];
}

/** Welt-Thema setzen, wechseln oder herausnehmen. Die KI prüft, ob das Thema zur Welt passt, und lehnt sonst mit Begründung ab. */
export function ThemeForm({ world, onChanged }: { world: World; onChanged: (world: World, note: string) => void }) {
    const [text, setText] = useState("");
    const [busy, setBusy] = useState<"set" | "clear" | null>(null);
    const [problem, setProblem] = useState<string | null>(null);
    const theme = world.theme;

    async function submit(event?: FormEvent) {
        event?.preventDefault();
        if (text.trim().length < 2 || busy) return;
        tick();
        setBusy("set");
        setProblem(null);
        try {
            const next = await reiseApi.setTheme(world.id, text.trim());
            success();
            onChanged(next, `Thema „${next.theme?.label ?? text.trim()}“ ist an.`);
        } catch (error) {
            warn();
            setProblem(message(error));
            setBusy(null);
        }
    }

    async function clear() {
        if (busy) return;
        tick();
        setBusy("clear");
        setProblem(null);
        try {
            const next = await reiseApi.clearTheme(world.id);
            onChanged(next, "Thema herausgenommen.");
        } catch (error) {
            warn();
            setProblem(message(error));
            setBusy(null);
        }
    }

    return <form onSubmit={submit}>
        {theme && <div className="rounded-[1.5rem] border border-r-accent/50 bg-r-accent/10 p-4">
            <p className="flex items-center gap-2.5">
                <span className="text-2xl leading-none" aria-hidden="true">{theme.emoji}</span>
                <span className="min-w-0 flex-1">
                    <span className="block text-[11px] font-semibold tracking-[0.18em] text-r-accent uppercase">Aktuelles Thema</span>
                    <span className="block font-display text-xl leading-tight font-semibold text-r-ink">{theme.label}</span>
                </span>
            </p>
            <p className="mt-2 text-sm leading-6 text-r-muted">{theme.note}</p>
            <button type="button" onClick={clear} disabled={busy !== null}
                className="mt-3 flex min-h-11 items-center gap-1.5 rounded-full border border-r-line bg-r-raised px-4 text-sm font-semibold text-r-ink transition active:scale-95 disabled:opacity-50">
                {busy === "clear" ? <LoaderCircle size={15} className="animate-spin" aria-hidden="true" /> : <X size={15} aria-hidden="true" />}Thema herausnehmen
            </button>
        </div>}

        <p className={`text-sm leading-6 text-r-muted ${theme ? "mt-5" : ""}`}>
            {theme ? "Oder ein anderes Thema: " : ""}Gib „{world.name}“ ein Thema, z. B. passend zur Jahreszeit. Jedes neue Gericht passt dann dazu, bis du es herausnimmst.
            Regionen, Lernziele und Regeln bleiben gleich, schon vorbereitete Stationen behalten ihr Gericht.
        </p>
        <label className="mt-4 block">
            <span className="text-xs font-semibold text-r-muted">{theme ? "Neues Thema" : "Thema"}</span>
            <input value={text} onChange={(event) => { setText(event.target.value); setProblem(null); }} maxLength={120} disabled={busy !== null} enterKeyHint="done"
                placeholder="z. B. Advent oder Streetfood"
                className="mt-1.5 block min-h-12 w-full rounded-2xl border border-r-line bg-r-surface px-4 text-[15px] text-r-ink outline-none placeholder:text-r-muted/60 focus:border-r-accent disabled:opacity-60" />
        </label>
        <div className="mt-2.5 flex flex-wrap gap-1.5">
            {suggestions(new Date().getMonth()).filter((item) => item !== theme?.label).map((item) => <button key={item} type="button" disabled={busy !== null}
                onClick={() => { tick(); setText(item); setProblem(null); }}
                className={`rounded-full px-3 py-1.5 text-xs font-semibold transition active:scale-95 ${text === item ? "bg-r-accent text-r-on-accent" : "border border-r-line bg-r-surface text-r-ink"}`}>{item}</button>)}
        </div>
        <AnimatePresence>
            {problem && <motion.p initial={{ opacity: 0, y: -4 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} role="alert" className="mt-3 rounded-2xl border border-r-exam/40 bg-r-exam/10 px-4 py-3 text-sm leading-6 text-r-ink">{problem}</motion.p>}
        </AnimatePresence>
        {busy === "set"
            ? <div className="mt-4 rounded-2xl border border-r-accent/40 bg-r-accent/10 px-4 py-3 text-center">
                <Palette size={20} className="mx-auto animate-pulse text-r-accent" aria-hidden="true" />
                <div className="mt-1 min-h-6"><CyclingLine lines={THEME_LINES} className="text-sm text-r-ink" /></div>
            </div>
            : <button type="submit" disabled={text.trim().length < 2 || busy !== null}
                className="mt-4 flex min-h-14 w-full items-center justify-center gap-2 rounded-full bg-r-accent text-[15px] font-bold text-r-on-accent shadow-[0_14px_34px_-14px_var(--r-accent)] transition active:scale-[0.98] disabled:opacity-40">
                <Palette size={17} aria-hidden="true" />{theme ? "Thema wechseln" : "Thema setzen"}
            </button>}
    </form>;
}
