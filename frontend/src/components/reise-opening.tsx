"use client";

import { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { ChefHat, ChevronRight, Scissors, Sparkles, Users } from "lucide-react";

import { celebrate, success, tick, warn } from "@/lib/haptics";
import { EligibleDish, START_CAPITAL, Street } from "@/lib/reise";
import { reiseApi } from "@/lib/reise-api";
import { BackButton, Burst, CyclingLine, HoldButton, Plate, Stars, ease } from "@/components/reise-ui";
import { Price, SaffronBar, SaffronIcon, useSaffron } from "@/components/reise-saffron";
import { Coin, Storefront, euro } from "@/components/reise-street-ui";

/**
 * Ein Restaurant eröffnen: Gericht wählen, gedrückt halten (Safran je nach Platz), dann die Baustelle, während die KI Name,
 * Schild und Ladenfront macht – und zum Schluss das rote Band, das man selbst durchschneidet.
 */

const SKY = "linear-gradient(to bottom, #15172e 0%, #2a1f38 24%, #3d2629 42%, #24180f 60%, var(--r-bg) 76%)";
const BUILD_LINES = [
    "Die Wände werden gestrichen …", "Das Schild wird gemalt …", "Die Küche wird eingeräumt …", "Die Tische kommen …",
    "Jemand poliert die Gläser …", "Die Markise wird aufgespannt …", "Die Speisekarte wird gedruckt – eine Zeile lang …",
] as const;
const message = (error: unknown) => error instanceof Error ? error.message : "Das hat nicht geklappt. Bitte versuche es erneut.";

type Phase = "pick" | "confirm" | "building" | "ribbon";

/** Wo eröffnet wird (Phase 11): ein Viertel gegen Euro statt Safran, oder das Flaggschiff aus einer Goldkarte. */
export type OpeningPlace = { key: string; name: string; price: number; free: number; flagship: boolean; golds?: EligibleDish[] };

export function Opening({ street, stageId, place = null, onClose, onStreet, onDone }: {
    street: Street; stageId: string | null; place?: OpeningPlace | null; onClose: () => void; onStreet: (street: Street) => void; onDone: (restaurantId: string) => void;
}) {
    const saffron = useSaffron();
    const free = place ? place.free : Math.max(0, street.slots - street.restaurants.filter((item) => (item.district ?? "altstadt") === "altstadt").length);
    const dishes = place?.flagship ? place.golds ?? [] : street.eligible;
    const preset = stageId ? dishes.find((dish) => dish.stage_id === stageId) ?? null : null;
    const [dish, setDish] = useState<EligibleDish | null>(preset);
    const [phase, setPhase] = useState<Phase>(preset && free > 0 ? "confirm" : "pick");
    const [restaurantId, setRestaurantId] = useState<string | null>(null);
    const [error, setError] = useState<string | null>(null);
    const [first] = useState(street.first);
    const [scrolled, setScrolled] = useState(false);
    // Der Scout hat ein Gericht vorgeschlagen, das gerade nicht geht: sagen, warum.
    const [notice] = useState(() => !stageId || preset ? null
        : street.restaurants.some((restaurant) => restaurant.stage_id === stageId) ? "Mit diesem Gericht gibt es schon ein Restaurant."
            : free === 0 ? "In deiner Straße ist gerade kein Platz frei." : null);
    const restaurant = restaurantId ? street.restaurants.find((item) => item.id === restaurantId) ?? null : null;

    async function open() {
        if (!dish) return;
        setPhase("building");
        setError(null);
        try {
            const next = await reiseApi.openRestaurant(dish.stage_id, place?.key ?? "altstadt", place?.flagship ?? false);
            if (!place) saffron.spend(street.open_price, next.saffron);
            onStreet(next);
            setRestaurantId(next.opened ?? null);
            success();
        } catch (caught) {
            warn();
            setError(message(caught));
            setPhase("confirm");
        }
    }

    // Fertig gebaut: sobald das Konzept steht und die Ladenfront da ist (oder nach einer Weile ohne).
    const [patience, setPatience] = useState(false);
    useEffect(() => {
        if (phase !== "building" || !restaurantId) return;
        const timer = window.setTimeout(() => setPatience(true), 75_000);
        return () => window.clearTimeout(timer);
    }, [phase, restaurantId]);
    const built = Boolean(restaurant && restaurant.phase === "ready" && (restaurant.image || !restaurant.image_pending || patience));
    const shown: Phase = phase === "building" && built ? "ribbon" : phase;
    useEffect(() => { if (phase === "building" && built) success(); }, [phase, built]);

    return <motion.div className="fixed inset-0 z-[64] overflow-y-auto overscroll-contain" style={{ background: SKY }} role="dialog" aria-modal="true" aria-label="Neues Restaurant"
        onScroll={(event) => setScrolled(event.currentTarget.scrollTop > 12)}
        initial={{ opacity: 0, y: 40 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: 40 }} transition={{ duration: 0.4, ease }}>
        <div className={`sticky top-0 z-20 flex items-center gap-3 border-b px-4 pt-[calc(0.75rem+env(safe-area-inset-top))] pb-2 transition-[background-color,border-color,backdrop-filter] duration-300 ${scrolled ? "border-r-line bg-r-bg/85 backdrop-blur-xl" : "border-transparent"}`}>
            <BackButton onClose={shown === "confirm" && !preset ? () => { tick(); setPhase("pick"); } : onClose} label={shown === "confirm" && !preset ? "Zurück zur Auswahl" : "Zurück zur Straße"} />
            <span className="flex-1" />
            <SaffronBar />
        </div>
        <div className="mx-auto flex min-h-[calc(100%-4.5rem)] max-w-xl flex-col px-5 pb-[calc(2rem+env(safe-area-inset-bottom))]">
            <AnimatePresence mode="wait">
                {shown === "pick" && <motion.div key="pick" initial={{ opacity: 0, x: -20 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -20 }} transition={{ duration: 0.3 }}>
                    <h1 className="mt-2 font-display text-[2rem] leading-tight font-semibold text-r-ink">{place?.flagship ? "Welche Goldkarte führt dein Flaggschiff an?" : `Welches Gericht bekommt ein Restaurant${place ? ` in ${place.name}` : ""}?`}</h1>
                    <p className="mt-2 text-sm leading-6 text-r-muted">{place?.flagship ? "Deine Meisterstücke aus der Kochschule. Auf seine Karte kommen nur Goldkarten." : "Alle deine Gerichte mit drei Sternen. Das Lokal verkauft nur dieses eine – und dein Team kocht es so gut wie du."}</p>
                    {notice && <p className="mt-3 text-sm font-semibold text-r-exam">{notice}</p>}
                    {free === 0
                        ? <p className="mt-6 font-display text-xl text-r-ink">Erst mit dem nächsten Rang wird ein Platz frei.</p>
                        : <ul className="mt-4">
                            {dishes.map((item) => <li key={item.stage_id} className="border-b border-r-line/70 last:border-b-0">
                                <button type="button" onClick={() => { tick(); setDish(item); setPhase("confirm"); }} className="flex w-full items-center gap-3.5 py-3 text-left transition active:opacity-70">
                                    <span className="block h-14 w-14 shrink-0 overflow-hidden rounded-full"><Plate emoji={item.emoji} image={item.image} size={56} /></span>
                                    <span className="min-w-0 flex-1">
                                        <span className="block truncate text-[15px] font-semibold text-r-ink">{item.title}</span>
                                        <span className="block truncate text-sm text-r-muted">{item.world} · <span className="font-semibold text-r-gold tabular-nums">{item.score}</span> Punkte</span>
                                    </span>
                                    <ChevronRight size={18} className="shrink-0 text-r-gold" aria-hidden="true" />
                                </button>
                            </li>)}
                        </ul>}
                </motion.div>}

                {shown === "confirm" && dish && <Confirm key="confirm" dish={dish} street={street} first={first && !place} place={place} error={error} onOpen={open} />}

                {shown === "building" && <Building key="building" emoji={dish?.emoji ?? "🍽️"} restaurant={restaurant} />}

                {shown === "ribbon" && restaurant && <Ribbon key="ribbon" restaurant={restaurant} first={first} onDone={() => onDone(restaurant.id)} />}
            </AnimatePresence>
        </div>
    </motion.div>;
}

/** Das Gericht im Rampenlicht, was das Lokal bekommt, und Gedrückthalten zum Eröffnen. */
function Confirm({ dish, street, first, place, error, onOpen }: { dish: EligibleDish; street: Street; first: boolean; place: OpeningPlace | null; error: string | null; onOpen: () => void }) {
    const reduceMotion = useReducedMotion();
    const short = place ? 0 : Math.max(0, street.open_price - street.saffron);
    const shortEuro = place ? Math.max(0, place.price - street.euro) : 0;
    const facts = [
        { icon: <ChefHat size={18} className="text-r-accent" aria-hidden="true" />, text: <>Dein Team kocht es mit <span className="font-semibold text-r-ink">{dish.score} Punkten</span> – deinem besten Ergebnis.</> },
        first
            ? { icon: <Coin size={18} />, text: <>Zum Start kommen <span className="font-semibold text-r-ink">{euro(START_CAPITAL)}</span> in die Kasse deiner Straße.</> }
            : { icon: <Coin size={18} />, text: <>In der Kasse deiner Straße: <span className="font-semibold text-r-ink">{euro(street.euro)}</span> fürs Team.</> },
        { icon: <Users size={18} className="text-r-gold" aria-hidden="true" />, text: first ? "Den ersten Koch stellst du gratis ein." : "Köche, Service und Spüler stellst du danach ein." },
        { icon: <Sparkles size={18} className="text-[#5fb0d8]" aria-hidden="true" />, text: "Name und Ladenfront entstehen gleich, passend zum Gericht." },
    ];
    return <motion.div className="flex flex-1 flex-col items-center text-center" initial={{ opacity: 0, x: 20 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, scale: 0.96 }} transition={{ duration: 0.35 }}>
        <div className="relative grid h-48 w-48 place-items-center">
            <motion.span aria-hidden="true" className="absolute inset-0 rounded-full [background:repeating-conic-gradient(from_0deg,rgba(246,196,69,0.24)_0deg_7deg,transparent_7deg_18deg)] [mask-image:radial-gradient(circle,black_28%,transparent_70%)]"
                animate={reduceMotion ? undefined : { rotate: 360 }} transition={{ duration: 28, repeat: Infinity, ease: "linear" }} />
            <motion.span className="relative block h-32 w-32 overflow-hidden rounded-full shadow-[0_22px_44px_-14px_rgba(0,0,0,0.9)]"
                initial={{ scale: 0.7, rotate: -12 }} animate={{ scale: 1, rotate: 0 }} transition={{ type: "spring", stiffness: 260, damping: 16 }}>
                <Plate emoji={dish.emoji} image={dish.image} size={128} />
            </motion.span>
            <span className="absolute bottom-1"><Stars count={3} size={18} /></span>
        </div>
        <p className="mt-2 text-sm text-r-muted">Aus deinem Drei-Sterne-Gericht</p>
        <h1 className="mt-0.5 font-display text-[1.85rem] leading-tight font-semibold text-r-ink">{dish.title}</h1>
        <p className="mt-1 text-[15px] text-r-muted">wird ein Restaurant, das nur dieses Gericht verkauft.</p>
        <ul className="mt-4 w-full text-left">
            {facts.map((fact, index) => <motion.li key={index} className="flex items-start gap-3 border-b border-r-line/60 py-2.5 last:border-b-0"
                initial={{ opacity: 0, x: -10 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: 0.2 + index * 0.08 }}>
                <span className="mt-0.5 shrink-0">{fact.icon}</span><span className="text-sm leading-6 text-r-muted">{fact.text}</span>
            </motion.li>)}
        </ul>
        <div className="mt-auto w-full pt-5">
            {error && <p className="mb-3 text-sm font-semibold text-r-exam">{error}</p>}
            <p className="mb-3 flex items-center justify-center gap-1.5 text-sm text-r-muted">Eröffnen kostet {place ? <span className="font-semibold text-r-ink">{euro(place.price)}</span> : <Price amount={street.open_price} className="font-semibold text-r-ink" />}</p>
            {shortEuro > 0
                ? <p className="flex min-h-14 w-full items-center justify-center gap-1.5 rounded-full border border-r-line text-[15px] font-semibold text-r-muted">Dir fehlen noch {euro(shortEuro)}</p>
                : short > 0
                ? <p className="flex min-h-14 w-full items-center justify-center gap-1.5 rounded-full border border-r-line text-[15px] font-semibold text-r-muted">Dir fehlen noch <SaffronIcon size={15} />{short}</p>
                : <HoldButton onComplete={onOpen} duration={1.3}
                    className="flex min-h-14 w-full items-center justify-center gap-2 rounded-full bg-[linear-gradient(135deg,#c72e1a,#ff7a2f)] text-[15px] font-bold text-white shadow-[0_14px_34px_-12px_#ff6a24]">
                    Halten zum Eröffnen
                </HoldButton>}
        </div>
    </motion.div>;
}

/** Die Baustelle: Gerüst und Kran vor dem Haus, alle paar Sekunden ein Hammerschlag in der Hand. */
function Building({ emoji, restaurant }: { emoji: string; restaurant: Street["restaurants"][number] | null }) {
    const reduceMotion = useReducedMotion();
    useEffect(() => {
        if (reduceMotion) return;
        const timer = window.setInterval(tick, 1500);
        return () => window.clearInterval(timer);
    }, [reduceMotion]);
    const shown = restaurant ?? { image: null, image_pending: true, phase: "pending" as const, upgrade: null, emoji, rates: { guests: 0 } as Street["restaurants"][number]["rates"] };
    return <motion.div className="flex flex-1 flex-col items-center justify-center text-center" initial={{ opacity: 0, scale: 0.96 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 1.04 }} transition={{ duration: 0.4 }}>
        <div className="relative">
            <Storefront restaurant={{ ...shown, phase: "pending" }} size={290} />
            {!reduceMotion && [0, 1, 2, 3].map((index) => <motion.span key={index} aria-hidden="true" className="absolute block h-1.5 w-1.5 rounded-full bg-[#f2c14e]"
                style={{ left: `${30 + index * 14}%`, top: "58%" }}
                animate={{ y: [0, -26 - index * 6, 10], x: [0, (index % 2 ? 1 : -1) * (10 + index * 4)], opacity: [0, 1, 0] }}
                transition={{ duration: 0.9, repeat: Infinity, repeatDelay: 0.6 + index * 0.35, delay: index * 0.4 }} />)}
        </div>
        <p className="mt-6 font-display text-[1.9rem] leading-tight font-semibold text-r-ink">Hier wird gebaut</p>
        <CyclingLine lines={BUILD_LINES} every={2400} className="mt-2 text-[15px] text-r-muted" />
        <p className="mt-6 max-w-xs text-xs leading-5 text-r-muted/80">Das dauert etwa eine halbe Minute. Du kannst zurück – gebaut wird trotzdem.</p>
    </motion.div>;
}

/** Die Eröffnung: Der Name erscheint Buchstabe für Buchstabe, das rote Band hängt vor der Tür. Gedrückt halten schneidet. */
function Ribbon({ restaurant, first, onDone }: { restaurant: Street["restaurants"][number]; first: boolean; onDone: () => void }) {
    const reduceMotion = useReducedMotion();
    const [cut, setCut] = useState(false);
    const [ready, setReady] = useState(false);
    const timer = useRef(0);
    useEffect(() => () => window.clearTimeout(timer.current), []);
    function snip() {
        celebrate();
        setCut(true);
        timer.current = window.setTimeout(() => setReady(true), reduceMotion ? 0 : 1100);
    }
    return <motion.div className="flex flex-1 flex-col items-center text-center" initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 0.4 }}>
        <div className="relative mt-auto">
            <Storefront restaurant={restaurant} size={300} float={cut} />
            <Band cut={cut} />
            {cut && <Burst colors={["#f6c445", "#e8503a", "#fff3c2", "#ff7a2f", "#5fb0d8"]} count={34} distance={210} />}
        </div>
        <h1 className="mt-1 font-display text-[2.2rem] leading-[1.05] font-semibold text-r-ink" aria-label={restaurant.name}>
            {Array.from(restaurant.name).map((char, index) => <motion.span key={index} aria-hidden="true" className="inline-block"
                initial={reduceMotion ? false : { opacity: 0, y: 14, rotate: -6 }} animate={{ opacity: 1, y: 0, rotate: 0 }} transition={{ delay: 0.2 + index * 0.045, type: "spring", stiffness: 420, damping: 20 }}>
                {char === " " ? " " : char}
            </motion.span>)}
        </h1>
        <motion.p className="mt-1.5 text-sm text-r-muted" initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.5 + restaurant.name.length * 0.045 }}>
            {restaurant.style}{restaurant.slogan ? <> · <span className="italic">„{restaurant.slogan}“</span></> : null}
        </motion.p>
        <div className="mt-auto w-full pt-8">
            <AnimatePresence mode="wait">
                {!cut
                    ? <motion.div key="cut" exit={{ opacity: 0, y: 10 }}>
                        <HoldButton onComplete={snip} duration={1.1}
                            className="flex min-h-14 w-full items-center justify-center gap-2 rounded-full bg-[linear-gradient(135deg,#a8231a,#e8503a)] text-[15px] font-bold text-white shadow-[0_14px_34px_-12px_#e8503a]">
                            <Scissors size={18} aria-hidden="true" />Halten: Band durchschneiden
                        </HoldButton>
                    </motion.div>
                    : <motion.div key="open" initial={{ opacity: 0, scale: 0.8 }} animate={{ opacity: 1, scale: 1 }} transition={{ type: "spring", stiffness: 320, damping: 18 }}>
                        <p className="font-display text-[2.6rem] leading-none font-semibold text-r-gold [text-shadow:0_0_30px_rgba(246,196,69,0.45)]">Eröffnet!</p>
                        {first && <p className="mt-2 flex items-center justify-center gap-1.5 text-[15px] text-r-ink"><Coin size={18} />+{euro(START_CAPITAL)} Startkapital für deine Straße</p>}
                        <AnimatePresence>
                            {ready && <motion.button key="team" type="button" onClick={() => { tick(); onDone(); }} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} whileTap={{ scale: 0.97 }}
                                className="mt-6 flex min-h-14 w-full items-center justify-center gap-2 rounded-full bg-r-accent text-[15px] font-bold text-r-on-accent shadow-[0_14px_34px_-12px_var(--r-accent)]">
                                <ChefHat size={18} aria-hidden="true" />{first ? "Ersten Koch einstellen" : "Team einstellen"}
                            </motion.button>}
                        </AnimatePresence>
                    </motion.div>}
            </AnimatePresence>
        </div>
    </motion.div>;
}

/** Das rote Band mit Schleife quer vor der Tür. Durchgeschnitten fallen beide Hälften und die Schleife herunter. */
function Band({ cut }: { cut: boolean }) {
    const ribbon = "linear-gradient(to bottom, #f0644a, #c3301e 55%, #9c2214)";
    const fall = { duration: 1.1, ease: [0.4, 0, 0.8, 0.6] as const };
    return <div aria-hidden="true" className="pointer-events-none absolute inset-x-[-14px] top-[64%] h-4">
        <motion.span className="absolute top-0 left-0 block h-[13px] w-1/2 origin-left rounded-l-sm shadow-[0_3px_6px_rgba(0,0,0,0.4)]" style={{ background: ribbon }}
            initial={false} animate={cut ? { rotate: 38, y: 60, opacity: 0 } : { rotate: 0, y: 0, opacity: 1 }} transition={fall} />
        <motion.span className="absolute top-0 right-0 block h-[13px] w-1/2 origin-right rounded-r-sm shadow-[0_3px_6px_rgba(0,0,0,0.4)]" style={{ background: ribbon }}
            initial={false} animate={cut ? { rotate: -38, y: 60, opacity: 0 } : { rotate: 0, y: 0, opacity: 1 }} transition={fall} />
        <motion.span className="absolute top-1/2 left-1/2 -mt-5 -ml-8 block h-10 w-16"
            initial={false} animate={cut ? { y: 140, rotate: 70, opacity: 0 } : { y: 0, rotate: 0, opacity: 1 }} transition={{ ...fall, duration: 1.3 }}>
            <span className="absolute top-1 left-0 block h-6 w-7 -rotate-[24deg] rounded-[50%] border-[5px] border-[#c3301e]" />
            <span className="absolute top-1 right-0 block h-6 w-7 rotate-[24deg] rounded-[50%] border-[5px] border-[#c3301e]" />
            <span className="absolute top-[22px] left-[22px] block h-5 w-2 rotate-[18deg] rounded-b-sm" style={{ background: ribbon }} />
            <span className="absolute top-[22px] right-[22px] block h-5 w-2 -rotate-[18deg] rounded-b-sm" style={{ background: ribbon }} />
            <span className="absolute top-3 left-1/2 block h-4 w-4 -translate-x-1/2 rounded-full shadow-[0_2px_4px_rgba(0,0,0,0.4)]" style={{ background: ribbon }} />
        </motion.span>
    </div>;
}
