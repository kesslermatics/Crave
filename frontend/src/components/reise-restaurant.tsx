"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { Armchair, CookingPot, Flame, Hammer, LoaderCircle, Lock, Newspaper, Plus, ReceiptText, Star, Store, TrendingDown, TrendingUp, Users } from "lucide-react";

import { celebrate, success, thud, tick, warn } from "@/lib/haptics";
import { BOTTLENECKS, Bottleneck, PRICES, PRICE_TIERS, Press, RestaurantDetail, Review, STAFF_ROLES, StaffMember, StaffRole } from "@/lib/reise";
import { reiseApi } from "@/lib/reise-api";
import { BackButton, Burst, CyclingLine, DiveLayer, HoldButton, MetaLine, Notice, Point, SectionTitle, ease } from "@/components/reise-ui";
import { Price, SaffronBar, useSaffron } from "@/components/reise-saffron";
import { Coin, EuroHud, Pips, ROLE_TONES, StaffPortrait, Storefront, StreetSheet, decimal, euro, hoursText, liveCash, plate, untilText, useEuro, useNow } from "@/components/reise-street-ui";

/**
 * Ein Restaurant der Straße (Phase 9): die Ladenfront, die Kasse, die man leert, was gerade bremst, das Team mit den
 * Bewerbern des Tages, Preis, Qualität (sie kommt vom eigenen Kochen), Ausbau und die Bewertungen der Gäste.
 */

const SKY = "linear-gradient(to bottom, #1a1830 0%, #33222f 22%, #3a2519 40%, var(--r-bg) 62%)";
const PRICE_FACTORS = [0.75, 1, 1.4];
const LIMIT_ORDER: Bottleneck[] = ["nachfrage", "plaetze", "kueche", "service", "spuelen"];
const message = (error: unknown) => error instanceof Error ? error.message : "Das hat nicht geklappt. Bitte versuche es erneut.";
const coverRadius = (origin: Point) => Math.hypot(Math.max(origin.x, window.innerWidth - origin.x), Math.max(origin.y, window.innerHeight - origin.y)) + 20;
const firstName = (name: string) => name.split(" ")[0];
const longDate = (iso: string) => new Date(iso).toLocaleDateString("de-DE", { day: "numeric", month: "long" });

export function RestaurantView({ id, origin, hireFirst, onClose, onChanged, onCook, notify }: {
    id: string; origin: Point; hireFirst: boolean; onClose: () => void; onChanged: (detail: RestaurantDetail) => void;
    onCook: (worldId: string, stageId: string) => void; notify: (text: string) => void;
}) {
    const coins = useEuro();
    const saffron = useSaffron();
    const [detail, setDetail] = useState<RestaurantDetail | null>(null);
    const [loadedAt, setLoadedAt] = useState(0);
    const [error, setError] = useState<string | null>(null);
    const [sheet, setSheet] = useState<"hire" | { person: StaffMember } | null>(hireFirst ? "hire" : null);
    const [busy, setBusy] = useState<string | null>(null);
    const [receipt, setReceipt] = useState(false);
    const [fresh, setFresh] = useState<string | null>(null);
    const [levelUp, setLevelUp] = useState(0);
    const [scrolled, setScrolled] = useState(false);
    const register = useRef<HTMLDivElement>(null);
    const level = useRef<number | null>(null);
    const [quickLoads, setQuickLoads] = useState(0);
    const now = useNow(1000);
    const radius = useMemo(() => coverRadius(origin), [origin]);

    const apply = useCallback((next: RestaurantDetail) => {
        // Ein fertiger Umbau, während das Lokal offen ist: Konfetti.
        if (level.current !== null && next.level > level.current) {
            celebrate();
            setLevelUp((value) => value + 1);
            notify(`Umbau fertig: Dein Lokal ist jetzt ein ${next.level_name}.`);
        }
        level.current = next.level;
        setDetail(next);
        setLoadedAt(Date.now());
        setError(null);
    }, [notify]);
    // Die Straße darunter zieht nach (Kasse, Team, Ladenfront).
    useEffect(() => { if (detail) onChanged(detail); }, [detail, onChanged]);

    const load = useCallback(() => { reiseApi.restaurant(id).then(apply).catch((caught) => setError(message(caught))); }, [id, apply]);
    useEffect(() => { load(); }, [load]);
    const { sync } = coins;
    useEffect(() => { if (detail) sync(detail.euro); }, [detail, sync]);

    // Bild, Konzept oder die ersten Bewertungen kommen gleich: öfter nachsehen (die Bewertungen höchstens eine halbe Minute lang).
    const waitingForReviews = detail?.phase === "ready" && detail.reviews.length === 0 && quickLoads < 12;
    const quick = Boolean(detail && (detail.phase === "pending" || detail.image_pending || waitingForReviews));
    useEffect(() => {
        const timer = window.setInterval(() => { if (quick) setQuickLoads((value) => value + 1); load(); }, quick ? 2500 : 30_000);
        return () => window.clearInterval(timer);
    }, [quick, load]);
    // Ein Umbau wird fertig, während man zusieht.
    const readyAt = detail?.upgrade ? Date.parse(detail.upgrade.ready_at) : null;
    useEffect(() => {
        if (readyAt === null) return;
        const timer = window.setTimeout(load, Math.max(1000, readyAt - Date.now() + 1500));
        return () => window.clearTimeout(timer);
    }, [readyAt, load]);

    async function run(key: string, action: () => Promise<RestaurantDetail>, after?: (next: RestaurantDetail) => void) {
        if (busy) return false;
        setBusy(key);
        try {
            const next = await action();
            apply(next);
            after?.(next);
            return true;
        } catch (caught) {
            warn();
            notify(message(caught));
            return false;
        } finally {
            setBusy(null);
        }
    }

    const collect = () => run("collect", () => reiseApi.collect(id), (next) => {
        const amount = next.collected ?? 0;
        if (amount > 0) success();
        if (register.current) coins.fly(register.current, amount, next.euro);
        if (next.saffron_reward && next.saffron !== undefined) {
            const reward = next.saffron_reward;
            const balance = next.saffron;
            window.setTimeout(() => {
                saffron.fly(register.current ?? { x: window.innerWidth / 2, y: window.innerHeight / 2 }, reward, balance);
                notify(`Meilenstein geschafft: +${reward} Safran.`);
            }, 1000);
        }
    });

    const hire = (key: string) => run("hire", () => reiseApi.hire(id, key), (next) => {
        success();
        if (next.fee) coins.spend(next.fee, next.euro);
        setFresh(key);
    });

    const fire = (person: StaffMember) => run("fire", () => reiseApi.fire(id, person.key), () => {
        thud();
        setSheet(null);
        notify(`${firstName(person.name)} arbeitet jetzt nicht mehr bei dir.`);
    });

    const setPrice = (tier: number) => { if (detail && tier !== detail.price) { tick(); run("price", () => reiseApi.setPrice(id, tier)); } };

    const inviteCritic = () => run("critic", async () => {
        const next = await reiseApi.critic(id);
        saffron.spend(PRICES.kritik, next.saffron);
        return next;
    }, (next) => {
        if ((next.press?.rating ?? 5) >= 7) success(); else thud();
    });

    const upgrade = () => {
        const cost = detail?.next_level?.cost ?? 0;
        run("upgrade", () => reiseApi.upgrade(id), (next) => { success(); coins.spend(cost, next.euro); });
    };

    return <motion.div className="fixed inset-0 z-[62]" role="dialog" aria-modal="true" aria-label={detail?.name || "Restaurant"}>
        <DiveLayer origin={origin} radius={radius} background={SKY} />
        <motion.div className="absolute inset-0 overflow-y-auto overscroll-contain" onScroll={(event) => setScrolled(event.currentTarget.scrollTop > 12)}
            initial={{ opacity: 0 }} animate={{ opacity: 1, transition: { delay: 0.25, duration: 0.3 } }} exit={{ opacity: 0, transition: { duration: 0.12 } }}>
            <div className={`sticky top-0 z-20 flex items-center gap-3 border-b px-4 pt-[calc(0.75rem+env(safe-area-inset-top))] pb-2 transition-[background-color,border-color,backdrop-filter] duration-300 ${scrolled ? "border-r-line bg-r-bg/85 backdrop-blur-xl" : "border-transparent"}`}>
                <BackButton onClose={onClose} label="Zurück zur Straße" />
                <span className="flex-1" />
                <EuroHud />
                <SaffronBar />
            </div>
            {!detail
                ? <div className="grid min-h-[60vh] place-items-center px-6 text-center">
                    {error ? <div><p className="font-display text-2xl text-r-ink">Das Lokal ist gerade nicht erreichbar.</p><p className="mt-2 text-sm text-r-muted">{error}</p></div>
                        : <Store size={30} className="animate-pulse text-r-gold" aria-label="Lädt" />}
                </div>
                : <div className="mx-auto max-w-2xl px-5 pb-[calc(3rem+env(safe-area-inset-bottom))]">
                    <Hero detail={detail} levelUp={levelUp} />
                    {detail.phase === "ready" && <>
                        <Register detail={detail} cash={Math.floor(liveCash(detail, loadedAt, now))} now={now} loadedAt={loadedAt} busy={busy === "collect"} registerRef={register}
                            receipt={receipt} onReceipt={() => { tick(); setReceipt((value) => !value); }} onCollect={collect} />
                        <Flow detail={detail} now={now} />
                        <Team detail={detail} fresh={fresh} onHire={() => { tick(); setSheet("hire"); }} onPerson={(person) => { tick(); setSheet({ person }); }} />
                        <PriceControl detail={detail} busy={busy === "price"} onPick={setPrice} />
                        <Quality detail={detail} now={now} onCook={() => { tick(); onCook(detail.world_id, detail.stage_id); }} />
                        <Michelin detail={detail} />
                        <PressSection detail={detail} now={now} busy={busy === "critic"} onInvite={inviteCritic} />
                        <Upgrade detail={detail} now={now} busy={busy === "upgrade"} onUpgrade={upgrade} />
                        <Reviews detail={detail} />
                    </>}
                </div>}
        </motion.div>
        <AnimatePresence>
            {sheet === "hire" && detail && <HireSheet key="hire" detail={detail} busy={busy === "hire"} onHire={hire} onClose={() => setSheet(null)} />}
            {sheet && sheet !== "hire" && detail && <PersonSheet key="person" person={detail.staff.find((member) => member.key === sheet.person.key) ?? sheet.person}
                busy={busy === "fire"} onFire={fire} onClose={() => setSheet(null)} />}
        </AnimatePresence>
    </motion.div>;
}

/* ---------------------------------------------------------------- Ladenfront und Name */

function Hero({ detail, levelUp }: { detail: RestaurantDetail; levelUp: number }) {
    const ready = detail.phase === "ready";
    return <div className="relative flex flex-col items-center">
        <div className="relative">
            <Storefront restaurant={detail} size={272} float />
            {levelUp > 0 && <Burst key={levelUp} colors={["#f6c445", "#ff7a45", "#fff3c2", "#5fb0d8"]} count={28} distance={170} />}
        </div>
        {detail.michelin > 0 && <MichelinStars count={detail.michelin} size={22} className="-mt-2 mb-1" />}
        <h1 className="-mt-1 text-center font-display text-[2.2rem] leading-[1.05] font-semibold text-r-ink">{ready ? detail.name : "Wird gebaut …"}</h1>
        <p className="mt-1.5 text-center text-sm text-r-muted">{ready && detail.style ? `${detail.style} · ` : ""}nur {detail.dish}</p>
        {ready && detail.slogan && <p className="mt-2 max-w-xs text-center font-display text-lg leading-snug text-r-ink/80 italic">„{detail.slogan}“</p>}
        {/* Zentriert und umbrechend: Symbole statt Punkten trennen die Angaben, so steht nie ein Punkt am Zeilenanfang. */}
        {ready && <p className="mt-3 flex flex-wrap items-center justify-center gap-x-5 gap-y-1 text-sm text-r-muted">
            <span className="inline-flex items-center gap-1.5" aria-label={`Ruf ${decimal(detail.reputation)} von 5`}><Star size={14} className="fill-r-gold text-r-gold" aria-hidden="true" />{decimal(detail.reputation)}</span>
            <span className="inline-flex items-center gap-1.5"><Armchair size={14} aria-hidden="true" />{detail.level_name} · {detail.seats} Plätze</span>
            <span className="inline-flex items-center gap-1.5"><Users size={14} aria-hidden="true" />{detail.rates.guests.toLocaleString("de-DE", { maximumFractionDigits: 1 })} Gäste pro Stunde</span>
        </p>}
    </div>;
}

/* ---------------------------------------------------------------- Kasse */

function Register({ detail, cash, now, loadedAt, busy, registerRef, receipt, onReceipt, onCollect }: {
    detail: RestaurantDetail; cash: number; now: number; loadedAt: number; busy: boolean; registerRef: React.RefObject<HTMLDivElement | null>;
    receipt: boolean; onReceipt: () => void; onCollect: () => void;
}) {
    const reduceMotion = useReducedMotion();
    const profit = detail.rates.profit;
    const full = detail.cap > 0 && cash >= detail.cap * 0.98;
    const ratio = detail.cap > 0 ? Math.min(1, cash / detail.cap) : 0;
    const exact = liveCash(detail, loadedAt, now);
    const left = profit > 0 ? Math.max(0, (detail.cap - exact) / profit) : 0;
    return <section className="mt-8">
        <div className="flex items-end justify-between gap-4">
            <div className="min-w-0">
                <p className="text-sm font-medium text-r-muted">Kasse</p>
                <div ref={registerRef} className="font-display text-[3.4rem] leading-none font-semibold text-r-gold tabular-nums [text-shadow:0_0_24px_rgba(246,196,69,0.35)]">{euro(cash)}</div>
            </div>
            <div className="shrink-0 pb-1 text-right text-sm leading-6 text-r-muted">
                {profit > 0
                    ? <><span className="block"><span className="font-semibold text-r-ink tabular-nums">{euro(profit)}</span> pro Stunde</span>
                        <span className={`block ${full ? "font-semibold text-r-gold" : ""}`}>{full ? "Kasse voll" : `voll in ${hoursText(left)}`}</span></>
                    : <span className="block max-w-[10rem]">Gerade kein Gewinn</span>}
            </div>
        </div>
        <div className="relative mt-3 h-2 overflow-hidden rounded-full bg-r-line">
            <motion.div className="h-full rounded-full bg-[linear-gradient(90deg,#d99a1e,#f6c445)] shadow-[0_0_12px_rgba(246,196,69,0.7)]" initial={false}
                animate={{ width: `${Math.max(2, ratio * 100)}%` }} transition={{ duration: 0.8, ease }} />
            {full && !reduceMotion && <motion.span aria-hidden="true" className="absolute inset-y-0 w-16 bg-[linear-gradient(90deg,transparent,rgba(255,255,255,0.55),transparent)]"
                animate={{ x: ["-4rem", "24rem"] }} transition={{ duration: 1.8, repeat: Infinity, repeatDelay: 0.6, ease: "easeInOut" }} />}
        </div>
        <motion.button type="button" onClick={onCollect} disabled={cash < 1 || busy} whileTap={{ scale: 0.97 }}
            animate={full && !reduceMotion ? { scale: [1, 1.025, 1] } : { scale: 1 }} transition={full ? { duration: 1.2, repeat: Infinity } : undefined}
            className="mt-5 flex min-h-14 w-full items-center justify-center gap-2.5 rounded-full bg-[linear-gradient(135deg,#d99a1e,#f6c445)] px-6 text-[15px] font-bold text-[#2a1a05] shadow-[0_14px_34px_-12px_#f0b429] transition-opacity disabled:opacity-40 disabled:shadow-none">
            <Coin size={22} />{cash >= 1 ? "Kasse leeren" : "Die Kasse ist leer"}
        </motion.button>
        {profit <= 0 && <p className="mt-3 text-sm leading-6 text-r-muted">{detail.hint}</p>}
        <button type="button" onClick={onReceipt} aria-expanded={receipt}
            className="mt-3 -ml-1 inline-flex min-h-10 items-center gap-1.5 rounded-full px-1 text-sm font-semibold text-r-muted transition active:opacity-60">
            <ReceiptText size={16} aria-hidden="true" />{receipt ? "Kassenbon zuklappen" : "Kassenbon einer Stunde"}
        </button>
        <AnimatePresence initial={false}>{receipt && <Receipt key="receipt" detail={detail} />}</AnimatePresence>
    </section>;
}

/** Eine Stunde des Lokals als Kassenbon: Er druckt sich Zeile für Zeile aus. */
function Receipt({ detail }: { detail: RestaurantDetail }) {
    const rates = detail.rates;
    const lines: [string, string, boolean?][] = [
        ["Gäste pro Stunde", rates.guests.toLocaleString("de-DE", { maximumFractionDigits: 1 })],
        ["Preis pro Teller", plate(rates.plate)],
        ["Umsatz mit Trinkgeld", `+${euro(rates.revenue)}`],
        ["Wareneinsatz", `−${euro(rates.ingredients)}`],
        ["Löhne", `−${euro(rates.wages)}`],
    ];
    useEffect(() => {
        const timers = lines.map((_, index) => window.setTimeout(tick, 220 + index * 110));
        return () => timers.forEach((timer) => window.clearTimeout(timer));
    }, [lines.length]); // eslint-disable-line react-hooks/exhaustive-deps -- einmal beim Ausdrucken
    const zigzag = { background: "linear-gradient(-45deg, transparent 6px, #f3ead8 0) 0 0 / 12px 12px repeat-x, linear-gradient(45deg, transparent 6px, #f3ead8 0) 0 0 / 12px 12px repeat-x" };
    return <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: "auto", opacity: 1 }} exit={{ height: 0, opacity: 0 }} transition={{ duration: 0.55, ease }} className="overflow-hidden">
        <div className="mx-auto mt-3 w-full max-w-[19rem] -rotate-[0.6deg] drop-shadow-[0_14px_20px_rgba(0,0,0,0.45)]">
            <div className="bg-[#f3ead8] px-5 pt-5 pb-3 font-mono text-[12.5px] leading-6 text-[#2b2118]">
                <p className="text-center font-display text-[17px] font-semibold">{detail.name}</p>
                <p className="text-center text-[11px] text-[#2b2118]/60">eine Stunde · {detail.level_name}</p>
                <p className="my-2 border-t border-dashed border-[#2b2118]/35" />
                {lines.map(([label, value], index) => <motion.p key={label} className="flex justify-between gap-3"
                    initial={{ opacity: 0, y: -4 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.2 + index * 0.11 }}>
                    <span>{label}</span><span className="tabular-nums">{value}</span>
                </motion.p>)}
                <p className="my-2 border-t border-dashed border-[#2b2118]/35" />
                <motion.p className="flex justify-between gap-3 text-[14px] font-bold" initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.2 + lines.length * 0.11 }}>
                    <span>Gewinn</span><span className="tabular-nums">{euro(rates.profit)}</span>
                </motion.p>
                <p className="mt-3 text-center text-[11px] text-[#2b2118]/60">Die Kasse fasst acht Stunden: {euro(detail.cap)}</p>
            </div>
            <div aria-hidden="true" className="h-3 rotate-180" style={zigzag} />
        </div>
    </motion.div>;
}

/* ---------------------------------------------------------------- Was gerade bremst */

/** Fünf Säulen von der Tür bis zur Spüle: Der kürzeste Balken bestimmt, wie viele Gäste kommen. */
function effectText(effect: RestaurantDetail["effects"][number]) {
    const percent = Math.round(Math.abs(effect.value - 1) * 100);
    if (effect.kind === "quality") return `${effect.value > 0 ? "+" : "−"}${Math.abs(effect.value)} Punkte auf dem Teller`;
    const what = effect.kind === "demand" ? "Gäste" : effect.kind === "kueche" ? "Küche" : "Service";
    return `${effect.value > 1 ? "+" : "−"}${percent} % ${what}`;
}

function Flow({ detail, now }: { detail: RestaurantDetail; now: number }) {
    const { limits, bottleneck } = detail.rates;
    const top = Math.max(...LIMIT_ORDER.map((key) => limits[key]), 1);
    return <section className="mt-10">
        <SectionTitle aside="pro Stunde">Was gerade bremst</SectionTitle>
        <div className="relative mt-4 grid grid-cols-5 items-end gap-3" role="list">
            {LIMIT_ORDER.map((key, index) => {
                const value = limits[key];
                const tight = key === bottleneck;
                return <div key={key} role="listitem" aria-label={`${BOTTLENECKS[key]}: ${Math.round(value)}${tight ? " – der Engpass" : ""}`} className="flex flex-col items-center">
                    <span className={`text-[13px] font-semibold tabular-nums ${tight ? "text-r-gold" : "text-r-muted"}`}>{Math.round(value)}</span>
                    <span className="mt-1 flex h-20 w-full items-end justify-center">
                        <motion.span className={`block w-3.5 rounded-t-full ${tight ? "bg-r-gold shadow-[0_0_14px_var(--r-gold)]" : "bg-r-ink/20"}`}
                            initial={{ height: 0 }} animate={{ height: `${Math.max(6, (value / top) * 100)}%` }} transition={{ duration: 0.7, delay: 0.1 + index * 0.08, ease }} />
                    </span>
                    <span className={`mt-1.5 text-[11.5px] ${tight ? "font-semibold text-r-ink" : "text-r-muted"}`}>{BOTTLENECKS[key]}</span>
                </div>;
            })}
        </div>
        <p className="mt-3 text-sm leading-6 text-r-muted">{detail.hint}</p>
        {detail.effects.length > 0 && <ul className="mt-3 border-t border-r-line/60 pt-2">
            {detail.effects.map((effect) => {
                const up = effect.kind === "quality" ? effect.value > 0 : effect.value > 1;
                return <li key={effect.label} className="flex items-center gap-2.5 py-1.5 text-sm">
                    {up ? <TrendingUp size={16} className="shrink-0 text-r-gold" aria-hidden="true" /> : <TrendingDown size={16} className="shrink-0 text-r-exam" aria-hidden="true" />}
                    <span className="min-w-0 flex-1 truncate font-semibold text-r-ink">{effect.label}</span>
                    <span className="shrink-0 text-r-muted tabular-nums">{effectText(effect)}{effect.until ? ` · noch ${untilText(effect.until, now)}` : ""}</span>
                </li>;
            })}
        </ul>}
    </section>;
}

/* ---------------------------------------------------------------- Team */

function Team({ detail, fresh, onHire, onPerson }: { detail: RestaurantDetail; fresh: string | null; onHire: () => void; onPerson: (person: StaffMember) => void }) {
    const count = detail.candidates.length;
    return <section className="mt-10">
        <SectionTitle aside={`Löhne ${euro(detail.rates.wages)}/Std.`}>Dein Team</SectionTitle>
        <ul className="mt-2">
            {STAFF_ROLES.map((role) => <TeamRow key={role.key} role={role.key} name={role.group} what={role.what} detail={detail} fresh={fresh} onHire={onHire} onPerson={onPerson} />)}
        </ul>
        {count > 0
            ? <Notice className="mt-3" icon={<span className="flex -space-x-3">{detail.candidates.map((person) => <StaffPortrait key={person.key} person={person} size={34} className="ring-2 ring-r-bg" />)}</span>}
                title={count === 1 ? "Heute stellt sich noch jemand vor" : `Heute stellen sich ${count} Leute vor`} text="Antippen und kennenlernen." onClick={onHire} />
            : <p className="mt-3 text-sm leading-6 text-r-muted">Heute hat sich niemand mehr vorgestellt. Morgen kommen andere Leute.</p>}
    </section>;
}

function TeamRow({ role, name, what, detail, fresh, onHire, onPerson }: {
    role: StaffRole; name: string; what: string; detail: RestaurantDetail; fresh: string | null; onHire: () => void; onPerson: (person: StaffMember) => void;
}) {
    const members = detail.staff.filter((member) => member.role === role);
    const slots = detail.slots[role];
    const later = Math.max(0, (detail.next_level?.slots[role] ?? slots) - slots);
    const nextName = detail.next_level?.name ?? "";
    const capacity = role === "koch" ? detail.rates.limits.kueche : role === "service" ? detail.rates.limits.service : detail.rates.limits.spuelen;
    const tone = ROLE_TONES[role];
    return <li className="flex items-start gap-4 border-b border-r-line/70 py-4 last:border-b-0">
        <div className="w-[5.5rem] shrink-0 pt-2">
            <p className="flex items-center gap-2 text-[15px] font-semibold text-r-ink"><span className="h-2 w-2 rounded-full" style={{ background: tone, boxShadow: `0 0 8px ${tone}` }} aria-hidden="true" />{name}</p>
            <p className="mt-0.5 text-xs leading-4 text-r-muted">{Math.round(capacity)} {what}</p>
        </div>
        <div className="-my-1 flex min-w-0 flex-1 gap-3 overflow-x-auto py-1 [scrollbar-width:none]">
            {members.map((member) => <motion.button key={member.key} type="button" onClick={() => onPerson(member)} className="flex w-16 shrink-0 flex-col items-center"
                initial={fresh === member.key ? { scale: 0, rotate: -20 } : false} animate={{ scale: 1, rotate: 0 }} transition={{ type: "spring", stiffness: 380, damping: 14, delay: 0.25 }}
                whileTap={{ scale: 0.92 }} aria-label={`${member.name}, ${member.role_name}, Stufe ${member.level}`}>
                <StaffPortrait person={member} size={56} className="ring-2 ring-offset-2 ring-offset-r-bg" />
                <span className="mt-1.5 w-full truncate text-center text-xs font-semibold text-r-ink">{firstName(member.name)}</span>
                <span className="mt-1"><Pips level={member.level} tone={tone} size={5} /></span>
            </motion.button>)}
            {Array.from({ length: Math.max(0, slots - members.length) }, (_, index) => <motion.button key={`free-${index}`} type="button" onClick={onHire} whileTap={{ scale: 0.92 }}
                className="flex w-16 shrink-0 flex-col items-center" aria-label={`Freie Stelle: ${name}`}>
                <span className="grid h-14 w-14 place-items-center rounded-full border-2 border-dashed text-r-muted" style={{ borderColor: `color-mix(in oklab, ${tone} 55%, transparent)`, color: tone }}>
                    <Plus size={20} aria-hidden="true" />
                </span>
                <span className="mt-1.5 text-xs text-r-muted">{role === "koch" && detail.free_cook && members.length === 0 ? "gratis" : "frei"}</span>
            </motion.button>)}
            {later > 0 && Array.from({ length: later }, (_, index) => <span key={`later-${index}`} className="flex w-16 shrink-0 flex-col items-center opacity-50">
                <span className="grid h-14 w-14 place-items-center rounded-full bg-r-line/40 text-r-muted"><Lock size={16} aria-hidden="true" /></span>
                <span className="mt-1.5 w-full truncate text-center text-[11px] text-r-muted">ab {nextName}</span>
            </span>)}
        </div>
    </li>;
}

/** Die Bewerber des Tages als Karten zum Durchwischen. Beim Einstellen knallt ein Stempel drauf. */
function HireSheet({ detail, busy, onHire, onClose }: { detail: RestaurantDetail; busy: boolean; onHire: (key: string) => Promise<boolean>; onClose: () => void }) {
    const [hired, setHired] = useState<StaffMember | null>(null);
    // Die Karten bleiben stehen, bis das Blatt zugeht (die eingestellte Person verschwindet sonst unter dem Stempel).
    const [frozen, setFrozen] = useState<StaffMember[] | null>(null);
    const cards = frozen ?? detail.candidates;
    async function hire(person: StaffMember) {
        setFrozen(detail.candidates);
        if (await onHire(person.key)) {
            thud();
            setHired(person);
            window.setTimeout(onClose, 1500);
        } else {
            setFrozen(null);
        }
    }
    return <StreetSheet title="Heute stellen sich vor" onClose={onClose} wide>
        <p className="px-5 text-sm leading-6 text-r-muted">Jeden Tag andere Leute, und jede Person gibt es nur einmal. Wer heute nicht anfängt, stellt sich vielleicht an einem anderen Tag wieder vor.</p>
        {cards.length
            ? <div className="mt-5 flex snap-x snap-mandatory gap-4 overflow-x-auto px-5 pb-2 [scrollbar-width:none]">
                {cards.map((person, index) => <ApplicantCard key={person.key} person={person} detail={detail} index={index} busy={busy} stamped={hired?.key === person.key}
                    locked={hired !== null && hired.key !== person.key} onHire={() => hire(person)} />)}
            </div>
            : <p className="mt-5 px-5 font-display text-xl text-r-ink">Heute kommt niemand mehr. Morgen stellen sich neue Leute vor.</p>}
    </StreetSheet>;
}

function ApplicantCard({ person, detail, index, busy, stamped, locked, onHire }: {
    person: StaffMember; detail: RestaurantDetail; index: number; busy: boolean; stamped: boolean; locked: boolean; onHire: () => void;
}) {
    const reduceMotion = useReducedMotion();
    const tone = ROLE_TONES[person.role];
    const taken = detail.staff.filter((member) => member.role === person.role).length;
    const full = taken >= detail.slots[person.role];
    const free = person.role === "koch" && detail.free_cook;
    const fee = free ? 0 : person.fee;
    const short = Math.max(0, fee - detail.euro);
    const blocked = full || short > 0 || locked;
    return <motion.article className="relative w-[17.5rem] shrink-0 snap-center overflow-hidden rounded-[1.75rem] bg-r-bg"
        initial={{ opacity: 0, y: 30, rotate: index % 2 ? 3 : -3 }} animate={{ opacity: 1, y: 0, rotate: 0 }} transition={{ type: "spring", stiffness: 260, damping: 20, delay: 0.1 + index * 0.08 }}>
        <div className="relative h-[13rem] overflow-hidden" style={{ background: `radial-gradient(circle at 50% 75%, color-mix(in oklab, ${tone} 50%, transparent), transparent 68%)` }}>
            <motion.div className="absolute inset-x-0 bottom-0 flex justify-center" animate={reduceMotion ? undefined : { y: [0, -4, 0] }} transition={{ duration: 3.6, repeat: Infinity, ease: "easeInOut", delay: index * 0.4 }}>
                <StaffPortrait person={person} size={208} cut />
            </motion.div>
            <AnimatePresence>{stamped && <Stamp key="stamp" />}</AnimatePresence>
        </div>
        <div className="px-5 pt-4 pb-5">
            <p className="text-sm font-semibold" style={{ color: tone }}>{person.role_name}</p>
            <h3 className="font-display text-[1.65rem] leading-tight font-semibold text-r-ink">{person.name}</h3>
            <div className="mt-1.5 flex items-center gap-2 text-sm text-r-muted"><Pips level={person.level} tone={tone} />Stufe {person.level}</div>
            <p className="mt-3.5 text-[15px] font-semibold text-r-ink">{person.trait}</p>
            <p className="text-sm leading-5 text-r-muted">{person.trait_text}</p>
            <p className="mt-3 text-sm leading-6 text-r-muted italic">„{person.bio}“</p>
            <p className="mt-3 text-sm text-r-muted"><span className="font-semibold text-r-ink tabular-nums">{plate(person.wage)}</span> Lohn pro Stunde</p>
            <motion.button type="button" onClick={() => { tick(); onHire(); }} disabled={blocked || busy || stamped} whileTap={{ scale: 0.96 }}
                className={`mt-4 flex min-h-12 w-full items-center justify-center gap-2 rounded-full text-[15px] font-bold transition-opacity ${blocked ? "border border-r-line text-r-muted" : "text-[#2a1a05] shadow-[0_12px_28px_-12px_var(--tone)]"} disabled:opacity-60`}
                style={blocked ? undefined : { background: `linear-gradient(135deg, color-mix(in oklab, ${tone} 80%, #fff), ${tone})`, ["--tone" as string]: tone }}>
                {stamped ? "Willkommen im Team!" : full ? "Kein Platz – erst ausbauen" : short > 0 ? `Dir fehlen noch ${euro(short)}` : free ? "Gratis einstellen" : <>Einstellen · <span className="tabular-nums">{euro(fee)}</span></>}
            </motion.button>
        </div>
    </motion.article>;
}

/** Der Stempel „Eingestellt“: fällt groß herunter und knallt schräg auf die Karte. */
function Stamp() {
    return <motion.span aria-hidden="true" className="pointer-events-none absolute inset-0 grid place-items-center"
        initial={{ scale: 2.4, opacity: 0, rotate: -4 }} animate={{ scale: 1, opacity: 1, rotate: -12 }} transition={{ type: "spring", stiffness: 520, damping: 18 }}>
        <span className="rounded-xl border-[3px] border-[#e3452f] px-4 py-1.5 font-display text-[1.7rem] font-bold tracking-wide text-[#e3452f] [text-shadow:0_0_1px_#e3452f] bg-r-bg/40 backdrop-blur-[1px]">EINGESTELLT</span>
        <Burst colors={["#f6c445", "#e3452f", "#fff3c2"]} count={16} distance={120} />
    </motion.span>;
}

/** Eine Person aus dem Team: wer sie ist, was sie kann – und entlassen, mit einer Rückfrage. */
function PersonSheet({ person, busy, onFire, onClose }: { person: StaffMember; busy: boolean; onFire: (person: StaffMember) => void; onClose: () => void }) {
    const [asking, setAsking] = useState(false);
    const tone = ROLE_TONES[person.role];
    const [since] = useState(() => person.hired_at ? Math.floor((Date.now() - Date.parse(person.hired_at)) / 86_400_000) : 0);
    return <StreetSheet title={person.name} onClose={onClose}>
        <div className="flex items-center gap-4">
            <StaffPortrait person={person} size={92} className="ring-2 ring-offset-2 ring-offset-r-raised" />
            <div className="min-w-0">
                <p className="text-sm font-semibold" style={{ color: tone }}>{person.role_name}</p>
                <div className="mt-1 flex items-center gap-2 text-sm text-r-muted"><Pips level={person.level} tone={tone} />Stufe {person.level}</div>
                <p className="mt-1 text-sm text-r-muted">{since < 1 ? "Seit heute im Team" : since === 1 ? "Seit gestern im Team" : `Seit ${since} Tagen im Team`}</p>
            </div>
        </div>
        <p className="mt-5 text-[15px] font-semibold text-r-ink">{person.trait}</p>
        <p className="text-sm leading-6 text-r-muted">{person.trait_text}</p>
        <p className="mt-3 text-sm leading-6 text-r-muted italic">„{person.bio}“</p>
        <MetaLine className="mt-3" items={[`${plate(person.wage)} Lohn pro Stunde`, "wird mit der Zeit erfahrener"]} />
        <div className="mt-6 border-t border-r-line/70 pt-4">
            <AnimatePresence mode="wait" initial={false}>
                {asking
                    ? <motion.div key="ask" initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}>
                        <p className="text-sm leading-6 text-r-muted">{firstName(person.name)} geht dann zurück in die Stadt und stellt sich vielleicht irgendwann wieder vor – ohne die Erfahrung von hier.</p>
                        <div className="mt-3 flex gap-2">
                            <button type="button" onClick={() => { tick(); setAsking(false); }} className="min-h-12 flex-1 rounded-full border border-r-line text-sm font-semibold text-r-ink">Behalten</button>
                            <button type="button" disabled={busy} onClick={() => onFire(person)} className="min-h-12 flex-1 rounded-full bg-r-exam text-sm font-bold text-white disabled:opacity-60">Ja, entlassen</button>
                        </div>
                    </motion.div>
                    : <motion.button key="fire" type="button" onClick={() => { warn(); setAsking(true); }} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
                        className="min-h-11 text-sm font-semibold text-r-exam transition active:opacity-60">Entlassen</motion.button>}
            </AnimatePresence>
        </div>
    </StreetSheet>;
}

/* ---------------------------------------------------------------- Preis */

/** Drei Preise mit einem gleitenden Strich darunter – kein Knopf-Raster. */
function PriceControl({ detail, busy, onPick }: { detail: RestaurantDetail; busy: boolean; onPick: (tier: number) => void }) {
    const base = detail.rates.plate / PRICE_FACTORS[detail.price];
    return <section className="mt-10">
        <SectionTitle>Preis</SectionTitle>
        <div role="radiogroup" aria-label="Preis pro Teller" className="mt-3 grid grid-cols-3 border-b border-r-line">
            {PRICE_TIERS.map((tier, index) => {
                const active = index === detail.price;
                return <button key={tier.name} type="button" role="radio" aria-checked={active} disabled={busy} onClick={() => onPick(index)}
                    className="relative pt-1 pb-3 text-center transition active:opacity-70">
                    <span className={`block text-[15px] font-semibold ${active ? "text-r-ink" : "text-r-muted"}`}>{tier.name}</span>
                    <span className={`block text-sm tabular-nums ${active ? "text-r-gold" : "text-r-muted"}`}>{plate(base * PRICE_FACTORS[index])}</span>
                    {active && <motion.span layoutId={`price-${detail.id}`} className="absolute inset-x-5 -bottom-px h-[3px] rounded-full bg-r-gold shadow-[0_0_10px_var(--r-gold)]"
                        transition={{ type: "spring", stiffness: 420, damping: 32 }} />}
                </button>;
            })}
        </div>
        <AnimatePresence mode="wait" initial={false}>
            <motion.p key={detail.price} initial={{ opacity: 0, y: 4 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -4 }} transition={{ duration: 0.2 }}
                className="mt-3 text-sm leading-6 text-r-muted">{PRICE_TIERS[detail.price].text}</motion.p>
        </AnimatePresence>
    </section>;
}

/* ---------------------------------------------------------------- Qualität */

function Quality({ detail, now, onCook }: { detail: RestaurantDetail; now: number; onCook: () => void }) {
    const holding = Date.parse(detail.holds_until) > now;
    const atFloor = detail.standard <= detail.floor;
    const share = detail.standard > 0 ? Math.round((detail.quality / detail.standard) * 100) : 0;
    return <section className="mt-10">
        <SectionTitle aside={<>Bestwert <span className="font-semibold text-r-ink">{detail.best}</span></>}>Qualität</SectionTitle>
        <div className="mt-2 flex items-end gap-4">
            <span className="font-display text-[3rem] leading-none font-semibold text-r-ink tabular-nums">{detail.quality}</span>
            <span className="pb-1 text-sm leading-5 text-r-muted">von 100 auf dem Teller<br />Dein Standard: <span className="font-semibold text-r-ink tabular-nums">{detail.standard}</span></span>
        </div>
        <QualityScale detail={detail} />
        <p className="mt-3 text-sm leading-6 text-r-muted">
            {holding ? <>Dein Team hält deinen Standard bis zum <span className="font-semibold text-r-ink">{longDate(detail.holds_until)}</span>. Danach sinkt er alle drei Tage um einen Punkt – nie unter {detail.floor}.</>
                : atFloor ? <>Der Standard ist ganz unten angekommen ({detail.floor}). Koch das Gericht nochmal, dann gilt dein neues Ergebnis.</>
                    : <>Der Standard sinkt gerade alle drei Tage um einen Punkt, nie unter {detail.floor}. Zeit, das Gericht nochmal zu kochen.</>}
            {share < 100 && <> Deine Köche schaffen {share} % davon – mit Erfahrung wird es mehr.</>}
        </p>
        {detail.boost_until && <p className="mt-2 flex items-center gap-2 text-sm font-semibold text-[#ff9a5a]">
            <motion.span animate={{ scale: [1, 1.2, 1] }} transition={{ duration: 1.2, repeat: Infinity }}><Flame size={16} aria-hidden="true" /></motion.span>
            Der Chef ist da – noch {untilText(detail.boost_until, now)} mehr Gäste
        </p>}
        <Notice className="mt-4" color="var(--r-accent)" icon={<CookingPot size={20} aria-hidden="true" />} title="Probekochen"
            text={`Koch ${detail.dish} nochmal: Dein neues Ergebnis wird der Standard, und 24 Stunden lang kommen mehr Gäste.`} onClick={onCook} />
    </section>;
}

/** Eine Skala von 50 bis 100: Boden, Standard und was auf dem Teller landet. */
function QualityScale({ detail }: { detail: RestaurantDetail }) {
    const at = (value: number) => `${Math.max(0, Math.min(100, ((value - 50) / 50) * 100))}%`;
    return <div className="relative mt-4 h-8" aria-hidden="true">
        <span className="absolute inset-x-0 top-3 h-2 rounded-full bg-r-line" />
        <motion.span className="absolute top-3 left-0 h-2 rounded-full bg-[linear-gradient(90deg,color-mix(in_oklab,var(--r-accent)_50%,transparent),var(--r-accent))]"
            initial={{ width: 0 }} animate={{ width: at(detail.quality) }} transition={{ duration: 0.9, ease }} />
        <span className="absolute top-1.5 h-5 w-px bg-r-muted/60" style={{ left: at(detail.floor) }} />
        <span className="absolute top-1.5 h-5 w-[3px] -translate-x-1/2 rounded-full bg-r-gold shadow-[0_0_8px_var(--r-gold)]" style={{ left: at(detail.standard) }} />
        <span className="absolute top-[1.65rem] -translate-x-1/2 text-[10px] text-r-muted" style={{ left: at(detail.floor) }}>Boden</span>
        <span className="absolute -top-2 -translate-x-1/2 text-[10px] font-semibold text-r-gold" style={{ left: at(detail.standard) }}>Standard</span>
    </div>;
}

/* ---------------------------------------------------------------- Ausbau */

function Upgrade({ detail, now, busy, onUpgrade }: { detail: RestaurantDetail; now: number; busy: boolean; onUpgrade: () => void }) {
    const reduceMotion = useReducedMotion();
    const next = detail.next_level;
    return <section className="mt-10">
        <SectionTitle icon={<Hammer size={19} className="text-[#5fb0d8]" aria-hidden="true" />}>Ausbau</SectionTitle>
        {detail.upgrade
            ? <div className="mt-2">
                <p className="font-display text-[1.5rem] leading-tight font-semibold text-r-ink">Umbau zum {detail.upgrade.name}</p>
                <p className="mt-1 text-sm text-r-muted">Fertig in <span className="font-semibold text-r-ink tabular-nums">{untilText(detail.upgrade.ready_at, now)}</span> – das Lokal bleibt so lange offen.</p>
                <div className="relative mt-3 h-2.5 overflow-hidden rounded-full bg-r-line" aria-hidden="true">
                    <motion.span className="absolute inset-y-0 -left-8 right-0 [background:repeating-linear-gradient(-45deg,#f2c14e_0_8px,#2a1c12_8px_16px)]"
                        animate={reduceMotion ? undefined : { x: [0, 22.6] }} transition={{ duration: 0.8, repeat: Infinity, ease: "linear" }} />
                </div>
            </div>
            : next
                ? <div className="mt-2">
                    <div className="flex items-baseline justify-between gap-3">
                        <span className="font-display text-[1.5rem] leading-tight font-semibold text-r-ink">{next.name}</span>
                        <span className="text-sm text-r-muted">{next.hours} Std. Umbau</span>
                    </div>
                    <MetaLine className="mt-1" items={[`${next.seats} Plätze`, `${next.slots.koch} ${next.slots.koch === 1 ? "Koch" : "Köche"}`, `${next.slots.service} Service`, `${next.slots.spueler} Spüler`]} />
                    {detail.euro >= next.cost
                        ? <HoldButton onComplete={onUpgrade} duration={1.2}
                            className={`mt-4 flex min-h-14 w-full items-center justify-center gap-2 rounded-full bg-[linear-gradient(135deg,#3d8fb8,#5fb0d8)] text-[15px] font-bold text-white shadow-[0_14px_30px_-12px_#5fb0d8] ${busy ? "opacity-60" : ""}`}>
                            <Hammer size={18} aria-hidden="true" />Halten: umbauen für {euro(next.cost)}
                        </HoldButton>
                        : <p className="mt-3 text-sm leading-6 text-r-muted">Kostet <span className="font-semibold text-r-ink">{euro(next.cost)}</span> aus der Kasse deiner Straße – dir fehlen noch <span className="font-semibold text-r-ink tabular-nums">{euro(next.cost - detail.euro)}</span>.</p>}
                </div>
                : <p className="mt-1.5 text-sm leading-6 text-r-muted">Größer geht es nicht – dein Gourmet-Restaurant ist fertig ausgebaut.</p>}
    </section>;
}

/* ---------------------------------------------------------------- Bewertungen */

/** Die Gäste von heute und den Tagen davor: jede Bewertung ein simulierter Besuch, darunter wer gekocht und bedient hat
 *  und wie lange es gedauert hat. Gruppiert nach Tagen. */
function Reviews({ detail }: { detail: RestaurantDetail }) {
    const days: { day: string; reviews: Review[] }[] = [];
    for (const review of detail.reviews.slice(0, 15)) {
        const last = days[days.length - 1];
        if (last && last.day === review.day) last.reviews.push(review); else days.push({ day: review.day, reviews: [review] });
    }
    return <section className="mt-10">
        <SectionTitle aside={<span className="inline-flex items-center gap-1"><Star size={14} className="fill-r-gold text-r-gold" aria-hidden="true" />{decimal(detail.reputation)} von 5</span>}>Bewertungen</SectionTitle>
        <p className="mt-1 text-sm leading-6 text-r-muted">Echte Besuche: Was am Teller auffiel, wer bedient hat und wie lange es gedauert hat, macht die Sterne – und aus ihnen wird der Ruf.</p>
        {days.length
            ? days.map(({ day, reviews }) => <div key={day} className="mt-4">
                <p className="text-xs font-semibold text-r-muted">{dayLabel(day)}</p>
                <ul>
                    {reviews.map((review, index) => <motion.li key={`${day}-${index}`} className="border-b border-r-line/70 py-3.5 last:border-b-0"
                        initial={{ opacity: 0, y: 8 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true }} transition={{ duration: 0.35, delay: index * 0.06 }}>
                        <div className="flex items-center justify-between gap-3">
                            <span className="truncate text-[15px] font-semibold text-r-ink">{review.name}</span>
                            <span className="flex shrink-0 gap-0.5" aria-label={`${review.stars} von 5 Sternen`}>
                                {[1, 2, 3, 4, 5].map((step) => <Star key={step} size={13} aria-hidden="true" className={step <= review.stars ? "fill-r-gold text-r-gold" : "fill-r-line text-r-line"} />)}
                            </span>
                        </div>
                        <p className="mt-1 text-sm leading-6 text-r-muted">{review.text}</p>
                        {review.cook && <p className="mt-1 text-xs text-r-muted/75">{[
                            `Gekocht von ${review.cook}`, review.server ? `bedient von ${review.server}` : "ohne Bedienung", review.wait ? `${review.wait} Min. gewartet` : "",
                        ].filter(Boolean).join(" · ")}</p>}
                    </motion.li>)}
                </ul>
            </div>)
            : <p className="mt-3 text-sm leading-6 text-r-muted">{detail.staff.some((member) => member.role === "koch") ? "Die ersten Gäste schreiben gerade. Gleich stehen hier ihre Bewertungen." : "Ohne Koch isst hier niemand – und niemand schreibt."}</p>}
    </section>;
}

/** „3 Tage“ ab einem Tag, sonst Stunden und Minuten. */
function remaining(iso: string, now: number) {
    const days = Math.ceil((Date.parse(iso) - now) / 86_400_000);
    return days >= 2 ? `${days} Tage` : untilText(iso, now);
}

function dayLabel(day: string) {
    const date = new Date(`${day}T12:00:00`);
    const today = new Date();
    const diff = Math.round((new Date(today.toDateString()).getTime() - new Date(date.toDateString()).getTime()) / 86_400_000);
    return diff <= 0 ? "Heute" : diff === 1 ? "Gestern" : date.toLocaleDateString("de-DE", { day: "numeric", month: "long" });
}

/* ---------------------------------------------------------------- Sterne vom Inspektor (9c) */

export function MichelinStars({ count, size = 16, className = "" }: { count: number; size?: number; className?: string }) {
    const reduceMotion = useReducedMotion();
    return <span className={`flex items-center justify-center gap-1 ${className}`} aria-label={`${count} ${count === 1 ? "Stern" : "Sterne"} vom Inspektor`}>
        {Array.from({ length: count }, (_, index) => <motion.span key={index} initial={reduceMotion ? false : { scale: 0, rotate: -40 }} animate={{ scale: 1, rotate: 0 }}
            transition={{ type: "spring", stiffness: 420, damping: 12, delay: 0.2 + index * 0.12 }}>
            <Star size={size} className="fill-r-gold text-r-gold drop-shadow-[0_0_8px_rgba(240,180,41,0.8)]" aria-hidden="true" />
        </motion.span>)}
    </span>;
}

/** Die Sterne des Lokals: drei Plätze, die sich füllen; der letzte Besuch des Inspektors und was der nächste Stern braucht. */
function Michelin({ detail }: { detail: RestaurantDetail }) {
    const next = detail.next_star;
    return <section className="mt-10">
        <SectionTitle aside={`${detail.michelin} von 3`}>Sterne vom Inspektor</SectionTitle>
        <div className="mt-3 flex gap-2" aria-hidden="true">
            {[1, 2, 3].map((star) => <Star key={star} size={30} className={star <= detail.michelin ? "fill-r-gold text-r-gold drop-shadow-[0_0_10px_rgba(240,180,41,0.7)]" : "fill-transparent text-r-line"} />)}
        </div>
        {detail.inspection && <p className="mt-3 border-l-[3px] border-r-gold/60 pl-3 text-sm leading-6 text-r-muted">
            <span className="font-semibold text-r-ink">{new Date(detail.inspection.date).toLocaleDateString("de-DE", { day: "numeric", month: "long" })}:</span> {detail.inspection.text}
        </p>}
        {next
            ? <>
                <p className="mt-3 text-sm leading-6 text-r-muted">Für den {next.star}. Stern kommt der Inspektor unangekündigt, sobald alles passt:</p>
                <ul className="mt-1">
                    {[
                        [`Ausbau mindestens ${next.level}`, detail.seats >= ({ Bistro: 12, Restaurant: 24, Gourmet: 40 }[next.level] ?? 0)],
                        [`Ruf ab ${decimal(next.reputation)}`, detail.reputation >= next.reputation],
                        [`Teller ab ${next.plate} Punkten`, detail.quality >= next.plate],
                        [`höchstens ${next.wait} Minuten Wartezeit und ein aufmerksamer Service`, null],
                    ].map(([label, done]) => <li key={String(label)} className="flex items-center gap-2.5 border-b border-r-line/50 py-2 text-sm last:border-b-0">
                        <span className={`grid h-5 w-5 shrink-0 place-items-center rounded-full ${done ? "bg-r-gold text-[#2a1a05]" : "border border-r-line"}`} aria-hidden="true">{done ? <Star size={11} className="fill-current" /> : null}</span>
                        <span className={done ? "text-r-ink" : "text-r-muted"}>{label}</span>
                    </li>)}
                </ul>
            </>
            : <p className="mt-3 text-sm leading-6 text-r-gold">Drei Sterne – mehr geht nicht.</p>}
    </section>;
}

/** Der Brief des Inspektors, einmal groß: Umschlag, Sterne, die aufploppen, oder die Gründe, warum es diesmal nichts wurde. */
export function InspectionLetter({ name, inspection, onClose }: { name: string; inspection: NonNullable<RestaurantDetail["inspection"]>; onClose: () => void }) {
    const reduceMotion = useReducedMotion();
    useEffect(() => { const timer = window.setTimeout(inspection.passed ? celebrate : thud, 600); return () => window.clearTimeout(timer); }, [inspection.passed]);
    return <motion.div className="fixed inset-0 z-[90] grid place-items-center bg-black/65 px-6 backdrop-blur-[2px]" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
        <motion.div role="dialog" aria-modal="true" aria-label="Post vom Inspektor" className="relative w-full max-w-sm"
            initial={reduceMotion ? false : { y: 80, rotate: 6, scale: 0.9 }} animate={{ y: 0, rotate: -1, scale: 1 }} exit={{ y: 40, opacity: 0 }} transition={{ type: "spring", stiffness: 260, damping: 18 }}>
            <div className="bg-[#f6efe0] px-6 pt-6 pb-5 text-center text-[#2a1f14] shadow-[0_30px_60px_-20px_rgba(0,0,0,0.9)]">
                <p className="text-[10px] font-bold tracking-[0.24em] uppercase opacity-60">Post vom Inspektor</p>
                <p className="mt-2 font-display text-2xl leading-tight font-bold">{name}</p>
                {inspection.passed
                    ? <div className="relative my-4 flex justify-center">
                        <MichelinStars count={inspection.after} size={40} />
                        {!reduceMotion && <Burst colors={["#f6c445", "#fff3c2", "#d99a1e"]} count={26} distance={150} delay={0.5} />}
                    </div>
                    : <p className="my-4 font-display text-xl">Diesmal kein Stern.</p>}
                <p className="text-sm leading-6 opacity-85">{inspection.text}</p>
            </div>
            <button type="button" onClick={() => { tick(); onClose(); }}
                className="mt-4 min-h-14 w-full rounded-full bg-r-gold text-[15px] font-bold text-[#2a1a05] shadow-[0_14px_34px_-12px_var(--r-gold)]">{inspection.passed ? "Großartig!" : "Weiter"}</button>
        </motion.div>
    </motion.div>;
}

/* ---------------------------------------------------------------- Presse */

const CRITIC_LINES = ["Der Kritiker probiert …", "Er macht sich Notizen …", "Er schaut sehr streng …", "Er tupft sich den Mund ab …", "Er tippt schon …"] as const;

/** Die Zeitungskritik an der Wand: ein Ausschnitt mit Klebestreifen, darunter, was sie gerade mit den Gästen macht. */
function PressSection({ detail, now, busy, onInvite }: { detail: RestaurantDetail; now: number; busy: boolean; onInvite: () => void }) {
    const press = detail.press;
    const good = (press?.factor ?? 1) > 1;
    return <section className="mt-10">
        <SectionTitle icon={<Newspaper size={19} className="text-[#e8dcc4]" aria-hidden="true" />}>In der Zeitung</SectionTitle>
        {press
            ? <>
                <Clipping key={press.date} press={press} />
                <p className={`mt-4 flex items-start gap-2 text-sm leading-6 ${press.active ? (good ? "text-r-ink" : "text-r-exam") : "text-r-muted"}`}>
                    {press.active && (good ? <TrendingUp size={16} className="mt-1 shrink-0 text-r-gold" aria-hidden="true" /> : <TrendingDown size={16} className="mt-1 shrink-0" aria-hidden="true" />)}
                    <span>{press.active && press.until ? `Die Kritik wirkt noch ${remaining(press.until, now)}: ${Math.round(Math.abs(press.factor - 1) * 100)} % ${good ? "mehr" : "weniger"} Gäste.` : press.factor === 1 ? "Die Kritik hängt an der Wand – auf die Gäste wirkt sie nicht." : "Die Wirkung ist verflogen – die Kritik hängt trotzdem an der Wand."}</span>
                </p>
            </>
            : <p className="mt-1.5 text-sm leading-6 text-r-muted">Noch hat kein Kritiker über dein Lokal geschrieben. Eine gute Kritik bringt ein paar Tage mehr Gäste – eine schlechte kostet welche.</p>}
        {busy
            ? <div className="mt-4 flex items-center gap-3 text-sm text-r-muted"><LoaderCircle size={18} className="shrink-0 animate-spin text-r-gold" aria-hidden="true" /><CyclingLine lines={CRITIC_LINES} every={2200} /></div>
            : detail.critic.ready
                ? <HoldButton onComplete={onInvite} duration={1.1}
                    className="mt-4 flex min-h-13 w-full items-center justify-center gap-2 rounded-full border border-[#e8dcc4]/50 py-3.5 text-[15px] font-bold text-r-ink">
                    <Newspaper size={17} aria-hidden="true" />Halten: Kritiker einladen · <Price amount={detail.critic.price} />
                </HoldButton>
                : <p className="mt-3 text-xs leading-5 text-r-muted/80">Der Kritiker schreibt über jeden Versuch nur einmal. Koch das Gericht nochmal, dann kannst du ihn wieder einladen.</p>}
    </section>;
}

function Clipping({ press }: { press: Press }) {
    const reduceMotion = useReducedMotion();
    useEffect(() => { if (!reduceMotion) { const timer = window.setTimeout(thud, 420); return () => window.clearTimeout(timer); } }, [reduceMotion]);
    const date = new Date(press.date).toLocaleDateString("de-DE", { day: "numeric", month: "long", year: "numeric" });
    return <motion.div className="relative mx-auto mt-4 w-full max-w-[21rem]" initial={reduceMotion ? false : { opacity: 0, y: -30, rotate: -9 }}
        animate={{ opacity: 1, y: 0, rotate: -1.2 }} transition={{ type: "spring", stiffness: 260, damping: 15 }}>
        <span aria-hidden="true" className="absolute -top-2.5 left-1/2 z-10 block h-5 w-20 -translate-x-1/2 rotate-[3deg] bg-white/35 shadow-sm backdrop-blur-[1px]" />
        <div className="bg-[#f3ead8] px-5 pt-5 pb-4 text-[#2a1f14] shadow-[0_18px_30px_-12px_rgba(0,0,0,0.7)]">
            <p className="flex items-center justify-between border-b border-[#2a1f14]/25 pb-1.5 text-[10px] font-bold tracking-[0.2em] uppercase opacity-70"><span>Feuilleton</span><span className="tracking-normal normal-case">{date}</span></p>
            {press.headline && <p className="mt-2.5 font-display text-[1.35rem] leading-snug font-bold">{press.headline}</p>}
            {press.line && <p className="mt-2 font-display text-[15px] leading-6 italic">„{press.line}“</p>}
            {press.text && <p className="mt-2 line-clamp-5 text-[13px] leading-5 opacity-85">{press.text}</p>}
            <p className="mt-3 flex items-baseline justify-end gap-1.5 border-t border-[#2a1f14]/20 pt-2"><span className="text-xs opacity-70">Unser Urteil</span><span className="font-display text-2xl font-bold tabular-nums">{press.rating}</span><span className="text-xs opacity-70">/10</span></p>
        </div>
    </motion.div>;
}

