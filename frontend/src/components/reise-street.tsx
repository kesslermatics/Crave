"use client";

import { ReactNode, createContext, useCallback, useContext, useEffect, useRef, useState } from "react";
import { AnimatePresence, motion, useReducedMotion, useScroll, useTransform } from "framer-motion";
/* eslint-disable @next/next/no-img-element -- Günthers Ladenfront ist eine generierte Data-URL, seine Figur ein kleines festes Bild */
import { Bus, Check, ChefHat, ChevronRight, Flame, GraduationCap, Hammer, LoaderCircle, Lock, Map as MapIcon, Plus, RotateCcw, Store, Swords, Users } from "lucide-react";

import { celebrate, pop, success, thud, tick, warn } from "@/lib/haptics";
import { EligibleDish, GuentherShop, ProbeResult, Restaurant, RestaurantDetail, STAR_RANK_TEXT, School, ScoutOffer, START_CAPITAL, STREET_LOTS, StarRank, Street, StreetEvent, VisitKey, guentherFigure, nextLotRank, rivalSrc, streetSlots } from "@/lib/reise";
import { reiseApi } from "@/lib/reise-api";
import { BackButton, DiveLayer, MetaLine, Notice, Plate, Point, SectionTitle, ease } from "@/components/reise-ui";
import { Price, SaffronBar, SaffronIcon, useSaffron } from "@/components/reise-saffron";
import { Coin, EuroHud, EuroProvider, StaffPortrait, Storefront, StreetSheet, euro, liveCash, useEuro, useNow } from "@/components/reise-street-ui";
import { VisitorIcon } from "@/components/reise-visit";
import { InspectionLetter, MichelinStars, RestaurantView } from "@/components/reise-restaurant";
import { Opening } from "@/components/reise-opening";
import { SCHOOL_LOT_WIDTH, SchoolLot, SchoolView } from "@/components/reise-school";
import { CityView } from "@/components/reise-city";
import { SleepyMuskat } from "@/components/reise-muskat";
import type { OpeningPlace } from "@/components/reise-opening";

/**
 * „Deine Straße“ (Phase 9): Restaurants aus Drei-Sterne-Gerichten. Eine Abendstraße zum Wischen – Ladenfronten,
 * Laternen, Gäste, die hineingehen, und über jeder Kasse Münzen, die man antippt und in die Kasse der Straße fliegen
 * sieht. Darunter das Tagesgeschäft: alle Kassen leeren, ein neues Lokal eröffnen.
 */

/** Ein Ziel beim Öffnen: gleich ein Lokal (restaurantId) oder die Eröffnung mit einem Gericht (stageId). */
export type StreetTarget = { stageId?: string; restaurantId?: string };
/** Öffnet die Straße von überall (Verkostung: der Scout). */
export const StreetLink = createContext<((target: StreetTarget, from?: Element) => void) | null>(null);

const SKY = "linear-gradient(to bottom, #15172e 0%, #2a1f38 26%, #3d2629 44%, #24180f 60%, var(--r-bg) 74%)";
const LOT_WIDTH = { school: SCHOOL_LOT_WIDTH, restaurant: 200, guenther: 210, free: 156, locked: 132, lamp: 34 } as const;
const RIVAL_RED = "#e0525a";
const message = (error: unknown) => error instanceof Error ? error.message : "Das hat nicht geklappt. Bitte versuche es erneut.";
const centerOf = (element: Element): Point => { const rect = element.getBoundingClientRect(); return { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 }; };

/** Oben in der Reise: der Weg in die Straße. Eine hüpfende Münze zeigt, dass eine Kasse halb voll ist. */
export function StreetButton({ rank, street, onOpen }: { rank: number; street: Street | null; onOpen: (from: Element) => void }) {
    const reduceMotion = useReducedMotion();
    const unlocked = streetSlots(rank) > 0;
    const ready = street?.restaurants.some((restaurant) => restaurant.phase === "ready" && restaurant.cash >= Math.max(1, restaurant.cap * 0.5)) ?? false;
    return <button type="button" onClick={(event) => { tick(); onOpen(event.currentTarget); }} data-tut={unlocked ? "strasse-knopf" : undefined}
        aria-label={unlocked ? `Deine Straße${ready ? " – Kassen zum Leeren" : ""}` : "Deine Straße – ab der Gesellenprüfung"}
        className="relative grid h-9 w-9 shrink-0 place-items-center rounded-full bg-r-surface text-r-ink transition active:scale-90 hit">
        <Store size={17} className={unlocked ? "" : "opacity-45"} aria-hidden="true" />
        <AnimatePresence>
            {ready && <motion.span key="coin" className="absolute -top-1 -right-1" initial={{ scale: 0.5, opacity: 0 }} exit={{ scale: 0.5, opacity: 0 }}
                animate={reduceMotion ? { scale: 1, opacity: 1 } : { scale: 1, opacity: 1, y: [0, -3, 0] }} transition={{ y: { duration: 1.1, repeat: Infinity, repeatDelay: 1.6 }, scale: { type: "spring", stiffness: 500, damping: 16 } }}>
                <Coin size={15} />
            </motion.span>}
        </AnimatePresence>
    </button>;
}

/** Die Straße als Ebene über der Karte. */
export function StreetLayer(props: { origin: Point; radius: number; rank: number; target: StreetTarget; onClose: () => void; onCook: (worldId: string, stageId: string) => void;
    onStreet: (street: Street) => void; notify: (text: string) => void }) {
    return <EuroProvider><StreetScreen {...props} /></EuroProvider>;
}

function StreetScreen({ origin, radius, rank, target, onClose, onCook, onStreet, notify }: {
    origin: Point; radius: number; rank: number; target: StreetTarget; onClose: () => void; onCook: (worldId: string, stageId: string) => void;
    onStreet: (street: Street) => void; notify: (text: string) => void;
}) {
    const coins = useEuro();
    const saffron = useSaffron();
    const [street, setStreet] = useState<Street | null>(null);
    const [loadedAt, setLoadedAt] = useState(0);
    const [error, setError] = useState<string | null>(null);
    const [detail, setDetail] = useState<{ id: string; origin: Point; hire: boolean } | null>(target.restaurantId ? { id: target.restaurantId, origin, hire: false } : null);
    const [opening, setOpening] = useState<{ stageId: string | null } | null>(target.stageId ? { stageId: target.stageId } : null);
    const [collecting, setCollecting] = useState(false);
    const [deciding, setDeciding] = useState(false);
    const [rivalSheet, setRivalSheet] = useState<string | null>(null);
    const [scrolled, setScrolled] = useState(false);
    // Die Kochschule: ihr Stand fürs Haus in der Straße (ein Fenster leuchtet, wenn ein Kurs läuft) und ihre Ebene.
    const [school, setSchool] = useState<School | null>(null);
    const [schoolFrom, setSchoolFrom] = useState<Point | null>(null);
    // Phase 11: welches Viertel die Straße zeigt, der Stadtplan und wo ein neues Lokal eröffnet.
    const [district, setDistrict] = useState("altstadt");
    const [cityFrom, setCityFrom] = useState<Point | null>(null);
    const [place, setPlace] = useState<OpeningPlace | null>(null);
    const bubbles = useRef(new Map<string, HTMLElement>());
    const now = useNow(5000);

    const apply = useCallback((next: Street) => {
        setStreet(next);
        setLoadedAt(Date.now());
        setError(null);
    }, []);
    // Der Knopf oben in der Reise kennt so immer den neuesten Stand.
    useEffect(() => { if (street) onStreet(street); }, [street, onStreet]);
    // Ein neuer Sterne-Rang aus den Restaurants: einmal feiern.
    const newRanks = street?.new_ranks.join(",") ?? "";
    useEffect(() => {
        if (!newRanks) return;
        celebrate();
        const titles = street?.star_ranks.filter((rank) => newRanks.split(",").includes(String(rank.rank))).map((rank) => rank.title).join(", ");
        notify(`Neuer Rang durch deine Restaurants: ${titles}!`);
    }, [newRanks]); // eslint-disable-line react-hooks/exhaustive-deps -- nur beim neuen Rang
    const letter = street?.restaurants.find((restaurant) => restaurant.inspection && !restaurant.inspection.seen) ?? null;
    /** Safran für Sterne: Die Fäden fliegen in die Leiste, sobald der Brief zu ist. */
    const starSaffron = useCallback((amount: number, balance: number) => {
        const hud = document.querySelector("[data-euro-hud]");
        saffron.fly(hud ?? { x: window.innerWidth - 60, y: 40 }, amount, balance);
    }, [saffron]);
    // Sterne von früher werden einmal nachgezahlt, ohne neuen Brief.
    const backPay = street?.star_saffron ?? 0;
    useEffect(() => {
        if (!backPay || !street) return;
        starSaffron(backPay, street.saffron);
        notify(`Für deine Sterne vom Inspektor: +${backPay} Safran.`);
    }, [backPay]); // eslint-disable-line react-hooks/exhaustive-deps -- nur einmal beim Nachzahlen
    async function letterSeen(id: string) {
        const reward = letter?.inspection?.saffron ?? 0;
        if (reward && street) starSaffron(reward, street.saffron);
        try { merge(await reiseApi.inspectionSeen(id)); } catch { load(); }
    }

    const load = useCallback(() => {
        reiseApi.street().then(apply).catch((caught) => setError(message(caught)));
        reiseApi.school().then(setSchool).catch(() => {});
    }, [apply]);

    useEffect(() => { load(); }, [load]);
    const { sync } = coins;
    useEffect(() => { if (street) sync(street.euro); }, [street, sync]);

    // Solange ein Lokal gebaut oder gemalt wird, oft nachsehen; sonst ab und zu (Kassen, Umbauten).
    const building = street?.restaurants.some((restaurant) => restaurant.phase === "pending" || restaurant.image_pending) ?? false;
    useEffect(() => {
        const timer = window.setInterval(load, building ? 2500 : 60_000);
        return () => window.clearInterval(timer);
    }, [building, load]);

    /** Ein Lokal hat sich geändert (Einsammeln, Einstellen …): in die Straße übernehmen. */
    const merge = useCallback((next: RestaurantDetail) => {
        setStreet((current) => current && { ...current, euro: next.euro, restaurants: current.restaurants.map((item) => item.id === next.id ? next : item) });
        setLoadedAt(Date.now());
    }, []);

    async function collect(restaurant: Restaurant, from: Element | null) {
        try {
            const next = await reiseApi.collect(restaurant.id);
            const amount = next.collected ?? 0;
            if (amount > 0) success();
            if (from) coins.fly(from, amount, next.euro); else coins.sync(next.euro);
            merge(next);
            if (next.saffron_reward && next.saffron !== undefined) {
                const reward = next.saffron_reward;
                const balance = next.saffron;
                window.setTimeout(() => {
                    const hud = document.querySelector("[data-euro-hud]");
                    saffron.fly(hud ?? { x: window.innerWidth - 60, y: 40 }, reward, balance);
                    notify(`Meilenstein geschafft: +${reward} Safran.`);
                }, 1100);
            }
        } catch (caught) {
            warn();
            notify(message(caught));
        }
    }

    async function collectAll() {
        if (!street || collecting) return;
        setCollecting(true);
        const full = street.restaurants.filter((restaurant) => Math.floor(liveCash(restaurant, loadedAt, Date.now())) >= 1);
        for (const [index, restaurant] of full.entries()) {
            if (index) await new Promise((resolve) => window.setTimeout(resolve, 380));
            await collect(restaurant, bubbles.current.get(restaurant.id) ?? document.querySelector("[data-collect-all]"));
        }
        setCollecting(false);
    }

    /** Das Ereignis des Tages beantworten: Die Folge steht sofort da, Kosten gehen aus der Kasse der Straße. */
    async function decide(choice: number) {
        if (deciding) return;
        tick();
        setDeciding(true);
        try {
            const next = await reiseApi.event(choice);
            if (next.spent) coins.spend(next.spent, next.euro);
            pop();
            apply(next);
        } catch (caught) {
            warn();
            notify(message(caught));
        } finally {
            setDeciding(false);
        }
    }

    function openDetail(restaurant: Restaurant, from: Element) {
        tick();
        setDetail({ id: restaurant.id, origin: centerOf(from), hire: false });
    }

    const here = street?.districts?.find((item) => item.key === district) ?? null;
    async function openLot(flagship = false) {
        if (!street) return;
        tick();
        if (flagship) {
            // Das Flaggschiff eröffnet aus einer Goldkarte der Kochschule, die noch kein Lokal ist.
            const taken = new Set(street.restaurants.map((item) => item.stage_id));
            const golds = (await reiseApi.empireCards().catch(() => ({ cards: [] }))).cards.filter((card) => card.gold && !taken.has(card.stage_id))
                .map((card) => ({ stage_id: card.stage_id, title: card.title, emoji: card.emoji, image: card.image, score: card.best, world: card.world }));
            if (!golds.length) { warn(); notify("Fürs Flaggschiff brauchst du eine Goldkarte aus der Kochschule, die noch kein Lokal ist."); return; }
            setPlace({ key: "villen", name: "Villenviertel", price: 4000, free: 1, flagship: true, golds });
            setOpening({ stageId: null });
            return;
        }
        if (!street.eligible.length) {
            warn();
            notify("Dafür brauchst du ein Gericht mit drei Sternen (80 Punkte).");
            return;
        }
        setPlace(district === "altstadt" || !here ? null : { key: district, name: here.name, price: 4000, free: Math.max(0, here.lots - here.used), flagship: false });
        setOpening({ stageId: street.eligible.length === 1 ? street.eligible[0].stage_id : null });
    }

    const allRestaurants = street?.restaurants ?? [];
    const restaurants = allRestaurants.filter((restaurant) => (restaurant.district ?? "altstadt") === district);
    const slots = district === "altstadt" ? street?.slots ?? streetSlots(rank) : here?.lots ?? 0;
    const free = Math.max(0, slots - restaurants.filter((restaurant) => !restaurant.flagship).length);
    const profit = restaurants.reduce((sum, restaurant) => sum + (restaurant.phase === "ready" ? Math.max(0, restaurant.rates.profit) : 0), 0);
    const waiting = restaurants.reduce((sum, restaurant) => sum + Math.floor(liveCash(restaurant, loadedAt, now)), 0);
    const nextMilestone = street?.milestones.find((milestone) => !milestone.reached) ?? null;

    return <motion.div className="fixed inset-0 z-[72]" role="dialog" aria-modal="true" aria-label="Deine Straße">
        <DiveLayer origin={origin} radius={radius} background={SKY} />
        <motion.div className="absolute inset-0 overflow-y-auto overscroll-contain" onScroll={(event) => setScrolled(event.currentTarget.scrollTop > 12)}
            initial={{ opacity: 0 }} animate={{ opacity: 1, transition: { delay: 0.25, duration: 0.3 } }} exit={{ opacity: 0, transition: { duration: 0.12 } }}>
            <div data-tut={(street?.slots ?? 0) > 0 ? "strasse-offen" : undefined} className={`sticky top-0 z-20 flex items-center gap-3 border-b px-4 pt-[calc(0.75rem+env(safe-area-inset-top))] pb-2 transition-[background-color,border-color,backdrop-filter] duration-300 ${scrolled ? "border-r-line bg-r-bg/85 backdrop-blur-xl" : "border-transparent"}`}>
                <BackButton onClose={onClose} label="Zurück zur Reise" />
                <h1 className="min-w-0 flex-1 truncate font-display text-xl font-semibold text-r-ink">{district === "altstadt" ? "Deine Straße" : here?.name ?? "Deine Straße"}</h1>
                <span data-euro-hud="" data-tut="euro" className="rounded-full"><EuroHud /></span>
                <SaffronBar />
            </div>

            {/* Der Stadtplan (Phase 11): ein schwebender Knopf oben links im Himmel der Szene. */}
            {(street?.slots ?? 0) > 0 && <div className="relative z-10 mx-auto h-0 max-w-2xl">
                <motion.button type="button" whileTap={{ scale: 0.94 }} onClick={(event) => { tick(); setCityFrom(centerOf(event.currentTarget)); }} aria-label="Stadtplan öffnen"
                    className="absolute top-3 left-4 flex min-h-10 items-center gap-2 rounded-full bg-r-bg/70 py-1.5 pr-4 pl-3 text-sm font-semibold text-r-gold shadow-[0_10px_24px_-10px_rgba(0,0,0,0.8)] ring-1 ring-r-gold/40 backdrop-blur hit">
                    <MapIcon size={17} aria-hidden="true" />{district === "altstadt" ? "Stadtplan" : `${here?.short ?? "Stadt"} · Stadtplan`}
                </motion.button>
            </div>}
            <Scene key={district} street={street} district={district} rank={rank} now={now} loadedAt={loadedAt} bubbles={bubbles} school={school}
                onCollect={(restaurant, from) => { tick(); collect(restaurant, from); }} onOpen={openDetail} onLot={openLot} onRival={(id) => { tick(); setRivalSheet(id); }}
                onSchool={(from) => setSchoolFrom(centerOf(from))} />

            <div className="mx-auto max-w-2xl px-5 pt-5 pb-[calc(3rem+env(safe-area-inset-bottom))]">
                {error && !street
                    ? <div className="py-10 text-center">
                        <p className="font-display text-2xl text-r-ink">Die Straße ist gerade nicht erreichbar.</p>
                        <p className="mt-2 text-sm leading-6 text-r-muted">{error}</p>
                        <button type="button" onClick={() => { tick(); load(); }} className="mt-6 inline-flex min-h-12 items-center gap-2 rounded-full bg-r-accent px-6 text-sm font-bold text-r-on-accent"><RotateCcw size={16} aria-hidden="true" />Erneut laden</button>
                    </div>
                    : !street
                        ? <div className="grid place-items-center py-10"><LoaderCircle size={26} className="animate-spin text-r-accent" aria-label="Lädt" /></div>
                        : slots === 0
                            ? <Locked street={street} />
                            : <>
                                <motion.div data-tut="strasse" className="relative" initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.5, ease }}>
                                    {district === "altstadt" && <SleepyMuskat className="absolute -top-2 right-0 z-10" />}
                                    <p className={`font-display text-[1.6rem] leading-tight font-semibold text-r-ink ${district === "altstadt" ? "pr-16" : ""}`}>
                                        {restaurants.length === 0 ? "Hier ist Platz für dein erstes Restaurant."
                                            : profit > 0 ? <>Deine Straße verdient <span className="text-r-gold">{euro(profit)}</span> pro Stunde.</>
                                                : "Deine Straße macht sich bereit."}
                                    </p>
                                    {restaurants.length > 0 && <MetaLine className="mt-2" items={[
                                        `${restaurants.length} von ${district === "altstadt" ? STREET_LOTS : slots} Plätzen`,
                                        street.total > 0 && `${euro(street.total)} eingenommen`,
                                        nextMilestone && <>Bei {euro(nextMilestone.euro)}<SaffronIcon size={14} />+{nextMilestone.saffron}</>,
                                    ]} />}
                                    {nextMilestone && street.total > 0 && <MilestoneBar total={street.total} goal={nextMilestone.euro} />}
                                </motion.div>

                                {street.guenther.length > 0 && <div data-tut="guenther-laden" className="mt-5"><Notice color={RIVAL_RED}
                                    icon={<img src={rivalSrc(guentherFigure(rank), true)} alt="" className="h-10 w-10 object-contain" />}
                                    title={street.guenther.length === 1 ? `${street.guenther[0].name} hat neben ${street.guenther[0].against} eröffnet` : `Günther hat ${street.guenther.length} Läden in deiner Straße`}
                                    text={street.guenther.length === 1 ? `Er klaut ${street.guenther[0].against} ${Math.round(street.guenther[0].steal * 100)} % der Gäste – bis du ihn im Duell schlägst.`
                                        : "Jeder klaut dem Lokal daneben Gäste. Schlag ihn Laden für Laden im Duell."}
                                    onClick={() => setRivalSheet(street.guenther[0].id)} /></div>}
                                {street.event && <EventCard event={street.event} euroBalance={street.euro} busy={deciding} onDecide={decide} />}

                                <AnimatePresence initial={false}>
                                    {waiting >= 1 && <motion.button key="collect" data-collect-all="" type="button" onClick={collectAll} disabled={collecting}
                                        initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -6 }} whileTap={{ scale: 0.97 }}
                                        className="mt-6 flex min-h-14 w-full items-center justify-center gap-2.5 rounded-full bg-[linear-gradient(135deg,#d99a1e,#f6c445)] px-6 text-[15px] font-bold text-[#2a1a05] shadow-[0_14px_34px_-12px_#f0b429] disabled:opacity-70">
                                        <Coin size={22} />{restaurants.filter((restaurant) => Math.floor(liveCash(restaurant, loadedAt, now)) >= 1).length > 1 ? "Alle Kassen leeren" : "Kasse leeren"}
                                        <span className="tabular-nums opacity-80">· {euro(waiting)}</span>
                                    </motion.button>}
                                </AnimatePresence>

                                {free > 0 && <section className="mt-9" data-tut="neues-restaurant">
                                    <SectionTitle icon={<Plus size={20} className="text-r-gold" aria-hidden="true" />} aside={`${free} ${free === 1 ? "Platz" : "Plätze"} frei`}>Neues Restaurant</SectionTitle>
                                    <p className="mt-1.5 text-sm leading-6 text-r-muted">
                                        Aus einem Drei-Sterne-Gericht wird ein Lokal, das nur dieses Gericht verkauft. Eröffnen kostet {district === "altstadt" ? <Price amount={street.open_price} className="font-semibold text-r-ink" /> : <span className="font-semibold text-r-ink">{euro(4000)}</span>}
                                        {district === "altstadt" && !street.first && ", jeder weitere Platz mehr"}
                                        {street.first ? <>, dazu gibt es {euro(START_CAPITAL)} Startkapital und den ersten Koch gratis.</> : "."}
                                    </p>
                                    {street.eligible.length
                                        ? <ul className="mt-2">{street.eligible.map((dish) => <DishRow key={dish.stage_id} dish={dish} onPick={() => { tick(); setPlace(district === "altstadt" || !here ? null : { key: district, name: here.name, price: 4000, free, flagship: false }); setOpening({ stageId: dish.stage_id }); }} />)}</ul>
                                        : <Notice className="mt-3" icon={<ChefHat size={20} aria-hidden="true" />} title="Noch kein Gericht mit drei Sternen"
                                            text="Ab 80 Punkten an einer Station kommt ein Scout vorbei – und das Gericht kann ein Restaurant werden." />}
                                </section>}

                                {street.star_ranks.length > 0 && <StarRanks ranks={street.star_ranks} />}

                                <HowItWorks open={street.first} />
                            </>}
            </div>
        </motion.div>

        <AnimatePresence>
            {detail && <RestaurantView key={`detail-${detail.id}`} id={detail.id} origin={detail.origin} hireFirst={detail.hire}
                onClose={() => { setDetail(null); load(); }} onChanged={merge} onCook={onCook} notify={notify} />}
            {letter?.inspection && !detail && !opening && <InspectionLetter key={`letter-${letter.id}`} name={letter.name} inspection={letter.inspection} onClose={() => letterSeen(letter.id)} />}
            {(() => {
                const shop = street?.guenther.find((item) => item.id === rivalSheet);
                if (!shop || !street) return null;
                return <GuentherSheet key={`rival-${shop.id}`} shop={shop} rank={rank} onClose={() => setRivalSheet(null)}
                    onDuel={() => {
                        const target = street.restaurants.find((item) => item.id === shop.restaurant_id);
                        if (target) { setRivalSheet(null); onCook(target.world_id, shop.stage_id); }
                    }} />;
            })()}
            {schoolFrom && <SchoolView key="school" origin={schoolFrom} onClose={() => { setSchoolFrom(null); load(); }} onCook={onCook} notify={notify} />}
            {cityFrom && <CityView key="city" origin={cityFrom} onClose={() => { setCityFrom(null); load(); }} onCook={onCook} notify={notify}
                onStreet={(key) => { setDistrict(key); setCityFrom(null); load(); }} />}
            {opening && street && <Opening key="opening" street={street} stageId={opening.stageId} place={place} onClose={() => { setOpening(null); setPlace(null); load(); }} onStreet={apply}
                onDone={(id) => { setOpening(null); setDetail({ id, origin: { x: window.innerWidth / 2, y: window.innerHeight / 3 }, hire: true }); }} />}
        </AnimatePresence>
    </motion.div>;
}

/* ---------------------------------------------------------------- Die Szene */

/** Die Abendstraße: Himmel mit Sternen und Mond, eine Silhouette der Stadt (zieht langsamer mit), die Lokale mit
 *  Laternen dazwischen, freie und gesperrte Plätze, ganz unten der Bürgersteig. */
function Scene({ street, district, rank, now, loadedAt, bubbles, school, onCollect, onOpen, onLot, onRival, onSchool }: {
    street: Street | null; district: string; rank: number; now: number; loadedAt: number; bubbles: React.RefObject<Map<string, HTMLElement>>; school: School | null;
    onCollect: (restaurant: Restaurant, from: Element) => void; onOpen: (restaurant: Restaurant, from: Element) => void; onLot: (flagship?: boolean) => void; onRival: (id: string) => void;
    onSchool: (from: Element) => void;
}) {
    const reduceMotion = useReducedMotion();
    const scroller = useRef<HTMLDivElement>(null);
    const { scrollX } = useScroll({ container: scroller });
    const skyline = useTransform(scrollX, (value) => value * 0.55);
    const altstadt = district === "altstadt";
    const here = street?.districts?.find((item) => item.key === district) ?? null;
    const slots = altstadt ? street?.slots ?? streetSlots(rank) : here?.lots ?? 0;
    const restaurants = (street?.restaurants ?? []).filter((restaurant) => (restaurant.district ?? "altstadt") === district);
    const regular = restaurants.filter((restaurant) => !restaurant.flagship).length;
    const lockedTitle = street?.next_slot?.title ?? null;
    type Lot = { kind: "school" } | { kind: "restaurant"; restaurant: Restaurant } | { kind: "guenther"; shop: GuentherShop } | { kind: "free"; flagship?: boolean } | { kind: "locked"; title: string | null; next: boolean };
    // Günthers Läden stehen direkt neben dem Lokal, dem sie die Gäste wegnehmen.
    const shops = street?.guenther ?? [];
    // Die Kochschule steht fest am Anfang der Straße, sobald die Straße offen ist.
    const lots: Lot[] = [
        ...(altstadt && slots > 0 ? [{ kind: "school" } as Lot] : []),
        ...restaurants.flatMap((restaurant): Lot[] => {
            const shop = shops.find((item) => item.restaurant_id === restaurant.id);
            return shop ? [{ kind: "restaurant", restaurant }, { kind: "guenther", shop }] : [{ kind: "restaurant", restaurant }];
        }),
        ...Array.from({ length: Math.max(0, slots - regular) }, (): Lot => ({ kind: "free" })),
        ...(here?.flagship_lot ? [{ kind: "free", flagship: true } as Lot] : []),
        ...(altstadt ? Array.from({ length: Math.max(0, STREET_LOTS - Math.max(slots, restaurants.length)) }, (_, index): Lot => ({ kind: "locked", title: index === 0 ? lockedTitle ?? lotTitle(rank) : null, next: index === 0 })) : []),
    ];
    const width = 48 + lots.reduce((sum, lot) => sum + LOT_WIDTH[lot.kind], 0) + (lots.length - 1) * LOT_WIDTH.lamp;

    return <><div className="relative h-[330px] overflow-hidden">
        <Stars />
        <div ref={scroller} className="absolute inset-0 overflow-x-auto overflow-y-hidden overscroll-x-contain [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
            <div className="relative h-full" style={{ width: Math.max(width, 390), minWidth: "100%" }}>
                <motion.div className="pointer-events-none absolute bottom-[56px] left-0 h-[150px]" style={{ x: reduceMotion ? 0 : skyline, width: Math.max(width, 390) + 200 }}><Skyline /></motion.div>
                <Pavement />
                <div className="absolute bottom-1 left-6 flex items-end">
                    {lots.map((lot, index) => <div key={lot.kind === "restaurant" ? lot.restaurant.id : `${lot.kind}-${index}`} className="flex items-end">
                        {index > 0 && <Lamp index={index} />}
                        {lot.kind === "school" ? <SchoolLot school={school} onOpen={onSchool} />
                            : lot.kind === "restaurant"
                            ? <RestaurantLot restaurant={lot.restaurant} cash={Math.floor(liveCash(lot.restaurant, loadedAt, now))} index={index} bubbles={bubbles} onCollect={onCollect} onOpen={onOpen} />
                            : lot.kind === "guenther" ? <GuentherLot shop={lot.shop} rank={rank} onOpen={() => onRival(lot.shop.id)} />
                            : lot.kind === "free" ? <FreeLot flagship={lot.flagship} onClick={() => onLot(lot.flagship)} /> : <LockedLot title={lot.title} />}
                    </div>)}
                </div>
            </div>
        </div>
    </div>
    {(slots > 0 || !altstadt) && <StreetPlan lots={lots.map((lot) => lot.kind === "restaurant" ? { kind: lot.kind, emoji: lot.restaurant.emoji, label: lot.restaurant.name || "Neues Restaurant" }
        : lot.kind === "guenther" ? { kind: lot.kind, emoji: "", label: lot.shop.name } : { kind: lot.kind, emoji: "", label: lot.kind === "school" ? "Kochschule" : lot.kind === "free" ? "Freier Platz" : "Gesperrter Platz" })}
        total={Math.max(width, 390)} scroller={scroller} scrollX={scrollX} />}
    </>;
}

type PlanLot = { kind: "school" | "restaurant" | "guenther" | "free" | "locked"; emoji: string; label: string };

/** Der Straßenplan unter der Szene: jedes Haus als kleines Zeichen in einer Leiste, der sichtbare Teil eingerahmt.
 *  Antippen fährt die Straße dorthin. */
function StreetPlan({ lots, total, scroller, scrollX }: {
    lots: PlanLot[]; total: number; scroller: React.RefObject<HTMLDivElement | null>; scrollX: ReturnType<typeof useScroll>["scrollX"];
}) {
    const [view, setView] = useState(390);
    useEffect(() => {
        const element = scroller.current;
        if (!element) return;
        const observer = new ResizeObserver(() => setView(element.clientWidth));
        observer.observe(element);
        return () => observer.disconnect();
    }, [scroller]);
    // Wo jedes Haus in der Szene steht (wie dort gelegt: 24 px Rand, Laternen dazwischen).
    const spots = lots.reduce<{ left: number; width: number }[]>((list, lot, index) => {
        const left = index === 0 ? 24 : list[index - 1].left + list[index - 1].width + LOT_WIDTH.lamp;
        return [...list, { left, width: LOT_WIDTH[lot.kind] }];
    }, []);
    const frameLeft = useTransform(scrollX, (value) => `${(value / total) * 100}%`);
    if (view >= total - 4) return null;
    function go(index: number) {
        tick();
        const spot = spots[index];
        scroller.current?.scrollTo({ left: Math.max(0, spot.left + spot.width / 2 - view / 2), behavior: "smooth" });
    }
    return <nav aria-label="Straßenplan" className="mx-auto mt-1 max-w-md px-5">
        <div className="relative h-11 rounded-full border border-r-line/80 bg-r-bg/70 backdrop-blur">
            <motion.span aria-hidden="true" className="absolute inset-y-1 rounded-full border border-r-gold/60 bg-r-gold/10 shadow-[0_0_14px_rgba(240,180,41,0.25)]"
                style={{ left: frameLeft, width: `${(view / total) * 100}%` }} />
            {lots.map((lot, index) => <button key={`${lot.kind}-${index}`} type="button" onClick={() => go(index)} aria-label={`Zu: ${lot.label}`}
                className="absolute inset-y-0 grid place-items-center" style={{ left: `${(spots[index].left / total) * 100}%`, width: `${(spots[index].width / total) * 100}%` }}>
                {lot.kind === "school" ? <GraduationCap size={16} className="text-r-gold" aria-hidden="true" />
                    : lot.kind === "restaurant" ? <span className="text-[15px] leading-none" aria-hidden="true">{lot.emoji}</span>
                    : lot.kind === "guenther" ? <Swords size={14} style={{ color: RIVAL_RED }} aria-hidden="true" />
                    : lot.kind === "free" ? <Plus size={14} className="text-r-gold/80" aria-hidden="true" />
                    : <Lock size={12} className="text-r-muted/60" aria-hidden="true" />}
            </button>)}
        </div>
    </nav>;
}

function lotTitle(rank: number) {
    const next = nextLotRank(rank);
    return next === null ? null : ["Küchenhilfe", "Lehrling", "Lehrling", "Lehrling", "Jungkoch", "Demi-Chef", "Chef de Partie", "Sous-Chef", "Küchenchef", "Küchenmeister", "Ein Stern"][next] ?? null;
}

const STAR_POINTS = [[8, 12], [17, 30], [26, 8], [38, 22], [47, 6], [58, 28], [66, 14], [77, 9], [86, 26], [93, 15], [12, 42], [72, 38]] as const;

function Stars() {
    const reduceMotion = useReducedMotion();
    return <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 top-0 h-[130px]">
        {STAR_POINTS.map(([x, y], index) => <motion.span key={index} className="absolute block rounded-full bg-[#fff6d8]"
            style={{ left: `${x}%`, top: `${y}%`, width: index % 3 ? 2 : 3, height: index % 3 ? 2 : 3 }}
            animate={reduceMotion ? { opacity: 0.6 } : { opacity: [0.25, 0.9, 0.25] }} transition={{ duration: 2.4 + (index % 4) * 0.7, repeat: Infinity, delay: index * 0.3 }} />)}
        {/* Mondsichel */}
        <span className="absolute top-[14px] right-[22px] block h-9 w-9 rounded-full shadow-[inset_-9px_-3px_0_0_#ffe9b0] [filter:drop-shadow(0_0_12px_rgba(255,226,160,0.45))]" />
    </div>;
}

/** Die Stadt dahinter: dunkle Häuser mit ein paar warmen Fenstern. */
function Skyline() {
    const houses = [[0, 70, 46], [46, 104, 38], [84, 58, 52], [136, 124, 34], [170, 82, 60], [230, 64, 40], [270, 112, 46], [316, 76, 54], [370, 96, 36], [406, 60, 58], [464, 130, 30], [494, 84, 50], [544, 70, 44], [588, 108, 40], [628, 62, 56], [684, 92, 42], [726, 120, 36], [762, 74, 54], [816, 100, 44], [860, 66, 50], [910, 116, 38], [948, 80, 56], [1004, 96, 42], [1046, 64, 48]] as const;
    return <svg className="h-full w-full" preserveAspectRatio="xMinYMax slice" viewBox="0 0 1100 150" aria-hidden="true">
        {houses.map(([x, height, width], index) => <g key={index}>
            <rect x={x} y={150 - height} width={width} height={height} fill={index % 2 ? "#1f1620" : "#251a22"} />
            {index % 3 === 0 && <rect x={x + width / 2 - 6} y={150 - height - 10} width="4" height="12" fill="#1f1620" />}
            {Array.from({ length: Math.floor(height / 26) }, (_, row) => [0, 1].map((column) => (index + row + column) % 3 === 0
                ? <rect key={`${row}-${column}`} x={x + 8 + column * (width - 22)} y={150 - height + 12 + row * 24} width="6" height="8" rx="1" fill="#f6b85a" fillOpacity={0.35 + ((index + row) % 3) * 0.15} />
                : null))}
        </g>)}
    </svg>;
}

function Pavement() {
    return <div aria-hidden="true" className="absolute inset-x-0 bottom-0 h-[58px]">
        <div className="absolute inset-x-0 top-0 h-[3px] bg-[#5a4232]" />
        <div className="absolute inset-x-0 top-[3px] bottom-0 bg-[linear-gradient(to_bottom,#33251b,#1e150f)] [background-image:repeating-linear-gradient(90deg,transparent_0_54px,rgba(255,255,255,0.045)_54px_56px),linear-gradient(to_bottom,#33251b,#1e150f)]" />
    </div>;
}

function Lamp({ index }: { index: number }) {
    const reduceMotion = useReducedMotion();
    return <span aria-hidden="true" className="relative mb-[34px] block h-[150px] shrink-0" style={{ width: LOT_WIDTH.lamp }}>
        <span className="absolute bottom-[-26px] left-1/2 block h-[24px] w-[96px] -translate-x-1/2 rounded-[50%] bg-[radial-gradient(ellipse,rgba(255,190,90,0.3),transparent_70%)]" />
        <span className="absolute bottom-0 left-1/2 block h-full w-[3px] -translate-x-1/2 rounded-full bg-[#46342a]" />
        <span className="absolute -top-1 left-1/2 block h-[11px] w-[18px] -translate-x-1/2 rounded-t-full bg-[#5a4334]" />
        <motion.span className="absolute top-[6px] left-1/2 block h-[8px] w-[8px] -translate-x-1/2 rounded-full bg-[#ffd27a] shadow-[0_0_16px_7px_rgba(255,190,90,0.5)]"
            animate={reduceMotion ? undefined : { opacity: [1, 1, 0.55, 1, 1] }} transition={{ duration: 5 + index * 1.7, repeat: Infinity, times: [0, 0.8, 0.83, 0.86, 1] }} />
    </span>;
}

function RestaurantLot({ restaurant, cash, index, bubbles, onCollect, onOpen }: {
    restaurant: Restaurant; cash: number; index: number; bubbles: React.RefObject<Map<string, HTMLElement>>;
    onCollect: (restaurant: Restaurant, from: Element) => void; onOpen: (restaurant: Restaurant, from: Element) => void;
}) {
    const ready = restaurant.phase === "ready";
    const full = ready && cash >= restaurant.cap * 0.98 && restaurant.cap > 0;
    const walkers = ready && restaurant.rates.guests > 0 ? Math.min(3, Math.ceil(restaurant.rates.guests / 6)) : 0;
    return <div className="relative flex shrink-0 flex-col items-center" style={{ width: LOT_WIDTH.restaurant }}>
        <AnimatePresence>
            {ready && cash >= 1 && <CoinBubble key="coin" amount={cash} full={full} register={(element) => { if (element) bubbles.current.set(restaurant.id, element); else bubbles.current.delete(restaurant.id); }}
                onCollect={(from) => onCollect(restaurant, from)} />}
        </AnimatePresence>
        <motion.button type="button" onClick={(event) => onOpen(restaurant, event.currentTarget)} whileTap={{ scale: 0.95 }}
            aria-label={`${restaurant.name || "Neues Restaurant"} öffnen`} className="relative">
            <Storefront restaurant={restaurant} size={190} />
        </motion.button>
        <Walkers count={walkers} seed={index} />
        <span className="block h-[34px] w-full px-2 text-center">
            <span className="flex items-center justify-center gap-1 truncate text-[13px] leading-4 font-semibold text-r-ink">
                {restaurant.michelin > 0 && <MichelinStars count={restaurant.michelin} size={11} />}{ready ? restaurant.name : "Wird gebaut …"}
            </span>
            <span className="block truncate text-[11px] leading-4 text-r-muted">{restaurant.upgrade ? `Umbau zum ${restaurant.upgrade.name}` : ready ? `${restaurant.level_name} · ${restaurant.rates.guests.toLocaleString("de-DE", { maximumFractionDigits: 0 })} Gäste/Std.` : restaurant.dish}</span>
        </span>
    </div>;
}

/** Münzen über einer Kasse: antippen sammelt ein. Ist die Kasse voll, hüpft die Münze und glüht. */
function CoinBubble({ amount, full, register, onCollect }: { amount: number; full: boolean; register: (element: HTMLElement | null) => void; onCollect: (from: Element) => void }) {
    const reduceMotion = useReducedMotion();
    return <span className="absolute top-0 left-1/2 z-10 -translate-x-1/2">
        <motion.button ref={register} type="button" onClick={(event) => { event.stopPropagation(); onCollect(event.currentTarget); }} aria-label={`${amount} € einsammeln`}
            className="relative flex min-h-11 min-w-11 flex-col items-center"
            initial={{ scale: 0.5, opacity: 0, y: 10 }} exit={{ scale: 0.5, opacity: 0 }}
            animate={full && !reduceMotion ? { scale: 1, opacity: 1, y: [0, -9, 0] } : { scale: 1, opacity: 1, y: 0 }}
            transition={full ? { y: { duration: 0.9, repeat: Infinity, ease: "easeInOut" }, scale: { type: "spring", stiffness: 500, damping: 15 } } : { type: "spring", stiffness: 500, damping: 15 }}
            whileTap={{ scale: 0.85 }}>
            {full && <motion.span aria-hidden="true" className="absolute top-0 left-1/2 h-12 w-12 -translate-x-1/2 rounded-full bg-[radial-gradient(circle,rgba(246,196,69,0.55),transparent_70%)]"
                animate={reduceMotion ? undefined : { scale: [0.9, 1.3, 0.9], opacity: [0.7, 1, 0.7] }} transition={{ duration: 1.4, repeat: Infinity }} />}
            <span className="relative drop-shadow-[0_4px_10px_rgba(0,0,0,0.5)]"><Coin size={full ? 32 : 26} /></span>
            <span className="relative mt-0.5 text-[12px] leading-none font-bold text-[#ffe6a3] tabular-nums [text-shadow:0_1px_3px_rgba(0,0,0,0.9)]">{euro(amount)}</span>
        </motion.button>
    </span>;
}

const WALKER_COLORS = ["#c7543a", "#3f7d6e", "#d9a24a", "#6a5aa8", "#b5487a", "#4f86b8"];

/** Kleine Gäste, die über den Bürgersteig zur Tür gehen. */
function Walkers({ count, seed }: { count: number; seed: number }) {
    const reduceMotion = useReducedMotion();
    if (!count || reduceMotion) return null;
    return <span aria-hidden="true" className="pointer-events-none absolute bottom-[22px] left-0 h-5 w-full">
        {Array.from({ length: count }, (_, index) => {
            const duration = 7 + ((seed * 7 + index * 3) % 4);
            const scale = 0.85 + ((seed + index) % 3) * 0.12;
            return <motion.span key={index} className="absolute bottom-0 left-0 block" style={{ scale }}
                initial={{ x: -96, opacity: 0 }} animate={{ x: [-96, 94], opacity: [0, 1, 1, 0] }}
                transition={{ duration, delay: index * 2.4 + (seed % 3) * 0.8, repeat: Infinity, repeatDelay: 1.2 + index, times: [0, 0.12, 0.86, 1], ease: "linear" }}>
                <motion.span className="block" animate={{ y: [0, -1.5, 0] }} transition={{ duration: 0.42, repeat: Infinity }}>
                    <span className="mx-auto block h-[7px] w-[7px] rounded-full bg-[#f1d3b3]" />
                    <span className="mt-px block h-[11px] w-[9px] rounded-t-[5px] rounded-b-[2px]" style={{ background: WALKER_COLORS[(seed * 2 + index) % WALKER_COLORS.length] }} />
                </motion.span>
            </motion.span>;
        })}
    </span>;
}

/** Ein freier Platz: gestrichelter Umriss hinter einem kleinen Zaun, ein Plus, das atmet. */
function FreeLot({ onClick, flagship = false }: { onClick: () => void; flagship?: boolean }) {
    const reduceMotion = useReducedMotion();
    return <motion.button type="button" data-tut="freier-platz" onClick={onClick} whileTap={{ scale: 0.95 }} className="flex shrink-0 flex-col items-center" style={{ width: LOT_WIDTH.free }} aria-label={flagship ? "Platz fürs Flaggschiff – eröffnen" : "Freier Platz – Restaurant eröffnen"}>
        <span className="relative block h-[150px] w-[130px]">
            <span className="absolute inset-x-2 bottom-3 top-6 rounded-t-[1.6rem] rounded-b-md border-2 border-dashed border-r-gold/45 bg-[#1c140e]/85" />
            <motion.span className="absolute top-[42%] left-1/2 grid h-12 w-12 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full bg-r-gold/15 text-r-gold shadow-[0_0_24px_rgba(240,180,41,0.35)]"
                animate={reduceMotion ? undefined : { scale: [1, 1.1, 1] }} transition={{ duration: 2.2, repeat: Infinity, ease: "easeInOut" }}>
                <Plus size={24} strokeWidth={2.4} aria-hidden="true" />
            </motion.span>
            <span className="absolute inset-x-0 bottom-0 h-[16px] [background:repeating-linear-gradient(90deg,#8a6a4a_0_4px,transparent_4px_11px)] [mask-image:linear-gradient(to_bottom,black,black)]" />
            <span className="absolute inset-x-0 bottom-[10px] h-[2px] bg-[#8a6a4a]" />
        </span>
        <span className="block h-[34px] text-center">
            <span className="block text-[13px] leading-4 font-semibold text-r-gold">{flagship ? "Flaggschiff" : "Freier Platz"}</span>
            <span className="block text-[11px] leading-4 text-r-muted">{flagship ? "Aus einer Goldkarte" : "Eröffnen"}</span>
        </span>
    </motion.button>;
}

function LockedLot({ title }: { title: string | null }) {
    return <div className="flex shrink-0 flex-col items-center" style={{ width: LOT_WIDTH.locked }}>
        <span className="relative mb-0 block h-[150px] w-[108px]">
            <span className="absolute inset-x-1 bottom-0 top-8 rounded-t-[2.2rem] bg-[linear-gradient(to_bottom,#271d16,#17100b)] shadow-[inset_0_2px_0_rgba(255,255,255,0.05),0_-6px_18px_rgba(0,0,0,0.35)]" />
            <span className="absolute top-[58%] left-1/2 -translate-x-1/2 -translate-y-1/2 text-r-muted/70"><Lock size={20} aria-hidden="true" /></span>
        </span>
        <span className="block h-[34px] px-1 text-center text-[11px] leading-4 text-r-muted">{title ? <>Ab {title}</> : ""}</span>
    </div>;
}

function MilestoneBar({ total, goal }: { total: number; goal: number }) {
    return <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-r-line">
        <motion.div className="h-full rounded-full bg-[linear-gradient(90deg,#d99a1e,#f6c445)] shadow-[0_0_10px_rgba(246,196,69,0.6)]" initial={{ width: 0 }}
            animate={{ width: `${Math.max(3, Math.min(100, (total / goal) * 100))}%` }} transition={{ duration: 1, ease }} />
    </div>;
}

function DishRow({ dish, onPick }: { dish: EligibleDish; onPick: () => void }) {
    return <li className="border-b border-r-line/70 last:border-b-0">
        <button type="button" onClick={onPick} className="flex w-full items-center gap-3.5 py-3 text-left transition active:opacity-70">
            <span className="block h-14 w-14 shrink-0 overflow-hidden rounded-full shadow-[0_8px_18px_-10px_rgba(0,0,0,0.8)]"><Plate emoji={dish.emoji} image={dish.image} size={56} /></span>
            <span className="min-w-0 flex-1">
                <span className="block truncate text-[15px] font-semibold text-r-ink">{dish.title}</span>
                <span className="block truncate text-sm text-r-muted">{dish.world} · <span className="font-semibold text-r-gold tabular-nums">{dish.score}</span> Punkte</span>
            </span>
            <ChevronRight size={18} className="shrink-0 text-r-gold" aria-hidden="true" />
        </button>
    </li>;
}

/** Vor der Gesellenprüfung: worauf man sich freuen kann. */
function Locked({ street }: { street: Street }) {
    return <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.5, ease }}>
        <p className="font-display text-[1.6rem] leading-tight font-semibold text-r-ink">Deine Straße öffnet mit der Gesellenprüfung.</p>
        <p className="mt-2 text-[15px] leading-7 text-r-muted">
            Als Jungkoch eröffnest du hier dein erstes Restaurant – mit einem Gericht, das du mit drei Sternen gekocht hast. Es verkauft nur dieses eine Gericht, dein Team kocht es so gut wie du, und die Kasse füllt sich, während du weiterlernst.
        </p>
        {street.next_slot?.title && <MetaLine className="mt-3" items={[`Erster Platz ab ${street.next_slot.title}`, `bis zu ${STREET_LOTS} Restaurants`]} />}
        <HowItWorks open />
    </motion.div>;
}

/** Die Sterne-Ränge: Sie hängen an den Restaurants. Je Rang, was er braucht, und wie weit man ist. */
function StarRanks({ ranks }: { ranks: StarRank[] }) {
    return <section className="mt-10">
        <SectionTitle icon={<MichelinStars count={1} size={18} />}>Die Sterne-Ränge</SectionTitle>
        <p className="mt-1.5 text-sm leading-6 text-r-muted">Die drei höchsten Ränge verdienst du mit deinen Restaurants – der Inspektor kommt unangekündigt, sobald ein Lokal gut genug läuft. Die XP brauchst du trotzdem.</p>
        <ul className="mt-2">
            {ranks.map((rank) => <li key={rank.rank} className="flex items-start gap-3 border-b border-r-line/60 py-3 last:border-b-0">
                <span className={`mt-0.5 w-14 shrink-0 ${rank.done ? "" : "opacity-40 grayscale"}`}><MichelinStars count={rank.rank - 9} size={14} className="justify-start" /></span>
                <span className="min-w-0 flex-1">
                    <span className={`block text-[15px] font-semibold ${rank.done ? "text-r-gold" : "text-r-ink"}`}>{rank.title}{rank.done ? " – geschafft" : ""}</span>
                    <span className="block text-sm leading-5 text-r-muted">{STAR_RANK_TEXT[rank.rank]}</span>
                    {!rank.done && <span className="mt-0.5 block text-xs text-r-muted/80">Bestes Lokal: {rank.best} {rank.best === 1 ? "Stern" : "Sterne"}{rank.running ? ` · gut laufend: ${Math.min(rank.count, rank.running)} von ${rank.running}` : ""}</span>}
                </span>
            </li>)}
        </ul>
    </section>;
}

const HOW: { icon: ReactNode; text: string }[] = [
    { icon: <Coin size={18} />, text: "Die Kasse jedes Lokals füllt sich von allein, höchstens acht Stunden lang. Einmal am Tag leeren reicht." },
    { icon: <ChefHat size={18} className="text-r-accent" aria-hidden="true" />, text: "Dein Team kocht dein Gericht so gut, wie du es gekocht hast. Nach drei Wochen lässt es langsam nach – koch es nochmal, dann gilt dein neues Ergebnis." },
    { icon: <Users size={18} className="text-r-gold" aria-hidden="true" />, text: "Köche, Service und Spüler stellst du selbst ein. Jeden Tag stellen sich andere Leute vor – jede Person gibt es nur einmal." },
    { icon: <Hammer size={18} className="text-[#5fb0d8]" aria-hidden="true" />, text: "Mit dem Geld baust du aus: vom Imbiss übers Bistro bis zum Gourmet-Restaurant." },
    { icon: <SaffronIcon size={18} />, text: "Wer viel einnimmt, bekommt Safran: bei 1.000 €, 10.000 € und 100.000 €." },
];

function HowItWorks({ open }: { open: boolean }) {
    return <details className="group mt-10" open={open}>
        <summary className="flex cursor-pointer list-none items-center justify-between gap-3 [&::-webkit-details-marker]:hidden">
            <span className="font-display text-[1.35rem] font-semibold text-r-ink">So läuft deine Straße</span>
            <ChevronRight size={18} className="text-r-muted transition group-open:rotate-90" aria-hidden="true" />
        </summary>
        <ul className="mt-2">
            {HOW.map((item, index) => <li key={index} className="flex items-start gap-3 border-b border-r-line/60 py-3 last:border-b-0">
                <span className="mt-0.5 shrink-0">{item.icon}</span>
                <span className="text-sm leading-6 text-r-muted">{item.text}</span>
            </li>)}
        </ul>
    </details>;
}

/* ---------------------------------------------------------------- In der Verkostung */

/** Nach drei Sternen: Ein Scout hat probiert und würde das Gericht auf die Karte setzen. */
export function ScoutCard({ offer }: { offer: ScoutOffer }) {
    const open = useContext(StreetLink);
    const reduceMotion = useReducedMotion();
    return <motion.section data-follow initial={{ opacity: 0, y: 18 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.5, ease }}
        className="relative mt-9 overflow-hidden border-t border-r-line/70 pt-7">
        <div className="flex items-start gap-4">
            <motion.span className="relative grid h-14 w-14 shrink-0 place-items-center rounded-full bg-[radial-gradient(circle_at_35%_30%,#ffe08a,#c98a12_75%)] text-[#3a2404] shadow-[0_10px_26px_-8px_rgba(240,180,41,0.8)]"
                initial={reduceMotion ? false : { rotate: -20, scale: 0.5 }} animate={{ rotate: 0, scale: 1 }} transition={{ type: "spring", stiffness: 300, damping: 14, delay: 0.2 }}>
                <Store size={26} aria-hidden="true" />
            </motion.span>
            <div className="min-w-0">
                <p className="text-sm font-medium text-r-muted">Ein Gastro-Scout hat mitprobiert</p>
                <p className="font-display text-[1.45rem] leading-tight font-semibold text-r-ink">„Das würde ich auf jede Karte setzen.“</p>
                <p className="mt-2 text-sm leading-6 text-r-muted">Mit drei Sternen kann aus diesem Gericht ein eigenes Restaurant werden. Eröffnen kostet <Price amount={offer.price} className="font-semibold text-r-ink" />.</p>
            </div>
        </div>
        {open && <motion.button type="button" whileTap={{ scale: 0.97 }} onClick={(event) => { tick(); open({ stageId: offer.stage_id }, event.currentTarget); }}
            className="mt-5 flex min-h-12 w-full items-center justify-center gap-2 rounded-full border border-r-gold/60 text-[15px] font-bold text-r-gold transition active:bg-r-gold/10">
            <Store size={17} aria-hidden="true" />Zur Straße<ChevronRight size={17} aria-hidden="true" />
        </motion.button>}
    </motion.section>;
}

/** Das Gericht eines eigenen Lokals nachgekocht: Das Team übernimmt den neuen Standard, und der Chef ist 24 Stunden da. */
/* ---------------------------------------------------------------- 9b: Ereignisse und Günther gegenüber */

/** Das Ereignis des Tages: wer oder was, in welchem Lokal, zwei Antworten als Zeilen; danach die Folge. */
function EventCard({ event, euroBalance, busy, onDecide }: { event: StreetEvent; euroBalance: number; busy: boolean; onDecide: (choice: number) => void }) {
    const reduceMotion = useReducedMotion();
    return <motion.section data-tut="ereignis" className="mt-7 border-t border-r-line/70 pt-6" initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.45, ease }}>
        <div className="flex items-start gap-4">
            <motion.span className="shrink-0" initial={reduceMotion ? false : { scale: 0.4, rotate: -14 }} animate={{ scale: 1, rotate: 0 }} transition={{ type: "spring", stiffness: 380, damping: 14, delay: 0.15 }}>
                <EventFigure event={event} />
            </motion.span>
            <div className="min-w-0">
                <p className="text-sm text-r-muted">Heute in {event.restaurant}</p>
                <p className="font-display text-[1.35rem] leading-tight font-semibold text-r-ink">{event.title}</p>
                <p className="mt-1.5 text-sm leading-6 text-r-muted">{event.text}</p>
            </div>
        </div>
        <AnimatePresence mode="wait" initial={false}>
            {event.status === "open"
                ? <motion.div key="options" exit={{ opacity: 0, y: -6 }} className="mt-4 border-t border-r-line/60">
                    {event.options.map((option, index) => {
                        const short = option.cost > euroBalance;
                        return <button key={option.label} type="button" disabled={busy || short} onClick={() => onDecide(index)}
                            className="flex min-h-16 w-full items-center gap-3 border-b border-r-line/60 py-3 text-left transition active:opacity-60 disabled:opacity-50">
                            <span className="min-w-0 flex-1">
                                <span className="block text-[15px] font-semibold text-r-ink">{option.label}</span>
                                <span className="block text-sm text-r-muted">{short ? `Dir fehlen noch ${euro(option.cost - euroBalance)}` : option.hint}</span>
                            </span>
                            {option.cost > 0 && <span className="flex shrink-0 items-center gap-1 text-sm font-semibold text-r-ink tabular-nums"><Coin size={16} />{option.cost}</span>}
                            {busy ? <LoaderCircle size={17} className="shrink-0 animate-spin text-r-muted" aria-hidden="true" /> : <ChevronRight size={17} className="shrink-0 text-r-muted" aria-hidden="true" />}
                        </button>;
                    })}
                </motion.div>
                : <motion.p key="outcome" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} className="mt-4 flex items-start gap-2.5 border-l-[3px] border-r-gold/70 pl-3 text-[15px] leading-6 text-r-ink">
                    <Check size={17} className="mt-1 shrink-0 text-r-gold" aria-hidden="true" />
                    <span><span className="font-semibold">{event.options[event.choice ?? 0]?.label}.</span> {event.outcome}</span>
                </motion.p>}
        </AnimatePresence>
    </motion.section>;
}

function EventFigure({ event }: { event: StreetEvent }) {
    if (event.figure === "staff" && event.person) return <StaffPortrait person={{ key: event.person, name: event.title, role: "koch" }} size={60} className="ring-2 ring-r-gold/50" />;
    if (event.figure === "bus") return <span className="grid h-[60px] w-[60px] place-items-center rounded-full bg-[radial-gradient(circle_at_35%_30%,#ffe08a,#c98a12_75%)] text-[#3a2404] shadow-[0_10px_24px_-8px_rgba(240,180,41,0.8)]"><Bus size={28} aria-hidden="true" /></span>;
    return <VisitorIcon visitKey={event.figure as VisitKey} size={60} className="ring-2" />;
}

/** Günthers Laden in der Straße: seine Ladenfront in rotem Neonlicht, davor er selbst, die Arme verschränkt. */
function GuentherLot({ shop, rank, onOpen }: { shop: GuentherShop; rank: number; onOpen: () => void }) {
    const reduceMotion = useReducedMotion();
    const front = { image: shop.image, image_pending: shop.image_phase === "pending", phase: "ready" as const, upgrade: null, emoji: "😤", rates: { guests: 1 } as Restaurant["rates"] };
    return <motion.button type="button" onClick={onOpen} whileTap={{ scale: 0.95 }} className="relative flex shrink-0 flex-col items-center" style={{ width: LOT_WIDTH.guenther }} aria-label={`${shop.name} – Günther neben ${shop.against}`}>
        <span aria-hidden="true" className="absolute inset-x-6 top-10 bottom-16 rounded-full blur-2xl" style={{ background: `radial-gradient(circle, ${RIVAL_RED}, transparent 70%)`, opacity: 0.45 }} />
        <span className="relative"><Storefront restaurant={front} size={190} /></span>
        <motion.img src={rivalSrc(guentherFigure(rank), true)} alt="" draggable={false} className="absolute right-0 bottom-[30px] h-[92px] w-[92px] object-contain drop-shadow-[0_6px_10px_rgba(0,0,0,0.6)]"
            animate={reduceMotion ? undefined : { y: [0, -3, 0], rotate: [0, -2, 0] }} transition={{ duration: 2.4, repeat: Infinity, ease: "easeInOut" }} />
        <span className="block h-[34px] w-full px-2 text-center">
            <span className="block truncate text-[13px] leading-4 font-semibold" style={{ color: "#ff8a8a" }}>{shop.name}</span>
            <span className="block truncate text-[11px] leading-4 text-r-muted">klaut {Math.round(shop.steal * 100)} % der Gäste nebenan</span>
        </span>
    </motion.button>;
}

/** Ein Laden von Günther: sein Spruch, was er dem Lokal daneben wegnimmt und wie du ihn los wirst – im echten Duell um dein Gericht. */
function GuentherSheet({ shop, rank, onClose, onDuel }: { shop: GuentherShop; rank: number; onClose: () => void; onDuel: () => void }) {
    return <StreetSheet title={shop.name} onClose={onClose}>
        <div className="flex items-end gap-4">
            <img src={rivalSrc(guentherFigure(rank), true)} alt="" className="h-28 w-28 shrink-0 object-contain drop-shadow-[0_8px_14px_rgba(0,0,0,0.5)]" />
            <div className="min-w-0 pb-2">
                {shop.slogan && <p className="font-display text-lg leading-snug text-r-ink italic">„{shop.slogan}“</p>}
                {shop.line && <p className="mt-2 text-sm leading-6 text-r-muted">Günther ruft über die Straße: <span className="text-r-ink">„{shop.line}“</span></p>}
            </div>
        </div>
        <ul className="mt-5">
            <li className="flex items-start gap-3 border-b border-r-line/60 py-3 text-sm leading-6 text-r-muted"><Store size={17} className="mt-1 shrink-0" style={{ color: RIVAL_RED }} aria-hidden="true" />
                <span>Er verkauft <span className="font-semibold text-r-ink">{shop.dish}</span> – mit <span className="font-semibold text-r-ink">{shop.score} Punkten</span>.</span></li>
            <li className="flex items-start gap-3 border-b border-r-line/60 py-3 text-sm leading-6 text-r-muted"><Users size={17} className="mt-1 shrink-0" style={{ color: RIVAL_RED }} aria-hidden="true" />
                <span>{shop.against} fehlen dadurch <span className="font-semibold text-r-ink">{Math.round(shop.steal * 100)} % der Gäste</span>. Verlierst du ein Duell, werden es mehr.</span></li>
            <li className="flex items-start gap-3 py-3 text-sm leading-6 text-r-muted"><Swords size={17} className="mt-1 shrink-0 text-r-gold" aria-hidden="true" />
                <span>Koch {shop.dish} an der Station mit <span className="font-semibold text-r-ink">mehr als {shop.score} Punkten</span> – dann macht er dicht, und es gibt Safran.</span></li>
        </ul>
        {shop.last && <p className="mt-1 text-xs text-r-muted">Letztes Duell: {shop.last.score} gegen {shop.last.his_score} – {shop.last.outcome === "win" ? "gewonnen" : "verloren"}.</p>}
        <button type="button" onClick={() => { tick(); onDuel(); }}
            className="mt-5 flex min-h-14 w-full items-center justify-center gap-2 rounded-full text-[15px] font-bold text-white shadow-[0_14px_34px_-12px_#e0525a]" style={{ background: `linear-gradient(135deg, #a8232f, ${RIVAL_RED})` }}>
            <Swords size={18} aria-hidden="true" />Zum Duell an den Herd
        </button>
    </StreetSheet>;
}

/** In der Verkostung: das Duell um die Straße – gewonnen macht Günther dicht, verloren klaut er mehr. */
function GuentherDuelResult({ duel }: { duel: NonNullable<ProbeResult["guenther"]> }) {
    const won = duel.outcome === "win";
    useEffect(() => { const timer = window.setTimeout(won ? celebrate : thud, 700); return () => window.clearTimeout(timer); }, [won]);
    return <div className="mt-5 border-t border-r-line/60 pt-5">
        <p className="flex items-center gap-2 text-sm font-medium text-r-muted"><Swords size={15} aria-hidden="true" />Duell gegen {duel.name}</p>
        <p className={`font-display text-[1.6rem] leading-tight font-semibold ${won ? "text-r-gold" : "text-r-exam"}`}>{won ? "Gewonnen – er macht dicht!" : "Verloren."}</p>
        <p className="mt-1 text-sm leading-6 text-r-muted">
            Du <span className="font-semibold text-r-ink tabular-nums">{duel.score}</span>, er <span className="font-semibold text-r-ink tabular-nums">{duel.his_score}</span>.{" "}
            {won ? `Seine Gäste kommen zu dir zurück, dazu +${duel.saffron} Safran.` : `Jetzt klaut er dir ${Math.round(duel.steal * 100)} % der Gäste. Versuch es nochmal!`}
        </p>
    </div>;
}

export function ProbeCard({ result }: { result: ProbeResult }) {
    const better = result.standard > result.before;
    return <motion.section data-follow initial={{ opacity: 0, y: 18 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.5, ease }} className="mt-9 border-t border-r-line/70 pt-7">
        <p className="text-sm font-medium text-r-muted">Probekochen für dein Restaurant</p>
        <p className="flex items-center gap-2 font-display text-[1.45rem] leading-tight font-semibold text-r-ink"><span aria-hidden="true">{result.emoji}</span><span className="min-w-0 truncate">{result.name}</span></p>
        <div className="mt-3 flex items-center gap-3">
            {better && <>
                <span className="font-display text-2xl text-r-muted tabular-nums line-through decoration-2">{result.before}</span>
                <ChevronRight size={18} className="text-r-muted" aria-hidden="true" />
            </>}
            <motion.span className={`font-display text-[2.4rem] leading-none font-semibold tabular-nums ${better ? "text-r-gold" : "text-r-ink"}`}
                initial={{ scale: 0.6, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ type: "spring", stiffness: 400, damping: 14, delay: 0.3 }}>{result.standard}</motion.span>
            <span className="text-sm leading-5 text-r-muted">{better ? "Dein Team kocht jetzt besser." : "Dein Team bleibt bei seinem Standard."}</span>
        </div>
        <p className="mt-3 flex items-start gap-2 text-sm leading-6 text-r-muted">
            <Flame size={16} className="mt-1 shrink-0 text-[#ff7a45]" aria-hidden="true" />
            <span><span className="font-semibold text-r-ink">Der Chef ist da:</span> {result.boost_hours} Stunden lang kommen mehr Gäste – und die drei Wochen, in denen das Team den Standard hält, beginnen von vorn.</span>
        </p>
        {result.guenther && <GuentherDuelResult duel={result.guenther} />}
    </motion.section>;
}
