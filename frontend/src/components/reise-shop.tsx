"use client";
/* eslint-disable @next/next/no-img-element -- Wahrzeichen und Welt-Icons sind generierte Data-URLs */

import { ReactNode, useEffect, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Brush, Check, ChevronDown, Dumbbell, Gavel, LoaderCircle, Lock, Map as MapIcon, Newspaper, Shuffle, Sparkles, Users } from "lucide-react";

import { success, tick, warn } from "@/lib/haptics";
import { KitchenProfile, PRICES, SAFFRON_EARN, SKILLS, SKINS, SkillKey, SkinKey, VisitKey, World, visitor } from "@/lib/reise";
import { reiseApi } from "@/lib/reise-api";
import { Price, SaffronIcon, useSaffron } from "@/components/reise-saffron";
import { SkinPreview } from "@/components/reise-skins";
import { VisitorIcon } from "@/components/reise-visit";
import { Notice, SectionTitle, ease } from "@/components/reise-ui";

const message = (error: unknown) => error instanceof Error ? error.message : "Das hat nicht geklappt.";

/**
 * Kaufen mit Sicherheitsabfrage: erst antippen zeigt „Für 300 kaufen?“, nochmal antippen kauft. Reicht der Safran
 * nicht, steht dort, wie viel fehlt.
 */
function BuyButton({ price, label, onBuy, disabled = false, compact = false, className = "" }: {
    price: number; label: string; onBuy: () => Promise<void>; disabled?: boolean;
    /** Schmale Karten: nur der Preis, beim Bestätigen „Kaufen?“. */
    compact?: boolean; className?: string;
}) {
    const { shown } = useSaffron();
    const [state, setState] = useState<"idle" | "confirm" | "busy">("idle");
    const missing = Math.max(0, price - (shown ?? 0));
    useEffect(() => {
        if (state !== "confirm") return;
        const timer = window.setTimeout(() => setState("idle"), 4000);
        return () => window.clearTimeout(timer);
    }, [state]);
    async function press() {
        if (state === "busy" || disabled || missing) return;
        if (state === "idle") { tick(); setState("confirm"); return; }
        setState("busy");
        try { await onBuy(); } finally { setState("idle"); }
    }
    // Fehlt Safran, ist es kein Knopf mehr, nur eine ruhige Angabe; sonst ein goldener Umriss, beim Bestätigen gefüllt.
    return <button type="button" onClick={press} disabled={disabled || missing > 0 || state === "busy"} data-buy={label}
        className={`flex min-h-11 items-center gap-1.5 rounded-full text-sm font-semibold whitespace-nowrap transition active:scale-95 ${missing && state === "idle" ? "justify-start px-0 text-r-muted"
            : state === "confirm" ? "justify-center bg-r-gold px-4 font-bold text-[#3a2a00] shadow-[0_8px_22px_-8px_var(--r-gold)]" : "justify-center px-4 text-r-gold shadow-[inset_0_0_0_1.5px_color-mix(in_oklab,var(--r-gold)_70%,transparent)] disabled:opacity-45"} ${className}`}>
        {state === "busy" ? <LoaderCircle size={15} className="animate-spin" aria-hidden="true" />
            : state === "confirm" ? compact ? <>Kaufen?</> : <>Für <Price amount={price} /> kaufen?</>
                : missing ? <>Fehlen <Price amount={missing} /></>
                    : compact ? <Price amount={price} /> : <>{label} · <Price amount={price} /></>}
    </button>;
}

function Section({ icon, title, text, children }: { icon: ReactNode; title: string; text?: string; children: ReactNode }) {
    return <section className="mt-10">
        <SectionTitle icon={icon}>{title}</SectionTitle>
        {text && <p className="mt-1.5 text-sm leading-6 text-r-muted">{text}</p>}
        <div className="mt-4">{children}</div>
    </section>;
}

/** Der Laden der Reise: Kartenstile, Gäste, Extras für die aktuelle Welt – und was es unterwegs gibt. */
export function Shop({ profile, world, onProfile, onWorld, onWish, notify }: {
    profile: KitchenProfile; world: World | null;
    onProfile: (profile: KitchenProfile) => void; onWorld: (world: World) => void;
    /** Öffnet das Wunsch-Formular für einen Extra-Wunsch (oder einen freien, falls noch einer da ist). */
    onWish: () => void;
    notify: (text: string) => void;
}) {
    const saffron = useSaffron();
    const [earnOpen, setEarnOpen] = useState(false);
    const [guests, setGuests] = useState<VisitKey[] | null>(null);
    const [guest, setGuest] = useState<VisitKey | null>(null);
    const [skill, setSkill] = useState<SkillKey | null>(null);
    const [paint, setPaint] = useState<{ target: "icon" | "landmark"; region: string | null; hint: string } | null>(null);
    const [skinBusy, setSkinBusy] = useState<SkinKey | "none" | null>(null);

    useEffect(() => { reiseApi.guests().then((out) => setGuests(out.guests)).catch(() => setGuests([])); }, []);

    async function bought(price: number, next: KitchenProfile, note: string) {
        success();
        saffron.spend(price, next.saffron);
        onProfile(next);
        notify(note);
    }

    async function buySkin(key: SkinKey, price: number) {
        try {
            const next = await reiseApi.buySkin(key);
            await bought(price, next, `Kartenstil „${SKINS.find((item) => item.key === key)?.name}“ gekauft.`);
            if (world) await applySkin(key);
        } catch (error) { warn(); notify(message(error)); }
    }

    async function applySkin(key: SkinKey | null) {
        if (!world) return;
        tick();
        setSkinBusy(key ?? "none");
        try {
            await reiseApi.setSkin(world.id, key);
            onWorld({ ...world, skin: key });
        } catch (error) { warn(); notify(message(error)); } finally { setSkinBusy(null); }
    }

    async function invite(key: VisitKey) {
        const price = key === "ramsay" ? PRICES.ramsay : PRICES.gast;
        try {
            const next = await reiseApi.invite(key);
            await bought(price, next, `${visitor(key).name} kommt zur nächsten Station, die du öffnest.`);
            setGuest(null);
        } catch (error) { warn(); notify(message(error)); }
    }

    async function train() {
        if (!world || !skill) return;
        try {
            const next = await reiseApi.training(world.id, skill);
            success();
            saffron.spend(PRICES.training, (saffron.shown ?? PRICES.training) - PRICES.training);
            onWorld(next);
            notify(`Trainingsstation „${SKILLS[skill]}“ wartet auf der Karte.`);
            setSkill(null);
            reiseApi.profile().then((fresh) => { saffron.sync(fresh.saffron); onProfile(fresh); }).catch(() => {});
        } catch (error) { warn(); notify(message(error)); }
    }

    async function repaint() {
        if (!world || !paint) return;
        const price = paint.target === "icon" ? PRICES.icon : PRICES.wahrzeichen;
        try {
            const next = await reiseApi.repaint(world.id, paint.target, paint.hint.trim(), paint.region ?? undefined);
            success();
            saffron.spend(price, (saffron.shown ?? price) - price);
            onWorld(next);
            notify(paint.target === "icon" ? "Das Welt-Icon wird neu gemalt. Klappt es nicht, bekommst du den Safran zurück." : "Das Wahrzeichen wird neu gemalt. Klappt es nicht, bekommst du den Safran zurück.");
            setPaint(null);
            reiseApi.profile().then((fresh) => { saffron.sync(fresh.saffron); onProfile(fresh); }).catch(() => {});
        } catch (error) { warn(); notify(message(error)); }
    }

    const owned = new Set(profile.skins);
    const current = world?.skin ?? null;
    const regions = world?.regions.filter((region) => region.landmark.image || !region.landmark.pending) ?? [];
    const wishTarget = world?.wish?.target ?? null;
    const freeWish = Boolean(world?.wish?.left);

    return <div>
        {/* Kontostand */}
        {/* Kontostand: groß und frei, das Symbol glüht. */}
        <div className="relative flex items-center gap-4">
            <motion.span className="relative grid h-16 w-16 shrink-0 place-items-center" initial={{ scale: 0.6, rotate: -20 }} animate={{ scale: 1, rotate: 0 }} transition={{ type: "spring", stiffness: 320, damping: 14 }}>
                <span aria-hidden="true" className="absolute inset-0 rounded-full bg-[radial-gradient(circle,rgba(255,106,36,0.5),transparent_70%)] blur-md" />
                <SaffronIcon size={46} />
            </motion.span>
            <div>
                <p className="font-display text-[2.8rem] leading-none font-semibold text-r-ink tabular-nums">{(saffron.shown ?? profile.saffron).toLocaleString("de-DE")}</p>
                <p className="mt-0.5 text-sm text-r-muted">Safran</p>
            </div>
        </div>
        <button type="button" onClick={() => { tick(); setEarnOpen((open) => !open); }} aria-expanded={earnOpen}
            className="mt-3 flex min-h-10 items-center gap-1.5 text-sm font-semibold text-r-accent transition active:opacity-60">
            So verdienst du Safran<ChevronDown size={15} className={`transition-transform ${earnOpen ? "rotate-180" : ""}`} aria-hidden="true" />
        </button>
        <AnimatePresence initial={false}>
            {earnOpen && <motion.ul initial={{ height: 0, opacity: 0 }} animate={{ height: "auto", opacity: 1 }} exit={{ height: 0, opacity: 0 }} transition={{ duration: 0.25, ease }} className="overflow-hidden">
                {SAFFRON_EARN.map((row) => <li key={row.label} className="flex items-center justify-between gap-3 border-b border-r-line/70 py-2.5 text-[15px]">
                    <span className="text-r-muted">{row.label}</span><span className="flex items-center gap-1 font-semibold text-r-ink tabular-nums"><SaffronIcon size={14} />{row.amount}</span>
                </li>)}
                <li className="pt-2.5 text-sm leading-6 text-r-muted">Sterne zählen nach dem besten Ergebnis einer Station – beim Nachkochen bringt nur eine Verbesserung etwas.</li>
            </motion.ul>}
        </AnimatePresence>

        <Section icon={<MapIcon size={18} className="text-r-accent" aria-hidden="true" />} title="Kartenstile" text={world ? `Einmal gekauft, in jeder Welt wählbar. Gerade aktiv in „${world.name}“: ${current ? SKINS.find((item) => item.key === current)?.name : "die normale Karte"}.` : "Einmal gekauft, in jeder Welt wählbar."}>
            <div className="grid grid-cols-2 gap-x-4 gap-y-7">
                <SkinCard name="Normale Karte" text="Die dunkle Reise, wie du sie kennst." skin={null} active={current === null}
                    action={current === null ? <ActiveChip /> : <UseButton busy={skinBusy === "none"} onClick={() => applySkin(null)} disabled={!world} />} />
                {SKINS.map((item) => {
                    const lockedByRank = item.rank !== undefined && !profile.cleared.includes(item.rank);
                    const has = owned.has(item.key);
                    return <SkinCard key={item.key} name={item.name} text={item.text} skin={item.key} active={current === item.key}
                        action={has
                            ? current === item.key ? <ActiveChip /> : <UseButton busy={skinBusy === item.key} onClick={() => applySkin(item.key)} disabled={!world} />
                            : lockedByRank ? <span className="flex min-h-11 items-center gap-1.5 text-sm text-r-muted"><Lock size={14} aria-hidden="true" />Ab dem ersten Stern</span>
                                : <BuyButton price={item.price} label="Kaufen" compact onBuy={() => buySkin(item.key, item.price)} className="w-full" />} />;
                })}
            </div>
        </Section>

        <Section icon={<Users size={18} className="text-r-accent" aria-hidden="true" />} title="Gast einladen" text="Wer schon einmal da war, kommt auf Einladung wieder – zur nächsten Station, die du öffnest, egal in welcher Welt. Gordon Ramsay kommt immer.">
            {profile.invite
                ? <Notice color="var(--r-gold)" icon={<VisitorIcon visitKey={profile.invite} size={44} className="ring-2" />} title={`${visitor(profile.invite).name} ist eingeladen`} text="Kommt zur nächsten Station, die du öffnest." />
                : guests === null ? <p className="flex items-center gap-2 text-sm text-r-muted"><LoaderCircle size={15} className="animate-spin" aria-hidden="true" />Gästeliste wird geladen …</p>
                    : <>
                        <ul className="grid grid-cols-4 gap-x-2 gap-y-4">
                            {guests.map((key) => <li key={key}>
                                <button type="button" onClick={() => { tick(); setGuest(guest === key ? null : key); }} aria-pressed={guest === key}
                                    className="relative flex w-full flex-col items-center gap-1.5 transition active:scale-95">
                                    <span className={`rounded-full ${guest === key ? "shadow-[0_0_0_2px_var(--r-accent),0_0_18px_-2px_var(--r-accent)]" : key === "ramsay" ? "shadow-[0_0_0_2px_rgba(229,57,53,0.7)]" : ""}`}><VisitorIcon visitKey={key} size={58} /></span>
                                    <span className="w-full truncate text-center text-[11px] leading-tight font-semibold text-r-ink">{visitor(key).name.replace(/^(Der|Die|Dein|Das) /, "")}</span>
                                    <span className="-mt-1 flex items-center gap-0.5 text-[11px] text-r-muted tabular-nums"><SaffronIcon size={12} />{key === "ramsay" ? PRICES.ramsay : PRICES.gast}</span>
                                </button>
                            </li>)}
                        </ul>
                        {guests.length <= 1 && <p className="mt-3 text-sm leading-6 text-r-muted">Weitere Gäste kannst du einladen, sobald sie einmal von selbst da waren.</p>}
                        <AnimatePresence>
                            {guest && <motion.div key={guest} initial={{ opacity: 0, y: -6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} className="mt-4 flex items-center gap-3 border-t border-r-line/70 pt-3">
                                <span className="min-w-0 flex-1 text-[15px] leading-5 text-r-ink"><span className="font-semibold">{visitor(guest).name}</span><span className="block text-sm text-r-muted">{visitor(guest).title}</span></span>
                                <BuyButton price={guest === "ramsay" ? PRICES.ramsay : PRICES.gast} label="Einladen" onBuy={() => invite(guest)} />
                            </motion.div>}
                        </AnimatePresence>
                    </>}
        </Section>

        {world && <Section icon={<Sparkles size={18} className="text-r-accent" aria-hidden="true" />} title={`Für „${world.name}“`}>
            <div>
                <Offer icon={<Dumbbell size={18} aria-hidden="true" />} title="Trainingsstation" text="Eine Extra-Station für eine Fähigkeit deiner Wahl – sie kommt vor deine aktuelle Station.">
                    <div className="mt-2 grid grid-cols-2 gap-x-4" role="radiogroup" aria-label="Fähigkeit für das Training">
                        {(Object.keys(SKILLS) as SkillKey[]).map((key) => {
                            const info = profile.skills.find((item) => item.key === key);
                            const chosen = skill === key;
                            return <button key={key} type="button" role="radio" aria-checked={chosen} onClick={() => { tick(); setSkill(chosen ? null : key); }}
                                className="flex min-h-11 items-center gap-2 border-b border-r-line/60 py-2 text-left transition active:opacity-60">
                                <span aria-hidden="true" className={`grid h-4 w-4 shrink-0 place-items-center rounded-full border-2 ${chosen ? "border-r-accent" : "border-r-line"}`}>
                                    {chosen && <motion.span layoutId="training-pick" className="h-2 w-2 rounded-full bg-r-accent" />}
                                </span>
                                <span className={`min-w-0 flex-1 text-[13px] leading-tight ${chosen ? "font-semibold text-r-accent" : info?.weak ? "text-r-exam" : "text-r-ink"}`}>{SKILLS[key]}</span>
                                {info && <span className="shrink-0 text-xs text-r-muted tabular-nums">{info.level}</span>}
                            </button>;
                        })}
                    </div>
                    {skill && <BuyButton price={PRICES.training} label={`Training: ${SKILLS[skill]}`} onBuy={train} className="mt-3 w-full" />}
                </Offer>

                <Offer icon={<Sparkles size={18} aria-hidden="true" />} title="Extra-Wunsch-Station" text={freeWish ? "Du hast in dieser Region noch einen freien Wunsch – der kostet nichts." : "Ein Gericht deiner Wahl, auch vor der Gesellenprüfung. Abgebucht wird erst, wenn es in die Welt passt."}>
                    <button type="button" onClick={() => { tick(); onWish(); }} disabled={!wishTarget}
                        className="mt-3 flex min-h-11 w-full items-center justify-center gap-1.5 rounded-full text-sm font-semibold text-r-gold shadow-[inset_0_0_0_1.5px_color-mix(in_oklab,var(--r-gold)_70%,transparent)] transition active:scale-95 disabled:opacity-45">
                        {freeWish ? "Freien Wunsch einlösen" : <>Wunsch eingeben · <Price amount={PRICES.wunsch} /></>}
                    </button>
                    {!wishTarget && <p className="mt-2 text-sm text-r-muted">In dieser Region ist keine Station mehr frei. In der nächsten geht es wieder.</p>}
                </Offer>

                <Offer icon={<Brush size={18} aria-hidden="true" />} title="Neu malen lassen" text="Gefällt dir das Welt-Icon oder ein Wahrzeichen nicht? Mit einem Wunsch dazu wird es neu gemalt. Klappt es nicht, bekommst du den Safran zurück.">
                    <div className="mt-3 flex gap-4 overflow-x-auto pb-1 [scrollbar-width:none]">
                        <PaintChoice active={paint?.target === "icon"} image={world.icon} emoji={world.emoji} label="Welt-Icon" disabled={world.icon_pending}
                            onClick={() => setPaint(paint?.target === "icon" ? null : { target: "icon", region: null, hint: "" })} />
                        {regions.map((region) => <PaintChoice key={region.id} active={paint?.region === region.id} image={region.landmark.image} emoji={region.emoji} label={region.landmark.name || region.name}
                            disabled={region.landmark.pending} onClick={() => setPaint(paint?.region === region.id ? null : { target: "landmark", region: region.id, hint: "" })} />)}
                    </div>
                    <AnimatePresence>
                        {paint && <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: "auto", opacity: 1 }} exit={{ height: 0, opacity: 0 }} className="overflow-hidden">
                            <input value={paint.hint} onChange={(event) => setPaint({ ...paint, hint: event.target.value })} maxLength={120} placeholder="Wunsch (freiwillig), z. B. mit Schnee"
                                className="mt-3 block min-h-11 w-full rounded-2xl border border-r-line bg-r-surface px-4 text-sm text-r-ink outline-none placeholder:text-r-muted/60 focus:border-r-accent" />
                            <BuyButton price={paint.target === "icon" ? PRICES.icon : PRICES.wahrzeichen} label="Neu malen" onBuy={repaint} className="mt-2 w-full" />
                        </motion.div>}
                    </AnimatePresence>
                </Offer>
            </div>
        </Section>}

        <Section icon={<SaffronIcon size={18} />} title="Gibt es unterwegs" text="Diese Dinge kaufst du direkt dort, wo du sie brauchst.">
            <ul>
                {[
                    { icon: <Shuffle size={16} aria-hidden="true" />, title: "Station tauschen", where: "In der Station, solange du sie nicht gekocht hast. Einmal pro Region, das Lernziel bleibt.", price: PRICES.tausch },
                    { icon: <span className="text-[11px] font-black">50</span>, title: "50:50-Joker", where: "Bei einer Theoriefrage in der Prüfung: zwei falsche Antworten verschwinden.", price: PRICES.joker },
                    { icon: <Gavel size={16} aria-hidden="true" />, title: "Einspruch!", where: "Nach einer Verkostung: Die Jury sieht nochmal hin – rauf oder runter.", price: PRICES.einspruch },
                    { icon: <Newspaper size={16} aria-hidden="true" />, title: "Zeitungskritik", where: "Nach einer Verkostung: Der Kritiker schreibt über dein Gericht.", price: PRICES.kritik },
                ].map((row) => <li key={row.title} className="flex items-start gap-3 border-b border-r-line/70 py-3 last:border-b-0">
                    <span className="mt-0.5 grid w-5 shrink-0 place-items-center text-r-accent">{row.icon}</span>
                    <span className="min-w-0 flex-1"><span className="block text-[15px] font-semibold text-r-ink">{row.title}</span><span className="block text-sm leading-5 text-r-muted">{row.where}</span></span>
                    <Price amount={row.price} className="shrink-0 text-sm font-semibold text-r-ink" />
                </li>)}
            </ul>
        </Section>
    </div>;
}

/** Ein Angebot für die aktuelle Welt: Titel mit Symbol, ein Satz, dann die Auswahl – getrennt durch Linien statt Kästen. */
function Offer({ icon, title, text, children }: { icon: ReactNode; title: string; text: string; children: ReactNode }) {
    return <div className="border-b border-r-line/70 py-5 first:pt-0 last:border-b-0">
        <p className="flex items-center gap-2 text-[17px] font-semibold text-r-ink"><span className="text-r-accent">{icon}</span>{title}</p>
        <p className="mt-1 text-sm leading-6 text-r-muted">{text}</p>
        {children}
    </div>;
}

/** Ein Kartenstil: die Vorschau trägt, der aktive leuchtet; darunter Name, ein Satz und die Aktion. */
function SkinCard({ name, text, skin, active, action }: { name: string; text: string; skin: SkinKey | null; active: boolean; action: ReactNode }) {
    return <div data-skin={skin ?? "normal"} className="flex flex-col">
        <div className={`rounded-[1.1rem] transition-shadow ${active ? "shadow-[0_0_0_2px_var(--r-accent),0_14px_30px_-12px_var(--r-accent)]" : ""}`}><SkinPreview skin={skin} /></div>
        <p className="mt-2.5 text-[15px] font-semibold text-r-ink">{name}</p>
        <p className="mb-2 text-sm leading-5 text-r-muted">{text}</p>
        <div className="mt-auto">{action}</div>
    </div>;
}

function ActiveChip() {
    return <span className="flex min-h-11 items-center gap-1.5 text-sm font-semibold text-r-accent"><Check size={16} aria-hidden="true" />Aktiv</span>;
}

function UseButton({ busy, onClick, disabled }: { busy: boolean; onClick: () => void; disabled: boolean }) {
    return <button type="button" onClick={onClick} disabled={disabled || busy}
        className="flex min-h-11 items-center gap-1.5 text-sm font-semibold text-r-ink transition active:opacity-60 disabled:opacity-45">
        {busy ? <LoaderCircle size={15} className="animate-spin" aria-hidden="true" /> : "Benutzen"}
    </button>;
}

function PaintChoice({ active, image, emoji, label, disabled, onClick }: { active: boolean; image: string | null; emoji: string; label: string; disabled: boolean; onClick: () => void }) {
    return <button type="button" onClick={() => { tick(); onClick(); }} disabled={disabled} aria-pressed={active}
        className="flex w-20 shrink-0 flex-col items-center gap-1.5 transition active:scale-95 disabled:opacity-45">
        <span className={`rounded-full ${active ? "shadow-[0_0_0_2px_var(--r-accent),0_0_18px_-2px_var(--r-accent)]" : ""}`}>
            {image ? <img src={image} alt="" className="h-16 w-16 rounded-full object-cover" /> : <span className="grid h-16 w-16 place-items-center rounded-full bg-r-surface text-2xl">{emoji}</span>}
        </span>
        <span className="w-full truncate text-center text-[11px] font-semibold text-r-ink">{disabled ? "wird gemalt …" : label}</span>
    </button>;
}
