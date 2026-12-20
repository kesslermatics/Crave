"use client";
/* eslint-disable @next/next/no-img-element -- Viertel, Trucks und Projekte sind kleine feste Bilder */

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, animate, motion, useDragControls, useMotionValue, useReducedMotion } from "framer-motion";
import { useBackDismiss } from "@/lib/back-dismiss";
import { useOverlayFocus } from "@/lib/overlay-focus";
import { BookOpen, Building2, Check, ChevronRight, Clapperboard, Crown, Hammer, Landmark, LoaderCircle, Lock, Medal, Radio, Sparkles, Store, Swords, Trophy, Truck as TruckIcon, UserRound } from "lucide-react";

import { celebrate, pop, success, tick, warn } from "@/lib/haptics";
import { DishCard, Empire, EmpireDistrict, EmpireProject, EmpireResult, EmpireStation, FINALE_COURSES, ShowChat, Truck, rivalSrc, stadtSrc } from "@/lib/reise";
import { reiseApi } from "@/lib/reise-api";
import { BackButton, Burst, DiveLayer, HoldButton, Notice, Plate, Point, SectionTitle, ease } from "@/components/reise-ui";
import { SaffronBar, useSaffron } from "@/components/reise-saffron";
import { Coin, EuroHud, StaffPortrait, euro, untilText, useEuro, useNow } from "@/components/reise-street-ui";

/**
 * Das Imperium (Phase 11): die Stadt als Karte aus Vierteln, die Zentrale mit allen Kassen, große Projekte,
 * Foodtrucks und das Festival, die Kochshow, das Kochbuch und Günther Gastro GmbH bis zum großen Menü-Duell.
 */

const SKY = "linear-gradient(to bottom, #141a2e 0%, #251f36 24%, #35241b 42%, var(--r-bg) 64%)";
const message = (error: unknown) => error instanceof Error ? error.message : "Das hat nicht geklappt. Bitte versuche es erneut.";
const coverRadius = (origin: Point) => Math.hypot(Math.max(origin.x, window.innerWidth - origin.x), Math.max(origin.y, window.innerHeight - origin.y)) + 20;
const FADE = "radial-gradient(closest-side, black 70%, transparent 100%)";
const RIVAL_RED = "#e0525a";
const TROPHY = { gold: "#f6c445", silber: "#cfd6de", bronze: "#cd8a4f" } as const;
const shortDay = (iso: string) => new Date(iso).toLocaleDateString("de-DE", { weekday: "short", day: "numeric", month: "numeric" });

type Station = EmpireStation;

export function CityView({ origin, onClose, onCook, onStreet, notify }: {
    origin: Point; onClose: () => void; onCook: (worldId: string, stageId: string) => void; onStreet: (district: string) => void; notify: (text: string) => void;
}) {
    const coins = useEuro();
    const saffron = useSaffron();
    const [empire, setEmpire] = useState<Empire | null>(null);
    const [error, setError] = useState<string | null>(null);
    const [scrolled, setScrolled] = useState(false);
    const [sheet, setSheet] = useState<string | null>(null);
    const [busy, setBusy] = useState<string | null>(null);
    const [burst, setBurst] = useState(0);
    const collectRef = useRef<HTMLButtonElement>(null);
    const radius = useMemo(() => coverRadius(origin), [origin]);
    const now = useNow(30_000);

    const apply = useCallback((next: Empire) => { setEmpire(next); setError(null); }, []);
    const load = useCallback(() => { reiseApi.empire().then(apply).catch((caught) => setError(message(caught))); }, [apply]);
    useEffect(() => { load(); }, [load]);
    const { sync } = coins;
    useEffect(() => { if (empire) sync(empire.euro); }, [empire, sync]);
    // Neue Titel und fertige Projekte einmal feiern.
    const news = empire ? [...empire.new_titles.map((title) => `Neuer Titel: ${title.name}!`), ...empire.finished.map((name) => `${name} ist fertig gebaut.`)].join(" ") : "";
    useEffect(() => {
        if (!news) return;
        celebrate();
        notify(news);
    }, [news]); // eslint-disable-line react-hooks/exhaustive-deps -- nur bei neuen Nachrichten

    /** Eine Aktion des Imperiums: Haptik, Fehler als Hinweis, danach der neue Stand (und vielleicht eine Station). */
    async function run<T extends Empire>(key: string, call: () => Promise<T>, done?: (next: T) => void) {
        setBusy(key);
        try {
            const next = await call();
            success();
            apply(next);
            done?.(next);
        } catch (caught) {
            warn();
            notify(message(caught));
        } finally {
            setBusy(null);
        }
    }
    const cook = (station: Station) => { tick(); onCook(station.world_id, station.stage_id); };

    async function collectAll() {
        try {
            const next = await reiseApi.collectAll();
            if (next.collected > 0) success();
            if (collectRef.current) coins.fly(collectRef.current, next.collected, next.euro); else coins.sync(next.euro);
            apply(next);
            if (next.saffron_reward) {
                const hud = document.querySelector("[data-euro-hud]");
                window.setTimeout(() => saffron.fly(hud ?? { x: window.innerWidth - 60, y: 40 }, next.saffron_reward, next.saffron), 900);
                notify(`Meilenstein geschafft: +${next.saffron_reward} Safran.`);
            }
        } catch (caught) { warn(); notify(message(caught)); }
    }

    const district = empire?.districts.find((item) => item.key === sheet) ?? null;
    return <motion.div className="fixed inset-0 z-[63]" role="dialog" aria-modal="true" aria-label="Deine Stadt">
        <DiveLayer origin={origin} radius={radius} background={SKY} />
        <motion.div className="absolute inset-0 overflow-y-auto overscroll-contain" onScroll={(event) => setScrolled(event.currentTarget.scrollTop > 12)}
            initial={{ opacity: 0 }} animate={{ opacity: 1, transition: { delay: 0.25, duration: 0.3 } }} exit={{ opacity: 0, transition: { duration: 0.12 } }}>
            <div className={`sticky top-0 z-20 flex items-center gap-3 border-b px-4 pt-[calc(0.75rem+env(safe-area-inset-top))] pb-2 transition-[background-color,border-color,backdrop-filter] duration-300 ${scrolled ? "border-r-line bg-r-bg/85 backdrop-blur-xl" : "border-transparent"}`}>
                <BackButton onClose={onClose} label="Zurück zur Straße" />
                <h1 className="min-w-0 flex-1 truncate font-display text-xl font-semibold text-r-ink">{empire?.name || "Deine Stadt"}</h1>
                <span data-euro-hud=""><EuroHud /></span>
                <SaffronBar />
            </div>
            {!empire
                ? <div className="grid min-h-[60vh] place-items-center px-6 text-center">
                    {error ? <p className="font-display text-2xl text-r-ink">Die Stadt ist gerade nicht erreichbar.<span className="mt-2 block font-sans text-sm text-r-muted">{error}</span></p>
                        : <Building2 size={30} className="animate-pulse text-r-gold" aria-label="Lädt" />}
                </div>
                : <div className="mx-auto max-w-2xl px-5 pb-[calc(3rem+env(safe-area-inset-bottom))]">
                    <Fame empire={empire} burst={burst} />
                    {!empire.name && empire.districts.some((item) => item.unlocked && item.key !== "altstadt") && <NameForm onSave={(name) => run("name", () => reiseApi.empireName(name), () => setBurst((value) => value + 1))} />}

                    <SectionTitle className="mt-10" icon={<Landmark size={20} className="text-r-gold" aria-hidden="true" />} aside={`${empire.districts.filter((item) => item.unlocked).length} von ${empire.districts.length}`}>Die Stadt</SectionTitle>
                    <p className="mt-1.5 text-sm leading-6 text-r-muted">Jedes Viertel hat eigene Gäste. Dasselbe Gericht läuft am Hafen anders als an der Uni.</p>
                    <CityMap districts={empire.districts} onOpen={(key) => { pop(); setSheet(key); }} />

                    <Zentrale empire={empire} collectRef={collectRef} onCollect={collectAll} />
                    <Projects projects={empire.projects} euroBalance={empire.euro} now={now} busy={busy} onBuild={(project) => run(`project-${project.key}`, () => reiseApi.buildProject(project.key), () => notify(`Baustart: ${project.name}.`))} />
                    <Trucks empire={empire} busy={busy} notify={notify} run={run} onCook={cook} />
                    <Show empire={empire} busy={busy} onRecord={(idea) => run("show", () => reiseApi.recordShow(idea), (next) => cook(next.station))} onOpen={() => empire.show.stage_id && empire.world_id && cook({ world_id: empire.world_id, stage_id: empire.show.stage_id })} />
                    <Cookbooks empire={empire} busy={busy} onPrint={(title) => run("book", () => reiseApi.printCookbook(title), (next) => window.open(`/reise/kochbuch/${next.book}`, "_blank"))} />
                    <GuentherCorp empire={empire} busy={busy} onFinale={() => run("finale", () => reiseApi.startFinale(), (next) => cook(next.station))}
                        onCourse={(stageId) => empire.world_id && cook({ world_id: empire.world_id, stage_id: stageId })} />
                </div>}
        </motion.div>
        <AnimatePresence>
            {district && empire && <DistrictSheet key={`district-${district.key}`} district={district} empire={empire} busy={busy} onClose={() => setSheet(null)}
                onBuy={() => run(`buy-${district.key}`, () => reiseApi.buyDistrict(district.key), () => { celebrate(); notify(`${district.name} gehört jetzt dir.`); })}
                onStreet={() => { tick(); onStreet(district.key); }}
                onPromote={(key, policy) => run("manager", () => reiseApi.promote(district.key, key, policy))}
                onPolicy={(policy) => run("policy", () => reiseApi.setPolicy(district.key, policy))}
                onDismiss={() => run("dismiss", () => reiseApi.dismiss(district.key))}
                onWish={() => run("wish", () => reiseApi.takeWish(district.key), (next) => cook(next.station))} />}
        </AnimatePresence>
    </motion.div>;
}

/* ---------------------------------------------------------------- Ruhm, Titel, Name */

function Fame({ empire, burst }: { empire: Empire; burst: number }) {
    const reduceMotion = useReducedMotion();
    const { fame } = empire;
    const from = fame.next ? Math.max(0, fame.value) : 1;
    const ratio = fame.next ? Math.min(1, from / fame.next) : 1;
    return <section data-tut="ruhm" className="relative pt-4 text-center">
        <img src={stadtSrc("zentrale")} alt="" className="mx-auto h-44 w-44 object-cover" style={{ maskImage: FADE, WebkitMaskImage: FADE }} />
        {burst > 0 && !reduceMotion && <Burst key={burst} colors={["#f6c445", "#fff3c2", "#ff7a45"]} count={24} distance={150} />}
        <p className="text-sm font-medium text-r-muted">Ruhm</p>
        <p className="font-display text-[1.9rem] leading-tight font-semibold text-r-ink">{fame.name}</p>
        <div className="mx-auto mt-3 h-2 max-w-xs overflow-hidden rounded-full bg-r-line">
            <motion.span className="block h-full rounded-full bg-[linear-gradient(90deg,#d99a1e,#f6c445)] shadow-[0_0_12px_rgba(240,180,41,0.6)]"
                initial={{ width: 0 }} animate={{ width: `${ratio * 100}%` }} transition={{ duration: 0.9, ease }} />
        </div>
        <p className="mt-2 text-sm text-r-muted">{fame.next ? <><span className="font-semibold text-r-ink tabular-nums">{Math.round(fame.value)}</span> von {fame.next} Ruhm · </> : null}
            {fame.demand > 0 ? `+${fame.demand} % Gäste in allen Lokalen` : "Wünsche, Festivals, die Kochshow und Kronen machen dich bekannt."}</p>
        <ul className="mt-6 grid grid-cols-5 gap-2" aria-label="Titel">
            {empire.titles.map((title) => <li key={title.key} className="flex flex-col items-center" title={title.text}>
                <span className="grid h-12 w-12 place-items-center rounded-full" style={title.earned
                    ? { background: "radial-gradient(circle at 35% 30%, #ffe8a3, #c98a12 75%)", color: "#3a2404", boxShadow: "0 8px 22px -8px rgba(240,180,41,0.8)" }
                    : { background: "var(--r-surface)", color: "var(--r-muted)", boxShadow: "inset 0 0 0 1px var(--r-line)" }}>
                    {title.earned ? <Medal size={20} aria-hidden="true" /> : <Lock size={15} aria-hidden="true" />}
                </span>
                <span className={`mt-1.5 text-center text-[11px] leading-tight ${title.earned ? "font-semibold text-r-ink" : "text-r-muted"}`}>{title.name}</span>
            </li>)}
        </ul>
    </section>;
}

function NameForm({ onSave }: { onSave: (name: string) => void }) {
    const [name, setName] = useState("");
    return <div className="mt-8 rounded-[1.4rem] bg-[radial-gradient(circle_at_15%_0%,rgba(240,180,41,0.16),transparent_60%)] p-4 shadow-[inset_0_0_0_1px_rgba(240,180,41,0.25)]">
        <p className="font-display text-lg font-semibold text-r-ink">Wie heißt deine Gastro-Gruppe?</p>
        <p className="mt-1 text-sm leading-6 text-r-muted">Der Name steht auf den Schildern deiner Zentrale und in der Zeitung.</p>
        <input value={name} onChange={(event) => setName(event.target.value)} maxLength={40} placeholder="z. B. Goldene Löffel GmbH"
            className="mt-3 w-full rounded-xl border border-r-line bg-r-bg px-3.5 py-3 text-[15px] text-r-ink outline-none placeholder:text-r-muted/60 focus:border-r-gold" />
        <button type="button" disabled={name.trim().length < 2} onClick={() => onSave(name.trim())}
            className="mt-3 flex min-h-12 w-full items-center justify-center rounded-full bg-r-gold text-[15px] font-bold text-[#2a1a05] disabled:opacity-45">Gründen</button>
    </div>;
}

/* ---------------------------------------------------------------- Die Stadt */

/** Die Viertel als Ton-Dioramen auf dem Stadtplan, versetzt wie Häuserblocks; gesperrte liegen im Nebel. */
function CityMap({ districts, onOpen }: { districts: EmpireDistrict[]; onOpen: (key: string) => void }) {
    const reduceMotion = useReducedMotion();
    return <div data-tut="stadtplan" className="relative mt-5 grid grid-cols-2 gap-x-3 gap-y-1 pb-10">
        {districts.map((district, index) => {
            const locked = !district.unlocked;
            return <motion.button key={district.key} type="button" onClick={() => onOpen(district.key)} whileTap={{ scale: 0.96 }}
                aria-label={`${district.name}${locked ? `, gesperrt, ${euro(district.price)}` : `, ${district.used} Lokale`}`}
                className="relative flex flex-col items-center" style={{ marginTop: index % 2 ? 56 : 0, marginBottom: index % 2 ? -56 : 0 }}
                initial={reduceMotion ? false : { opacity: 0, y: 18 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true, margin: "-30px" }} transition={{ duration: 0.45, ease, delay: (index % 4) * 0.05 }}>
                <span className="relative block aspect-square w-full">
                    {!locked && <span aria-hidden="true" className="absolute inset-[18%] rounded-full blur-2xl" style={{ background: `radial-gradient(circle, ${district.color}, transparent 70%)`, opacity: 0.45 }} />}
                    <img src={stadtSrc(district.key)} alt="" draggable={false} loading="lazy" className="relative h-full w-full object-cover select-none"
                        style={{ maskImage: FADE, WebkitMaskImage: FADE, filter: locked ? "grayscale(0.85) brightness(0.5)" : undefined }} />
                    {locked && <span className="absolute inset-0 grid place-items-center"><span className="grid h-11 w-11 place-items-center rounded-full bg-r-bg/80 text-r-muted ring-1 ring-r-line backdrop-blur"><Lock size={17} aria-hidden="true" /></span></span>}
                    {district.crown && <span className="absolute top-[14%] right-[16%] grid h-9 w-9 place-items-center rounded-full shadow-lg"
                        style={{ background: district.crown === "du" ? "radial-gradient(circle at 35% 30%, #ffe8a3, #c98a12 75%)" : RIVAL_RED, color: district.crown === "du" ? "#3a2404" : "white" }}
                        aria-label={district.crown === "du" ? "Deine Krone" : "Günthers Krone"}><Crown size={17} aria-hidden="true" /></span>}
                </span>
                <span className="-mt-3 block text-[15px] font-semibold text-r-ink">{district.name}</span>
                <span className="block text-xs text-r-muted">{locked ? district.needs ? `ab ${district.needs}` : euro(district.price)
                    : district.used ? `${district.used} ${district.used === 1 ? "Lokal" : "Lokale"}${district.profit > 0 ? ` · ${euro(district.profit)}/Std.` : ""}` : "Noch frei"}</span>
            </motion.button>;
        })}
    </div>;
}

function DistrictSheet({ district, empire, busy, onClose, onBuy, onStreet, onPromote, onPolicy, onDismiss, onWish }: {
    district: EmpireDistrict; empire: Empire; busy: string | null; onClose: () => void; onBuy: () => void; onStreet: () => void;
    onPromote: (key: string, policy: string) => void; onPolicy: (policy: string) => void; onDismiss: () => void; onWish: () => void;
}) {
    // Gezogen wird oben (Bild bzw. Griff und Titel), darunter scrollt der Inhalt. Zurück-Taste und Escape schließen.
    const controls = useDragControls();
    const shade = useMotionValue(1);
    const panel = useRef<HTMLDivElement>(null);
    useBackDismiss(onClose);
    useOverlayFocus(panel, onClose);
    const reduceMotion = useReducedMotion();
    const missing = Math.max(0, district.price - empire.euro);
    return <motion.div className="fixed inset-0 z-[68]" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
        <motion.button type="button" aria-label="Schließen" onClick={onClose} style={{ opacity: shade }} className="absolute inset-0 bg-black/60 backdrop-blur-[2px]" />
        <motion.div ref={panel} tabIndex={-1} role="dialog" aria-modal="true" aria-label={district.name}
            className="absolute inset-x-0 bottom-0 mx-auto max-h-[92dvh] max-w-xl overflow-y-auto overscroll-contain rounded-t-[2rem] outline-none border border-b-0 border-r-line bg-r-raised pb-[calc(1.5rem+env(safe-area-inset-bottom))] shadow-2xl"
            initial={{ y: "100%" }} animate={{ y: 0 }} exit={{ y: "100%" }} transition={{ type: "spring", stiffness: 360, damping: 36 }}
            drag="y" dragListener={false} dragControls={controls} dragConstraints={{ top: 0, bottom: 0 }} dragElastic={{ top: 0, bottom: 0.6 }}
            onDrag={(_, info) => shade.set(1 - Math.min(1, Math.max(0, info.offset.y) / 400))} onDragEnd={(_, info) => { if (info.offset.y > 80 || info.velocity.y > 500) onClose(); else animate(shade, 1, { duration: 0.2 }); }}>
            <div className="relative h-[220px] cursor-grab touch-none overflow-hidden select-none active:cursor-grabbing" onPointerDown={(event) => controls.start(event)} style={{ background: `radial-gradient(110% 90% at 50% 100%, color-mix(in oklab, ${district.color} 30%, #1d140e), #160f0a 70%)` }}>
                <span className="absolute top-3 left-1/2 z-10 block h-1.5 w-10 -translate-x-1/2 rounded-full bg-white/25" aria-hidden="true" />
                <motion.img src={stadtSrc(district.key)} alt="" className="absolute bottom-[-24px] left-1/2 h-[250px] w-[250px] -translate-x-1/2 object-cover"
                    style={{ maskImage: FADE, WebkitMaskImage: FADE, filter: district.unlocked ? undefined : "grayscale(0.7) brightness(0.65)" }}
                    initial={reduceMotion ? false : { y: 40, scale: 0.9 }} animate={{ y: 0, scale: 1 }} transition={{ type: "spring", stiffness: 240, damping: 18 }} />
            </div>
            <div className="px-5 pt-4">
                <div data-tut={district.unlocked ? "viertel" : undefined}>
                    <h2 className="font-display text-[1.8rem] leading-tight font-semibold text-r-ink">{district.name}</h2>
                    <p className="mt-1.5 text-[15px] leading-6 text-r-muted">{district.guests}</p>
                </div>
                <p className="mt-2 flex items-start gap-2 text-sm leading-6 text-r-ink/85"><Sparkles size={15} className="mt-1 shrink-0 text-r-gold" aria-hidden="true" />{district.tip}</p>

                {!district.unlocked ? <div className="mt-6">
                    {district.needs ? <Notice icon={<Lock size={20} aria-hidden="true" />} title={`Ab ${district.needs}`} text="Die Gäste hier wollen erst Sterne sehen." />
                        : missing > 0 ? <p className="flex items-center gap-2 text-sm text-r-muted"><Coin size={16} /><span><span className="font-semibold text-r-ink">{euro(district.price)}</span> · Es fehlen noch {euro(missing)}.</span></p>
                            : <HoldButton onComplete={onBuy} className="flex min-h-14 w-full items-center justify-center gap-2 rounded-full bg-[linear-gradient(135deg,#d99a1e,#f6c445)] text-[15px] font-bold text-[#2a1a05]">
                                <Coin size={18} />Halten zum Kaufen · {euro(district.price)}
                            </HoldButton>}
                    <p className="mt-3 text-sm leading-6 text-r-muted">{district.lots} Plätze für Lokale. Neue Lokale kosten hier {euro(empire.district_open_price)} statt Safran, Filialen deiner Lokale ab {euro(empire.branch_price)}.</p>
                </div> : <>
                    <div className="mt-6">
                        <p className="flex items-baseline justify-between text-sm"><span className="font-semibold text-r-ink">{district.used} von {district.lots} Plätzen</span>
                            {district.profit > 0 && <span className="text-r-muted">{euro(district.profit)} pro Stunde</span>}</p>
                        {district.restaurants.length > 0 && <ul className="mt-2">
                            {district.restaurants.map((restaurant) => <li key={restaurant.id} className="flex items-center gap-3 border-b border-r-line/60 py-2 last:border-b-0">
                                <span className="text-xl" aria-hidden="true">{restaurant.emoji}</span>
                                <span className="min-w-0 flex-1"><span className="block truncate text-[15px] font-semibold text-r-ink">{restaurant.name || "Wird gebaut …"}</span>
                                    <span className="block text-xs text-r-muted">{restaurant.flagship ? "Flaggschiff" : restaurant.branch ? `Filiale · ${restaurant.level}` : restaurant.level}</span></span>
                                {restaurant.cash > 0 && <span className="flex items-center gap-1 text-sm tabular-nums text-r-muted"><Coin size={14} />{euro(restaurant.cash)}</span>}
                            </li>)}
                        </ul>}
                        <motion.button type="button" whileTap={{ scale: 0.97 }} onClick={onStreet}
                            className="mt-4 flex min-h-12 w-full items-center justify-center gap-2 rounded-full border border-r-gold/60 text-[15px] font-bold text-r-gold">
                            <Store size={17} aria-hidden="true" />Zur Straße im Viertel<ChevronRight size={17} aria-hidden="true" />
                        </motion.button>
                    </div>
                    {district.wish && <Wish wish={district.wish} busy={busy === "wish"} onTake={onWish} />}
                    <Manager district={district} empire={empire} busy={busy} onPromote={onPromote} onPolicy={onPolicy} onDismiss={onDismiss} />
                </>}
            </div>
        </motion.div>
    </motion.div>;
}

function Wish({ wish, busy, onTake }: { wish: NonNullable<EmpireDistrict["wish"]>; busy: boolean; onTake: () => void }) {
    return <section data-tut="viertel-wunsch" className="mt-8 border-t border-r-line/70 pt-6">
        <p className="text-sm font-medium text-r-muted">Wunsch der Woche</p>
        <p className="mt-1 font-display text-[1.35rem] leading-snug text-r-ink">„{wish.text}“</p>
        <p className="mt-1.5 text-sm leading-6 text-r-muted">{wish.done ? "Erfüllt – das Viertel spricht über dich." : "Koch so ein Gericht ab 70 Punkten: Eine Woche lang kommen im ganzen Viertel mehr Gäste, und dein Ruhm wächst."}</p>
        {!wish.done && <motion.button type="button" whileTap={{ scale: 0.97 }} disabled={busy} onClick={onTake}
            className="mt-3 flex min-h-12 w-full items-center justify-center gap-2 rounded-full bg-r-accent text-[15px] font-bold text-r-on-accent disabled:opacity-60">
            {busy ? <LoaderCircle size={17} className="animate-spin" aria-hidden="true" /> : null}{wish.stage_id ? "Weiterkochen" : "Wunsch annehmen"}
        </motion.button>}
    </section>;
}

function Manager({ district, empire, busy, onPromote, onPolicy, onDismiss }: {
    district: EmpireDistrict; empire: Empire; busy: string | null; onPromote: (key: string, policy: string) => void; onPolicy: (policy: string) => void; onDismiss: () => void;
}) {
    const [choice, setChoice] = useState<string | null>(null);
    const [policy, setPolicy] = useState("sicher");
    const manager = district.manager;
    const people = [...(empire.can_promote_guenther ? [{ key: "guenther", name: "Günther", role: "dein ehemaliger Rivale", trait: "Ehrgeizig", level: 5, restaurant: "", aushilfe: false }] : []), ...empire.staff];
    return <section data-tut="geschaeftsfuehrung" className="mt-8 border-t border-r-line/70 pt-6">
        <p className="text-sm font-medium text-r-muted">Geschäftsführung</p>
        {manager ? <>
            <div className="mt-2 flex items-center gap-3">
                {manager.key === "guenther" ? <img src={rivalSrc(3)} alt="" className="h-14 w-14 rounded-full object-cover" />
                    : <StaffPortrait person={{ key: manager.key, name: manager.name, role: "service" }} size={56} />}
                <div className="min-w-0">
                    <p className="font-display text-xl leading-tight font-semibold text-r-ink">{manager.name}</p>
                    <p className="text-sm text-r-muted">{district.today ? `Heute ${euro(district.today.euro)} eingesammelt` : "Leert die Kassen, entscheidet und stellt ein."} · {empire.manager_fee} % Anteil</p>
                </div>
            </div>
            <Policies value={manager.policy} policies={empire.policies} onChange={(value) => { tick(); onPolicy(value); }} />
            <button type="button" onClick={() => { tick(); onDismiss(); }} disabled={busy === "dismiss"} className="mt-3 text-sm font-semibold text-r-muted underline-offset-4 hover:underline">Abberufen</button>
        </> : <>
            <p className="mt-1 text-sm leading-6 text-r-muted">Befördere jemanden aus deinem Team. Die Person leert die Kassen des Viertels (gegen {empire.manager_fee} %), entscheidet Ereignisse nach deiner Haltung und stellt nach, wenn eine Rolle fehlt.</p>
            {people.length === 0 ? <p className="mt-3 text-sm text-r-muted">Noch niemand im Team.</p>
                : <ul className="mt-3 max-h-64 overflow-y-auto" role="radiogroup" aria-label="Wer führt das Viertel?">
                    {people.map((person, index) => <li key={`${person.key}-${index}`}>
                        <button type="button" role="radio" aria-checked={choice === person.key} onClick={() => { tick(); setChoice(person.key); }}
                            className="flex w-full items-center gap-3 border-b border-r-line/60 py-2.5 text-left last:border-b-0">
                            {person.key === "guenther" ? <img loading="lazy" decoding="async" src={rivalSrc(3)} alt="" className="h-10 w-10 rounded-full object-cover" />
                                : <StaffPortrait person={{ key: person.key, name: person.name, role: "service" }} size={40} />}
                            <span className="min-w-0 flex-1"><span className="block truncate text-[15px] font-semibold text-r-ink">{person.name}</span>
                                <span className="block truncate text-xs text-r-muted">{person.role}{person.restaurant ? ` · ${person.restaurant}` : ""} · {person.trait}</span></span>
                            <span className={`grid h-5 w-5 shrink-0 place-items-center rounded-full border-2 ${choice === person.key ? "border-r-gold" : "border-r-line"}`}>{choice === person.key && <span className="block h-2.5 w-2.5 rounded-full bg-r-gold" />}</span>
                        </button>
                    </li>)}
                </ul>}
            {choice && <>
                <Policies value={policy} policies={empire.policies} onChange={(value) => { tick(); setPolicy(value); }} />
                <HoldButton onComplete={() => onPromote(choice, policy)} className="mt-4 flex min-h-12 w-full items-center justify-center gap-2 rounded-full border border-r-gold/60 text-[15px] font-bold text-r-gold">
                    <UserRound size={17} aria-hidden="true" />Halten zum Befördern
                </HoldButton>
            </>}
        </>}
    </section>;
}

function Policies({ value, policies, onChange }: { value: string; policies: Record<string, string>; onChange: (value: string) => void }) {
    return <div role="radiogroup" aria-label="Haltung bei Ereignissen" className="mt-4 space-y-1">
        {Object.entries(policies).map(([key, text]) => <button key={key} type="button" role="radio" aria-checked={value === key} onClick={() => onChange(key)}
            className={`flex min-h-10 w-full items-center gap-2.5 text-left text-sm ${value === key ? "font-semibold text-r-ink" : "text-r-muted"}`}>
            <span className={`grid h-4 w-4 shrink-0 place-items-center rounded-full border-2 ${value === key ? "border-r-gold" : "border-r-line"}`}>{value === key && <span className="block h-2 w-2 rounded-full bg-r-gold" />}</span>{text}
        </button>)}
    </div>;
}

/* ---------------------------------------------------------------- Zentrale und Projekte */

function Zentrale({ empire, collectRef, onCollect }: { empire: Empire; collectRef: React.RefObject<HTMLButtonElement | null>; onCollect: () => void }) {
    return <section data-tut="zentrale" className="mt-14">
        <SectionTitle icon={<Building2 size={20} className="text-r-gold" aria-hidden="true" />}>Die Zentrale</SectionTitle>
        <p className="mt-1.5 text-sm leading-6 text-r-muted">Alle Kassen und Trucks auf einen Griff, und was deine Geschäftsführer gemeldet haben.</p>
        {empire.waiting + empire.trucks.reduce((sum, truck) => sum + truck.cash, 0) >= 1 && <motion.button ref={collectRef} type="button" whileTap={{ scale: 0.97 }} onClick={() => { tick(); onCollect(); }}
            className="mt-4 flex min-h-14 w-full items-center justify-center gap-2.5 rounded-full bg-[linear-gradient(135deg,#d99a1e,#f6c445)] px-6 text-[15px] font-bold text-[#2a1a05] shadow-[0_14px_34px_-12px_#f0b429]">
            <Coin size={22} />Alle Kassen leeren<span className="tabular-nums opacity-80">· {euro(empire.waiting + empire.trucks.reduce((sum, truck) => sum + truck.cash, 0))}</span>
        </motion.button>}
        {empire.reports.length > 0 && <ul className="mt-5 space-y-1">
            {empire.reports.slice(0, 6).map((entry) => <li key={`${entry.date}-${entry.text}`} className="flex gap-3 border-b border-r-line/50 py-2.5 last:border-b-0">
                <span className="mt-0.5 w-14 shrink-0 text-xs text-r-muted tabular-nums">{shortDay(entry.date)}</span>
                <span className="text-sm leading-6 text-r-ink/90">{entry.text}</span>
            </li>)}
        </ul>}
    </section>;
}

function Projects({ projects, euroBalance, now, busy, onBuild }: { projects: EmpireProject[]; euroBalance: number; now: number; busy: string | null; onBuild: (project: EmpireProject) => void }) {
    return <section data-tut="projekte" className="mt-14">
        <SectionTitle icon={<Hammer size={20} className="text-r-gold" aria-hidden="true" />} aside={`${projects.filter((project) => project.state === "done").length} von ${projects.length}`}>Große Projekte</SectionTitle>
        <p className="mt-1.5 text-sm leading-6 text-r-muted">Wahrzeichen deiner Stadt. Sie brauchen echte Stunden zum Bauen und wirken danach in jedem Lokal.</p>
        <ul className="mt-3">
            {projects.map((project) => {
                const missing = Math.max(0, project.price - euroBalance);
                return <li key={project.key} className="flex gap-4 border-b border-r-line/60 py-4 last:border-b-0">
                    <span className="relative block h-20 w-20 shrink-0">
                        <img src={stadtSrc(project.key)} alt="" loading="lazy" className="h-full w-full object-cover" style={{ maskImage: FADE, WebkitMaskImage: FADE, filter: project.state === "done" ? undefined : "grayscale(0.6) brightness(0.75)" }} />
                        {project.state === "done" && <span className="absolute right-0 bottom-0 grid h-6 w-6 place-items-center rounded-full bg-r-gold text-[#2a1a05]"><Check size={14} strokeWidth={3} aria-hidden="true" /></span>}
                    </span>
                    <div className="min-w-0 flex-1">
                        <p className="font-display text-lg leading-tight font-semibold text-r-ink">{project.name}</p>
                        <p className="mt-0.5 text-sm leading-5 text-r-muted">{project.text}</p>
                        {project.state === "building" && project.ready_at && <p className="mt-2 flex items-center gap-1.5 text-sm font-semibold text-r-gold"><Hammer size={14} aria-hidden="true" />Fertig {untilText(project.ready_at, now)}</p>}
                        {project.state === "open" && (project.locked ? <p className="mt-2 text-sm text-r-muted">{project.locked}</p>
                            : missing > 0 ? <p className="mt-2 flex items-center gap-1.5 text-sm text-r-muted"><Coin size={14} />{euro(project.price)} · es fehlen {euro(missing)}</p>
                                : <HoldButton onComplete={() => onBuild(project)} className="mt-2 flex min-h-10 items-center gap-2 rounded-full border border-r-gold/60 px-4 text-sm font-bold text-r-gold">
                                    {busy === `project-${project.key}` ? <LoaderCircle size={15} className="animate-spin" aria-hidden="true" /> : <Coin size={15} />}Bauen · {euro(project.price)}
                                </HoldButton>)}
                    </div>
                </li>;
            })}
        </ul>
    </section>;
}

/* ---------------------------------------------------------------- Foodtrucks und Festival */

function Trucks({ empire, busy, notify, run, onCook }: {
    empire: Empire; busy: string | null; notify: (text: string) => void;
    run: <T extends Empire>(key: string, call: () => Promise<T>, done?: (next: T) => void) => Promise<void>; onCook: (station: Station) => void;
}) {
    return <section data-tut="foodtrucks" className="mt-14">
        <SectionTitle icon={<TruckIcon size={20} className="text-r-gold" aria-hidden="true" />} aside={`${empire.trucks.length} von ${empire.truck_max}`}>Foodtrucks</SectionTitle>
        <p className="mt-1.5 text-sm leading-6 text-r-muted">Ein Truck fährt jeden Tag zu einem Stopp deiner Wochenroute – oder ein Fahrer sucht den besten selbst aus und bringt das Geld mit.</p>
        {empire.trucks.map((truck) => <TruckCard key={truck.id} truck={truck} empire={empire} busy={busy} notify={notify} run={run} />)}
        {empire.trucks.length < empire.truck_max && <div className="mt-4">
            {empire.euro < empire.truck_price ? <p className="flex items-center gap-1.5 text-sm text-r-muted"><Coin size={14} />Ein Truck kostet {euro(empire.truck_price)}.</p>
                : <HoldButton onComplete={() => run("truck", () => reiseApi.buyTruck(), () => notify("Ein Foodtruck steht auf deinem Hof."))}
                    className="flex min-h-12 w-full items-center justify-center gap-2 rounded-full border border-r-gold/60 text-[15px] font-bold text-r-gold">
                    <Coin size={17} />{empire.trucks.length ? "Noch einen Truck kaufen" : "Foodtruck kaufen"} · {euro(empire.truck_price)}
                </HoldButton>}
        </div>}
        {empire.trucks.length > 0 && <Festival empire={empire} busy={busy === "festival"} onEnter={() => run("festival", () => reiseApi.enterFestival(), (next) => onCook(next.station))}
            onOpen={() => empire.festival.stage_id && empire.world_id && onCook({ world_id: empire.world_id, stage_id: empire.festival.stage_id })} />}
    </section>;
}

function TruckCard({ truck, empire, busy, notify, run }: {
    truck: Truck; empire: Empire; busy: string | null; notify: (text: string) => void;
    run: <T extends Empire>(key: string, call: () => Promise<T>, done?: (next: T) => void) => Promise<void>;
}) {
    const [picking, setPicking] = useState(false);
    const stop = empire.stops.find((item) => item.key === truck.today.stop);
    const edit = (body: Parameters<typeof reiseApi.editTruck>[1]) => run(`truck-${truck.id}`, () => reiseApi.editTruck(truck.id, body));
    return <article className="mt-5 rounded-[1.6rem] bg-[radial-gradient(circle_at_20%_0%,rgba(240,180,41,0.12),transparent_60%)] p-4 shadow-[inset_0_0_0_1px_var(--r-line)]">
        <div className="flex items-center gap-3">
            <img src={stadtSrc(`truck-${truck.level}`)} alt="" className="h-24 w-24 shrink-0 object-cover" style={{ maskImage: FADE, WebkitMaskImage: FADE }} />
            <div className="min-w-0 flex-1">
                <p className="font-display text-xl leading-tight font-semibold text-r-ink">{truck.name}</p>
                <p className="text-sm text-r-muted">{truck.level_name}</p>
                <p className="mt-1 text-sm text-r-ink/85">{stop ? <>Heute: <span className="font-semibold">{stop.name}</span></> : "Heute: Pause"}</p>
            </div>
        </div>
        {truck.cash >= 1 && <button type="button" onClick={() => run(`collect-${truck.id}`, () => reiseApi.collectTruck(truck.id), (next) => notify(`${euro(next.collected)} aus dem Truck.`))}
            className="mt-3 flex min-h-11 w-full items-center justify-center gap-2 rounded-full bg-r-gold/15 text-sm font-bold text-r-gold"><Coin size={16} />Kasse leeren · {euro(truck.cash)}</button>}
        <p className="mt-4 text-sm font-semibold text-r-ink">Im Truck <span className="font-normal text-r-muted">({truck.dishes.length} von {truck.max_dishes})</span></p>
        {truck.dishes.length ? <ul className="mt-1">{truck.dishes.map((dish) => <li key={dish.stage_id} className="flex items-center gap-2.5 py-1.5 text-[15px] text-r-ink">
            <span aria-hidden="true">{dish.emoji}</span><span className="min-w-0 flex-1 truncate">{dish.title}</span><span className="text-xs text-r-muted tabular-nums">{dish.best}</span></li>)}</ul>
            : <p className="mt-1 text-sm text-r-muted">Noch leer – ohne Gerichte verkauft er nichts.</p>}
        <button type="button" onClick={() => { tick(); setPicking(true); }} className="mt-1 text-sm font-semibold text-r-gold">Gerichte wählen</button>

        <div className="mt-4 flex items-center justify-between gap-3">
            <span className="text-sm"><span className="block font-semibold text-r-ink">Fahrer</span><span className="text-r-muted">{euro(empire.driver_wage)} am Tag, sucht den besten Stopp</span></span>
            <button type="button" role="switch" aria-checked={truck.driver} aria-label="Fahrer anstellen" onClick={() => { tick(); edit({ driver: !truck.driver }); }}
                className={`relative h-8 w-14 shrink-0 rounded-full transition hit ${truck.driver ? "bg-r-gold" : "bg-r-line"}`}>
                <motion.span className="absolute top-1 block h-6 w-6 rounded-full bg-white shadow" animate={{ left: truck.driver ? 28 : 4 }} transition={{ type: "spring", stiffness: 500, damping: 30 }} />
            </button>
        </div>
        {!truck.driver && <ul className="mt-3 space-y-1.5" aria-label="Wochenroute">
            {empire.weekdays.map((day, index) => {
                const options = empire.stops.filter((item) => item.days.includes(index) && (!item.months || item.months.includes(new Date().getMonth() + 1)));
                return <li key={day} className="flex items-center gap-3">
                    <span className="w-7 text-sm font-semibold text-r-muted">{day}</span>
                    <select value={truck.route[index] ?? ""} onChange={(event) => { tick(); const route = [...truck.route]; route[index] = event.target.value || null; edit({ route }); }}
                        className="min-h-10 flex-1 rounded-xl border border-r-line bg-r-bg px-3 text-sm text-r-ink outline-none focus:border-r-gold" aria-label={`Stopp am ${day}`}>
                        <option value="">Pause</option>
                        {options.map((item) => <option key={item.key} value={item.key}>{item.name}</option>)}
                    </select>
                </li>;
            })}
        </ul>}
        {truck.log.length > 0 && <p className="mt-3 text-xs leading-5 text-r-muted">Zuletzt: {truck.log.slice(0, 3).map((entry) => `${shortDay(entry.day)} ${empire.stops.find((item) => item.key === entry.stop)?.name ?? "Pause"} ${euro(entry.euro)}`).join(" · ")}</p>}
        {truck.next_level && <div className="mt-4">{empire.euro < truck.next_level.cost
            ? <p className="text-sm text-r-muted">Ausbau zum {truck.next_level.name}: {euro(truck.next_level.cost)}</p>
            : <HoldButton onComplete={() => run(`up-${truck.id}`, () => reiseApi.upgradeTruck(truck.id), () => { celebrate(); notify(`Dein Truck ist jetzt ein ${truck.next_level?.name}.`); })}
                className="flex min-h-11 w-full items-center justify-center gap-2 rounded-full border border-r-line text-sm font-semibold text-r-ink">
                <Hammer size={15} aria-hidden="true" />Ausbau: {truck.next_level.name} · {euro(truck.next_level.cost)}
            </HoldButton>}</div>}
        <AnimatePresence>{picking && <TruckDishes key="dishes" truck={truck} busy={busy === `truck-${truck.id}`} onClose={() => setPicking(false)}
            onSave={(ids) => { setPicking(false); edit({ dishes: ids }); }} />}</AnimatePresence>
    </article>;
}

function TruckDishes({ truck, busy, onClose, onSave }: { truck: Truck; busy: boolean; onClose: () => void; onSave: (ids: string[]) => void }) {
    const [cards, setCards] = useState<DishCard[] | null>(null);
    const [chosen, setChosen] = useState<string[]>(truck.dishes.map((dish) => dish.stage_id));
    useEffect(() => { reiseApi.empireCards().then((out) => setCards(out.cards)).catch(() => setCards([])); }, []);
    return <motion.div className="fixed inset-0 z-[70]" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
        <button type="button" aria-label="Schließen" onClick={onClose} className="absolute inset-0 bg-black/60" />
        <motion.div role="dialog" aria-modal="true" aria-label="Gerichte für den Truck" className="absolute inset-x-0 bottom-0 mx-auto max-h-[85vh] max-w-xl overflow-y-auto rounded-t-[2rem] border border-b-0 border-r-line bg-r-raised px-5 pt-5 pb-[calc(1.5rem+env(safe-area-inset-bottom))]"
            initial={{ y: "100%" }} animate={{ y: 0 }} exit={{ y: "100%" }} transition={{ type: "spring", stiffness: 380, damping: 36 }}>
            <h2 className="font-display text-2xl font-semibold text-r-ink">Was kommt in den Truck?</h2>
            <p className="mt-1 text-sm text-r-muted">Bis zu {truck.max_dishes} Gerichte. Snacks und alles auf die Hand laufen an den meisten Stopps am besten.</p>
            {!cards ? <div className="grid place-items-center py-10"><LoaderCircle size={22} className="animate-spin text-r-gold" aria-label="Lädt" /></div>
                : <ul className="mt-3">{cards.map((card) => {
                    const on = chosen.includes(card.stage_id);
                    const blocked = !on && chosen.length >= truck.max_dishes;
                    return <li key={card.stage_id}><button type="button" disabled={blocked} onClick={() => { tick(); setChosen((list) => on ? list.filter((id) => id !== card.stage_id) : [...list, card.stage_id]); }}
                        className="flex w-full items-center gap-3 border-b border-r-line/60 py-2.5 text-left disabled:opacity-45">
                        <span className="block h-11 w-11 shrink-0 overflow-hidden rounded-full"><Plate emoji={card.emoji} image={card.image} size={44} /></span>
                        <span className="min-w-0 flex-1"><span className="block truncate text-[15px] font-semibold text-r-ink">{card.title}</span><span className="block text-xs text-r-muted">{card.best} Punkte</span></span>
                        <span className={`grid h-6 w-6 place-items-center rounded-full border-2 ${on ? "border-r-gold bg-r-gold text-[#2a1a05]" : "border-r-line"}`}>{on && <Check size={14} strokeWidth={3} />}</span>
                    </button></li>;
                })}</ul>}
            <button type="button" disabled={busy || !cards} onClick={() => onSave(chosen)} className="mt-5 flex min-h-14 w-full items-center justify-center rounded-full bg-[linear-gradient(135deg,#d99a1e,#f6c445)] text-[15px] font-bold text-[#2a1a05] disabled:opacity-50">Übernehmen</button>
        </motion.div>
    </motion.div>;
}

function Festival({ empire, busy, onEnter, onOpen }: { empire: Empire; busy: boolean; onEnter: () => void; onOpen: () => void }) {
    const festival = empire.festival;
    return <div data-tut="festival" className="mt-8 rounded-[1.6rem] bg-[radial-gradient(circle_at_80%_0%,rgba(255,122,69,0.16),transparent_60%)] p-4 shadow-[inset_0_0_0_1px_rgba(255,122,69,0.25)]">
        <p className="text-sm font-medium text-r-muted">Street-Food-Festival im {new Date(`${festival.month}-01`).toLocaleDateString("de-DE", { month: "long" })}</p>
        <p className="mt-0.5 font-display text-[1.35rem] leading-snug font-semibold text-r-ink">„{festival.theme}“</p>
        {festival.entered && festival.rivals ? <>
            <ol className="mt-3 space-y-1">
                {[...festival.rivals.map((rival) => ({ name: rival.name, emoji: rival.emoji, score: rival.score, you: false })),
                    ...(festival.best ? [{ name: "Dein Truck", emoji: "🚚", score: festival.best, you: true }] : [])]
                    .sort((a, b) => b.score - a.score).map((entry, index) => <li key={entry.name} className={`flex items-center gap-3 rounded-xl px-2 py-1.5 ${entry.you ? "bg-r-gold/12" : ""}`}>
                        <span className="w-5 text-sm font-bold text-r-muted tabular-nums">{index + 1}.</span>
                        <span aria-hidden="true">{entry.emoji}</span>
                        <span className={`flex-1 text-[15px] ${entry.you ? "font-semibold text-r-ink" : "text-r-ink/85"}`}>{entry.name}</span>
                        <span className="font-display text-lg font-semibold tabular-nums text-r-ink">{entry.score}</span>
                    </li>)}
            </ol>
            {!festival.best && <p className="mt-2 text-sm text-r-muted">Die anderen haben vorgelegt. Jetzt du.</p>}
            <button type="button" onClick={() => { tick(); onOpen(); }} className="mt-3 flex min-h-11 w-full items-center justify-center gap-2 rounded-full border border-r-line text-sm font-semibold text-r-ink">
                {festival.best ? "Nochmal kochen" : "Zum Festival-Gericht"}<ChevronRight size={16} aria-hidden="true" /></button>
        </> : <>
            <p className="mt-1.5 text-sm leading-6 text-r-muted">Drei Trucks treten an, Günthers Grillmobil auch. Du kochst echt; der Platz bringt Preisgeld, Ruhm und einen Pokal.</p>
            <motion.button type="button" whileTap={{ scale: 0.97 }} disabled={busy} onClick={onEnter}
                className="mt-3 flex min-h-12 w-full items-center justify-center gap-2 rounded-full bg-[linear-gradient(135deg,#ff7a45,#ffb15c)] text-[15px] font-bold text-[#2a1205] disabled:opacity-60">
                {busy ? <LoaderCircle size={17} className="animate-spin" aria-hidden="true" /> : <Trophy size={17} aria-hidden="true" />}Antreten
            </motion.button>
        </>}
        {empire.trophies.length > 0 && <div className="mt-4 flex flex-wrap gap-3" aria-label="Pokale">
            {empire.trophies.map((trophy) => <span key={trophy.month} className="flex flex-col items-center" title={`${trophy.theme} · ${trophy.score}`}>
                <Trophy size={26} style={{ color: TROPHY[trophy.trophy] }} aria-hidden="true" />
                <span className="text-[10px] text-r-muted">{new Date(`${trophy.month}-01`).toLocaleDateString("de-DE", { month: "short", year: "2-digit" })}</span>
            </span>)}
        </div>}
    </div>;
}

/* ---------------------------------------------------------------- Kochshow, Kochbuch */

function Show({ empire, busy, onRecord, onOpen }: { empire: Empire; busy: string | null; onRecord: (idea: string) => void; onOpen: () => void }) {
    const [idea, setIdea] = useState("");
    const show = empire.show;
    return <section data-tut="kochshow" className="mt-14">
        <SectionTitle icon={<Clapperboard size={20} className="text-r-gold" aria-hidden="true" />} aside={show.available ? `${show.followers.toLocaleString("de-DE")} Follower` : undefined}>Deine Kochshow</SectionTitle>
        {!show.available ? <p className="mt-1.5 text-sm leading-6 text-r-muted">Mit dem Fernsehstudio bekommst du deine eigene Show: jede Woche eine Folge, live gekocht, mit Chat, Followern und Spenden.</p>
            : show.this_week ? <>
                <p className="mt-1.5 text-sm leading-6 text-r-muted">Folge {show.episodes} ist diese Woche gedreht. Die nächste gibt es ab Montag.</p>
                {show.stage_id && <button type="button" onClick={() => { tick(); onOpen(); }} className="mt-3 flex min-h-11 w-full items-center justify-center gap-2 rounded-full border border-r-line text-sm font-semibold text-r-ink"><Radio size={15} className="text-[#ff4d6d]" aria-hidden="true" />Zur aktuellen Folge</button>}
            </> : <>
                <p className="mt-1.5 text-sm leading-6 text-r-muted">Was kochst du heute live? Der Chat fiebert bei jedem Schritt mit; das fertige Gericht bringt Zuschauer, Follower und Gäste in alle Lokale.</p>
                <input value={idea} onChange={(event) => setIdea(event.target.value)} maxLength={80} placeholder="z. B. Ramen mit Chili-Öl"
                    className="mt-3 w-full rounded-xl border border-r-line bg-r-bg px-3.5 py-3 text-[15px] text-r-ink outline-none placeholder:text-r-muted/60 focus:border-[#ff4d6d]" />
                <motion.button type="button" whileTap={{ scale: 0.97 }} disabled={busy === "show" || idea.trim().length < 2} onClick={() => onRecord(idea.trim())}
                    className="mt-3 flex min-h-12 w-full items-center justify-center gap-2 rounded-full bg-[linear-gradient(135deg,#d63e63,#ff6b8a)] text-[15px] font-bold text-white disabled:opacity-50">
                    {busy === "show" ? <LoaderCircle size={17} className="animate-spin" aria-hidden="true" /> : <Radio size={17} aria-hidden="true" />}Folge {show.episodes + 1} drehen
                </motion.button>
            </>}
    </section>;
}

function Cookbooks({ empire, busy, onPrint }: { empire: Empire; busy: string | null; onPrint: (title: string) => void }) {
    const [title, setTitle] = useState("");
    const missing = Math.max(0, empire.cookbook_price - empire.euro);
    return <section data-tut="kochbuch" className="mt-14">
        <SectionTitle icon={<BookOpen size={20} className="text-r-gold" aria-hidden="true" />}>Dein Kochbuch</SectionTitle>
        <p className="mt-1.5 text-sm leading-6 text-r-muted">Die {empire.cookbook_recipes} besten Gerichte deiner Reise als Buch – mit deinen Fotos, Punkten und dem, was die Jury gelobt hat. Zum Drucken oder als PDF.</p>
        {empire.cookbooks.length > 0 && <ul className="mt-3">
            {empire.cookbooks.map((book) => <li key={book.id}><a href={`/reise/kochbuch/${book.id}`} target="_blank" rel="noreferrer" onClick={() => tick()}
                className="flex items-center gap-3 border-b border-r-line/60 py-3 last:border-b-0">
                <span className="grid h-12 w-10 shrink-0 place-items-center rounded-sm bg-[linear-gradient(135deg,#7a2e1d,#b2462b)] text-[#fbe9d0] shadow-md"><BookOpen size={16} aria-hidden="true" /></span>
                <span className="min-w-0 flex-1"><span className="block truncate font-display text-lg text-r-ink">{book.title}</span><span className="text-xs text-r-muted">{book.count} Rezepte · {shortDay(book.date)}</span></span>
                <ChevronRight size={17} className="text-r-muted" aria-hidden="true" />
            </a></li>)}
        </ul>}
        <input value={title} onChange={(event) => setTitle(event.target.value)} maxLength={60} placeholder="Titel, z. B. Meine Reise durch die Küche"
            className="mt-4 w-full rounded-xl border border-r-line bg-r-bg px-3.5 py-3 text-[15px] text-r-ink outline-none placeholder:text-r-muted/60 focus:border-r-gold" />
        {missing > 0 ? <p className="mt-2 flex items-center gap-1.5 text-sm text-r-muted"><Coin size={14} />{euro(empire.cookbook_price)} · es fehlen {euro(missing)}</p>
            : <HoldButton onComplete={() => title.trim().length >= 2 && onPrint(title.trim())} className="mt-3 flex min-h-12 w-full items-center justify-center gap-2 rounded-full border border-r-gold/60 text-[15px] font-bold text-r-gold">
                {busy === "book" ? <LoaderCircle size={17} className="animate-spin" aria-hidden="true" /> : <Coin size={17} />}Halten zum Drucken · {euro(empire.cookbook_price)}
            </HoldButton>}
    </section>;
}

/* ---------------------------------------------------------------- Günther Gastro GmbH */

function GuentherCorp({ empire, busy, onFinale, onCourse }: { empire: Empire; busy: string | null; onFinale: () => void; onCourse: (stageId: string) => void }) {
    const corp = empire.guenther;
    const finale = corp.finale;
    return <section data-tut="guenther-kette" className="mt-14 rounded-[1.6rem] bg-[radial-gradient(circle_at_85%_0%,rgba(224,82,90,0.18),transparent_60%)] p-4 shadow-[inset_0_0_0_1px_rgba(224,82,90,0.3)]">
        <div className="flex items-center gap-3">
            <img src={corp.beaten ? stadtSrc("guenther") : rivalSrc(3, true)} alt="" className="h-20 w-20 shrink-0 object-contain" style={corp.beaten ? { maskImage: FADE, WebkitMaskImage: FADE } : undefined} />
            <div className="min-w-0">
                <p className="text-sm font-medium" style={{ color: RIVAL_RED }}>Günther Gastro GmbH</p>
                <p className="font-display text-xl leading-tight font-semibold text-r-ink">{corp.beaten ? "Er hat aufgegeben." : `${corp.shops.length} ${corp.shops.length === 1 ? "Laden" : "Läden"} in deiner Stadt`}</p>
            </div>
        </div>
        {corp.beaten ? <p className="mt-3 text-sm leading-6 text-r-muted">Seine Kette gehört jetzt dir, seine Gäste kommen zu dir – und Günther selbst würde sogar ein Viertel für dich führen.</p> : <>
            <p className="mt-3 flex items-center gap-2 text-sm text-r-ink"><Crown size={16} className="text-r-gold" aria-hidden="true" /><span><span className="font-semibold tabular-nums">{corp.crowns}</span> Kronen deiner Stadt gehören dir{corp.crowns < corp.needed ? ` – ab ${corp.needed} und mit dem Villenviertel fordert er dich zum Finale.` : "."}</span></p>
            {finale ? <div className="mt-4">
                <p className="font-display text-lg font-semibold text-r-ink">Das große Menü-Duell</p>
                <ul className="mt-2">
                    {FINALE_COURSES.map(([key, name]) => <li key={key}><button type="button" onClick={() => { tick(); onCourse(finale.stages[key]); }} className="flex w-full items-center gap-3 border-b border-r-line/60 py-2.5 text-left last:border-b-0">
                        <span className="flex-1 text-[15px] font-semibold text-r-ink">{name}</span>
                        <span className="text-sm text-r-muted tabular-nums">Du {finale.scores[key] ?? "–"}</span>
                        <span className="text-sm tabular-nums" style={{ color: RIVAL_RED }}>Günther {finale.targets[key]}</span>
                        <ChevronRight size={16} className="text-r-muted" aria-hidden="true" />
                    </button></li>)}
                </ul>
            </div> : corp.finale_open ? <motion.button type="button" whileTap={{ scale: 0.97 }} disabled={busy === "finale"} onClick={onFinale}
                className="mt-4 flex min-h-12 w-full items-center justify-center gap-2 rounded-full text-[15px] font-bold text-white disabled:opacity-60" style={{ background: `linear-gradient(135deg, ${RIVAL_RED}, #ff8a7a)` }}>
                {busy === "finale" ? <LoaderCircle size={17} className="animate-spin" aria-hidden="true" /> : <Swords size={17} aria-hidden="true" />}Das Menü-Duell annehmen
            </motion.button> : null}
        </>}
    </section>;
}

/* ---------------------------------------------------------------- In der Station: der Live-Chat der Kochshow */

/** Der Chat läuft beim Kochen mit: Nachrichten tröpfeln herein, die Zuschauerzahl schwankt; einklappbar. */
export function ShowChatOverlay({ stageId }: { stageId: string }) {
    const reduceMotion = useReducedMotion();
    const [chat, setChat] = useState<ShowChat | null>(null);
    const [shown, setShown] = useState(0);
    const [open, setOpen] = useState(true);
    const [viewers, setViewers] = useState(0);
    useEffect(() => {
        let cancelled = false;
        reiseApi.showChat(stageId).then((next) => { if (!cancelled) { setChat(next); setViewers(next.viewers); } }).catch(() => {});
        return () => { cancelled = true; };
    }, [stageId]);
    const total = chat?.messages.length ?? 0;
    useEffect(() => {
        if (!total) return;
        const timer = window.setInterval(() => {
            setShown((value) => Math.min(total, value + 1));
            setViewers((value) => Math.max(10, Math.round(value * (0.97 + Math.random() * 0.07))));
        }, 4200);
        return () => window.clearInterval(timer);
    }, [total]);
    if (!chat) return null;
    const visible = chat.messages.slice(Math.max(0, shown - 6), shown);
    return <motion.div className="fixed bottom-[calc(6.5rem+env(safe-area-inset-bottom))] left-3 z-20 w-[min(17rem,70vw)] overflow-hidden rounded-2xl border border-white/10 bg-[#0e0b12]/85 shadow-2xl backdrop-blur-md"
        initial={reduceMotion ? false : { opacity: 0, x: -20 }} animate={{ opacity: 1, x: 0 }}>
        <button type="button" onClick={() => { tick(); setOpen((value) => !value); }} className="flex w-full items-center gap-2 px-3 py-2 text-left relative hit" aria-expanded={open}>
            <span className="flex items-center gap-1.5 rounded bg-[#e91e4f] px-1.5 py-0.5 text-[11px] font-black tracking-wider text-white"><span className="h-1.5 w-1.5 animate-pulse rounded-full bg-white" />LIVE</span>
            <span className="text-xs text-white/70 tabular-nums">{viewers.toLocaleString("de-DE")} Zuschauer</span>
        </button>
        {open && <ul className="max-h-[32vh] space-y-1 overflow-hidden px-3 pb-2.5">
            <AnimatePresence initial={false}>
                {visible.map((item, index) => <motion.li key={`${shown}-${index}-${item.user}`} layout initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}
                    className={`text-[13px] leading-snug ${item.kind !== "msg" ? "rounded-lg bg-[#9146ff]/25 px-2 py-1" : ""}`}>
                    <span className="font-bold" style={{ color: ["#ff7a45", "#5fb0d8", "#7ccf8a", "#f6c445", "#ff6b8a", "#b39dff"][item.user.length % 6] }}>{item.user}</span>
                    <span className="text-white/90">: {item.text}</span>
                </motion.li>)}
            </AnimatePresence>
        </ul>}
    </motion.div>;
}

/* ---------------------------------------------------------------- In der Verkostung */

export function EmpireCard({ result, replay }: { result: EmpireResult; replay: boolean }) {
    const reduceMotion = useReducedMotion();
    const big = (result.type === "finale" && result.beaten) || (result.type === "festival" && result.place === 1) || (result.type === "wunsch" && result.rewarded);
    useEffect(() => { if (big && !replay) celebrate(); }, [big, replay]);
    const wrap = (children: React.ReactNode) => <motion.section data-follow initial={{ opacity: 0, y: 18 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.5, ease }} className="relative mt-9 border-t border-r-line/70 pt-7">
        {big && !reduceMotion && !replay && <span className="absolute top-10 left-1/2"><Burst colors={["#f6c445", "#fff3c2", "#ff7a45"]} count={24} distance={150} delay={0.3} /></span>}
        {children}
    </motion.section>;
    if (result.type === "wunsch") return wrap(<Notice color="#f0b429" icon={<img src={stadtSrc(result.district ?? "altstadt")} alt="" className="h-12 w-12 object-cover" style={{ maskImage: FADE, WebkitMaskImage: FADE }} />}
        title={result.passed ? `${result.district_name} ist begeistert` : `${result.district_name} wartet noch`}
        text={result.passed ? result.rewarded ? `Wunsch erfüllt: eine Woche lang mehr Gäste im ganzen Viertel, +${result.fame ?? 0} Ruhm.` : "Schon erfüllt – das Viertel spricht weiter über dich."
            : `„${result.text}“ – ab ${result.pass_score} Punkten ist der Wunsch erfüllt. Koch es nochmal.`} />);
    if (result.type === "festival") return wrap(<>
        <p className="text-sm font-medium text-r-muted">Street-Food-Festival · „{result.theme}“</p>
        <p className="mt-1 flex items-center gap-2 font-display text-[1.7rem] leading-tight font-semibold text-r-ink">
            {result.trophy && <Trophy size={28} style={{ color: TROPHY[result.trophy] }} aria-hidden="true" />}{result.place}. Platz
        </p>
        <ol className="mt-3 space-y-1">
            {[...(result.rivals ?? []).map((rival) => ({ ...rival, you: false })), { name: "Dein Truck", emoji: "🚚", score: result.best ?? result.score ?? 0, you: true }]
                .sort((a, b) => b.score - a.score).map((entry, index) => <li key={entry.name} className={`flex items-center gap-3 rounded-xl px-2 py-1.5 ${entry.you ? "bg-r-gold/12" : ""}`}>
                    <span className="w-5 text-sm font-bold text-r-muted">{index + 1}.</span><span aria-hidden="true">{entry.emoji}</span>
                    <span className={`flex-1 ${entry.you ? "font-semibold text-r-ink" : "text-r-ink/85"}`}>{entry.name}</span>
                    <span className="font-display text-lg font-semibold tabular-nums">{entry.score}</span>
                </li>)}
        </ol>
        {(result.euro || result.fame) ? <p className="mt-3 text-sm text-r-muted">{result.euro ? `+${euro(result.euro)} Preisgeld` : ""}{result.euro && result.fame ? " · " : ""}{result.fame ? `+${result.fame} Ruhm` : ""}</p> : null}
    </>);
    if (result.type === "show") return wrap(<>
        <p className="flex items-center gap-2 text-sm font-medium text-r-muted"><span className="rounded bg-[#e91e4f] px-1.5 py-0.5 text-[10px] font-black tracking-wider text-white">LIVE</span>Kochshow · Folge {result.episode}</p>
        <p className="mt-1 font-display text-[1.7rem] leading-tight font-semibold text-r-ink">{(result.viewers ?? 0).toLocaleString("de-DE")} Zuschauer</p>
        <p className="mt-1 text-sm text-r-muted">+{result.followers ?? 0} Follower · {euro(result.donations ?? 0)} Spenden · +{result.fame ?? 0} Ruhm · zwei Tage mehr Gäste in allen Lokalen</p>
        <ul className="mt-4 space-y-1.5 rounded-2xl bg-[#0e0b12]/80 p-3">
            {(result.reactions ?? []).map((line, index) => <motion.li key={line} initial={reduceMotion ? false : { opacity: 0, x: -10 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: 0.3 + index * 0.35 }}
                className="text-[13px] text-white/90"><span className="font-bold text-[#b39dff]">chat</span>: {line}</motion.li>)}
        </ul>
    </>);
    return wrap(<>
        <p className="text-sm font-medium" style={{ color: RIVAL_RED }}>Menü-Duell gegen Günther · {result.course_name}</p>
        <p className="mt-1 font-display text-[1.7rem] leading-tight font-semibold text-r-ink">{result.complete ? result.won ? "Du hast gewonnen!" : "Noch liegt Günther vorn" : `${result.score} gegen ${result.target}`}</p>
        <ul className="mt-3">
            {FINALE_COURSES.map(([key, name]) => <li key={key} className="flex items-center gap-3 border-b border-r-line/60 py-2 last:border-b-0">
                <span className="flex-1 text-[15px] text-r-ink">{name}</span>
                <span className="w-16 text-right font-display text-lg font-semibold tabular-nums text-r-ink">{result.scores?.[key] ?? "–"}</span>
                <span className="w-20 text-right text-sm tabular-nums" style={{ color: RIVAL_RED }}>{result.targets?.[key]}</span>
            </li>)}
        </ul>
        <p className="mt-3 text-sm leading-6 text-r-muted">{result.beaten ? `Günther gibt auf und verkauft dir seine Kette: ${result.closed ?? 0} Läden schließen, seine Gäste kommen zu dir, +${result.fame ?? 0} Ruhm.`
            : result.complete ? `Du ${result.total} gegen seine ${result.his_total}. Koch einen Gang nochmal – dein Bestwert zählt.` : "Die anderen Gänge warten noch."}</p>
    </>);
}

/* ---------------------------------------------------------------- Im Restaurant: Filialen */

/** Eine Filiale in einem anderen Viertel: gleiches Gericht, gleicher Name, eine Stufe kleiner. */
export function BranchSection({ restaurantId, level, notify, onOpened }: { restaurantId: string; level: number; notify: (text: string) => void; onOpened: () => void }) {
    const [empire, setEmpire] = useState<Empire | null>(null);
    const [busy, setBusy] = useState(false);
    useEffect(() => { reiseApi.empire().then(setEmpire).catch(() => {}); }, []);
    if (!empire) return null;
    const options = empire.districts.filter((district) => district.unlocked && district.used < district.lots && !district.restaurants.some((item) => item.branch && item.name && item.id === restaurantId));
    if (!empire.districts.some((district) => district.unlocked && district.key !== "altstadt")) return null;
    const price = empire.branch_price + 1500 * (level - 1);
    return <section data-tut="filiale" className="mt-10">
        <SectionTitle icon={<Store size={20} className="text-r-gold" aria-hidden="true" />}>Filiale eröffnen</SectionTitle>
        <p className="mt-1.5 text-sm leading-6 text-r-muted">Gleiches Gericht, gleicher Name, eine Stufe kleiner, ein eigenes Team. Ein Probekochen hier hebt auch alle Filialen. Kostet {euro(price)}.</p>
        {options.length === 0 ? <p className="mt-3 text-sm text-r-muted">In deinen Vierteln ist gerade kein Platz frei.</p>
            : <ul className="mt-2">{options.map((district) => <li key={district.key} className="flex items-center gap-3 border-b border-r-line/60 py-2.5 last:border-b-0">
                <img loading="lazy" decoding="async" src={stadtSrc(district.key)} alt="" className="h-12 w-12 object-cover" style={{ maskImage: FADE, WebkitMaskImage: FADE }} />
                <span className="min-w-0 flex-1"><span className="block text-[15px] font-semibold text-r-ink">{district.name}</span><span className="block text-xs text-r-muted">{district.lots - district.used} frei</span></span>
                {empire.euro >= price && <HoldButton duration={1.1} onComplete={async () => {
                    if (busy) return;
                    setBusy(true);
                    try { await reiseApi.openFiliale(restaurantId, district.key); success(); notify(`Filiale in ${district.name} eröffnet.`); onOpened(); }
                    catch (caught) { warn(); notify(message(caught)); } finally { setBusy(false); }
                }} className="flex min-h-10 items-center gap-1.5 rounded-full border border-r-gold/60 px-4 text-sm font-bold text-r-gold">Halten</HoldButton>}
            </li>)}</ul>}
    </section>;
}
