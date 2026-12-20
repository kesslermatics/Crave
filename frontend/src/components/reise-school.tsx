"use client";
/* eslint-disable @next/next/no-img-element -- Meister, ihre Ausrüstung und das Haus sind kleine feste Bilder */

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, animate, motion, useDragControls, useMotionValue, useReducedMotion } from "framer-motion";
import { useBackDismiss } from "@/lib/back-dismiss";
import { useOverlayFocus } from "@/lib/overlay-focus";
import { Award, ChevronRight, GraduationCap, Lock, RotateCcw, Sparkles, Trophy } from "lucide-react";

import { celebrate, pop, success, tick, warn } from "@/lib/haptics";
import { SCHOOL_HOUSE, School, SchoolCourse, SchoolFloor, SchoolLetter, SchoolMaster, SchoolResult, SchoolStation, masterGearSrc, masterSrc } from "@/lib/reise";
import { reiseApi } from "@/lib/reise-api";
import { BackButton, Burst, CyclingLine, DiveLayer, HoldButton, MetaLine, Notice, Plate, Point, SectionTitle, Stars, ease } from "@/components/reise-ui";
import { SaffronBar } from "@/components/reise-saffron";
import { Coin, EuroHud, euro, useEuro } from "@/components/reise-street-ui";

/**
 * Die Kochschule der Straße (Meisterkurse): ein Haus mit vier Etagen – Profiküche oben, Küchen der Welt, Handwerk,
 * Alltag im Erdgeschoss –, ein Aufzug zum Hinspringen, hinter jeder Tür ein Meister mit seinen Kursen. Ein Kurs sind
 * zwei Lektionen und das Meisterstück, das der Meister selbst bewertet; bestanden gibt es Meisterbrief und Goldkarte.
 */

const SKY = "linear-gradient(to bottom, #1d1a2e 0%, #31232c 22%, #3a2519 40%, var(--r-bg) 62%)";
const message = (error: unknown) => error instanceof Error ? error.message : "Das hat nicht geklappt. Bitte versuche es erneut.";
const coverRadius = (origin: Point) => Math.hypot(Math.max(origin.x, window.innerWidth - origin.x), Math.max(origin.y, window.innerHeight - origin.y)) + 20;
const FLOOR_NUMBER: Record<SchoolFloor["key"], string> = { alltag: "EG", handwerk: "1", welt: "2", profi: "3" };
const longDate = (iso: string) => new Date(iso).toLocaleDateString("de-DE", { day: "numeric", month: "long", year: "numeric" });
const WAX = "#9f2d2a";
const PLANNING_LINES = ["Der Meister schreibt deinen Kursplan …", "Er sucht die Lektionen für dich aus …", "Gleich steht er in deiner Küche …"] as const;

const allCourses = (school: School | null) => school?.floors.flatMap((floor) => floor.masters).flatMap((master) => master.courses) ?? [];

/* ---------------------------------------------------------------- Das Haus in der Straße */

export const SCHOOL_LOT_WIDTH = 206;

/** Das erste Haus der Straße: die Kochschule als Ton-Diorama. Läuft ein Kurs, leuchtet ein Fenster und darüber steht, wie viele. */
export function SchoolLot({ school, onOpen }: { school: School | null; onOpen: (from: Element) => void }) {
    const reduceMotion = useReducedMotion();
    const running = allCourses(school).filter((course) => course.status === "active" || course.status === "planning").length;
    const fade = "radial-gradient(closest-side, black 74%, transparent 100%)";
    return <div className="relative flex shrink-0 flex-col items-center" style={{ width: SCHOOL_LOT_WIDTH }}>
        <motion.button type="button" onClick={(event) => { tick(); onOpen(event.currentTarget); }} whileTap={{ scale: 0.95 }} aria-label="Kochschule öffnen" className="relative block h-[196px] w-[196px]">
            <motion.span aria-hidden="true" className="absolute inset-[16%] rounded-full blur-2xl" style={{ background: "radial-gradient(circle, #ffc46b, transparent 70%)" }}
                animate={reduceMotion ? { opacity: 0.6 } : { opacity: [0.45, 0.78, 0.45] }} transition={{ duration: 3.6, repeat: Infinity, ease: "easeInOut" }} />
            <img src={SCHOOL_HOUSE} alt="" draggable={false} className="relative h-full w-full object-cover select-none" style={{ maskImage: fade, WebkitMaskImage: fade }} />
            {running > 0 && <motion.span aria-hidden="true" className="absolute top-[30%] left-[44%] h-6 w-6 rounded-full bg-[radial-gradient(circle,rgba(255,214,120,0.95),transparent_70%)]"
                animate={reduceMotion ? undefined : { scale: [0.8, 1.35, 0.8], opacity: [0.6, 1, 0.6] }} transition={{ duration: 1.8, repeat: Infinity }} />}
        </motion.button>
        <span className="block h-[34px] w-full px-2 text-center">
            <span className="flex items-center justify-center gap-1 text-[13px] leading-4 font-semibold text-r-gold"><GraduationCap size={13} aria-hidden="true" />Kochschule</span>
            <span className="block truncate text-[11px] leading-4 text-r-muted">{running ? `${running} ${running === 1 ? "Kurs läuft" : "Kurse laufen"}` : "Meisterkurse"}</span>
        </span>
    </div>;
}

/* ---------------------------------------------------------------- Die Kochschule */

export function SchoolView({ origin, onClose, onCook, notify }: {
    origin: Point; onClose: () => void; onCook: (worldId: string, stageId: string) => void; notify: (text: string) => void;
}) {
    const coins = useEuro();
    const [school, setSchool] = useState<School | null>(null);
    const [error, setError] = useState<string | null>(null);
    const [scrolled, setScrolled] = useState(false);
    const [open, setOpen] = useState<string | null>(null);
    const [floor, setFloor] = useState<SchoolFloor["key"]>("profi");
    const [booked, setBooked] = useState<string | null>(null);
    const scroller = useRef<HTMLDivElement>(null);
    const floors = useRef(new Map<string, HTMLElement>());
    const radius = useMemo(() => coverRadius(origin), [origin]);

    const load = useCallback(() => {
        reiseApi.school().then((next) => { setSchool(next); setError(null); }).catch((caught) => setError(message(caught)));
    }, []);
    useEffect(() => { load(); }, [load]);
    const { sync } = coins;
    useEffect(() => { if (school) sync(school.euro); }, [school, sync]);
    // Solange ein Meister einen Kurs vorbereitet: oft nachsehen.
    const planning = school?.planning ?? false;
    useEffect(() => {
        if (!planning) return;
        const timer = window.setInterval(load, 2500);
        return () => window.clearInterval(timer);
    }, [planning, load]);
    /** Der Aufzug zeigt die Etage, deren Anfang zuletzt über die Mitte des Bildschirms gerutscht ist. */
    function onScroll(element: HTMLDivElement) {
        setScrolled(element.scrollTop > 12);
        const middle = element.getBoundingClientRect().top + element.clientHeight * 0.45;
        let current: SchoolFloor["key"] | null = null;
        floors.current.forEach((section, key) => { if (section.getBoundingClientRect().top <= middle) current = key as SchoolFloor["key"]; });
        if (current) setFloor(current);
    }

    function jump(key: SchoolFloor["key"]) {
        tick();
        floors.current.get(key)?.scrollIntoView({ behavior: "smooth", block: "start" });
    }

    async function buy(course: SchoolCourse) {
        try {
            const next = await reiseApi.buyCourse(course.key);
            success();
            setSchool(next);
            setBooked(course.key);
            window.setTimeout(() => setBooked(null), 2400);
            notify(`Gebucht: ${course.title}. Der Meister bereitet den Kurs vor.`);
        } catch (caught) {
            warn();
            notify(message(caught));
        }
    }

    async function replan(course: SchoolCourse) {
        try { setSchool(await reiseApi.replanCourse(course.key)); pop(); } catch (caught) { warn(); notify(message(caught)); }
    }

    function cook(station: SchoolStation) {
        if (!school?.world_id) return;
        if (station.state === "locked") { warn(); notify("Diese Station öffnet, wenn die davor gekocht ist."); return; }
        tick();
        onCook(school.world_id, station.id);
    }

    const master = school?.floors.flatMap((item) => item.masters).find((item) => item.key === open) ?? null;
    const shown = school ? [...school.floors].reverse() : [];
    const letters = school?.letters ?? [];
    const masters = school?.floors.flatMap((item) => item.masters) ?? [];

    return <motion.div className="fixed inset-0 z-[62]" role="dialog" aria-modal="true" aria-label="Kochschule">
        <DiveLayer origin={origin} radius={radius} background={SKY} />
        <motion.div ref={scroller} className="absolute inset-0 overflow-y-auto overscroll-contain" onScroll={(event) => onScroll(event.currentTarget)}
            initial={{ opacity: 0 }} animate={{ opacity: 1, transition: { delay: 0.25, duration: 0.3 } }} exit={{ opacity: 0, transition: { duration: 0.12 } }}>
            <div className={`sticky top-0 z-20 flex items-center gap-3 border-b px-4 pt-[calc(0.75rem+env(safe-area-inset-top))] pb-2 transition-[background-color,border-color,backdrop-filter] duration-300 ${scrolled ? "border-r-line bg-r-bg/85 backdrop-blur-xl" : "border-transparent"}`}>
                <BackButton onClose={onClose} label="Zurück zur Straße" />
                <h1 className="min-w-0 flex-1 truncate font-display text-xl font-semibold text-r-ink">Kochschule</h1>
                <EuroHud />
                <SaffronBar />
            </div>

            {!school
                ? <div className="grid min-h-[60vh] place-items-center px-6 text-center">
                    {error ? <div><p className="font-display text-2xl text-r-ink">Die Kochschule ist gerade nicht erreichbar.</p><p className="mt-2 text-sm text-r-muted">{error}</p>
                        <button type="button" onClick={() => { tick(); load(); }} className="mt-6 inline-flex min-h-12 items-center gap-2 rounded-full bg-r-accent px-6 text-sm font-bold text-r-on-accent"><RotateCcw size={16} aria-hidden="true" />Erneut laden</button></div>
                        : <GraduationCap size={30} className="animate-pulse text-r-gold" aria-label="Lädt" />}
                </div>
                : <div className="relative mx-auto max-w-2xl pb-[calc(3rem+env(safe-area-inset-bottom))]">
                    <Hero school={school} />
                    {!school.open && <div className="px-5"><Notice className="mt-6" icon={<Lock size={20} aria-hidden="true" />} title="Die Kochschule öffnet mit deiner Straße"
                        text="Mit dem ersten freien Platz für ein Restaurant kannst du hier Kurse buchen." /></div>}

                    {/* Der Aufzug fährt nur neben den Etagen mit, nicht über die Meisterbriefe. */}
                    <div className="relative">
                        <Elevator floors={shown} active={floor} onJump={jump} />
                        {shown.map((item) => <Floor key={item.key} floor={item} register={(element) => { if (element) floors.current.set(item.key, element); else floors.current.delete(item.key); }}
                            onOpen={(key) => { pop(); setOpen(key); }} />)}
                    </div>

                    <div className="px-5">
                        {letters.length > 0 && <Letters letters={letters} />}
                        <GearShelf masters={masters} count={school.gear_count} />
                        <HowItWorks pass={school.pass_score} />
                    </div>
                </div>}
        </motion.div>

        <AnimatePresence>
            {master && school && <MasterSheet key={`master-${master.key}`} master={master} school={school} booked={booked}
                onClose={() => setOpen(null)} onBuy={buy} onReplan={replan} onCook={cook} />}
        </AnimatePresence>
    </motion.div>;
}

function Hero({ school }: { school: School }) {
    const reduceMotion = useReducedMotion();
    const fade = "radial-gradient(closest-side, black 70%, transparent 100%)";
    const courses = allCourses(school);
    const running = courses.filter((course) => course.status === "active" || course.status === "planning").length;
    return <div data-tut="kochschule" className="px-5 pt-2 text-center">
        <motion.img src={SCHOOL_HOUSE} alt="" draggable={false} className="mx-auto h-[230px] w-[230px] object-cover select-none" style={{ maskImage: fade, WebkitMaskImage: fade }}
            initial={reduceMotion ? false : { opacity: 0, scale: 0.85, y: 16 }} animate={{ opacity: 1, scale: 1, y: 0 }} transition={{ type: "spring", stiffness: 200, damping: 18, delay: 0.2 }} />
        <h2 className="mt-1 font-display text-[1.9rem] leading-tight font-semibold text-r-ink">Lern bei den Meistern.</h2>
        <p className="mx-auto mt-2 max-w-sm text-sm leading-6 text-r-muted">Zwei Lektionen, dann das Meisterstück – bewertet vom Meister selbst. Bezahlt wird mit dem Geld deiner Straße.</p>
        <p className="mt-3 text-sm leading-6 text-r-muted">{[
            `${school.masters} Meister`,
            school.letters.length > 0 && `${school.letters.length} ${school.letters.length === 1 ? "Meisterbrief" : "Meisterbriefe"}`,
            running > 0 && `${running} ${running === 1 ? "Kurs läuft" : "Kurse laufen"}`,
        ].filter(Boolean).join(" · ")}</p>
    </div>;
}

/** Der Aufzug: eine schmale Leiste am rechten Rand, die Etagen als Knöpfe; die aktuelle leuchtet. */
function Elevator({ floors, active, onJump }: { floors: SchoolFloor[]; active: SchoolFloor["key"]; onJump: (key: SchoolFloor["key"]) => void }) {
    return <nav aria-label="Etagen" className="pointer-events-none sticky top-[calc(4.5rem+env(safe-area-inset-top))] z-10 flex h-0 justify-end pr-2">
        <span data-tut="aufzug" className="pointer-events-auto flex h-fit flex-col items-center gap-1 rounded-full border border-r-line/80 bg-r-bg/80 p-1 shadow-[0_10px_30px_-12px_rgba(0,0,0,0.8)] backdrop-blur-xl">
            {floors.map((floor) => {
                const on = floor.key === active;
                return <button key={floor.key} type="button" onClick={() => onJump(floor.key)} aria-label={`${floor.name} (${FLOOR_NUMBER[floor.key] === "EG" ? "Erdgeschoss" : `${FLOOR_NUMBER[floor.key]}. Etage`})`}
                    aria-current={on ? "true" : undefined} className="relative grid h-9 w-9 place-items-center rounded-full text-[12px] font-bold tabular-nums hit">
                    {on && <motion.span layoutId="elevator" className="absolute inset-0 rounded-full bg-r-gold shadow-[0_0_14px_rgba(240,180,41,0.6)]" transition={{ type: "spring", stiffness: 420, damping: 32 }} />}
                    <span className={`relative ${on ? "text-[#2a1a05]" : "text-r-muted"}`}>{FLOOR_NUMBER[floor.key]}</span>
                </button>;
            })}
        </span>
    </nav>;
}

/** Eine Etage: Name, ein Satz, darunter ein Flur mit den Türen der Meister (zum Wischen). */
function Floor({ floor, register, onOpen }: { floor: SchoolFloor; register: (element: HTMLElement | null) => void; onOpen: (key: string) => void }) {
    return <section ref={register} data-floor={floor.key} className="scroll-mt-20 pt-9">
        <div className="pr-16 pl-5">
            <p className="text-sm font-medium text-r-muted tabular-nums">{FLOOR_NUMBER[floor.key] === "EG" ? "Erdgeschoss" : `${FLOOR_NUMBER[floor.key]}. Etage`}</p>
            <h3 className="font-display text-[1.6rem] leading-tight font-semibold text-r-ink">{floor.name}</h3>
            <p className="mt-1 text-sm leading-6 text-r-muted">{floor.text}</p>
        </div>
        <div className="relative mt-4">
            {/* Der Flur läuft über die ganze Breite und blendet rechts aus; am Ende ist Platz, damit auch die letzte Tür frei steht. */}
            <div className="flex snap-x snap-mandatory scroll-pl-3 gap-1 overflow-x-auto pr-16 pb-3 pl-3 [scrollbar-width:none] [mask-image:linear-gradient(to_right,black_82%,transparent)] [&::-webkit-scrollbar]:hidden">
                {floor.masters.map((master, index) => <Door key={master.key} master={master} index={index} onOpen={() => onOpen(master.key)} />)}
            </div>
            {/* Der Flurboden: eine warme Dielenkante unter den Türen. */}
            <span aria-hidden="true" className="absolute inset-x-3 bottom-2 h-px bg-[linear-gradient(90deg,transparent,#8a6a4a,transparent)]" />
        </div>
    </section>;
}

/** Eine Tür im Flur: der Meister im Rundbogen, darunter Name und Land; Siegel für bestandene Kurse, eine Lampe, wenn einer läuft. */
function Door({ master, index, onOpen }: { master: SchoolMaster; index: number; onOpen: () => void }) {
    const reduceMotion = useReducedMotion();
    const running = master.courses.some((course) => course.status === "active" || course.status === "planning");
    return <motion.button type="button" data-tut="meister-tuer" onClick={onOpen} whileTap={{ scale: 0.95 }} aria-label={`${master.name}, ${master.title}`}
        className="flex w-[104px] shrink-0 snap-start flex-col items-center pt-3"
        initial={reduceMotion ? false : { opacity: 0, y: 14 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true, margin: "-20px" }} transition={{ duration: 0.4, ease, delay: Math.min(index, 6) * 0.04 }}>
        <span className="relative block h-[118px] w-[88px]">
            {running && <motion.span aria-hidden="true" className="absolute -top-3 left-1/2 z-10 h-2.5 w-2.5 -translate-x-1/2 rounded-full bg-[#ffd479] shadow-[0_0_14px_4px_rgba(255,200,90,0.6)]"
                animate={reduceMotion ? undefined : { opacity: [0.6, 1, 0.6] }} transition={{ duration: 1.6, repeat: Infinity }} />}
            <span className="absolute inset-0 overflow-hidden rounded-t-full border-[3px] border-b-0 shadow-[inset_0_10px_24px_rgba(0,0,0,0.45)]"
                style={{ borderColor: `color-mix(in oklab, ${master.color} 55%, #4a3624)`, background: `radial-gradient(circle at 50% 38%, color-mix(in oklab, ${master.color} 45%, #2a1d14), #1a120c 78%)` }}>
                <img src={masterSrc(master.picture, true)} alt="" draggable={false} className="absolute -bottom-1 left-1/2 h-[112%] w-[112%] max-w-none -translate-x-1/2 object-contain object-bottom select-none"
                    onError={(event) => { event.currentTarget.src = masterSrc(master.picture); }} />
            </span>
            <span aria-hidden="true" className="absolute inset-x-[-4px] bottom-0 h-[5px] rounded-full bg-[#6b4f36]" />
        </span>
        <span className="mt-2 block w-full truncate text-center text-[13px] leading-4 font-semibold text-r-ink">{master.name}</span>
        <span className="block w-full truncate text-center text-[11px] leading-4 text-r-muted">{master.title}</span>
        <span className="mt-1 flex h-3 items-center gap-1" aria-label={`${master.done} von ${master.courses.length} Kursen bestanden`}>
            {master.courses.map((course) => <span key={course.key} aria-hidden="true" className="block h-1.5 w-1.5 rounded-full"
                style={{ background: course.status === "done" ? "var(--r-gold)" : "var(--r-line)", boxShadow: course.status === "done" ? "0 0 6px var(--r-gold)" : undefined }} />)}
        </span>
    </motion.button>;
}

/* ---------------------------------------------------------------- Ein Meister */

/** Das Blatt eines Meisters: er kommt freigestellt herein, ruft seinen Satz, darunter seine Kurse und sein Ausrüstungsteil. */
function MasterSheet({ master, school, booked, onClose, onBuy, onReplan, onCook }: {
    master: SchoolMaster; school: School; booked: string | null; onClose: () => void; onBuy: (course: SchoolCourse) => void; onReplan: (course: SchoolCourse) => void;
    onCook: (station: SchoolStation) => void;
}) {
    // Gezogen wird oben (Bild bzw. Griff und Titel), darunter scrollt der Inhalt. Zurück-Taste und Escape schließen.
    const controls = useDragControls();
    const shade = useMotionValue(1);
    const panel = useRef<HTMLDivElement>(null);
    useBackDismiss(onClose);
    useOverlayFocus(panel, onClose);
    const reduceMotion = useReducedMotion();
    return <motion.div className="fixed inset-0 z-[68]" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
        <motion.button type="button" aria-label="Schließen" onClick={onClose} style={{ opacity: shade }} className="absolute inset-0 bg-black/60 backdrop-blur-[2px]" />
        <motion.div ref={panel} tabIndex={-1} role="dialog" aria-modal="true" aria-label={master.name}
            className="absolute inset-x-0 bottom-0 mx-auto max-h-[92dvh] max-w-xl overflow-y-auto overscroll-contain rounded-t-[2rem] outline-none border border-b-0 border-r-line bg-r-raised pb-[calc(1.5rem+env(safe-area-inset-bottom))] shadow-2xl"
            initial={{ y: "100%" }} animate={{ y: 0 }} exit={{ y: "100%" }} transition={{ type: "spring", stiffness: 360, damping: 36 }}
            drag="y" dragListener={false} dragControls={controls} dragConstraints={{ top: 0, bottom: 0 }} dragElastic={{ top: 0, bottom: 0.6 }}
            onDrag={(_, info) => shade.set(1 - Math.min(1, Math.max(0, info.offset.y) / 400))}
            onDragEnd={(_, info) => { if (info.offset.y > 80 || info.velocity.y > 500) onClose(); else animate(shade, 1, { duration: 0.2 }); }}>
            <div className="relative h-[210px] cursor-grab touch-none overflow-hidden select-none active:cursor-grabbing" onPointerDown={(event) => controls.start(event)} style={{ background: `radial-gradient(120% 90% at 50% 100%, color-mix(in oklab, ${master.color} 38%, #2a1d14), #1d140e 70%)` }}>
                <span className="absolute top-3 left-1/2 z-10 block h-1.5 w-10 -translate-x-1/2 rounded-full bg-white/25" aria-hidden="true" />
                <motion.img src={masterSrc(master.picture, true)} alt="" draggable={false} className="absolute bottom-0 left-[8%] h-[205px] w-[205px] object-contain object-bottom select-none"
                    onError={(event) => { event.currentTarget.src = masterSrc(master.picture); }}
                    initial={reduceMotion ? false : { y: 140, rotate: -4 }} animate={{ y: 0, rotate: 0 }} transition={{ type: "spring", stiffness: 260, damping: 17, delay: 0.12 }} />
                <motion.span className="absolute top-12 right-5 max-w-[46%] origin-bottom-left rounded-2xl rounded-bl-sm bg-[#fff7e6] px-3.5 py-2 font-display text-[1.15rem] leading-tight font-bold text-[#2a1a05] shadow-[0_14px_30px_-12px_rgba(0,0,0,0.8)]"
                    initial={reduceMotion ? false : { scale: 0.5, opacity: 0, rotate: -8 }} animate={{ scale: 1, opacity: 1, rotate: -3 }} transition={{ type: "spring", stiffness: 420, damping: 14, delay: 0.42 }}>
                    {master.shout}
                </motion.span>
            </div>
            <div className="px-5 pt-5">
                <p className="text-sm font-medium text-r-muted">{master.country ? `Aus ${master.country === "USA" ? "den USA" : master.country}` : master.title}</p>
                <h2 className="font-display text-[1.75rem] leading-tight font-semibold text-r-ink">{master.name}</h2>
                <GearLine master={master} />
                <ul className="mt-2">
                    {master.courses.map((course) => <CourseRow key={course.key} course={course} master={master} euroBalance={school.euro} open={school.open} justBooked={booked === course.key}
                        onBuy={() => onBuy(course)} onReplan={() => onReplan(course)} onCook={onCook} />)}
                </ul>
            </div>
        </motion.div>
    </motion.div>;
}

/** Das Ausrüstungsteil des Meisters: in Farbe, wenn es dir gehört, sonst als Schatten mit dem, was fehlt. */
function GearLine({ master }: { master: SchoolMaster }) {
    const left = master.courses.length - master.done;
    return <div className="mt-3 flex items-center gap-3">
        <span className="grid h-12 w-12 shrink-0 place-items-center overflow-hidden rounded-full bg-r-bg ring-1 ring-r-line">
            <img src={masterGearSrc(master.key)} alt="" draggable={false} className="h-full w-full object-cover" style={master.gear.owned ? undefined : { filter: "grayscale(1) brightness(0.45)", opacity: 0.6 }} />
        </span>
        <p className="text-sm leading-5 text-r-muted">
            {master.gear.owned ? <><span className="font-semibold text-r-ink">{master.gear.name}</span> gehört dir.</>
                : <><span className="font-semibold text-r-ink">{master.gear.name}</span> – {left === master.courses.length ? `schaff alle ${master.courses.length} Kurse, dann gehört es dir.` : `noch ${left} ${left === 1 ? "Kurs" : "Kurse"}, dann gehört es dir.`}</>}
        </p>
    </div>;
}

function CourseRow({ course, master, euroBalance, open, justBooked, onBuy, onReplan, onCook }: {
    course: SchoolCourse; master: SchoolMaster; euroBalance: number; open: boolean; justBooked: boolean; onBuy: () => void; onReplan: () => void; onCook: (station: SchoolStation) => void;
}) {
    const reduceMotion = useReducedMotion();
    const missing = Math.max(0, course.price - euroBalance);
    return <li className="relative border-t border-r-line/70 py-5 first:border-t-0">
        <div className="flex items-start gap-3">
            <div className="min-w-0 flex-1">
                <h3 className="font-display text-[1.3rem] leading-tight font-semibold text-r-ink">{course.title}</h3>
                <p className="mt-1 text-sm leading-6 text-r-muted">{course.pitch}</p>
                <MetaLine className="mt-1.5" items={[
                    course.dish && "Meisterrezept",
                    course.format === "dessert" && "Desserts",
                    course.format === "getraenk" && "Getränke",
                    ...course.skills,
                ]} />
            </div>
            {course.status === "done" && <MasterSeal score={course.score} />}
        </div>

        {course.status === "open" && <div className="mt-4">
            {!open ? <p className="text-sm text-r-muted">Öffnet mit deiner Straße.</p>
                : missing > 0
                    ? <p className="flex items-center gap-2 text-sm text-r-muted"><Coin size={16} /><span><span className="font-semibold text-r-ink tabular-nums">{euro(course.price)}</span> · Es fehlen noch {euro(missing)}.</span></p>
                    : <HoldButton onComplete={onBuy} className="flex min-h-12 w-full items-center justify-center gap-2 rounded-full border border-r-gold/60 text-[15px] font-bold text-r-gold">
                        <Coin size={18} />Halten zum Buchen · {euro(course.price)}
                    </HoldButton>}
        </div>}
        {course.status === "planning" && <motion.div className="mt-4 flex items-center gap-3" initial={reduceMotion ? false : { opacity: 0 }} animate={{ opacity: 1 }}>
            <motion.span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-r-gold/15 text-r-gold" animate={reduceMotion ? undefined : { rotate: [0, 8, -8, 0] }} transition={{ duration: 1.4, repeat: Infinity }}>
                <GraduationCap size={20} aria-hidden="true" />
            </motion.span>
            <CyclingLine lines={PLANNING_LINES} className="text-sm text-r-muted" />
            {justBooked && !reduceMotion && <span className="relative"><Burst colors={["#f6c445", "#fff3c2", master.color]} count={18} distance={110} /></span>}
        </motion.div>}
        {course.status === "failed" && <div className="mt-4">
            <p className="text-sm leading-6 text-r-muted">{course.error ?? "Der Kurs konnte nicht vorbereitet werden."}</p>
            <button type="button" onClick={() => { tick(); onReplan(); }} className="mt-2 inline-flex min-h-11 items-center gap-2 rounded-full bg-r-surface px-4 text-sm font-semibold text-r-ink">
                <RotateCcw size={15} aria-hidden="true" />Erneut versuchen
            </button>
        </div>}
        {course.stations && (course.status === "active" || course.status === "done") && <CoursePath stations={course.stations} color={master.color} onCook={onCook} />}
    </li>;
}

/** Der Weg eines Kurses: zwei Lektionen, dann das Meisterstück – Teller auf einer Linie, die sich mit jedem Schritt füllt. */
function CoursePath({ stations, color, onCook }: { stations: SchoolStation[]; color: string; onCook: (station: SchoolStation) => void }) {
    const reduceMotion = useReducedMotion();
    const doneCount = stations.filter((station) => station.state === "done").length;
    return <div className="relative mt-5">
        <span aria-hidden="true" className="absolute top-[30px] right-[14%] left-[14%] h-[3px] rounded-full bg-r-line" />
        <motion.span aria-hidden="true" className="absolute top-[30px] left-[14%] h-[3px] origin-left rounded-full" style={{ background: color, boxShadow: `0 0 10px ${color}`, width: "72%" }}
            initial={{ scaleX: 0 }} animate={{ scaleX: Math.min(1, doneCount / Math.max(1, stations.length - 1)) }} transition={{ duration: 0.7, ease }} />
        <ol className="relative grid" style={{ gridTemplateColumns: `repeat(${stations.length}, minmax(0, 1fr))` }}>
            {stations.map((station) => {
                const current = station.state === "current";
                const locked = station.state === "locked";
                const size = station.masterpiece ? 64 : 56;
                return <li key={station.id} className="flex flex-col items-center">
                    <motion.button type="button" onClick={() => onCook(station)} whileTap={{ scale: 0.92 }}
                        aria-label={`${station.masterpiece ? "Meisterstück" : `Lektion ${station.part}`}: ${station.title}${locked ? " (gesperrt)" : ""}${station.stars ? `, ${station.stars} Sterne` : ""}`}
                        className="relative grid place-items-center rounded-full" style={{ width: size, height: size, marginTop: station.masterpiece ? -4 : 0 }}>
                        {current && !reduceMotion && <motion.span aria-hidden="true" className="absolute -inset-1.5 rounded-full" style={{ boxShadow: `0 0 0 2px ${color}` }}
                            animate={{ opacity: [0.35, 1, 0.35], scale: [0.96, 1.05, 0.96] }} transition={{ duration: 1.8, repeat: Infinity }} />}
                        <span className="relative block h-full w-full overflow-hidden rounded-full" style={{ boxShadow: station.masterpiece ? `0 0 0 3px #e9b949, 0 0 18px rgba(233,185,73,0.5)` : `0 0 0 2px ${locked ? "var(--r-line)" : color}` }}>
                            <Plate emoji={station.emoji} image={station.image} size={size} dim={locked} />
                        </span>
                        {locked && <span className="absolute -right-1 -bottom-1 grid h-6 w-6 place-items-center rounded-full bg-r-bg text-r-muted ring-1 ring-r-line"><Lock size={12} aria-hidden="true" /></span>}
                        {station.masterpiece && !locked && <span className="absolute -top-2 -right-2 grid h-6 w-6 place-items-center rounded-full bg-[#e9b949] text-[#3a2404]"><Trophy size={13} aria-hidden="true" /></span>}
                    </motion.button>
                    <span className="mt-2 block text-[12px] leading-4 font-semibold text-r-ink">{station.masterpiece ? "Meisterstück" : `Lektion ${station.part}`}</span>
                    <span className="block w-full truncate px-1 text-center text-[11px] leading-4 text-r-muted">{station.title}</span>
                    {station.best !== null ? <Stars count={station.stars} size={11} className="mt-1" /> : current ? <span className="mt-1 text-[11px] leading-4 font-semibold" style={{ color }}>Jetzt kochen</span> : null}
                </li>;
            })}
        </ol>
    </div>;
}

/** Ein Wachssiegel mit der Punktzahl des Meisterstücks. */
function MasterSeal({ score }: { score: number | null }) {
    return <span className="relative grid h-14 w-14 shrink-0 place-items-center rounded-full text-[#fbe9d0] shadow-[0_8px_20px_-8px_rgba(0,0,0,0.8)]"
        style={{ background: `radial-gradient(circle at 35% 30%, color-mix(in oklab, ${WAX} 70%, #ffb38a), ${WAX} 60%, color-mix(in oklab, ${WAX} 70%, black))` }}
        aria-label={`Bestanden${score ? ` mit ${score} Punkten` : ""}`}>
        <span aria-hidden="true" className="absolute inset-1 rounded-full border border-dashed border-[#fbe9d0]/40" />
        <span className="flex flex-col items-center leading-none">
            <Award size={16} aria-hidden="true" className="drop-shadow" />
            {score !== null && <span className="mt-0.5 text-[12px] font-bold tabular-nums">{score}</span>}
        </span>
    </span>;
}

/* ---------------------------------------------------------------- Meisterbriefe und Ausrüstung */

function Letters({ letters }: { letters: SchoolLetter[] }) {
    return <section className="mt-12">
        <SectionTitle icon={<Award size={20} className="text-r-gold" aria-hidden="true" />} aside={`${letters.length}`}>Deine Meisterbriefe</SectionTitle>
        <div className="-mx-5 mt-3 flex snap-x gap-4 overflow-x-auto px-5 pb-4 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
            {letters.map((letter, index) => <motion.article key={letter.course} className="relative w-[230px] shrink-0 snap-start bg-[#f6efe0] px-4 pt-4 pb-5 text-[#2a1f14] shadow-[0_20px_40px_-18px_rgba(0,0,0,0.9)]"
                style={{ rotate: index % 2 ? 1.2 : -1.2 }} initial={{ opacity: 0, y: 14 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true }} transition={{ duration: 0.4, ease }}>
                <p className="text-center text-[10px] font-bold tracking-[0.24em] uppercase opacity-60">Meisterbrief</p>
                <p className="mt-1 text-center font-display text-[1.2rem] leading-tight font-bold">{letter.title}</p>
                <p className="mt-0.5 text-center font-display text-sm italic opacity-70">gez. {letter.name}</p>
                <div className="relative mx-auto mt-3 h-24 w-24">
                    {letter.photo ? <img src={letter.photo} alt="" className="h-full w-full rounded-full object-cover ring-4 ring-[#e7dcc4]" />
                        : <span className="grid h-full w-full place-items-center rounded-full bg-[#e7dcc4] text-3xl">🏆</span>}
                    <span className="absolute -right-3 -bottom-2 h-12 w-12 overflow-hidden rounded-full ring-2 ring-[#f6efe0]" style={{ background: WAX }}>
                        <img src={masterSrc(letter.picture)} alt="" className="h-full w-full object-cover opacity-90 mix-blend-luminosity" />
                    </span>
                </div>
                <p className="mt-3 text-center text-sm">{letter.score !== null && <><span className="font-bold tabular-nums">{letter.score}</span> Punkte · </>}{longDate(letter.date)}</p>
            </motion.article>)}
        </div>
    </section>;
}

/** Das Regal mit der Ausrüstung der Meister: was dir gehört in Farbe, der Rest als Schatten. */
function GearShelf({ masters, count }: { masters: SchoolMaster[]; count: number }) {
    return <section className="mt-12">
        <SectionTitle icon={<Sparkles size={20} className="text-r-gold" aria-hidden="true" />} aside={`${count} von ${masters.length}`}>Ausrüstung der Meister</SectionTitle>
        <p className="mt-1.5 text-sm leading-6 text-r-muted">Wer alle Kurse eines Meisters schafft, bekommt sein Ausrüstungsteil.</p>
        <ul className="mt-4 grid grid-cols-5 gap-x-2 gap-y-4 sm:grid-cols-7">
            {masters.map((master) => <li key={master.key} className="flex flex-col items-center" title={master.gear.owned ? master.gear.name : `${master.gear.name} (${master.name})`}>
                <span className="grid h-14 w-14 place-items-center overflow-hidden rounded-full bg-r-surface ring-1 ring-r-line" style={master.gear.owned ? { boxShadow: `0 0 0 2px ${master.color}, 0 0 16px color-mix(in oklab, ${master.color} 45%, transparent)` } : undefined}>
                    <img src={masterGearSrc(master.key)} alt={master.gear.owned ? master.gear.name : ""} draggable={false} loading="lazy" className="h-full w-full object-cover"
                        style={master.gear.owned ? undefined : { filter: "grayscale(1) brightness(0.45)", opacity: 0.6 }} />
                </span>
            </li>)}
        </ul>
    </section>;
}

function HowItWorks({ pass }: { pass: number }) {
    return <section className="mt-12 border-t border-r-line/70 pt-6">
        <h3 className="font-display text-xl font-semibold text-r-ink">So läuft ein Kurs</h3>
        <ol className="mt-3 space-y-2.5 text-sm leading-6 text-r-muted">
            <li><span className="font-semibold text-r-ink">Buchen.</span> Der Meister plant zwei Lektionen und das Meisterstück, passend zu deinem Rang und deinem Küchenprofil.</li>
            <li><span className="font-semibold text-r-ink">Kochen.</span> Er spricht in den Lernkarten und im Chat mit dir. Die Lektionen bewertet deine Jury, XP gibt es wie immer – Safran nicht.</li>
            <li><span className="font-semibold text-r-ink">Meisterstück.</span> Das bewertet der Meister selbst. Ab {pass} Punkten gibt es den Meisterbrief, einen Bonus auf die Fähigkeiten und die Goldkarte für deine Speisekarten.</li>
            <li><span className="font-semibold text-r-ink">Goldkarte.</span> Sie wird öfter bestellt, bringt ein paar Gäste mehr, und ihr Segen hebt auf derselben Karte alle Gerichte ihrer Küche (bei Handwerkern: ihres Gangs) um drei Punkte.</li>
        </ol>
    </section>;
}

/* ---------------------------------------------------------------- In der Verkostung */

/** Kochschule in der Verkostung: der Fortschritt im Kurs; beim Meisterstück der Meisterbrief mit Goldkarte (oder was fehlt). */
export function SchoolCard({ result, replay }: { result: SchoolResult; replay: boolean }) {
    const reduceMotion = useReducedMotion();
    const letter = Boolean(result.masterpiece && result.passed && result.letter);
    useEffect(() => { if (letter && !replay) celebrate(); }, [letter, replay]);
    const portrait = <img src={masterSrc(result.picture)} alt="" className="h-12 w-12 shrink-0 rounded-full object-cover" style={{ boxShadow: `0 0 0 2px ${result.color}` }} />;
    if (!result.masterpiece) {
        const next = result.part >= result.parts - 1 ? "das Meisterstück" : `Lektion ${result.part + 1}`;
        return <motion.section data-follow initial={{ opacity: 0, y: 18 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.5, ease }} className="mt-9 border-t border-r-line/70 pt-7">
            <Notice color={result.color} icon={portrait} title={`${result.name}: Lektion ${result.part} von ${result.parts - 1} geschafft`} text={`Im Kurs „${result.title}“ wartet jetzt ${next} – in der Kochschule deiner Straße.`} />
        </motion.section>;
    }
    if (!result.passed) {
        return <motion.section data-follow initial={{ opacity: 0, y: 18 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.5, ease }} className="mt-9 border-t border-r-line/70 pt-7">
            <Notice color={result.color} icon={portrait} title={result.best_before ? "Dein Meisterbrief bleibt" : "Noch kein Meisterbrief"}
                text={result.best_before ? `Diesmal unter ${result.pass_score} Punkten – zählt nicht gegen dich. Deine Goldkarte bleibt mit ${result.best_before} Punkten.`
                    : `${result.name} will ab ${result.pass_score} Punkten sehen. Koch das Meisterstück noch einmal – so oft du willst.`} />
        </motion.section>;
    }
    if (!letter) {
        return <motion.section data-follow initial={{ opacity: 0, y: 18 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.5, ease }} className="mt-9 border-t border-r-line/70 pt-7">
            <Notice color="#e9b949" icon={<Trophy size={22} aria-hidden="true" />} title={result.improved ? "Deine Goldkarte ist besser geworden" : "Meisterstück wieder bestanden"}
                text={result.improved ? `„${result.title}“ zählt jetzt mit dem neuen Bestwert auf deinen Speisekarten.` : `Dein Bestwert für „${result.title}“ bleibt.`} />
        </motion.section>;
    }
    return <motion.section data-follow initial={{ opacity: 0, y: 18 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.5, ease }} className="mt-9 border-t border-r-line/70 pt-7">
        <p className="text-sm font-medium text-r-muted">{result.name} hat dein Meisterstück abgenommen</p>
        <motion.div className="relative mx-auto mt-4 max-w-sm bg-[#f6efe0] px-6 pt-5 pb-6 text-center text-[#2a1f14] shadow-[0_30px_60px_-24px_rgba(0,0,0,0.9)]"
            initial={reduceMotion || replay ? false : { y: 60, rotate: 7, scale: 0.85, opacity: 0 }} animate={{ y: 0, rotate: -1.5, scale: 1, opacity: 1 }} transition={{ type: "spring", stiffness: 240, damping: 17, delay: 0.15 }}>
            <p className="text-[10px] font-bold tracking-[0.24em] uppercase opacity-60">Meisterbrief</p>
            <p className="mt-2 font-display text-2xl leading-tight font-bold">{result.title}</p>
            <p className="mt-1 font-display text-sm italic opacity-75">gez. {result.name}</p>
            <div className="relative mx-auto mt-4 h-20 w-20">
                <img src={masterSrc(result.picture)} alt="" className="h-full w-full rounded-full object-cover" style={{ boxShadow: `0 0 0 4px ${WAX}` }} />
                {!reduceMotion && !replay && <Burst colors={["#f6c445", "#fff3c2", result.color, WAX]} count={26} distance={150} delay={0.55} />}
            </div>
        </motion.div>
        <ul className="mt-6 space-y-2">
            <li><Notice color="#e9b949" icon={<Trophy size={22} aria-hidden="true" />} title="Goldkarte für deine Speisekarten"
                text="Leg sie auf eine Karte: Sie wird öfter bestellt, bringt Gäste und hebt die Gerichte ihrer Küche." /></li>
            {result.skills && result.skills.length > 0 && <li><Notice icon={<Sparkles size={22} aria-hidden="true" />} title={`+${result.skill_bonus ?? 0} Fähigkeits-XP`} text={result.skills.join(", ")} /></li>}
            {result.gear && <li><Notice color={result.color} icon={<img src={`/reise/${result.gear.picture}.webp`} alt="" className="h-11 w-11 rounded-full object-cover" />}
                title={`${result.gear.name} gehört jetzt dir`} text={`Alle Kurse von ${result.name.replace(/^(Der|Die|Dein) /, "")} geschafft.`} /></li>}
            {result.left && result.left.length > 0 && <li><Notice color={result.color} icon={<ChevronRight size={22} aria-hidden="true" />}
                title={`Noch ${result.left.length} ${result.left.length === 1 ? "Kurs" : "Kurse"} für das Ausrüstungsteil`} text={`${result.left.join(", ")} – dann gehört es dir.`} /></li>}
        </ul>
    </motion.section>;
}
