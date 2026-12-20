"use client";

/* eslint-disable @next/next/no-img-element -- generierte Wahrzeichen (Data-URLs) und feste Ausrüstungs-Bilder */

import { MouseEvent, useEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { Award, ChevronRight, Crown, Flag, GraduationCap, Lock, Plus, RotateCcw, ScrollText, Signpost, Sparkles, X } from "lucide-react";

import { celebrate, pop } from "@/lib/haptics";
import { Chef, CoursePath, EXAM_TITLES, GOLD_SEAL, GearKey, Region, Station, World, examPassed, examType, gearItem, gearSrc, regionPerfect, shortDate, specialLabel, stationLabel, stationStars, visitorSrc } from "@/lib/reise";
import { ShineSweep } from "@/components/reise-collection";
import { Burst, ChefPortrait, CyclingLine, Plate, Point, Seal, Stars, cssVars, ease, tint } from "@/components/reise-ui";
import { SKIN_STYLES, SkinBackdrop, SkinRoad } from "@/components/reise-skins";
import { RivalBadge } from "@/components/reise-rival";

export type { Point };

type MapNode = { station: Station; region: Region; x: number; y: number; size: number; order: number };
/** Ein kleiner Kreis neben einer Station: eine Extra-Station oder das „+“, mit dem man sich eine wünscht. */
type Satellite = { key: string; kind: "extra" | "wish"; node: MapNode | null; x: number; y: number; from: Point; anchor: string };

const SAT = 48;
type Box = { left: number; right: number; top: number; bottom: number };
const boxOverlap = (x: number, y: number, r: number, box: Box) => {
    const dx = Math.max(box.left - x, 0, x - box.right);
    const dy = Math.max(box.top - y, 0, y - box.bottom);
    return Math.max(0, r - Math.hypot(dx, dy));
};
const segmentDistance = (point: Point, a: Point, b: Point) => {
    const length = (b.x - a.x) ** 2 + (b.y - a.y) ** 2;
    const t = length ? Math.max(0, Math.min(1, ((point.x - a.x) * (b.x - a.x) + (point.y - a.y) * (b.y - a.y)) / length)) : 0;
    return Math.hypot(point.x - (a.x + t * (b.x - a.x)), point.y - (a.y + t * (b.y - a.y)));
};

/**
 * Extra-Stationen hängen als kleine Kreise an einer Station: offene und das „+“ an der aktuellen, gekochte dort, wo sie
 * gewünscht wurden. Jeder Kreis nimmt die freieste Stelle rund um seine Station: nicht auf anderen Stationen, Beschriftungen,
 * dem Koch, dem Weg oder den Bannern, und nicht über den Rand.
 */
function placeSatellites(world: World, nodes: MapNode[], currentIndex: number, width: number, blocked: Box[]) {
    const center = width / 2;
    const anchorNode = nodes[currentIndex] ?? nodes[nodes.length - 1];
    if (!anchorNode) return [];
    const groups = new Map<number, { kind: "extra" | "wish"; node: MapNode | null }[]>();
    const add = (index: number, item: { kind: "extra" | "wish"; node: MapNode | null }) => groups.set(index, [...(groups.get(index) ?? []), item]);
    const anchorIndex = nodes.indexOf(anchorNode);
    const extras = world.extras ?? [];
    for (const item of extras.filter((extra) => extra.station.state !== "done")) add(anchorIndex, { kind: "extra", node: { station: item.station, region: item.region, x: 0, y: 0, size: SAT, order: -1 } });
    add(anchorIndex, { kind: "wish", node: null });
    for (const item of [...extras].filter((extra) => extra.station.state === "done").reverse()) {
        const at = nodes.findIndex((node) => node.station.id === item.at);
        add(at >= 0 ? at : anchorIndex, { kind: "extra", node: { station: item.station, region: item.region, x: 0, y: 0, size: SAT, order: -1 } });
    }
    // Beschriftungen und der Koch über der aktuellen Station sind belegt.
    const labels: Box[] = nodes.map((node) => node.station.kind === "exam"
        ? { left: node.x - 90, right: node.x + 90, top: node.y + node.size / 2, bottom: node.y + node.size / 2 + 52 }
        : node.x > center + 4
            ? { left: node.x - node.size / 2 - 146, right: node.x - node.size / 2 - 10, top: node.y - 34, bottom: node.y + 34 }
            : { left: node.x + node.size / 2 + 10, right: node.x + node.size / 2 + 146, top: node.y - 34, bottom: node.y + 34 });
    const avatar: Box = { left: anchorNode.x - 32, right: anchorNode.x + 32, top: anchorNode.y - anchorNode.size / 2 - 70, bottom: anchorNode.y - anchorNode.size / 2 + 12 };
    const placed: Satellite[] = [];
    for (const [index, items] of groups) {
        const anchor = nodes[index];
        const outer = anchor.x > center + 4 ? 1 : -1;
        const neighbours = [nodes[index - 1], nodes[index + 1]].filter(Boolean);
        // Erst auf der Außenseite (ohne Beschriftung), schräg nach unten und oben, dann weiter weg und um die Station herum.
        const candidates = [0, 1].flatMap((ring) => [30, -30, 75, -75, 115, -115, 155, -155, 0].map((angle) => {
            const radius = anchor.size / 2 + SAT / 2 + 18 + ring * 58;
            const radians = (angle * Math.PI) / 180;
            return { x: anchor.x + outer * Math.cos(radians) * radius, y: anchor.y + Math.sin(radians) * radius };
        }));
        for (const [position, item] of items.slice(0, 6).entries()) {
            const penalty = (point: Point) => {
                let sum = Math.max(0, SAT / 2 + 12 - point.x) + Math.max(0, point.x - (width - SAT / 2 - 12));
                for (const node of nodes) sum += Math.max(0, node.size / 2 + SAT / 2 + 8 - Math.hypot(point.x - node.x, point.y - node.y));
                for (const box of [...labels, avatar, ...blocked]) sum += boxOverlap(point.x, point.y, SAT / 2 + 4, box);
                for (const other of placed) sum += Math.max(0, SAT + 16 - Math.hypot(point.x - other.x, point.y - other.y));
                for (const neighbour of neighbours) sum += Math.max(0, SAT / 2 + 8 - segmentDistance(point, anchor, neighbour)) * 0.6;
                return sum;
            };
            let best = candidates[0];
            let bestPenalty = Infinity;
            for (const candidate of candidates) {
                const value = penalty(candidate);
                if (value < bestPenalty - 0.5) { best = candidate; bestPenalty = value; }
                if (value === 0) break;
            }
            // Wird es zu eng, bleiben ältere gekochte weg; offene und das „+“ stehen immer da.
            if (bestPenalty > 24 && item.node?.station.state === "done" && position > 0) continue;
            const direction = Math.hypot(best.x - anchor.x, best.y - anchor.y) || 1;
            placed.push({
                key: item.node?.station.id ?? `wish-${anchor.station.id}`, kind: item.kind, x: best.x, y: best.y, anchor: anchor.station.id,
                node: item.node && { ...item.node, x: best.x, y: best.y },
                from: { x: anchor.x + ((best.x - anchor.x) / direction) * (anchor.size / 2 + 3), y: anchor.y + ((best.y - anchor.y) / direction) * (anchor.size / 2 + 3) },
            });
        }
    }
    return placed;
}

const STEP = 118;
/** Platz für Banner und Wahrzeichen am Anfang jeder Region; die Mitte des Banners liegt BANNER über dem Regionsbeginn. */
const REGION_HEAD = 390;
const BANNER = 120;
/** Das Wahrzeichen steht auf dem Banner und ragt LANDMARK_OVERLAP Pixel hinein. */
const LANDMARK = 140;
const LANDMARK_OVERLAP = 40;
const BOTTOM = 150;
const FOG = 360;
/** Das Tor über der letzten Prüfung einer Region: Abstand zur Prüfung und zusätzlicher Platz bis zur nächsten Region. */
const GATE_GAP = 150;
const GATE_ROOM = 110;

/** Rechnet die Karte von unten nach oben aus (Start unten) und dreht sie danach für das DOM um. */
function layout(world: World, width: number) {
    const center = width / 2;
    const swing = Math.min(width * 0.27, 118);
    const raw: (Omit<MapNode, "y"> & { up: number })[] = [];
    const heads: { region: Region; up: number }[] = [];
    const bands: { region: Region; from: number; to: number }[] = [];
    const gates: { region: Region; up: number }[] = [];
    let up = BOTTOM;
    let order = 0;
    for (const region of world.regions) {
        const from = up;
        heads.push({ region, up: up + BANNER });
        up += REGION_HEAD;
        for (const station of region.stations) {
            const exam = station.kind === "exam";
            if (exam) up += 34;
            const size = exam ? 92 : station.state === "current" ? 84 : station.state === "done" ? 70 : 58;
            raw.push({ station, region, x: exam ? center : center + swing * Math.sin(order * 1.25 + 0.5), size, order, up });
            up += exam ? STEP + 40 : STEP;
            order += 1;
        }
        // Endet die Region mit einer Prüfung (auch einer Nachprüfung), steht darüber das Tor zur nächsten.
        const last = raw[raw.length - 1];
        if (last && last.region.id === region.id && last.station.kind === "exam") {
            gates.push({ region, up: last.up + GATE_GAP });
            up += GATE_ROOM;
        }
        bands.push({ region, from, to: up });
    }
    // In einer neuen Welt (noch keine Region) sitzt der Nebel höher, damit der Planungs-Hinweis Abstand zum Start hat.
    const fogHead = up + (world.regions.length ? 100 : 160);
    const height = up + FOG;
    const flip = (value: number) => height - value;
    const nodes: MapNode[] = raw.map(({ up: value, ...node }) => ({ ...node, y: flip(value) }));
    const points: Point[] = [{ x: center, y: flip(70) }, ...nodes.map(({ x, y }) => ({ x, y })), { x: center, y: flip(up + 150) }];
    const currentIndex = nodes.findIndex((node) => node.station.state === "current");
    // Leuchtender Weg bis zur aktuellen Station; ohne aktuelle (nächste Region wird geplant) bis zur letzten.
    const reached = currentIndex === -1 ? nodes.length + 1 : currentIndex + 2;
    const blocked: Box[] = [
        ...heads.map(({ up: value }) => ({ left: 0, right: width, top: flip(value) - 190, bottom: flip(value) + 50 })),
        ...gates.map(({ up: value }) => ({ left: center - 95, right: center + 95, top: flip(value) - 70, bottom: flip(value) + 45 })),
    ];
    const satellites = placeSatellites(world, nodes, currentIndex, width, blocked);
    return {
        height, nodes, points, currentIndex, satellites,
        donePoints: points.slice(0, reached),
        heads: heads.map(({ region, up: value }) => ({ region, y: flip(value) })),
        bands: bands.map(({ region, from, to }) => ({ region, top: flip(to), bottom: flip(from) })),
        gates: gates.map(({ region, up: value }) => ({ region, y: flip(value) })),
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

export function ReiseMap({ world, rankIndex, chef, gear, arrivedFrom, shaking, sparkle, onOpen, onRetryPlan, onWish }: {
    world: World;
    /** Rang der Person: bestimmt das Porträt des Kochs auf der Karte. */
    rankIndex: number; chef: Chef;
    /** Die zuletzt verdiente Ausrüstung: trägt der Koch als kleines Abzeichen. */
    gear: GearKey | null;
    /** Station, von der der Avatar gerade herüberhüpft (nach einer Abgabe). */
    arrivedFrom: string | null;
    shaking: string | null;
    /** Station, die gerade zur Wunsch-Station wurde: funkelt einmal. */
    sparkle: string | null;
    onOpen: (station: Station, region: Region, origin: Point) => void;
    onRetryPlan: () => void;
    /** Das „+“ an der aktuellen Station: eine Extra-Station wünschen. */
    onWish: () => void;
    /** Nach einem Abschluss: eine der vorgeschlagenen Spezialisierungen wählen. */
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

    // Beim Öffnen einer Welt dort starten, wo man steht – nicht ganz unten am Start. Geht es weiter (nächste Station,
    // neue Region geplant, Nachhilfe), sanft mitfahren: auf die Mitte zwischen alter und neuer Station, damit der
    // Sprung des Kochs und ein Tor dazwischen zu sehen sind. Die Karte wächst nach oben, darum bei jeder neuen Station.
    useEffect(() => {
        const node = map.nodes[map.currentIndex] ?? map.nodes[map.nodes.length - 1];
        const key = `${world.id}:${map.currentIndex >= 0 ? node?.station.id : "none"}`;
        if (!ref.current || scrolledFor.current === key) return;
        const first = !scrolledFor.current?.startsWith(`${world.id}:`);
        scrolledFor.current = key;
        const before = !first && map.currentIndex > 0 ? map.nodes[map.currentIndex - 1] : null;
        const target = node ? before ? (node.y + before.y) / 2 : node.y : 0;
        const top = ref.current.getBoundingClientRect().top + window.scrollY + target;
        window.scrollTo({ top: Math.max(0, top - window.innerHeight * (before ? 0.5 : 0.55)), behavior: first ? "instant" : "smooth" });
    }, [map, world.id]);

    // Eine neue Wunsch-Station: dorthin fahren, dann funkelt sie.
    useEffect(() => {
        const node = sparkle ? map.nodes.find((item) => item.station.id === sparkle) : null;
        if (!node || !ref.current) return;
        const top = ref.current.getBoundingClientRect().top + window.scrollY + node.y;
        window.scrollTo({ top: Math.max(0, top - window.innerHeight * 0.5), behavior: "smooth" });
    }, [sparkle, map]);

    // Ohne aktuelle Station (die nächste Region wird gerade geplant) wartet der Koch auf der letzten.
    const current = map.nodes[map.currentIndex] ?? map.nodes[map.nodes.length - 1] ?? null;
    const previous = map.currentIndex > 0 ? map.nodes[map.currentIndex - 1] : null;
    const hopFrom = previous ?? { x: width / 2, y: map.startY };
    const dx = current ? hopFrom.x - current.x : 0;
    const dy = current ? hopFrom.y - current.y : 0;

    // An Stationen mit Extra-Kreisen schweben keine Zutaten: der Platz gehört den Kreisen.
    const crowded = new Set(map.satellites.map((satellite) => satellite.anchor));

    function open(event: MouseEvent<HTMLButtonElement>, node: MapNode) {
        const rect = event.currentTarget.getBoundingClientRect();
        onOpen(node.station, node.region, { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 });
    }

    // Kartenstil aus dem Laden (Phase 7): eigene Farben nur für die Karte, Hintergrund, Deko und Weg.
    const skin = world.skin ? SKIN_STYLES[world.skin] ?? null : null;
    const bands = skin?.bands ?? 1;
    const allPath = smoothPath(map.points);
    // Gerade den Lehrplan abgeschlossen: Die KI sucht Zweige, der Hauptweg geht weiter. Oder ein neuer Zweig plant seine erste Region.
    const lastRegion = world.regions[world.regions.length - 1];
    const active = world.course?.active ?? null;
    const branchStart = Boolean(active && lastRegion?.branch !== active);
    const finishing = Boolean(!active && lastRegion && world.course?.completed.some((item) => item.kind === "lehrplan" && item.region === lastRegion.number));
    const branches = new Map((world.course?.paths ?? []).map((path) => [path.key, path]));
    const donePath = smoothPath(map.donePoints);
    // Die Regionen tönen durchscheinend: Auf der normalen Karte sieht das aus wie vorher, auf einem Kartenstil bleibt dessen Fläche sichtbar.
    const wash = (tone: string, percent: number) => `color-mix(in oklab, ${tone} ${percent * bands}%, transparent)`;
    return <div ref={ref} className="relative w-full overflow-hidden" style={{ height: map.height, ...(skin ? { ...cssVars(skin.vars), background: skin.background } : {}) }}>
        {/* Landschaft pro Region */}
        {map.bands.map(({ region, top, bottom }) => {
            // Eine perfekte Region (alle Stationen drei Sterne, Gold-Siegel) liegt in goldenem Licht.
            const perfect = regionPerfect(region);
            const tone = perfect ? `color-mix(in oklab, ${region.tone} 35%, var(--r-gold))` : region.tone;
            return <div key={region.id} aria-hidden="true" className="absolute inset-x-0 transition-[background] duration-1000" style={{
            top, height: bottom - top,
            background: `linear-gradient(to bottom, transparent, ${wash(tone, 18)} 14%, ${wash(tone, 22)} 60%, ${wash(tone, 14)} 92%, transparent)`,
        }}>
            {perfect && !reduceMotion && Array.from({ length: 6 }, (_, index) => {
                const seed = region.number * 17 + index;
                return <motion.span key={`twinkle-${index}`} className="absolute text-xs text-r-gold select-none"
                    style={{ left: `${seeded(seed) < 0.5 ? 4 + seeded(seed + 1) * 12 : 84 + seeded(seed + 1) * 12}%`, top: `${10 + seeded(seed + 2) * 80}%` }}
                    animate={{ opacity: [0, 0.9, 0], scale: [0.6, 1.1, 0.6] }} transition={{ duration: 2.4, repeat: Infinity, delay: seeded(seed + 3) * 3, ease: "easeInOut" }}>✦</motion.span>;
            })}
            {/* Hintergrund-Deko: klein und leicht unscharf, damit die Zutaten der Stationen davor stehen */}
            {Array.from({ length: 7 }, (_, index) => {
                const seed = region.number * 31 + index;
                const left = seeded(seed) < 0.5 ? 2 + seeded(seed + 1) * 9 : 87 + seeded(seed + 1) * 9;
                return <motion.span key={index} className="absolute text-lg opacity-30 blur-[1px] select-none"
                    style={{ left: `${left}%`, top: `${8 + seeded(seed + 2) * 84}%`, rotate: `${(seeded(seed + 3) - 0.5) * 40}deg`, ...skin?.decor }}
                    animate={reduceMotion ? undefined : { y: [0, -6, 0] }} transition={{ duration: 3 + seeded(seed + 4) * 3, repeat: Infinity, ease: "easeInOut" }}>
                    {region.decor[index % region.decor.length]}
                </motion.span>;
            })}
        </div>;
        })}

        {/* Deko des Kartenstils über den Regionen, unter Weg und Stationen */}
        {skin && world.skin && <SkinBackdrop skin={world.skin} height={map.height} width={width} path={donePath} startY={map.startY} />}

        {/* Lichtkegel um die aktuelle Station */}
        {current && <div aria-hidden="true" className="absolute h-80 w-80 -translate-x-1/2 -translate-y-1/2 rounded-full opacity-40 blur-2xl"
            style={{ left: current.x, top: current.y, background: "radial-gradient(circle, var(--r-accent) 0%, transparent 65%)" }} />}

        {/* Der Weg: Straße, gepunktete Zukunft, leuchtender Teil bis zur aktuellen Station */}
        <svg className="absolute inset-0" width={width} height={map.height} aria-hidden="true">
            {skin
                ? <>
                    <SkinRoad style={skin} all={allPath} />
                    {/* Gestrichelte Wege lassen sich nicht über pathLength zeichnen (das nutzt selbst die Strichelung): sie blenden ein. */}
                    {skin.done.dash
                        ? <motion.path key={`${world.id}-${map.currentIndex}`} d={donePath} fill="none" stroke={skin.done.color} strokeWidth={skin.done.width} strokeDasharray={skin.done.dash} strokeLinecap="round"
                            initial={{ opacity: reduceMotion ? 1 : 0 }} animate={{ opacity: 1 }} transition={{ duration: 1.2, ease }} />
                        : <motion.path key={`${world.id}-${map.currentIndex}`} d={donePath} fill="none" stroke={skin.done.color} strokeWidth={skin.done.width} strokeLinecap="round"
                            filter={skin.chalk ? "url(#reise-chalk)" : undefined} style={skin.done.glow ? { filter: `drop-shadow(0 0 6px ${skin.done.glow})` } : undefined}
                            initial={{ pathLength: reduceMotion ? 1 : 0 }} animate={{ pathLength: 1 }} transition={{ duration: 1.6, ease }} />}
                    {/* Von Hand gezeichnet: ein zweiter, dünner und leicht versetzter Strich. */}
                    {skin.sketch && <path d={donePath} transform="translate(1.6 -1.2)" fill="none" stroke={skin.done.color} strokeOpacity={0.45} strokeWidth={Math.max(1.5, skin.done.width - 2.5)}
                        strokeDasharray={skin.done.dash ? "22 5 6 9" : "40 4 12 6"} strokeLinecap="round" />}
                </>
                : <>
                    <path d={allPath} fill="none" stroke="var(--r-line)" strokeWidth={16} strokeLinecap="round" />
                    <path d={allPath} fill="none" stroke="var(--r-muted)" strokeOpacity={0.45} strokeWidth={3} strokeDasharray="1 13" strokeLinecap="round" />
                    <motion.path key={`${world.id}-${map.currentIndex}`} d={donePath} fill="none" stroke="var(--r-accent)" strokeWidth={6} strokeLinecap="round"
                        style={{ filter: "drop-shadow(0 0 6px var(--r-accent))" }}
                        initial={{ pathLength: reduceMotion ? 1 : 0 }} animate={{ pathLength: 1 }} transition={{ duration: 1.6, ease }} />
                </>}
            {/* Extra-Stationen hängen an ihrer Station: ein kurzer gestrichelter Faden. */}
            {map.satellites.map((satellite) => <line key={satellite.key} x1={satellite.from.x} y1={satellite.from.y} x2={satellite.x} y2={satellite.y}
                stroke="var(--r-accent)" strokeOpacity={satellite.node?.station.state === "done" ? 0.35 : 0.6} strokeWidth={2} strokeDasharray="3 5" strokeLinecap="round" />)}
        </svg>

        {/* Start */}
        <div className="absolute left-1/2 flex -translate-x-1/2 -translate-y-1/2 flex-col items-center gap-1.5" style={{ top: map.startY }}>
            <span className="grid h-10 w-10 place-items-center rounded-full bg-r-accent text-r-on-accent shadow-[0_0_0_5px_color-mix(in_oklab,var(--r-accent)_22%,transparent),0_10px_24px_-8px_var(--r-accent)]">
                <Flag size={18} aria-hidden="true" />
            </span>
            <span className="text-sm font-semibold text-r-ink drop-shadow-[0_2px_6px_rgba(0,0,0,0.6)]">Start am {shortDate(world.started)}</span>
            <span className="-mt-1 text-xs text-r-muted">Hier begann deine Reise</span>
        </div>

        {/* Regions-Banner mit Wahrzeichen */}
        {map.heads.map(({ region, y }, index) => <RegionBanner key={region.id} region={region} y={y}
            branch={region.branch && map.heads[index - 1]?.region.branch !== region.branch ? branches.get(region.branch) : undefined} />)}

        {/* Tore zwischen den Regionen: zu, bis die Prüfung bestanden ist – dann schwingen sie auf. */}
        {map.gates.map(({ region, y }) => <Gate key={region.id} y={y} open={region.exam_passed} gold={(region.exam_score ?? 0) >= GOLD_SEAL} />)}

        {/* Stationen */}
        {map.nodes.map((node) => <StationNode key={node.station.id} node={node} center={width / 2} shaking={shaking === node.station.id}
            sparkle={sparkle === node.station.id} crowded={crowded.has(node.station.id)} onClick={(event) => open(event, node)} />)}

        {/* Extra-Stationen und das „+“ als kleine Kreise an ihrer Station */}
        {map.satellites.map((satellite) => <SatelliteNode key={satellite.key} satellite={satellite} onWish={onWish}
            onOpen={(event) => { if (satellite.node) open(event, satellite.node); }} />)}

        {/* Avatar: hüpft von der letzten Station auf die aktuelle */}
        {current && <motion.div key={`${world.id}-${current.station.id}`} className="pointer-events-none absolute z-20" style={{ left: current.x - 26, top: current.y - current.size / 2 - 66 }}
            initial={reduceMotion ? false : { x: dx, y: dy, opacity: arrivedFrom ? 1 : 0 }}
            animate={{ x: [dx, dx / 2, 0], y: [dy, dy / 2 - 70, 0], opacity: 1 }}
            transition={{ duration: arrivedFrom ? 1.1 : 0.9, delay: arrivedFrom ? 0.5 : 0.7, ease: "easeInOut", times: [0, 0.5, 1] }}
            onAnimationComplete={() => { if (arrivedFrom) pop(); }}>
            <motion.div className="relative mt-6" animate={reduceMotion ? undefined : { y: [0, -5, 0] }} transition={{ duration: 2.4, repeat: Infinity, ease: "easeInOut" }}>
                <ChefPortrait rank={rankIndex} chef={chef} size={52} className="border-[3px] border-r-accent shadow-[0_10px_24px_-8px_rgba(0,0,0,0.7)]" />
                {gear && <img src={gearSrc(gear)} alt={gearItem(gear).name} className="absolute -right-2.5 -bottom-1 h-7 w-7 rounded-full border-2 border-r-gold/80 object-cover shadow-md" />}
            </motion.div>
        </motion.div>}

        {/* Ein Kartenstil liegt wie ein Blatt auf der dunklen Reise: oben weich in den Seitenhintergrund (Pergament: gerissener Rand). */}
        {world.skin === "schatzkarte"
            ? <svg aria-hidden="true" className="pointer-events-none absolute inset-x-0 top-0 z-[1]" width={width} height={16} viewBox={`0 0 ${width} 16`} preserveAspectRatio="none">
                <path d={`M0 0 H${width} V6 ${Array.from({ length: Math.ceil(width / 14) }, (_, index) => `L${width - index * 14 - 7} ${6 + seeded(index + 5) * 9} L${width - index * 14 - 14} ${4 + seeded(index + 9) * 5}`).join(" ")} L0 6 Z`} fill="#15110d" />
            </svg>
            : skin && <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 top-0 z-[1] h-20 bg-[linear-gradient(#15110d,transparent)]" />}

        {/* Nebel über der nächsten, unentdeckten Region */}
        <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 top-0 h-[560px]" style={{ background: "linear-gradient(to bottom, var(--r-bg) 34%, color-mix(in oklab, var(--r-bg) 70%, transparent) 62%, transparent)" }}>
            {[0, 1, 2, 3].map((index) => <motion.span key={index} className="absolute h-40 w-64 rounded-full bg-r-muted/15 blur-3xl"
                style={{ left: `${-10 + index * 28}%`, top: 220 + (index % 2) * 90 }}
                animate={reduceMotion ? undefined : { x: [0, 40, 0] }} transition={{ duration: 9 + index * 2, repeat: Infinity, ease: "easeInOut" }} />)}
        </div>
        <div className="absolute left-1/2 w-[min(80%,320px)] -translate-x-1/2 -translate-y-1/2 text-center" style={{ top: map.fogHead + 40 }}>
            <motion.span className={`mx-auto grid h-16 w-16 place-items-center rounded-[1.25rem] border border-dashed border-r-muted/40 text-3xl ${world.planning ? "" : "opacity-60 blur-[1.5px]"}`}
                animate={world.planning && !reduceMotion ? { opacity: [0.4, 1, 0.4], filter: ["blur(2px)", "blur(0px)", "blur(2px)"] } : undefined}
                transition={{ duration: 2.2, repeat: Infinity, ease: "easeInOut" }}>{world.upcoming.emoji}</motion.span>
            <p className="mt-3 text-xs font-medium text-r-muted">Region {world.upcoming.number}</p>
            {world.planning
                ? <>
                    <p className="font-display text-xl text-r-ink">Der Nebel lichtet sich …</p>
                    <PlanningDots />
                    <div className="mt-2 min-h-10"><CyclingLine lines={branchStart ? BRANCH_LINES : finishing ? FINISH_LINES : world.regions.length ? PLAN_LINES : FIRST_PLAN_LINES} className="text-xs leading-5 text-r-muted" /></div>
                    <p className="text-[11px] text-r-muted/70">{world.regions.length && !branchStart ? "Dauert etwa eine halbe Minute." : "Dauert etwa eine Minute."}</p>
                </>
                : world.plan_error
                    ? <>
                        <p className="font-display text-xl text-r-ink/80">Der Nebel bleibt dicht</p>
                        <p className="mt-1 text-xs leading-5 text-r-muted">{world.plan_error}</p>
                        <button type="button" onClick={onRetryPlan} className="mt-3 inline-flex min-h-11 items-center gap-2 rounded-full bg-r-accent px-4 text-sm font-bold text-r-on-accent transition active:scale-95">
                            <RotateCcw size={15} aria-hidden="true" />Erneut versuchen
                        </button>
                    </>
                    : <><p className="font-display text-xl text-r-ink/70">Noch im Nebel</p><p className="mt-1 text-xs leading-5 text-r-muted">Besteh die Prüfung, dann lichtet sich der Nebel.</p></>}
        </div>
    </div>;
}

/** Nach dem Lehrplan: Die KI sucht Zweige, dann plant sie die nächste Region des Hauptwegs. */
const FINISH_LINES = [
    "Lehrplan geschafft! Hier gabelt sich dein Weg …",
    "Die KI sucht Spezialgebiete für deine Zweige …",
    "Der Hauptweg geht frei weiter …",
];

/** Ein neuer Zweig: erst der Lehrplan der Spezialisierung, dann seine erste Region. */
const BRANCH_LINES = [
    "Dein neuer Zweig zweigt ab …",
    "Die KI schreibt den Lehrplan deines Spezialgebiets …",
    "Die erste Region des Zweigs entsteht …",
];

/** In einer neuen Welt schreibt die KI zuerst ihren Lehrplan, dann die erste Region. */
const FIRST_PLAN_LINES = [
    "Die KI schreibt den Lehrplan deiner Welt …",
    "Vom ersten Handgriff bis zur Meisterschaft …",
    "Alles dreht sich um dein Ziel …",
    "Jetzt wird die erste Region geplant …",
    "Jede Station bekommt ein eigenes Lernziel …",
];

/** Was die KI tut, während sie eine Region plant (etwa eine halbe Minute). */
const PLAN_LINES = [
    "Die KI plant die nächsten Stationen …",
    "Jede Station bekommt ein eigenes Lernziel …",
    "Alles wird auf deine Küche abgestimmt …",
    "Nichts soll sich wiederholen …",
    "Am Ende wartet eine Prüfung …",
];

/** Fünf Stationen und die Prüfung, die nacheinander im Nebel aufleuchten, während die Region geplant wird. */
function PlanningDots() {
    const reduceMotion = useReducedMotion();
    return <div aria-hidden="true" className="mt-3 flex items-center justify-center gap-2.5">
        {[0, 1, 2, 3, 4, 5].map((index) => <motion.span key={index} className="grid place-items-center"
            initial={{ opacity: 0.2, scale: 0.6 }}
            animate={reduceMotion ? { opacity: 0.7, scale: 1 } : { opacity: [0.2, 1, 1, 0.2], scale: [0.6, 1, 1, 0.6] }}
            transition={reduceMotion ? { duration: 0 } : { duration: 3.6, repeat: Infinity, delay: index * 0.35, times: [0, 0.2, 0.75, 1], ease: "easeInOut" }}>
            {index === 5
                ? <span className="h-3 w-3 rotate-45 rounded-[3px] bg-r-exam shadow-[0_0_10px_var(--r-exam)]" />
                : <span className="h-2.5 w-2.5 rounded-full bg-r-accent shadow-[0_0_10px_var(--r-accent)]" />}
        </motion.span>)}
    </div>;
}

/** Banner am Anfang einer Region, ihr Wahrzeichen steht obendrauf. Eine perfekte Region (jede Station drei Sterne,
 *  Gold-Siegel) wird golden – wird sie es, während die Karte offen ist, gibt es ein Feuerwerk. */
function RegionBanner({ region, y, branch }: { region: Region; y: number; branch?: CoursePath }) {
    const reduceMotion = useReducedMotion();
    const perfect = regionPerfect(region);
    const gold = (region.exam_score ?? 0) >= GOLD_SEAL;
    const stars = region.stations.reduce((sum, station) => sum + (station.kind === "station" ? stationStars(station) : 0), 0);
    const total = region.stations.filter((station) => station.kind === "station").length * 3;
    const was = useRef(perfect);
    const timer = useRef(0);
    const [burst, setBurst] = useState(false);
    useEffect(() => {
        // Erst nach der Verkostung, die gerade über der Karte verschwindet.
        if (perfect && !was.current && !reduceMotion) timer.current = window.setTimeout(() => { celebrate(); setBurst(true); }, 1100);
        was.current = perfect;
    }, [perfect, reduceMotion]);
    useEffect(() => () => window.clearTimeout(timer.current), []);

    return <motion.div data-tut="region" className="absolute left-1/2 w-[min(88%,380px)] -translate-x-1/2 -translate-y-1/2" style={{ top: y }}
        initial={{ opacity: 0, y: 20 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true, margin: "-60px" }} transition={{ duration: 0.6, ease }}>
        <Landmark region={region} perfect={perfect} />
        <div className={`relative overflow-hidden rounded-[1.75rem] border px-4 pb-4 text-center shadow-[0_18px_40px_-24px_rgba(0,0,0,0.6)] backdrop-blur-md transition-colors duration-700 ${perfect ? "border-r-gold/70" : "border-r-line"}`}
            style={{ paddingTop: LANDMARK_OVERLAP + 10, background: tint(perfect ? `color-mix(in oklab, ${region.tone} 30%, var(--r-gold))` : region.tone, perfect ? 30 : 34) }}>
            {perfect && <ShineSweep />}
            {perfect && <span className="absolute top-3.5 right-4 flex items-center gap-1 text-xs font-bold text-r-gold drop-shadow-[0_0_8px_rgba(240,180,41,0.6)]"><Crown size={14} fill="currentColor" aria-hidden="true" />Perfekt</span>}
            {branch && <p className="mb-1 flex items-center justify-center gap-1.5 text-[13px] font-semibold text-r-gold">
                <Signpost size={14} aria-hidden="true" />Zweig {branch.title} <span aria-hidden="true">{branch.emoji}</span></p>}
            <p className="text-xs font-medium text-r-muted">Region {region.number}</p>
            <p className="font-display text-[1.6rem] leading-tight font-semibold text-r-ink">{region.name}</p>
            <p className="mx-auto mt-0.5 max-w-[19rem] text-xs leading-5 text-r-muted">{region.theme}</p>
            {region.landmark.name && <p className="mt-1 text-[11px] text-r-muted/80 italic">Wahrzeichen: {region.landmark.name}</p>}
            {region.milestone && <p className="mt-2 flex items-center justify-center gap-1.5 text-[13px] font-semibold text-r-gold drop-shadow-[0_0_10px_rgba(240,180,41,0.45)]"><GraduationCap size={16} aria-hidden="true" />{region.milestone}</p>}
            <div className="mt-3 flex items-center justify-between gap-2 border-t border-r-line pt-3 text-xs font-semibold text-r-ink">
                <span className="flex items-center gap-1.5"><Stars count={stars === total ? 3 : stars >= total * 0.66 ? 2 : stars > 0 ? 1 : 0} size={12} /><span className="tabular-nums">{stars}/{total}</span></span>
                {region.exam_passed
                    ? <span className="flex items-center gap-1.5 text-r-gold"><Seal emoji={region.emoji} gold={gold} size={24} />{gold ? "Gold-Siegel" : "Siegel"}</span>
                    : <span className="text-r-muted">Prüfung offen</span>}
            </div>
        </div>
        {burst && <span className="absolute top-1/2 left-1/2"><Burst colors={["var(--r-gold)", "var(--r-accent)", "#ffffff"]} count={30} distance={190} /></span>}
    </motion.div>;
}

/** Das Wahrzeichen: ein Ton-Diorama, das zum Rand hin in die Landschaft übergeht. Solange es gemalt wird, schimmert
 *  das Emoji der Region; schlägt das Bild fehl, bleibt das Emoji. */
function Landmark({ region, perfect }: { region: Region; perfect: boolean }) {
    const reduceMotion = useReducedMotion();
    const { image, name, pending } = region.landmark;
    const fade = "radial-gradient(closest-side, black 70%, transparent 100%)";
    return <motion.div className="pointer-events-none absolute left-1/2 z-[1] -ml-[70px]" style={{ width: LANDMARK, height: LANDMARK, bottom: `calc(100% - ${LANDMARK_OVERLAP}px)` }}
        animate={reduceMotion ? undefined : { y: [0, -4, 0] }} transition={{ duration: 4.2, repeat: Infinity, ease: "easeInOut" }}>
        <span aria-hidden="true" className="absolute inset-5 rounded-full opacity-60 blur-2xl transition-[background] duration-1000"
            style={{ background: `radial-gradient(circle, ${perfect ? "var(--r-gold)" : region.tone}, transparent 70%)` }} />
        <AnimatePresence mode="wait" initial={false}>
            {image
                ? <motion.img key="image" src={image} alt={name ? `Wahrzeichen: ${name}` : ""} draggable={false}
                    className="relative h-full w-full object-cover" style={{ maskImage: fade, WebkitMaskImage: fade }}
                    initial={{ opacity: 0, scale: 0.5, y: 24 }} animate={{ opacity: 1, scale: 1, y: 0 }} transition={{ type: "spring", stiffness: 220, damping: 15 }} />
                : <motion.span key="emoji" exit={{ opacity: 0, scale: 0.6 }} className="absolute inset-x-0 bottom-3 mx-auto grid h-24 w-24 place-items-center rounded-[1.6rem] text-[3rem] shadow-[inset_0_-6px_12px_rgba(0,0,0,0.25)]"
                    style={{ background: `radial-gradient(circle at 50% 30%, color-mix(in oklab, ${region.tone} 75%, white), color-mix(in oklab, ${region.tone} 70%, black))` }}>
                    <span className={pending ? "animate-shimmer" : ""}>{region.emoji}</span>
                </motion.span>}
        </AnimatePresence>
    </motion.div>;
}

/** Tor über der Prüfung einer Region. Zu: zwei Flügel mit Schloss. Wird die Prüfung bestanden, während die Karte
 *  offen ist, schwingen die Flügel auf (beim Laden steht ein offenes Tor einfach offen). */
function Gate({ y, open, gold }: { y: number; open: boolean; gold: boolean }) {
    const reduceMotion = useReducedMotion();
    const [burst, setBurst] = useState(false);
    const timer = useRef(0);
    useEffect(() => () => window.clearTimeout(timer.current), []);
    // Erst aufschwingen, wenn die Verkostung darüber verschwunden ist.
    const swing = { duration: reduceMotion ? 0 : 1.3, delay: reduceMotion ? 0 : 0.9, ease };
    function opened() {
        if (!open || reduceMotion) return;
        timer.current = window.setTimeout(() => { celebrate(); setBurst(true); }, swing.delay * 1000);
    }
    const leaf = "absolute bottom-0 h-[70px] w-[58px] border border-black/30 shadow-[inset_0_-10px_16px_rgba(0,0,0,0.35)] [background:repeating-linear-gradient(90deg,transparent_0_13px,rgba(0,0,0,0.22)_13px_15px),linear-gradient(to_bottom,color-mix(in_oklab,var(--r-exam)_55%,#5b3a24),color-mix(in_oklab,var(--r-exam)_30%,#2a1b12))]";
    return <div aria-hidden="true" className="pointer-events-none absolute left-1/2 z-[5] h-[88px] w-[156px] -translate-x-1/2 -translate-y-1/2" style={{ top: y, perspective: 520 }}>
        {/* Licht hinter dem offenen Tor */}
        <motion.span className="absolute inset-x-4 bottom-0 h-[70px] rounded-t-[2rem] blur-md" initial={false}
            animate={{ opacity: open ? 0.9 : 0 }} transition={{ ...swing, delay: swing.delay + 0.3 }}
            style={{ background: `radial-gradient(ellipse at 50% 100%, ${gold ? "var(--r-gold)" : "var(--r-accent)"} 0%, transparent 70%)` }} />
        {/* Sturz und Pfeiler */}
        <span className="absolute inset-x-0 top-0 h-3 rounded-full border border-r-line bg-r-raised shadow-md" />
        {[0, 1].map((side) => <span key={side} className={`absolute top-1 bottom-0 w-4 rounded-t-lg border border-r-line bg-[linear-gradient(to_right,var(--r-raised),color-mix(in_oklab,var(--r-raised)_70%,black))] shadow-lg ${side ? "right-0" : "left-0"}`} />)}
        {/* Flügel, an den Pfeilern angeschlagen */}
        <motion.span className={`${leaf} left-[18px] rounded-tl-[1.6rem]`} style={{ transformOrigin: "left center" }} initial={false}
            animate={{ rotateY: open ? -76 : 0 }} transition={swing} onAnimationStart={opened} />
        <motion.span className={`${leaf} right-[18px] rounded-tr-[1.6rem]`} style={{ transformOrigin: "right center" }} initial={false}
            animate={{ rotateY: open ? 76 : 0 }} transition={swing} />
        <motion.span className="absolute bottom-6 left-1/2 grid h-7 w-7 -translate-x-1/2 place-items-center rounded-full border-2 border-r-gold bg-r-exam text-white shadow-md" initial={false}
            animate={{ scale: open ? 0 : 1, opacity: open ? 0 : 1 }} transition={{ duration: 0.35, delay: open ? swing.delay - 0.2 : 0 }}>
            <Lock size={13} strokeWidth={2.6} />
        </motion.span>
        {burst && <span className="absolute bottom-8 left-1/2"><Burst colors={[gold ? "var(--r-gold)" : "var(--r-accent)", "var(--r-gold)", "#ffffff"]} count={20} distance={120} /></span>}
    </div>;
}

function SatelliteNode({ satellite, onOpen, onWish }: { satellite: Satellite; onOpen: (event: MouseEvent<HTMLButtonElement>) => void; onWish: () => void }) {
    const reduceMotion = useReducedMotion();
    const style = { left: satellite.x - SAT / 2, top: satellite.y - SAT / 2, width: SAT, height: SAT };
    const appear = { initial: reduceMotion ? false : { opacity: 0, scale: 0.4 }, whileInView: { opacity: 1, scale: 1 }, viewport: { once: true, margin: "-20px" },
        transition: { type: "spring" as const, stiffness: 320, damping: 18, delay: 0.25 } };
    if (satellite.kind === "wish" || !satellite.node) return <motion.button type="button" data-tut="extra-wunsch" onClick={() => { pop(); onWish(); }} whileTap={{ scale: 0.88 }}
        aria-label="Extra-Station: Was muss weg? Drei Vorschläge holen" style={style} {...appear}
        className="absolute z-10 grid place-items-center rounded-full border-2 border-dashed border-r-accent/70 bg-r-raised/90 text-r-accent shadow-[0_8px_20px_-8px_rgba(0,0,0,0.7)] backdrop-blur-sm">
        <Plus size={22} strokeWidth={2.4} aria-hidden="true" />
    </motion.button>;
    const { station } = satellite.node;
    const done = station.state === "done";
    const stars = stationStars(station);
    return <motion.div className="absolute z-10" style={style} {...appear}>
        <motion.button type="button" onClick={onOpen} whileTap={{ scale: 0.88 }} aria-label={`Extra-Station: ${station.title}${done ? `, gekocht${stars ? `, ${stars} Sterne` : ""}` : ", offen"}`}
            className={`block h-full w-full rounded-full p-[2.5px] shadow-[0_8px_20px_-8px_rgba(0,0,0,0.7)] ${done ? "bg-r-gold/70" : "bg-r-accent"}`}>
            <Plate emoji={station.emoji} image={station.image} size={SAT} />
        </motion.button>
        <span aria-hidden="true" className="pointer-events-none absolute -top-1.5 -right-1.5 grid h-5 w-5 place-items-center rounded-full border border-r-gold/60 bg-r-raised text-[11px] leading-none">✨</span>
        {done && stars > 0 && <span className="pointer-events-none absolute top-full left-1/2 mt-0.5 -translate-x-1/2 drop-shadow-[0_2px_4px_rgba(0,0,0,0.7)]"><Stars count={stars} size={9} /></span>}
    </motion.div>;
}

function StationNode({ node, center, shaking, sparkle, crowded, onClick }: { node: MapNode; center: number; shaking: boolean; sparkle: boolean; crowded: boolean; onClick: (event: MouseEvent<HTMLButtonElement>) => void }) {
    const reduceMotion = useReducedMotion();
    const { station, x, y, size } = node;
    const generated = station.phase === "ready" && !station.sealed;
    const exam = station.kind === "exam";
    const labelLeft = x > center + 4;
    const stars = stationStars(station);
    const isCurrent = station.state === "current";
    const locked = station.state === "locked";
    const wish = station.role === "wunsch";

    // Prüfung: bestanden ist sie ein Wachssiegel der Region, nicht bestanden ein gedämpfter Rhombus mit Kreuz.
    const passed = exam && examPassed(station);
    const failed = exam && station.state === "done" && !passed;
    const gold = passed && (node.region.exam_score ?? 0) >= GOLD_SEAL;
    const big = exam && examType(station.role) !== "region";
    const ExamIcon = big ? Award : ScrollText;
    const face = passed
        ? <Seal emoji={node.region.emoji} gold={gold} size={size} />
        : exam
        ? <span className={`grid h-full w-full rotate-45 place-items-center rounded-[1.6rem] border-[3px] shadow-[0_14px_30px_-12px_var(--r-exam)] ${locked || failed ? "border-r-exam/40 bg-r-raised" : "border-r-gold bg-[linear-gradient(135deg,var(--r-exam),color-mix(in_oklab,var(--r-exam)_60%,black))]"}`}>
            <span className="-rotate-45">
                {failed ? <X size={32} strokeWidth={2.6} className="text-r-exam/80" /> : <ExamIcon size={32} strokeWidth={2} className={locked ? "text-r-exam/70" : "text-white"} />}
            </span>
        </span>
        : locked
            ? wish
                ? <span className="grid h-full w-full place-items-center rounded-full border-2 border-dashed border-r-gold/60 bg-[radial-gradient(circle,color-mix(in_oklab,var(--r-gold)_18%,var(--r-raised)),var(--r-raised))]"><Sparkles size={20} className="text-r-gold" /></span>
                : <span className="grid h-full w-full place-items-center rounded-full border-2 border-dashed border-r-muted/35 bg-r-raised"><Lock size={18} className="text-r-muted/70" /></span>
            : <span className="block h-full w-full rounded-full bg-r-accent p-[3px] shadow-[0_10px_26px_-10px_var(--r-accent)]">
                {isCurrent && !generated
                    ? <span className="grid h-full w-full place-items-center rounded-full bg-[radial-gradient(circle_at_50%_40%,color-mix(in_oklab,var(--r-accent)_35%,var(--r-raised)),var(--r-raised))]">
                        <motion.span animate={reduceMotion ? undefined : { rotate: [0, 12, -12, 0], scale: [1, 1.12, 1] }} transition={{ duration: 2.6, repeat: Infinity }}><Sparkles size={30} className="text-r-accent" /></motion.span>
                    </span>
                    : <Plate emoji={station.emoji} image={station.image} size={size} />}
            </span>;

    return <motion.div className="absolute z-10" style={{ left: x - size / 2, top: y - size / 2, width: size, height: size }}
        initial={reduceMotion ? false : { opacity: 0, scale: 0.6 }} whileInView={{ opacity: 1, scale: 1 }} viewport={{ once: true, margin: "-20px" }}
        transition={{ type: "spring", stiffness: 260, damping: 20 }}>
        {isCurrent && !reduceMotion && [0, 1].map((ring) => <motion.span key={ring} aria-hidden="true" className="absolute inset-0 rounded-full border-2 border-r-accent"
            animate={{ scale: [1, 1.7], opacity: [0.7, 0] }} transition={{ duration: 2, repeat: Infinity, delay: ring, ease: "easeOut" }} />)}
        <motion.button type="button" onClick={onClick} whileTap={{ scale: 0.9 }} data-tut={isCurrent ? "station-aktuell" : undefined}
            animate={shaking ? { x: [0, -9, 8, -6, 4, 0] } : sparkle && !reduceMotion ? { scale: [1, 1.25, 1] } : { x: 0 }}
            transition={shaking ? { duration: 0.4 } : sparkle ? { duration: 0.6, delay: 0.7, ease: "easeOut" } : { type: "spring", stiffness: 500, damping: 25 }}
            aria-label={`${stationLabel(station)}: ${locked && !wish ? station.teaser : isCurrent && !generated && !wish && !exam ? "Neues Gericht" : station.title}${locked ? " (gesperrt)" : ""}${passed ? ", bestanden" : failed ? ", nicht bestanden" : ""}${stars ? `, ${stars} Sterne` : ""}${station.special ? `, ${specialLabel(station.special)}` : ""}`}
            className="relative block h-full w-full rounded-full focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-r-accent/50">
            {face}
        </motion.button>
        {sparkle && !reduceMotion && <Burst colors={["var(--r-gold)", "var(--r-accent)", "#ffffff"]} count={22} distance={110} delay={0.7} />}

        {/* Angekündigter Besuch: sein Icon wartet an der Station. */}
        {station.visit && <motion.img src={visitorSrc(station.visit.key)} alt="" aria-hidden="true" draggable={false}
            className={`pointer-events-none absolute -bottom-3 h-10 w-10 rounded-full border-2 border-r-gold object-cover shadow-[0_6px_14px_-4px_rgba(0,0,0,0.6)] ${labelLeft ? "-left-4" : "-right-4"}`}
            initial={reduceMotion ? false : { scale: 0.5, opacity: 0 }} animate={reduceMotion ? { scale: 1, opacity: 1 } : { scale: 1, opacity: 1, y: [0, -4, 0] }}
            transition={reduceMotion ? undefined : { scale: { type: "spring", stiffness: 400, damping: 14, delay: 0.4 }, y: { duration: 2.2, repeat: Infinity, ease: "easeInOut" } }} />}

        {/* Der Rivale war hier (Phase 8): gekreuzte Klingen, golden nach einem Sieg, sonst wartet die Revanche. */}
        {station.rival && !station.visit && <RivalBadge best={station.rival.best} className={`absolute -bottom-3 ${labelLeft ? "-left-3" : "-right-3"}`} />}

        {/* Für ein Thema oder einen Feiertag gekocht: dessen Emoji oben an der Station, auf der Seite der Beschriftung. */}
        {station.special && <motion.span aria-hidden="true" title={station.special.label}
            className={`pointer-events-none absolute -top-2 grid h-8 w-8 place-items-center rounded-full border border-r-gold/60 bg-r-raised text-base leading-none shadow-[0_6px_14px_-4px_rgba(0,0,0,0.6)] ${labelLeft ? "-left-3" : "-right-3"}`}
            initial={reduceMotion ? false : { scale: 0.5, opacity: 0, rotate: -30 }} animate={{ scale: 1, opacity: 1, rotate: 0 }} transition={{ type: "spring", stiffness: 420, damping: 14, delay: 0.5 }}>
            {station.special.emoji}
        </motion.span>}

        {/* Schlüsselzutaten schweben versetzt neben dem Teller – auf der Seite ohne Beschriftung */}
        {!exam && !locked && !crowded && (!isCurrent || generated) && station.float?.slice(0, 2).map((emoji, index) => {
            const side = labelLeft ? 1 : -1;
            const glyph = index === 0 ? 26 : 20;
            return <motion.span key={emoji} aria-hidden="true" className="pointer-events-none absolute leading-none drop-shadow-[0_4px_6px_rgba(0,0,0,0.45)] select-none"
                style={{ fontSize: glyph, left: size / 2 + side * (size / 2 + (index === 0 ? 16 : 6)) - glyph / 2, top: index === 0 ? -12 : size - 10 }}
                initial={reduceMotion ? false : { scale: 0.5, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ type: "spring", stiffness: 320, damping: 14, delay: 0.3 + index * 0.15 }}>
                <motion.span className="block" animate={reduceMotion ? undefined : { y: [0, -6, 0], rotate: [side * -6, side * 6, side * -6] }}
                    transition={{ duration: 3.4 + index * 0.9, repeat: Infinity, ease: "easeInOut", delay: index * 0.6 }}>{emoji}</motion.span>
            </motion.span>;
        })}

        {!exam && station.state === "done" && <span className="absolute top-full left-1/2 mt-1.5 -translate-x-1/2 drop-shadow-[0_2px_4px_rgba(0,0,0,0.7)]"><Stars count={stars} size={14} /></span>}

        {exam
            ? <span className="absolute top-full left-1/2 mt-3 w-44 -translate-x-1/2 text-center">
                <span className={`block text-xs font-semibold ${locked || failed ? "text-r-exam" : "text-r-gold"}`}>
                    {passed ? gold ? "Mit Auszeichnung bestanden" : "Bestanden" : failed ? "Nicht bestanden" : station.retake ? "Nachprüfung" : big ? EXAM_TITLES[examType(station.role)] : "Prüfung"}
                </span>
                <span className="mt-0.5 block text-[13px] font-semibold text-r-ink">{station.title.replace(/^Prüfung: /, "")}</span>
            </span>
            : <span className={`pointer-events-none absolute top-1/2 w-32 -translate-y-1/2 ${labelLeft ? "right-[calc(100%+14px)] text-right" : "left-[calc(100%+14px)] text-left"}`}>
                <span className={`block text-[11px] font-medium ${station.role === "nachhilfe" ? "text-r-exam" : wish ? "text-r-gold" : "text-r-muted"}`}>{stationLabel(station)}</span>
                <span className={`line-clamp-3 text-[14px] leading-tight font-semibold ${locked && !wish ? "text-r-muted" : "text-r-ink"}`}>{wish || (!locked && (!isCurrent || generated)) ? station.title : locked ? station.teaser : "Neues Gericht"}</span>
                {/* Der Pfeil zeigt zur Station und stupst in ihre Richtung. */}
                {isCurrent && <motion.span className={`mt-1 flex items-center gap-1 text-xs font-bold text-r-accent ${labelLeft ? "justify-end" : ""}`}
                    animate={reduceMotion ? undefined : { x: labelLeft ? [0, 3, 0] : [0, -3, 0] }} transition={{ duration: 1.6, repeat: Infinity, ease: "easeInOut" }}>
                    {!labelLeft && <ChevronRight size={13} aria-hidden="true" className="rotate-180" />}
                    {generated ? "Jetzt kochen" : station.sealed ? "Jetzt enthüllen" : station.teaser}
                    {labelLeft && <ChevronRight size={13} aria-hidden="true" />}
                </motion.span>}
            </span>}
    </motion.div>;
}
