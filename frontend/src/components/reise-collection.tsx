"use client";
/* eslint-disable @next/next/no-img-element -- feste Ausrüstungs-Bilder und generierte Data-URLs (Prüfungsfotos) */

import { FormEvent, useEffect, useMemo, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { Award, BookMarked, Crown, Lock, LoaderCircle, Search, Sparkles, X } from "lucide-react";

import { celebrate, pop, success, tick, warn } from "@/lib/haptics";
import { Certificate, GEAR, GearKey, KitchenProfile, Lexicon, LexiconEntry, PRICES, RANKS, SKILLS, SkillInfo, SkillKey, World, gearItem, gearSrc, shortDate } from "@/lib/reise";
import { reiseApi } from "@/lib/reise-api";
import { SaffronIcon } from "@/components/reise-saffron";
import { Burst, CyclingLine, ease } from "@/components/reise-ui";

const message = (error: unknown) => error instanceof Error ? error.message : "Das hat nicht geklappt. Bitte versuche es erneut.";

/* ------------------------------------------------------------------ Fähigkeiten-Netz */

/** Kurze Namen für die Achsen des Netzes (gleiche Reihenfolge wie SKILLS: Technik → Zutaten → Backen, Anrichten, Getränke). */
const SHORT: Record<SkillKey, string> = {
    messer: "Messer", hitze: "Hitze", schmoren: "Schmoren", wuerzen: "Würzen", saeure: "Säure", saucen: "Saucen", eier: "Eier", gemuese: "Gemüse",
    fleisch: "Fleisch", fisch: "Fisch", getreide: "Getreide", teig: "Backen", ferment: "Ferment", anrichten: "Anrichten", kaffee: "Kaffee", planung: "Timing",
};
const NET = { width: 340, height: 300, cx: 170, cy: 150, radius: 100, label: 120 };

/** Alle 16 Fähigkeiten als Netz: die Stufe (0–10) jeder Fähigkeit als Abstand von der Mitte. Antippen zeigt Stufe und Form. */
export function SkillNet({ skills }: { skills: SkillInfo[] }) {
    const reduceMotion = useReducedMotion();
    const [picked, setPicked] = useState<SkillKey | null>(null);
    const keys = Object.keys(SKILLS) as SkillKey[];
    const byKey = new Map(skills.map((skill) => [skill.key, skill]));
    const angle = (index: number) => -Math.PI / 2 + (index / keys.length) * Math.PI * 2;
    const at = (index: number, distance: number) => ({ x: NET.cx + Math.cos(angle(index)) * distance, y: NET.cy + Math.sin(angle(index)) * distance });
    const points = keys.map((key, index) => at(index, (Math.max(0, byKey.get(key)?.level ?? 0) / 10) * NET.radius));
    const shape = points.map(({ x, y }) => `${x.toFixed(1)},${y.toFixed(1)}`).join(" ");
    const chosen = picked ? byKey.get(picked) : undefined;
    const trained = skills.filter((skill) => skill.level > 0).length;

    return <figure className="mt-3">
        <figcaption className="text-xs leading-5 text-r-muted">Stufe 0–10 je Fähigkeit · {trained} von {keys.length} trainiert</figcaption>
        <svg viewBox={`0 0 ${NET.width} ${NET.height}`} className="mx-auto mt-1 block w-full max-w-[360px] overflow-visible" role="img"
            aria-label={`Fähigkeiten-Netz: ${keys.map((key) => `${SKILLS[key]} Stufe ${byKey.get(key)?.level ?? 0}`).join(", ")}`}>
            {/* Raster: Ringe bei Stufe 2, 4, 6, 8, 10 und die Speichen – zurückhaltend */}
            {[2, 4, 6, 8, 10].map((level) => <polygon key={level} fill="none" stroke="var(--r-line)" strokeWidth={1}
                points={keys.map((_, index) => { const p = at(index, (level / 10) * NET.radius); return `${p.x},${p.y}`; }).join(" ")} />)}
            {keys.map((key, index) => { const p = at(index, NET.radius); return <line key={key} x1={NET.cx} y1={NET.cy} x2={p.x} y2={p.y} stroke="var(--r-line)" strokeWidth={1} />; })}
            <motion.g initial={reduceMotion ? false : { scale: 0, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ duration: 0.9, ease, delay: 0.15 }}
                style={{ transformOrigin: `${NET.cx}px ${NET.cy}px` }}>
                <polygon points={shape} fill="var(--r-accent)" fillOpacity={0.22} stroke="var(--r-accent)" strokeWidth={2} strokeLinejoin="round" />
                {points.map((p, index) => (byKey.get(keys[index])?.level ?? 0) > 0 && <circle key={keys[index]} cx={p.x} cy={p.y} r={picked === keys[index] ? 6 : 4}
                    fill="var(--r-accent)" stroke="var(--r-raised)" strokeWidth={2} />)}
            </motion.g>
            {keys.map((key, index) => {
                const p = at(index, NET.label);
                const cos = Math.cos(angle(index));
                const anchor = Math.abs(cos) < 0.2 ? "middle" : cos > 0 ? "start" : "end";
                const level = byKey.get(key)?.level ?? 0;
                // Großzügige, unsichtbare Trefferfläche um Beschriftung und Ecke.
                return <g key={key} role="button" tabIndex={0} aria-label={`${SKILLS[key]}: Stufe ${level}`} className="cursor-pointer outline-none"
                    onClick={() => { tick(); setPicked(picked === key ? null : key); }}
                    onKeyDown={(event) => { if (event.key === "Enter" || event.key === " ") { event.preventDefault(); setPicked(picked === key ? null : key); } }}>
                    <circle cx={p.x} cy={p.y} r={20} fill="transparent" />
                    <text x={p.x} y={p.y} dy="0.35em" textAnchor={anchor} fontSize={10.5} fontWeight={picked === key ? 700 : 600}
                        fill={picked === key ? "var(--r-ink)" : level > 0 ? "var(--r-ink)" : "var(--r-muted)"} opacity={level > 0 || picked === key ? 1 : 0.6}>{SHORT[key]}</text>
                </g>;
            })}
        </svg>
        <div className="min-h-[3.25rem]">
            <AnimatePresence mode="wait" initial={false}>
                {picked && <motion.p key={picked} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -6 }} transition={{ duration: 0.2 }}
                    className="rounded-2xl border border-r-line bg-r-surface px-4 py-2.5 text-center text-sm text-r-ink">
                    <span className="font-semibold">{SKILLS[picked]}</span> · {chosen ? <>Stufe {chosen.level} · Form {chosen.form?.toLocaleString("de-DE") ?? "–"}/10</> : "noch nicht trainiert"}
                </motion.p>}
            </AnimatePresence>
        </div>
    </figure>;
}

/* ------------------------------------------------------------------ Ausrüstung */

/** Acht Gegenstände an festen Meilensteinen. Noch nicht verdiente stehen als Schatten mit ihrem Ziel da. */
export function GearGrid({ gear }: { gear: KitchenProfile["gear"] }) {
    const earned = new Map(gear.map((item) => [item.key, item.date]));
    const [picked, setPicked] = useState<GearKey | null>(null);
    const item = picked ? gearItem(picked) : null;
    return <section className="mt-7">
        <div className="flex items-baseline justify-between gap-3">
            <h3 className="font-display text-xl font-semibold">Ausrüstung</h3>
            <span className="text-xs font-semibold text-r-muted tabular-nums">{earned.size}/{GEAR.length}</span>
        </div>
        <ul className="mt-3 grid grid-cols-4 gap-2">
            {GEAR.map(({ key, name }) => {
                const has = earned.has(key);
                return <li key={key}>
                    <button type="button" onClick={() => { tick(); setPicked(picked === key ? null : key); }} aria-pressed={picked === key}
                        aria-label={`${name}${has ? "" : " (noch nicht verdient)"}`}
                        className={`relative block aspect-square w-full overflow-hidden rounded-2xl border transition active:scale-95 ${picked === key ? "border-r-accent" : has ? "border-r-gold/40" : "border-r-line"}`}>
                        <img src={gearSrc(key)} alt="" className={`h-full w-full object-cover ${has ? "" : "opacity-25 blur-[1px] grayscale"}`} draggable={false} />
                        {!has && <Lock size={14} className="absolute right-1.5 bottom-1.5 text-r-muted" aria-hidden="true" />}
                    </button>
                    <p className={`mt-1 line-clamp-2 text-center text-[10.5px] leading-tight font-semibold ${has ? "text-r-ink" : "text-r-muted"}`}>{name}</p>
                </li>;
            })}
        </ul>
        <AnimatePresence initial={false}>
            {item && <motion.div key={item.key} initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: "auto" }} exit={{ opacity: 0, height: 0 }} transition={{ duration: 0.25, ease }} className="overflow-hidden">
                <div className="mt-3 rounded-2xl border border-r-line bg-r-surface px-4 py-3">
                    <p className="text-sm font-semibold text-r-ink">{item.name}</p>
                    <p className="mt-0.5 text-xs leading-5 text-r-muted">{earned.has(item.key) ? `${item.text} Verdient am ${shortDate(earned.get(item.key) ?? "")}.` : `Noch nicht verdient – Ziel: ${item.goal}.`}</p>
                </div>
            </motion.div>}
        </AnimatePresence>
    </section>;
}

/** Neue Ausrüstung und eine gerade perfekt gewordene Region – am Ende der Verkostung. */
export function Rewards({ gear, perfectRegion }: { gear: GearKey[]; perfectRegion: string | null }) {
    const reduceMotion = useReducedMotion();
    useEffect(() => {
        if (reduceMotion || (!gear.length && !perfectRegion)) return;
        const timer = window.setTimeout(celebrate, 700);
        return () => window.clearTimeout(timer);
    }, [gear.length, perfectRegion, reduceMotion]);
    if (!gear.length && !perfectRegion) return null;
    const enter = (index: number) => ({ initial: reduceMotion ? false : { opacity: 0, y: 18, scale: 0.96 }, animate: { opacity: 1, y: 0, scale: 1 }, transition: { delay: 0.5 + index * 0.35, duration: 0.5, ease } });
    return <div data-follow className="mt-5 space-y-2.5">
        {perfectRegion && <motion.div {...enter(0)} className="relative overflow-hidden rounded-[1.5rem] border border-r-gold/60 bg-[linear-gradient(135deg,color-mix(in_oklab,var(--r-gold)_22%,transparent),transparent_70%)] p-4">
            <ShineSweep />
            <p className="flex items-center gap-2 text-xs font-bold tracking-[0.18em] text-r-gold uppercase"><Crown size={15} aria-hidden="true" />Perfekte Region</p>
            <p className="mt-1 font-display text-xl font-semibold text-r-ink">„{perfectRegion}“ leuchtet jetzt golden</p>
            <p className="mt-0.5 text-sm leading-6 text-r-muted">Jede Station mit drei Sternen und das Siegel in Gold.</p>
        </motion.div>}
        {gear.map((key, index) => {
            const item = gearItem(key);
            return <motion.div key={key} {...enter(index + (perfectRegion ? 1 : 0))} className="relative flex items-center gap-4 rounded-[1.5rem] border border-r-gold/40 bg-r-gold/10 p-3 pr-4">
                <motion.span className="relative shrink-0" initial={reduceMotion ? false : { rotate: -25, scale: 0.4 }} animate={{ rotate: 0, scale: 1 }}
                    transition={{ delay: 0.65 + index * 0.35, type: "spring", stiffness: 320, damping: 13 }}>
                    <img src={gearSrc(key)} alt="" className="h-16 w-16 rounded-2xl object-cover shadow-[0_10px_24px_-10px_var(--r-gold)]" />
                    {!reduceMotion && <Burst colors={["var(--r-gold)", "var(--r-accent)", "#ffffff"]} count={14} distance={70} />}
                </motion.span>
                <div className="min-w-0">
                    <p className="text-[11px] font-bold tracking-[0.18em] text-r-gold uppercase">Neue Ausrüstung</p>
                    <p className="font-semibold text-r-ink">{item.name}</p>
                    <p className="text-xs leading-5 text-r-muted">{item.text}</p>
                </div>
            </motion.div>;
        })}
    </div>;
}

/** Ein Lichtstreif, der langsam über eine goldene Fläche zieht. */
export function ShineSweep({ every = 4.5 }: { every?: number }) {
    const reduceMotion = useReducedMotion();
    if (reduceMotion) return null;
    return <motion.span aria-hidden="true" className="pointer-events-none absolute inset-y-0 -left-1/2 w-1/3 -skew-x-12 bg-[linear-gradient(90deg,transparent,rgba(255,236,170,0.22),transparent)]"
        animate={{ x: ["0%", "520%"] }} transition={{ duration: 1.6, repeat: Infinity, repeatDelay: every, ease: "easeInOut" }} />;
}

/* ------------------------------------------------------------------ Urkunden */

const EXAM_OF: Record<number, string> = { 4: "Gesellenprüfung", 9: "Meisterprüfung" };

/** Gesellen- und Meisterbrief. Antippen öffnet die Urkunde groß. */
export function Certificates({ certificates }: { certificates: Certificate[] }) {
    const [open, setOpen] = useState<Certificate | null>(null);
    const missing = [4, 9].filter((rank) => !certificates.some((item) => item.rank === rank));
    return <section className="mt-7">
        <h3 className="font-display text-xl font-semibold">Urkunden</h3>
        <ul className="mt-3 space-y-2">
            {certificates.map((certificate) => <li key={certificate.rank}>
                <button type="button" onClick={() => { tick(); setOpen(certificate); }} aria-label={`${certificate.title} ansehen`}
                    className="flex w-full items-center gap-3 rounded-[1.4rem] border-4 border-double border-r-gold/60 bg-[radial-gradient(circle_at_0%_0%,color-mix(in_oklab,var(--r-gold)_16%,transparent),transparent_70%)] p-3 text-left transition active:scale-[0.98]">
                    {certificate.photo
                        ? <img src={certificate.photo} alt="" className="h-14 w-14 shrink-0 rounded-xl object-cover" />
                        : <span className="grid h-14 w-14 shrink-0 place-items-center rounded-xl bg-r-gold text-[#3a2a00]"><Award size={26} aria-hidden="true" /></span>}
                    <span className="min-w-0">
                        <span className="block text-[10px] font-semibold tracking-[0.22em] text-r-gold uppercase">Urkunde</span>
                        <span className="block font-display text-lg leading-tight font-semibold text-r-ink">{certificate.title}</span>
                        <span className="block truncate text-xs text-r-muted">{[certificate.date && shortDate(certificate.date), certificate.score !== null && `${certificate.score} Punkte`, certificate.world].filter(Boolean).join(" · ") || "Bestanden"}</span>
                    </span>
                </button>
            </li>)}
            {missing.map((rank) => <li key={rank} className="flex items-center gap-3 rounded-[1.4rem] border-2 border-dashed border-r-line p-3">
                <span className="grid h-14 w-14 shrink-0 place-items-center rounded-xl bg-r-surface text-r-muted"><Lock size={18} aria-hidden="true" /></span>
                <span className="min-w-0 text-sm text-r-muted">
                    <span className="block font-semibold">{rank === 4 ? "Gesellenbrief" : "Meisterbrief"}</span>
                    <span className="block text-xs leading-5">Mit der {EXAM_OF[rank]} – ab {RANKS[rank].xp.toLocaleString("de-DE")} XP wird eine Regionsprüfung dazu.</span>
                </span>
            </li>)}
        </ul>
        <AnimatePresence>{open && <CertificateView key="certificate" certificate={open} onClose={() => setOpen(null)} />}</AnimatePresence>
    </section>;
}

function CertificateView({ certificate, onClose }: { certificate: Certificate; onClose: () => void }) {
    const reduceMotion = useReducedMotion();
    return <motion.div className="fixed inset-0 z-[90] grid place-items-center bg-black/70 p-5 backdrop-blur-sm" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
        onClick={onClose} role="dialog" aria-modal="true" aria-label={certificate.title}>
        <motion.div onClick={(event) => event.stopPropagation()} className="relative w-full max-w-sm overflow-hidden rounded-[1.75rem] border-[6px] border-double border-r-gold/70 bg-[radial-gradient(circle_at_50%_0%,#3a2d1c,#1d1610_75%)] px-6 pt-7 pb-6 text-center shadow-2xl"
            initial={reduceMotion ? false : { scale: 0.85, rotate: -3, y: 30 }} animate={{ scale: 1, rotate: 0, y: 0 }} exit={{ scale: 0.9, opacity: 0 }} transition={{ type: "spring", stiffness: 280, damping: 22 }}>
            <ShineSweep every={6} />
            <button type="button" onClick={onClose} aria-label="Schließen" className="absolute top-3 right-3 grid h-10 w-10 place-items-center rounded-full text-r-muted"><X size={18} aria-hidden="true" /></button>
            <p className="text-[11px] font-semibold tracking-[0.3em] text-r-gold uppercase">Urkunde</p>
            <p className="mt-1 font-display text-4xl font-semibold text-r-ink">{certificate.title}</p>
            <p className="mx-auto mt-3 max-w-[16rem] text-sm leading-6 text-r-muted">Hiermit bestätigt der Prüfungsausschuss: Du hast die {EXAM_OF[certificate.rank] ?? "Prüfung"} bestanden.</p>
            {certificate.photo && <img src={certificate.photo} alt="Dein Prüfungsgericht" className="mx-auto mt-5 aspect-square w-40 rounded-2xl border-2 border-r-gold/50 object-cover shadow-xl" />}
            <dl className="mt-5 grid grid-cols-2 gap-2 text-left text-xs">
                {certificate.date && <div className="rounded-xl bg-r-surface px-3 py-2"><dt className="text-r-muted">Bestanden am</dt><dd className="font-semibold text-r-ink">{new Date(certificate.date).toLocaleDateString("de-DE", { day: "numeric", month: "long", year: "numeric" })}</dd></div>}
                {certificate.score !== null && <div className="rounded-xl bg-r-surface px-3 py-2"><dt className="text-r-muted">Ergebnis</dt><dd className="font-semibold text-r-ink">{certificate.score} von 100 Punkten</dd></div>}
                {certificate.world && <div className="col-span-2 rounded-xl bg-r-surface px-3 py-2"><dt className="text-r-muted">Abgelegt in</dt><dd className="font-semibold text-r-ink">{certificate.world}{certificate.region ? ` · ${certificate.region}` : ""}</dd></div>}
            </dl>
            <motion.span className="mx-auto mt-5 grid h-14 w-14 place-items-center rounded-full bg-[radial-gradient(circle_at_35%_30%,#ffe08a,#c98a12_70%)] text-[#3a2a00] shadow-[0_8px_22px_-6px_rgba(201,138,18,0.9)]"
                initial={reduceMotion ? false : { scale: 2.4, opacity: 0, rotate: -30 }} animate={{ scale: 1, opacity: 1, rotate: -8 }} transition={{ delay: 0.35, type: "spring", stiffness: 420, damping: 18 }}
                onAnimationComplete={() => { if (!reduceMotion) pop(); }}>
                <Award size={26} aria-hidden="true" />
            </motion.span>
        </motion.div>
    </motion.div>;
}

/* ------------------------------------------------------------------ Lexikon */

const UMLAUTS: Record<string, string> = { Ä: "A", Ö: "O", Ü: "U" };

/** Alle Begriffe und neuen Zutaten aus deinen Lektionen, alphabetisch und durchsuchbar. */
export function LexiconView() {
    const [lexicon, setLexicon] = useState<Lexicon | null>(null);
    const [error, setError] = useState<string | null>(null);
    const [tab, setTab] = useState<"terms" | "ingredients">("terms");
    const [query, setQuery] = useState("");
    const [openTerm, setOpenTerm] = useState<string | null>(null);

    useEffect(() => { reiseApi.lexicon().then(setLexicon).catch((reason) => setError(message(reason))); }, []);

    const groups = useMemo(() => {
        const needle = query.trim().toLocaleLowerCase("de-DE");
        const entries = (lexicon?.[tab] ?? [])
            .filter((entry) => !needle || `${entry.term} ${entry.text}`.toLocaleLowerCase("de-DE").includes(needle))
            .sort((a, b) => a.term.localeCompare(b.term, "de-DE"));
        const byLetter = new Map<string, LexiconEntry[]>();
        for (const entry of entries) {
            const first = entry.term.charAt(0).toLocaleUpperCase("de-DE");
            const base = UMLAUTS[first] ?? first;
            const letter = /^[A-Z]$/.test(base) ? base : "#";
            byLetter.set(letter, [...(byLetter.get(letter) ?? []), entry]);
        }
        return [...byLetter.entries()];
    }, [lexicon, tab, query]);

    if (error) return <p className="rounded-2xl border border-r-exam/40 bg-r-exam/10 px-4 py-3 text-sm text-r-ink">{error}</p>;
    if (!lexicon) return <div className="grid h-40 place-items-center"><LoaderCircle size={24} className="animate-spin text-r-accent" aria-label="Lädt" /></div>;

    const counts = { terms: lexicon.terms.length, ingredients: lexicon.ingredients.length };
    if (!counts.terms && !counts.ingredients) return <div className="py-8 text-center">
        <BookMarked size={30} className="mx-auto text-r-accent" aria-hidden="true" />
        <p className="mt-3 font-display text-xl text-r-ink">Noch leer</p>
        <p className="mx-auto mt-1 max-w-xs text-sm leading-6 text-r-muted">Jede Lektion bringt Fachbegriffe und neue Zutaten mit. Hier sammeln sie sich – über alle Welten.</p>
    </div>;

    // Feste Mindesthöhe, damit das Blatt beim Filtern nicht springt.
    return <div className="min-h-[55vh]">
        <div className="flex gap-1 rounded-full bg-r-surface p-1" role="tablist">
            {(["terms", "ingredients"] as const).map((key) => <button key={key} type="button" role="tab" aria-selected={tab === key}
                onClick={() => { tick(); setTab(key); setOpenTerm(null); }}
                className={`relative min-h-10 flex-1 rounded-full text-sm font-semibold transition ${tab === key ? "text-r-on-accent" : "text-r-muted"}`}>
                {tab === key && <motion.span layoutId="lexicon-tab" className="absolute inset-0 rounded-full bg-r-accent" transition={{ type: "spring", stiffness: 420, damping: 34 }} />}
                <span className="relative">{key === "terms" ? "Begriffe" : "Zutaten"} <span className="tabular-nums opacity-70">{counts[key]}</span></span>
            </button>)}
        </div>
        <label className="mt-3 flex min-h-11 items-center gap-2 rounded-2xl border border-r-line bg-r-surface px-3 focus-within:border-r-accent">
            <Search size={16} className="shrink-0 text-r-muted" aria-hidden="true" />
            <input type="search" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Suchen …" aria-label="Im Lexikon suchen"
                className="min-w-0 flex-1 bg-transparent py-2 text-[15px] text-r-ink outline-none placeholder:text-r-muted/70" />
        </label>
        {groups.length === 0
            ? <p className="py-8 text-center text-sm text-r-muted">Nichts gefunden.</p>
            : groups.map(([letter, entries]) => <section key={letter} className="mt-4">
                <h4 className="sticky -top-3 z-[1] -mx-1 bg-r-raised/95 px-1 py-1 font-display text-lg font-semibold text-r-accent backdrop-blur">{letter}</h4>
                <ul className="mt-1 space-y-1.5">
                    {entries.map((entry) => {
                        const open = openTerm === entry.term;
                        return <li key={entry.term}>
                            <button type="button" onClick={() => { tick(); setOpenTerm(open ? null : entry.term); }} aria-expanded={open}
                                className={`w-full rounded-2xl border px-4 py-3 text-left transition ${open ? "border-r-accent/50 bg-r-accent/10" : "border-r-line bg-r-surface"}`}>
                                <span className="block text-[15px] font-semibold text-r-ink">{entry.term}</span>
                                <span className={`mt-0.5 block text-sm leading-6 text-r-muted ${open ? "" : "line-clamp-2"}`}>{entry.text}</span>
                                {open && <span className="mt-2 block text-xs text-r-muted/80">{entry.emoji} {entry.station} · {entry.world}</span>}
                            </button>
                        </li>;
                    })}
                </ul>
            </section>)}
    </div>;
}

/* ------------------------------------------------------------------ Wunsch-Station */

const WISH_LINES = [
    "Der Reiseplaner liest deinen Wunsch …",
    "Passt das Gericht in deine Welt? …",
    "Es wird an deine Regeln angepasst …",
    "Ein Lernziel für dein Niveau …",
];

/** Wunsch-Station: ein Gericht frei wählen. Die KI passt es in die Welt ein oder sagt freundlich, warum es nicht passt. */
export function WishForm({ world, stationLabel, onWished, extra = false }: {
    world: World; stationLabel: string; onWished: (world: World) => void;
    /** Phase 7: ein Extra-Wunsch aus dem Laden, bezahlt mit Safran – abgebucht erst, wenn das Gericht passt. */
    extra?: boolean;
}) {
    const [text, setText] = useState("");
    const [busy, setBusy] = useState(false);
    const [problem, setProblem] = useState<string | null>(null);
    const allowed = world.wish?.allowed ?? 1;

    async function submit(event: FormEvent) {
        event.preventDefault();
        if (text.trim().length < 3 || busy) return;
        tick();
        setBusy(true);
        setProblem(null);
        try {
            const next = await reiseApi.wish(world.id, text.trim(), extra);
            success();
            onWished(next);
        } catch (error) {
            warn();
            setProblem(message(error));
            setBusy(false);
        }
    }

    return <form onSubmit={submit}>
        <p className="text-sm leading-6 text-r-muted">
            {extra ? <>Ein Extra-Wunsch für <span className="inline-flex items-center gap-1 font-semibold text-r-ink"><SaffronIcon size={14} />{PRICES.wunsch} Safran</span> – abgebucht erst, wenn dein Gericht in die Welt passt. </>
                : `Seit der Gesellenprüfung darfst du dir ${allowed === 1 ? "eine Station pro Region" : `${allowed} Stationen pro Region`} selbst wünschen. `}
            Dein Gericht wird zur <span className="font-semibold text-r-ink">{stationLabel}</span> – passend zu „{world.name}“: {world.meal}{world.rules.length ? `, ${world.rules.join(", ")}` : ""}.
        </p>
        <label className="mt-4 block">
            <span className="text-xs font-semibold text-r-muted">Was willst du kochen lernen?</span>
            <textarea value={text} onChange={(event) => { setText(event.target.value); setProblem(null); }} maxLength={200} rows={3} disabled={busy}
                placeholder="Ein Gericht, das du schon immer mal können wolltest …"
                className="mt-1.5 block w-full resize-none rounded-2xl border border-r-line bg-r-surface px-4 py-3 text-[15px] leading-6 text-r-ink outline-none placeholder:text-r-muted/60 focus:border-r-accent disabled:opacity-60" />
        </label>
        <AnimatePresence>
            {problem && <motion.p initial={{ opacity: 0, y: -4 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} className="mt-3 rounded-2xl border border-r-exam/40 bg-r-exam/10 px-4 py-3 text-sm leading-6 text-r-ink">{problem}</motion.p>}
        </AnimatePresence>
        {busy
            ? <div className="mt-4 rounded-2xl border border-r-gold/40 bg-r-gold/10 px-4 py-3 text-center">
                <Sparkles size={20} className="mx-auto animate-pulse text-r-gold" aria-hidden="true" />
                <div className="mt-1 min-h-6"><CyclingLine lines={WISH_LINES} className="text-sm text-r-ink" /></div>
            </div>
            : <button type="submit" disabled={text.trim().length < 3}
                className="mt-4 flex min-h-14 w-full items-center justify-center gap-2 rounded-full bg-r-gold text-[15px] font-bold text-[#3a2a00] shadow-[0_14px_34px_-14px_var(--r-gold)] transition active:scale-[0.98] disabled:opacity-40">
                <Sparkles size={17} aria-hidden="true" />Wunsch abgeben
            </button>}
    </form>;
}
