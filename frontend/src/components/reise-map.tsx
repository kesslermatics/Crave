"use client";

import { MouseEvent, useEffect, useMemo, useRef, useState } from "react";
import { motion, useReducedMotion } from "framer-motion";
import { Check, Flag, Lock, ScrollText, Sparkles } from "lucide-react";

import { pop } from "@/lib/haptics";
import { Rank, Region, Station, World, avatarProps, stationStars } from "@/lib/reise";
import { ChefAvatar, Plate, Stars, ease, tint } from "@/components/reise-ui";

export type Point = { x: number; y: number };
type MapNode = { station: Station; region: Region; x: number; y: number; size: number; order: number };

const STEP = 118;
const REGION_HEAD = 236;
const BOTTOM = 150;
const FOG = 360;

/** Rechnet die Karte von unten nach oben aus (Start unten) und dreht sie danach für das DOM um. */
function layout(world: World, width: number) {
    const center = width / 2;
    const swing = Math.min(width * 0.27, 118);
    const raw: (Omit<MapNode, "y"> & { up: number })[] = [];
    const heads: { region: Region; up: number }[] = [];
    const bands: { region: Region; from: number; to: number }[] = [];
    let up = BOTTOM;
    let order = 0;
    for (const region of world.regions) {
        const from = up;
        heads.push({ region, up: up + 100 });
        up += REGION_HEAD;
        for (const station of region.stations) {
            const exam = station.kind === "exam";
            if (exam) up += 34;
            const size = exam ? 92 : station.state === "current" ? 84 : station.state === "done" ? 70 : 58;
            raw.push({ station, region, x: exam ? center : center + swing * Math.sin(order * 1.25 + 0.5), size, order, up });
            up += exam ? STEP + 40 : STEP;
            order += 1;
        }
        bands.push({ region, from, to: up });
    }
    const fogHead = up + 100;
    const height = up + FOG;
    const flip = (value: number) => height - value;
    const nodes: MapNode[] = raw.map(({ up: value, ...node }) => ({ ...node, y: flip(value) }));
    const points: Point[] = [{ x: center, y: flip(70) }, ...nodes.map(({ x, y }) => ({ x, y })), { x: center, y: flip(up + 150) }];
    const currentIndex = nodes.findIndex((node) => node.station.state === "current");
    const reached = currentIndex === -1 ? nodes.length : currentIndex;
    return {
        height, nodes, points, currentIndex,
        donePoints: points.slice(0, reached + 2),
        heads: heads.map(({ region, up: value }) => ({ region, y: flip(value) })),
        bands: bands.map(({ region, from, to }) => ({ region, top: flip(to), bottom: flip(from) })),
        fogHead: flip(fogHead),
        startY: flip(70),
    };
}

/** Weiche Kurve durch alle Punkte (Catmull-Rom als kubische Béziers). */
function smoothPath(points: Point[]) {
    if (points.length < 2) return "";
    let d = `M ${points[0].x} ${points[0].y}`;
    for (let index = 0; index < points.length - 1; index += 1) {
        const p0 = points[index - 1] ?? points[index];
        const p1 = points[index];
        const p2 = points[index + 1];
        const p3 = points[index + 2] ?? p2;
        d += ` C ${p1.x + (p2.x - p0.x) / 6} ${p1.y + (p2.y - p0.y) / 6}, ${p2.x - (p3.x - p1.x) / 6} ${p2.y - (p3.y - p1.y) / 6}, ${p2.x} ${p2.y}`;
    }
    return d;
}

/** Feste Pseudo-Zufallszahl 0–1 – Deko soll bei jedem Render gleich liegen. */
const seeded = (seed: number) => { const value = Math.sin(seed * 12.9898) * 43758.5453; return value - Math.floor(value); };

export function ReiseMap({ world, rank, generated, arrivedFrom, shaking, onOpen }: {
    world: World; rank: Rank; generated: Set<string>;
    /** Station, von der der Avatar gerade herüberhüpft (nach einer Abgabe). */
    arrivedFrom: string | null;
    shaking: string | null;
    onOpen: (station: Station, region: Region, origin: Point) => void;
}) {
    const reduceMotion = useReducedMotion();
    const ref = useRef<HTMLDivElement>(null);
    const [width, setWidth] = useState(390);
    const map = useMemo(() => layout(world, width), [world, width]);
    const scrolledFor = useRef<string | null>(null);

    useEffect(() => {
        const element = ref.current;
        if (!element) return;
        const observer = new ResizeObserver(([entry]) => setWidth(Math.round(entry.contentRect.width)));
        observer.observe(element);
        return () => observer.disconnect();
    }, []);

    // Beim Öffnen einer Welt dort starten, wo man steht – nicht ganz unten am Start.
    useEffect(() => {
        if (!ref.current || scrolledFor.current === world.id) return;
        scrolledFor.current = world.id;
        const current = map.nodes[map.currentIndex];
        const top = ref.current.getBoundingClientRect().top + window.scrollY + (current ? current.y : 0);
        window.scrollTo({ top: Math.max(0, top - window.innerHeight * 0.55), behavior: "instant" });
    }, [map, world.id]);

    const current = map.nodes[map.currentIndex] ?? null;
    const previous = current ? map.nodes[map.currentIndex - 1] ?? null : null;
    const hopFrom = previous ?? { x: width / 2, y: map.startY };
    const dx = current ? hopFrom.x - current.x : 0;
    const dy = current ? hopFrom.y - current.y : 0;

    function open(event: MouseEvent<HTMLButtonElement>, node: MapNode) {
        const rect = event.currentTarget.getBoundingClientRect();
        onOpen(node.station, node.region, { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 });
    }

    return <div ref={ref} className="relative w-full overflow-hidden" style={{ height: map.height }}>
        {/* Landschaft pro Region */}
        {map.bands.map(({ region, top, bottom }) => <div key={region.id} aria-hidden="true" className="absolute inset-x-0" style={{
            top, height: bottom - top,
            background: `linear-gradient(to bottom, transparent, ${tint(region.tone, 18)} 14%, ${tint(region.tone, 22)} 60%, ${tint(region.tone, 14)} 92%, transparent)`,
        }}>
            {Array.from({ length: 9 }, (_, index) => {
                const seed = region.number * 31 + index;
                const left = seeded(seed) < 0.5 ? 3 + seeded(seed + 1) * 15 : 80 + seeded(seed + 1) * 15;
                return <motion.span key={index} className="absolute text-2xl opacity-40 select-none"
                    style={{ left: `${left}%`, top: `${8 + seeded(seed + 2) * 84}%`, rotate: `${(seeded(seed + 3) - 0.5) * 40}deg` }}
                    animate={reduceMotion ? undefined : { y: [0, -6, 0] }} transition={{ duration: 3 + seeded(seed + 4) * 3, repeat: Infinity, ease: "easeInOut" }}>
                    {region.decor[index % region.decor.length]}
                </motion.span>;
            })}
        </div>)}

        {/* Lichtkegel um die aktuelle Station */}
        {current && <div aria-hidden="true" className="absolute h-80 w-80 -translate-x-1/2 -translate-y-1/2 rounded-full opacity-40 blur-2xl"
            style={{ left: current.x, top: current.y, background: "radial-gradient(circle, var(--r-accent) 0%, transparent 65%)" }} />}

        {/* Der Weg: Straße, gepunktete Zukunft, leuchtender Teil bis zur aktuellen Station */}
        <svg className="absolute inset-0" width={width} height={map.height} aria-hidden="true">
            <path d={smoothPath(map.points)} fill="none" stroke="var(--r-line)" strokeWidth={16} strokeLinecap="round" />
            <path d={smoothPath(map.points)} fill="none" stroke="var(--r-muted)" strokeOpacity={0.45} strokeWidth={3} strokeDasharray="1 13" strokeLinecap="round" />
            <motion.path key={`${world.id}-${map.currentIndex}`} d={smoothPath(map.donePoints)} fill="none" stroke="var(--r-accent)" strokeWidth={6} strokeLinecap="round"
                style={{ filter: "drop-shadow(0 0 6px var(--r-accent))" }}
                initial={{ pathLength: reduceMotion ? 1 : 0 }} animate={{ pathLength: 1 }} transition={{ duration: 1.6, ease }} />
        </svg>

        {/* Start */}
        <div className="absolute left-1/2 flex -translate-x-1/2 -translate-y-1/2 flex-col items-center gap-1.5" style={{ top: map.startY }}>
            <span className="flex items-center gap-2 rounded-full border border-r-line bg-r-raised px-4 py-2 text-xs font-semibold text-r-ink shadow-lg">
                <Flag size={14} className="text-r-accent" aria-hidden="true" />Start · {world.started}
            </span>
            <span className="text-[11px] text-r-muted">Hier begann deine Reise</span>
        </div>

        {/* Regions-Banner */}
        {map.heads.map(({ region, y }) => {
            const stars = region.stations.reduce((sum, station) => sum + (station.kind === "station" ? stationStars(station) : 0), 0);
            const total = region.stations.filter((station) => station.kind === "station").length * 3;
            const exam = region.stations.find((station) => station.kind === "exam");
            return <motion.div key={region.id} className="absolute left-1/2 w-[min(88%,380px)] -translate-x-1/2 -translate-y-1/2" style={{ top: y }}
                initial={{ opacity: 0, y: 20 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true, margin: "-60px" }} transition={{ duration: 0.6, ease }}>
                <div className="relative overflow-hidden rounded-[1.75rem] border border-r-line p-4 shadow-[0_18px_40px_-24px_rgba(0,0,0,0.6)] backdrop-blur-md" style={{ background: tint(region.tone, 34) }}>
                    <div className="flex items-center gap-4">
                        <span className="grid h-[4.5rem] w-[4.5rem] shrink-0 place-items-center rounded-[1.35rem] text-[2.6rem] shadow-[inset_0_-6px_12px_rgba(0,0,0,0.25)]"
                            style={{ background: `radial-gradient(circle at 50% 30%, color-mix(in oklab, ${region.tone} 75%, white), color-mix(in oklab, ${region.tone} 70%, black))` }}>{region.emoji}</span>
                        <div className="min-w-0">
                            <p className="text-[10px] font-semibold tracking-[0.2em] text-r-muted uppercase">Region {region.number}</p>
                            <p className="font-display text-[1.6rem] leading-tight font-semibold text-r-ink">{region.name}</p>
                            <p className="mt-0.5 text-xs leading-5 text-r-muted">{region.theme}</p>
                        </div>
                    </div>
                    <div className="mt-3 flex items-center justify-between gap-2 border-t border-r-line pt-3 text-xs font-semibold text-r-ink">
                        <span className="flex items-center gap-1.5"><Stars count={stars === total ? 3 : stars >= total * 0.66 ? 2 : stars > 0 ? 1 : 0} size={12} /><span className="tabular-nums">{stars}/{total}</span></span>
                        {exam?.state === "done"
                            ? <span className="flex items-center gap-1 rounded-full bg-r-gold/20 px-2.5 py-1 text-r-gold"><Check size={12} strokeWidth={3} aria-hidden="true" />Prüfung bestanden</span>
                            : <span className="text-r-muted">Prüfung offen</span>}
                    </div>
                </div>
            </motion.div>;
        })}

        {/* Stationen */}
        {map.nodes.map((node) => <StationNode key={node.station.id} node={node} center={width / 2} generated={generated.has(node.station.id)} shaking={shaking === node.station.id}
            onClick={(event) => open(event, node)} />)}

        {/* Avatar: hüpft von der letzten Station auf die aktuelle */}
        {current && <motion.div key={`${world.id}-${current.station.id}`} className="pointer-events-none absolute z-20" style={{ left: current.x - 26, top: current.y - current.size / 2 - 66 }}
            initial={reduceMotion ? false : { x: dx, y: dy, opacity: arrivedFrom ? 1 : 0 }}
            animate={{ x: [dx, dx / 2, 0], y: [dy, dy / 2 - 70, 0], opacity: 1 }}
            transition={{ duration: arrivedFrom ? 1.1 : 0.9, delay: arrivedFrom ? 0.5 : 0.7, ease: "easeInOut", times: [0, 0.5, 1] }}
            onAnimationComplete={() => { if (arrivedFrom) pop(); }}>
            <motion.div animate={reduceMotion ? undefined : { y: [0, -5, 0] }} transition={{ duration: 2.4, repeat: Infinity, ease: "easeInOut" }}>
                <ChefAvatar {...avatarProps(rank)} size={52} />
            </motion.div>
        </motion.div>}

        {/* Nebel über der nächsten, unentdeckten Region */}
        <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 top-0 h-[560px]" style={{ background: "linear-gradient(to bottom, var(--r-bg) 34%, color-mix(in oklab, var(--r-bg) 70%, transparent) 62%, transparent)" }}>
            {[0, 1, 2, 3].map((index) => <motion.span key={index} className="absolute h-40 w-64 rounded-full bg-r-muted/15 blur-3xl"
                style={{ left: `${-10 + index * 28}%`, top: 220 + (index % 2) * 90 }}
                animate={reduceMotion ? undefined : { x: [0, 40, 0] }} transition={{ duration: 9 + index * 2, repeat: Infinity, ease: "easeInOut" }} />)}
        </div>
        <div className="absolute left-1/2 w-[min(80%,320px)] -translate-x-1/2 -translate-y-1/2 text-center" style={{ top: map.fogHead + 40 }}>
            <span className="mx-auto grid h-16 w-16 place-items-center rounded-[1.25rem] border border-dashed border-r-muted/40 text-3xl opacity-60 blur-[1.5px]">{world.upcoming.emoji}</span>
            <p className="mt-3 text-[10px] font-semibold tracking-[0.2em] text-r-muted uppercase">Region {world.upcoming.number}</p>
            <p className="font-display text-xl text-r-ink/70">Noch im Nebel</p>
            <p className="mt-1 text-xs leading-5 text-r-muted">Besteh die Prüfung, dann lichtet sich der Nebel.</p>
        </div>
    </div>;
}

function StationNode({ node, center, generated, shaking, onClick }: { node: MapNode; center: number; generated: boolean; shaking: boolean; onClick: (event: MouseEvent<HTMLButtonElement>) => void }) {
    const reduceMotion = useReducedMotion();
    const { station, x, y, size } = node;
    const exam = station.kind === "exam";
    const labelLeft = x > center + 4;
    const stars = stationStars(station);
    const isCurrent = station.state === "current";
    const locked = station.state === "locked";

    const face = exam
        ? <span className={`grid h-full w-full rotate-45 place-items-center rounded-[1.6rem] border-[3px] shadow-[0_14px_30px_-12px_var(--r-exam)] ${locked ? "border-r-exam/40 bg-r-raised" : "border-r-gold bg-[linear-gradient(135deg,var(--r-exam),color-mix(in_oklab,var(--r-exam)_60%,black))]"}`}>
            <span className="-rotate-45">
                {station.state === "done" ? <Check size={34} strokeWidth={3} className="text-r-gold" /> : <ScrollText size={32} strokeWidth={2} className={locked ? "text-r-exam/70" : "text-white"} />}
            </span>
        </span>
        : locked
            ? <span className="grid h-full w-full place-items-center rounded-full border-2 border-dashed border-r-muted/35 bg-r-raised"><Lock size={18} className="text-r-muted/70" /></span>
            : <span className="block h-full w-full rounded-full bg-r-accent p-[3px] shadow-[0_10px_26px_-10px_var(--r-accent)]">
                {isCurrent && !generated
                    ? <span className="grid h-full w-full place-items-center rounded-full bg-[radial-gradient(circle_at_50%_40%,color-mix(in_oklab,var(--r-accent)_35%,var(--r-raised)),var(--r-raised))]">
                        <motion.span animate={reduceMotion ? undefined : { rotate: [0, 12, -12, 0], scale: [1, 1.12, 1] }} transition={{ duration: 2.6, repeat: Infinity }}><Sparkles size={30} className="text-r-accent" /></motion.span>
                    </span>
                    : <Plate emoji={station.emoji} size={size} />}
            </span>;

    return <motion.div className="absolute z-10" style={{ left: x - size / 2, top: y - size / 2, width: size, height: size }}
        initial={reduceMotion ? false : { opacity: 0, scale: 0.6 }} whileInView={{ opacity: 1, scale: 1 }} viewport={{ once: true, margin: "-20px" }}
        transition={{ type: "spring", stiffness: 260, damping: 20 }}>
        {isCurrent && !reduceMotion && [0, 1].map((ring) => <motion.span key={ring} aria-hidden="true" className="absolute inset-0 rounded-full border-2 border-r-accent"
            animate={{ scale: [1, 1.7], opacity: [0.7, 0] }} transition={{ duration: 2, repeat: Infinity, delay: ring, ease: "easeOut" }} />)}
        {exam && locked && <span aria-hidden="true" className="absolute top-1/2 left-1/2 -z-10 flex w-[15rem] -translate-x-1/2 -translate-y-1/2 items-center justify-between">
            <span className="h-16 w-4 rounded-t-full border border-r-line bg-r-raised" />
            <span className="mx-1 h-0 flex-1 border-t-[3px] border-dashed border-r-exam/45" />
            <span className="h-16 w-4 rounded-t-full border border-r-line bg-r-raised" />
        </span>}
        <motion.button type="button" onClick={onClick} whileTap={{ scale: 0.9 }}
            animate={shaking ? { x: [0, -9, 8, -6, 4, 0] } : { x: 0 }} transition={shaking ? { duration: 0.4 } : { type: "spring", stiffness: 500, damping: 25 }}
            aria-label={`${exam ? "Prüfung" : `Station ${station.number}`}: ${locked ? station.teaser : station.title}${locked ? " (gesperrt)" : ""}${stars ? `, ${stars} Sterne` : ""}`}
            className="relative block h-full w-full rounded-full focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-r-accent/50">
            {face}
        </motion.button>

        {!exam && station.state === "done" && <span className="absolute top-full left-1/2 mt-1.5 -translate-x-1/2 rounded-full bg-r-raised/90 px-1.5 py-0.5 shadow-md"><Stars count={stars} size={12} /></span>}

        {exam
            ? <span className="absolute top-full left-1/2 mt-3 w-44 -translate-x-1/2 text-center">
                <span className={`inline-block rounded-full px-3 py-1 text-[10px] font-bold tracking-[0.2em] uppercase ${locked ? "bg-r-exam/15 text-r-exam" : "bg-r-gold text-[#3a2a00]"}`}>{station.state === "done" ? "Bestanden" : "Prüfung"}</span>
                <span className="mt-1 block text-xs font-semibold text-r-ink">{station.title.replace(/^Prüfung: /, "")}</span>
            </span>
            : <span className={`pointer-events-none absolute top-1/2 w-32 -translate-y-1/2 ${labelLeft ? "right-[calc(100%+14px)] text-right" : "left-[calc(100%+14px)] text-left"}`}>
                <span className="block text-[10px] font-semibold tracking-[0.16em] text-r-muted uppercase">Station {station.number}</span>
                <span className={`block text-[13px] leading-tight font-semibold ${locked ? "text-r-muted" : "text-r-ink"}`}>{locked ? station.teaser : isCurrent && !generated ? "Neues Gericht" : station.title}</span>
                {isCurrent && <span className="mt-1 inline-block rounded-full bg-r-accent px-2 py-0.5 text-[10px] font-bold text-r-on-accent">{generated ? "Jetzt kochen" : station.teaser}</span>}
            </span>}
    </motion.div>;
}
