"use client";
/* eslint-disable @next/next/no-img-element -- icons are generated data URLs */
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { motion } from "framer-motion";
import { Check, ChevronLeft, LoaderCircle, RefreshCw, WandSparkles } from "lucide-react";
import { EventFrame } from "@/components/event-page";
import { loadHandicapIcons } from "@/components/handicap-icons";
import { ease } from "@/components/reise-ui";
import { eventApi } from "@/lib/events";
import { success, tick, warn } from "@/lib/haptics";

type Preview = { handicap_id: string; title: string; image_data: string; style_hint: string; prompt: string };
/** Ohne total: Das Konto verwaltet Crave nicht. */
type Status = { icons: Record<string, string>; total?: number; done: number; approved: boolean; generating: boolean; preview: Preview | null };

/** Admin: generate a style sample for one handicap, iterate on it, then approve to generate all icons. */
export function AdminHandicapIcons() {
    const [state, setState] = useState<Status | null>(null);
    const [styleHint, setStyleHint] = useState("");
    const [busy, setBusy] = useState<"" | "preview" | "approve">("");
    const [error, setError] = useState("");
    const [tiers, setTiers] = useState<{ tier: string; label: string; items: { id: string; title: string }[] }[]>([]);
    const [selected, setSelected] = useState("");

    const load = useCallback(() => eventApi<Status>("/handicaps/icons").then((result) => { setState(result); return result; }), []);
    useEffect(() => {
        load().then((result) => { setStyleHint(result.preview?.style_hint ?? ""); setSelected(result.preview?.handicap_id ?? ""); }).catch((caught: Error) => setError(caught.message));
        eventApi<{ tiers: { tier: string; label: string; items: { id: string; title: string }[] }[] }>("/handicaps").then((result) => setTiers(result.tiers)).catch(() => undefined);
    }, [load]);
    useEffect(() => {
        if (!state?.generating && !(state?.approved && state.done < (state.total ?? 0))) return;
        const timer = window.setInterval(() => { void load().then(() => loadHandicapIcons(true)); }, 5000);
        return () => window.clearInterval(timer);
    }, [state, load]);

    const titles = new Map(tiers.flatMap((tier) => tier.items).map((item) => [item.id, item.title]));
    async function preview() {
        setBusy("preview"); setError("");
        try {
            const result = await eventApi<Preview>("/admin/handicap-icons/preview", { method: "POST", body: { handicap_id: selected || null, style_hint: styleHint } });
            setState((current) => current && { ...current, preview: result });
            setSelected(result.handicap_id);
            success();
        } catch (caught) { warn(); setError((caught as Error).message); } finally { setBusy(""); }
    }
    // Freigeben fragt erst nach: es erzeugt alle Icons neu (und ersetzt einen bisherigen Stil).
    const [confirmApprove, setConfirmApprove] = useState(false);
    async function approve() {
        setConfirmApprove(false);
        setBusy("approve"); setError("");
        try { await eventApi("/admin/handicap-icons/approve", { method: "POST" }); await load(); success(); }
        catch (caught) { warn(); setError((caught as Error).message); } finally { setBusy(""); }
    }

    const field = "mt-2 w-full rounded-[1.4rem] border border-r-line bg-r-raised px-4 text-base text-r-ink outline-none placeholder:text-r-muted/60 focus:border-r-accent";
    const button = "flex min-h-14 w-full items-center justify-center gap-2 rounded-full px-6 text-[15px] font-bold transition active:scale-[0.97] disabled:opacity-60";
    const spinner = <LoaderCircle size={18} className="animate-spin" aria-hidden="true" />;
    const outdated = state?.preview && (styleHint.trim() !== state.preview.style_hint || (selected && selected !== state.preview.handicap_id));
    const top = <Link href="/handicaps" aria-label="Zurück zum Handicap-Shop" className="-ml-2 grid h-11 w-11 shrink-0 place-items-center rounded-full text-r-muted transition active:scale-90"><ChevronLeft size={22} aria-hidden="true" /></Link>;
    if (state && state.total === undefined) return <EventFrame tone="#e8734a" top={top}><p className="mt-24 text-center font-display text-[1.6rem] leading-snug font-semibold text-balance">Symbole malen kann nur, wer Crave verwaltet.</p></EventFrame>;
    return <EventFrame tone="#e8734a" top={top}>
        <header className="mt-1 text-center">
            <h1 className="font-display text-[2.2rem] leading-[1.06] font-semibold tracking-[-0.01em] text-balance">Handicap-Symbole</h1>
            <p className="mx-auto mt-3 max-w-sm text-[16px] leading-6 text-balance text-r-muted">Erst eine Probe für ein Handicap, dann alle im gleichen Stil. Was fehlt, malt Crave beim nächsten Serverstart nach.</p>
        </header>
        {error && <p role="alert" className="mt-6 text-center text-[15px] leading-6 text-balance text-r-exam">{error}</p>}
        {!state ? !error && <div className="grid h-[40svh] place-items-center"><LoaderCircle size={28} className="animate-spin text-r-accent" aria-label="Lädt" /></div> : <>
            <div className="relative mx-auto mt-8 w-fit text-center" aria-live="polite">
                {state.preview
                    ? <motion.img key={state.preview.image_data.slice(-60)} initial={{ opacity: 0, scale: 0.85 }} animate={{ opacity: 1, scale: 1 }} transition={{ type: "spring", stiffness: 300, damping: 22 }} src={state.preview.image_data} alt={`Probe: ${state.preview.title}`} className={`h-40 w-40 rounded-full object-cover shadow-[0_26px_44px_-18px_rgba(0,0,0,0.95)] ring-2 ring-r-accent transition-opacity ${busy === "preview" ? "opacity-40" : ""}`} />
                    : <span className="grid h-40 w-40 place-items-center rounded-full border border-dashed border-r-ink/25 text-r-muted"><WandSparkles size={34} strokeWidth={1.5} aria-hidden="true" /></span>}
                <p className="mt-3 font-display text-[1.2rem] font-semibold text-balance">{state.preview ? state.preview.title : "Noch keine Probe"}</p>
            </div>

            <label className="mt-9 block font-display text-[1.2rem] font-semibold">Stil
                <textarea value={styleHint} onChange={(change) => setStyleHint(change.target.value)} maxLength={400} rows={3} placeholder="Leer lassen für den Standardstil, eine Art Knetfigur" className={`${field} py-3 font-sans leading-6 font-normal`} />
            </label>
            <p className="mt-2 text-sm leading-6 text-r-muted">Das Motiv kommt automatisch dazu.</p>
            <label className="mt-6 block font-display text-[1.2rem] font-semibold">Handicap für die Probe
                <select value={selected} onChange={(change) => { tick(); setSelected(change.target.value); }} className={`${field} min-h-12 font-sans font-normal`}>
                    <option value="">Zufällig</option>
                    {tiers.map((tier) => <optgroup key={tier.tier} label={tier.label}>{tier.items.map((item) => <option key={item.id} value={item.id}>{item.title}</option>)}</optgroup>)}
                </select>
            </label>

            <div className="mt-8 space-y-3">
                <button type="button" onClick={() => { tick(); void preview(); }} disabled={busy !== ""} className={`${button} ${state.preview && !outdated ? "border border-r-line bg-r-raised text-r-ink" : "bg-r-accent text-r-on-accent"}`}>{busy === "preview" ? <>{spinner}Probe wird gemalt …</> : state.preview ? <><RefreshCw size={17} aria-hidden="true" />Neue Probe malen</> : <><WandSparkles size={17} aria-hidden="true" />Probe malen</>}</button>
                {outdated && <p className="text-center text-sm leading-6 text-balance text-r-muted">Deine Änderungen gelten erst nach einer neuen Probe.</p>}
                {state.preview && !confirmApprove && <button type="button" onClick={() => { tick(); setConfirmApprove(true); }} disabled={busy !== ""} className={`${button} ${outdated ? "border border-r-line bg-r-raised text-r-ink" : "bg-r-accent text-r-on-accent"}`}>{busy === "approve" ? <>{spinner}Wird gestartet …</> : <><Check size={18} aria-hidden="true" />Passt, alle so malen</>}</button>}
                {state.preview && confirmApprove && <motion.div role="alertdialog" aria-labelledby="approve-title" aria-describedby="approve-text" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.25, ease }} className="border-t border-r-line pt-6 text-center">
                    <h2 id="approve-title" className="font-display text-2xl font-semibold text-balance">Alle {state.total} Handicaps so malen?</h2>
                    <p id="approve-text" className="mx-auto mt-2 max-w-sm text-[15px] leading-6 text-balance text-r-muted">{state.approved ? "Die bisherigen Symbole in einem anderen Stil werden dabei ersetzt." : "Das läuft im Hintergrund und dauert ein paar Minuten."}</p>
                    <button type="button" onClick={() => { tick(); void approve(); }} className={`${button} mt-5 bg-r-accent text-r-on-accent`}>Alle malen</button>
                    <button type="button" autoFocus onClick={() => { tick(); setConfirmApprove(false); }} className="mt-1 min-h-12 px-6 text-[15px] font-semibold">Abbrechen</button>
                </motion.div>}
            </div>

            {state.preview && <details className="mt-6 text-sm text-r-muted"><summary className="cursor-pointer py-3 font-semibold">Was die Bild-KI bekommen hat</summary><p className="mt-1 leading-6 break-words">{state.preview.prompt}</p></details>}

            <section className="mt-10" aria-labelledby="icons-title">
                <h2 id="icons-title" className="flex items-baseline justify-between gap-3 font-display text-2xl font-semibold">Schon gemalt<span className="font-sans text-sm font-normal text-r-muted tabular-nums">{state.done} von {state.total}</span></h2>
                {state.generating && <p className="mt-2 flex items-center gap-2 text-[15px] text-r-accent" role="status">{spinner}Die nächsten werden gemalt</p>}
                {state.done > 0 && <ul className="mt-4 grid grid-cols-5 gap-3 sm:grid-cols-8">{Object.entries(state.icons).map(([id, src]) => <li key={id}><img src={src} alt={titles.get(id) ?? id} className="aspect-square w-full rounded-full object-cover" /></li>)}</ul>}
            </section>
        </>}
    </EventFrame>;
}
