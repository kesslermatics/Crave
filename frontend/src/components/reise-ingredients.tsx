"use client";
/* eslint-disable @next/next/no-img-element -- generierte Data-URLs */

import { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { LoaderCircle, Search, X } from "lucide-react";

import { ARCH, Niche } from "@/components/reise-reveal";
import { ease } from "@/components/reise-ui";
import { IngredientPage, Pantry, PantryItem } from "@/lib/enthuellung";
import { tick } from "@/lib/haptics";
import { reiseApi } from "@/lib/reise-api";

const problem = (reason: unknown) => reason instanceof Error ? reason.message : "Das hat nicht geklappt.";

export function BookSearch({ value, onChange, label }: { value: string; onChange: (value: string) => void; label: string }) {
    return <label className="mt-4 flex min-h-11 items-center gap-2.5 border-b border-r-line focus-within:border-r-accent">
        <Search size={17} className="shrink-0 text-r-muted" aria-hidden="true" />
        <input type="search" value={value} onChange={(event) => onChange(event.target.value)} placeholder="Suchen …" aria-label={label}
            className="min-w-0 flex-1 bg-transparent py-2 text-[16px] text-r-ink outline-none placeholder:text-r-muted/70" />
    </label>;
}

/** Das Zutatenbuch: alles, was dir vorgestellt wurde, in Nischen auf Regalbrettern, nach Gruppen. */
export function IngredientBook() {
    const [pantry, setPantry] = useState<Pantry | null>(null);
    const [error, setError] = useState<string | null>(null);
    const [query, setQuery] = useState("");
    const [group, setGroup] = useState<string | null>(null);
    const [open, setOpen] = useState<string | null>(null);

    useEffect(() => { reiseApi.pantry().then(setPantry).catch((reason) => setError(problem(reason))); }, []);

    const present = useMemo(() => pantry?.groups.filter((entry) => pantry.ingredients.some((item) => item.group === entry.key)) ?? [], [pantry]);
    const shelves = useMemo(() => {
        const needle = query.trim().toLocaleLowerCase("de-DE");
        return present.filter((entry) => !group || entry.key === group)
            .map((entry) => ({ ...entry, items: (pantry?.ingredients ?? []).filter((item) => item.group === entry.key && item.name.toLocaleLowerCase("de-DE").includes(needle)) }))
            .filter((entry) => entry.items.length > 0);
    }, [pantry, present, group, query]);

    if (error) return <p role="alert" className="mt-5 text-[15px] leading-6 text-r-exam">{error}</p>;
    if (!pantry) return <div className="grid h-40 place-items-center"><LoaderCircle size={24} className="animate-spin text-r-accent" aria-label="Lädt" /></div>;
    if (!pantry.ingredients.length) return <div className="py-10 text-center">
        <span aria-hidden="true" className="flex justify-center gap-3">{[0, 1, 2].map((index) => <span key={index} className={`block h-20 w-16 border-2 border-b-0 border-dashed border-r-line ${ARCH}`} />)}</span>
        <span aria-hidden="true" className="mx-auto block h-2.5 w-60 rounded-[3px] bg-linear-to-b from-[#b98350] to-[#5f3c1e]" />
        <p className="mt-5 font-display text-xl text-r-ink">Dein Regal ist noch leer</p>
        <p className="mx-auto mt-1 max-w-xs text-sm leading-6 text-r-muted">Jede neue Zutat stellt sich dir vor deinem nächsten Gericht vor und bekommt hier ihren Platz.</p>
    </div>;

    return <>
        <BookSearch value={query} onChange={setQuery} label="Zutaten suchen" />
        {present.length > 1 && <div className="-mx-5 mt-2 flex gap-5 overflow-x-auto px-5 [scrollbar-width:none]" role="group" aria-label="Gruppen">
            {[{ key: null, name: "Alle" }, ...present].map((entry) => <button key={entry.key ?? "alle"} type="button" aria-pressed={group === entry.key} onClick={() => { tick(); setGroup(entry.key); }}
                className={`min-h-11 shrink-0 text-[15px] whitespace-nowrap transition ${group === entry.key ? "font-semibold text-r-accent" : "text-r-muted"}`}>{entry.name}</button>)}
        </div>}
        {shelves.length === 0 && <p className="py-8 text-center text-sm text-r-muted">Nichts gefunden.</p>}
        {shelves.map((shelf) => <section key={shelf.key} className="mt-6">
            <h3 className="flex items-baseline justify-between gap-3 font-display text-[1.25rem] font-semibold text-r-ink">{shelf.name}<span className="font-sans text-sm font-normal text-r-muted tabular-nums">{shelf.items.length}</span></h3>
            <div className="mt-4 space-y-6">{Array.from({ length: Math.ceil(shelf.items.length / 3) }, (_, row) => <ShelfRow key={row} items={shelf.items.slice(row * 3, row * 3 + 3)} onOpen={setOpen} />)}</div>
        </section>)}
        <IngredientOverlay open={open} onClose={() => setOpen(null)} />
    </>;
}

function ShelfRow({ items, onOpen }: { items: PantryItem[]; onOpen: (key: string) => void }) {
    return <div>
        <div className="grid grid-cols-3 gap-x-5 px-3">
            {items.map((item) => <button key={item.key} type="button" onClick={() => { tick(); onOpen(item.key); }} aria-label={item.name} className="block origin-bottom transition active:scale-[0.95]"><Niche item={item} className="aspect-[5/6] w-full" /></button>)}
        </div>
        <span aria-hidden="true" className="block h-3 rounded-[3px] bg-linear-to-b from-[#b98350] to-[#5f3c1e] shadow-[0_12px_18px_-8px_rgba(0,0,0,0.7)]" />
        <div aria-hidden="true" className="mt-2 grid grid-cols-3 gap-x-2 px-1">
            {items.map((item) => <button key={item.key} type="button" tabIndex={-1} onClick={() => { tick(); onOpen(item.key); }} lang="de" className="px-1 text-center text-[13px] leading-[1.15rem] font-semibold break-words hyphens-auto text-r-ink">{item.name}</button>)}
        </div>
    </div>;
}

/** Die Seite einer Zutat im Vollbild. Liegt als Portal über Blättern und Stationen. */
export function IngredientOverlay({ open, onClose }: { open: string | null; onClose: () => void }) {
    const [host, setHost] = useState<Element | null>(null);
    const anchor = useRef<HTMLSpanElement>(null);
    // In der Reise bleiben, damit ihre Farben gelten – aber außerhalb verschobener Ebenen, die „fixed“ einsperren.
    useEffect(() => { setHost(anchor.current?.closest(".reise") ?? document.body); }, []);
    return <>
        <span ref={anchor} hidden />
        {host && createPortal(<AnimatePresence>{open && <IngredientSheet key={open} id={open} onClose={onClose} />}</AnimatePresence>, host)}
    </>;
}

function IngredientSheet({ id, onClose }: { id: string; onClose: () => void }) {
    const reduceMotion = useReducedMotion();
    const [page, setPage] = useState<IngredientPage | null>(null);
    const [error, setError] = useState<string | null>(null);
    const root = useRef<HTMLDivElement>(null);
    useEffect(() => {
        let active = true;
        root.current?.focus();
        reiseApi.ingredient(id).then((value) => { if (active) setPage(value); }).catch((reason) => { if (active) setError(problem(reason)); });
        return () => { active = false; };
    }, [id]);
    const show = (delay: number) => ({ initial: reduceMotion ? false as const : { opacity: 0, y: 16 }, animate: { opacity: 1, y: 0 }, transition: { duration: 0.45, delay, ease } });

    return <motion.div ref={root} tabIndex={-1} role="dialog" aria-modal="true" aria-label={page?.name ?? "Zutat"} onKeyDown={(event) => { if (event.key === "Escape") onClose(); }}
        className="fixed inset-0 z-[96] overflow-y-auto overscroll-contain bg-[#100b08] text-r-ink outline-none" style={{ backgroundImage: "radial-gradient(ellipse 90% 60% at 50% 18%, color-mix(in oklab, var(--r-accent) 26%, #150e09), transparent 74%)" }}
        initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0, transition: { duration: 0.2 } }}>
        <button type="button" onClick={() => { tick(); onClose(); }} aria-label="Schließen" className="fixed right-3 z-10 grid h-11 w-11 place-items-center rounded-full bg-black/35 text-white/85 backdrop-blur-sm transition active:scale-90" style={{ top: "calc(0.9rem + env(safe-area-inset-top))" }}><X size={20} aria-hidden="true" /></button>
        {error && <p role="alert" className="grid min-h-full place-items-center px-8 text-center text-[15px] text-r-ink">{error}</p>}
        {!page && !error && <div className="grid min-h-full place-items-center"><LoaderCircle size={26} className="animate-spin text-r-accent" aria-label="Lädt" /></div>}
        {page && <div className="mx-auto max-w-xl px-6 pt-[calc(3.5rem+env(safe-area-inset-top))] pb-[calc(3rem+env(safe-area-inset-bottom))]">
            <motion.div className={`mx-auto aspect-[5/6] w-56 p-[7px] ${ARCH}`} style={{ background: "linear-gradient(160deg, #f3e4c6, #a48a66 45%, #58432d)", boxShadow: "0 0 70px -12px var(--r-accent)" }}
                initial={reduceMotion ? false : { opacity: 0, scale: 0.9 }} animate={{ opacity: 1, scale: 1 }} transition={{ duration: 0.45, ease }}><Niche item={page} className="h-full w-full" /></motion.div>
            <motion.h2 {...show(0.08)} lang="de" className="mt-5 text-center font-display text-[2.4rem] leading-[1.05] font-semibold text-balance break-words hyphens-auto">{page.name}</motion.h2>
            {page.description && <motion.p {...show(0.14)} className="mt-4 text-[17px] leading-[1.6] text-pretty">{page.description}</motion.p>}
            {page.why && <motion.div {...show(0.2)} className="mt-5"><h3 className="font-display text-[1.2rem] font-semibold text-r-accent">Wann und wieso</h3><p className="mt-1 text-[15px] leading-6 text-r-ink/85">{page.why}</p></motion.div>}
            {page.fact && <motion.div {...show(0.26)} className="mt-4"><h3 className="font-display text-[1.2rem] font-semibold text-r-accent">Gut zu wissen</h3><p className="mt-1 text-[15px] leading-6 text-r-ink/85">{page.fact}</p></motion.div>}
            {page.dishes.length > 0 && <motion.section {...show(0.32)} className="mt-8">
                <h3 className="font-display text-[1.5rem] font-semibold">Deine Gerichte damit</h3>
                <ul className="mt-1 divide-y divide-white/10">
                    {page.dishes.map((dish) => <li key={dish.stage_id} className="flex gap-4 py-4">
                        <span className="grid h-16 w-16 shrink-0 place-items-center overflow-hidden rounded-full bg-r-raised text-3xl">{dish.image ? <img src={dish.image} alt="" className="h-full w-full object-cover" /> : dish.emoji}</span>
                        <div className="min-w-0"><p className="text-[16px] leading-snug font-semibold">{dish.title}</p><p className="text-sm text-r-muted">{dish.world}</p>{dish.role && <p className="mt-1 text-[15px] leading-6 text-r-ink/85">{dish.role}</p>}</div>
                    </li>)}
                </ul>
            </motion.section>}
        </div>}
    </motion.div>;
}
