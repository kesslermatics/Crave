"use client";

import { ReactNode, useCallback, useEffect, useRef, useState } from "react";
import { AnimatePresence, MotionConfig, motion } from "framer-motion";
import { Check, ChevronDown, Moon, Plus, RotateCcw, ScrollText, Sparkles, Star, Sun, X } from "lucide-react";

import { dive, tick, warn } from "@/lib/haptics";
import { Region, Station, World, avatarProps, bestScore, rankLabel, worldStars, xpProgress } from "@/lib/reise";
import { setReiseLook, useReiseLook } from "@/lib/reise-look";
import { MOCK_EXAM_RESULT, MOCK_TASTING, MOCK_WORLDS, MOCK_XP, TastingResult, weightedScore } from "@/lib/reise-mock";
import { ExamIntro } from "@/components/reise-exam";
import { Point, ReiseMap } from "@/components/reise-map";
import { StationView } from "@/components/reise-station";
import { Tasting } from "@/components/reise-tasting";
import { ChefAvatar, XpBar, cssVars, ease } from "@/components/reise-ui";
import { Toast, toastActionClass, useToast } from "@/components/toast";

type TastingMode = "station" | "replay" | "exam-pass" | "exam-fail";
type Layer =
    | { kind: "station"; stationId: string; origin: Point; radius: number }
    | { kind: "exam"; regionNumber: number; locked: boolean; origin: Point; radius: number }
    | { kind: "tasting"; mode: TastingMode; stationId: string | null; tone: string; result: TastingResult };

const coverRadius = (origin: Point) => Math.hypot(Math.max(origin.x, window.innerWidth - origin.x), Math.max(origin.y, window.innerHeight - origin.y)) + 20;
const screenCenter = (): Point => ({ x: window.innerWidth / 2, y: window.innerHeight / 2 });

function mapStations(worlds: World[], worldId: string, change: (station: Station, index: number, all: Station[]) => Station) {
    return worlds.map((world) => {
        if (world.id !== worldId) return world;
        const all = world.regions.flatMap((region) => region.stations);
        return { ...world, regions: world.regions.map((region) => ({ ...region, stations: region.stations.map((station) => change(station, all.indexOf(station), all)) })) };
    });
}

/** Nachkochen: im Mockup wird es eine Stufe besser (für den Weg zu drei Sternen). */
function replayResult(previousBest: number): TastingResult {
    const criteria = MOCK_TASTING.criteria.map((criterion) => ({ ...criterion, score: Math.min(10, criterion.score + 2), comment: criterion.score >= 8 ? "Noch sauberer als beim letzten Mal." : criterion.comment }));
    const score = weightedScore(criteria);
    return { ...MOCK_TASTING, criteria, xp: Math.max(0, Math.round((score - previousBest) * 1.2)), strong: "Du hast den Hinweis aus deinem letzten Versuch umgesetzt – sieht man sofort.", next: "Mehr geht hier kaum. Weiter zur nächsten Station." };
}

export function ReiseView() {
    const look = useReiseLook();
    const [worlds, setWorlds] = useState<World[]>(MOCK_WORLDS);
    const [worldId, setWorldId] = useState(MOCK_WORLDS[0].id);
    const [xp, setXp] = useState(MOCK_XP);
    const [generated, setGenerated] = useState<Set<string>>(new Set());
    const [arrivedFrom, setArrivedFrom] = useState<string | null>(null);
    const [shaking, setShaking] = useState<string | null>(null);
    const [layer, setLayer] = useState<Layer | null>(null);
    const [sheet, setSheet] = useState<"worlds" | "demo" | null>(null);
    const { toast, show, hide } = useToast(4000);
    const pushed = useRef(false);

    const world = worlds.find((item) => item.id === worldId) ?? worlds[0];
    const allStations = world.regions.flatMap((region) => region.stations.map((station) => ({ station, region })));
    const progress = xpProgress(xp);
    const stars = worldStars(world);
    const accent = world.accent[look];
    const currentStation = allStations.find(({ station }) => station.state === "current")?.station ?? null;

    // Statusleiste und Overscroll-Hintergrund passend zum Look (PWA).
    useEffect(() => {
        const meta = document.querySelector<HTMLMetaElement>('meta[name="theme-color"]');
        const previousMeta = meta?.content;
        const color = look === "dark" ? "#15110d" : "#fcfbf6";
        if (meta) meta.content = color;
        document.documentElement.style.backgroundColor = color;
        document.body.style.backgroundColor = color;
        return () => {
            if (meta && previousMeta) meta.content = previousMeta;
            document.documentElement.style.backgroundColor = "";
            document.body.style.backgroundColor = "";
        };
    }, [look]);

    // Unter einer Ebene scrollt die Karte nicht mit.
    const covered = layer !== null || sheet !== null;
    useEffect(() => {
        if (!covered) return;
        const previous = document.body.style.overflow;
        document.body.style.overflow = "hidden";
        return () => { document.body.style.overflow = previous; };
    }, [covered]);

    // Zurück-Taste/-Geste schließt die offene Ebene statt die Seite zu verlassen.
    useEffect(() => {
        const onPop = () => { pushed.current = false; setLayer(null); };
        window.addEventListener("popstate", onPop);
        return () => window.removeEventListener("popstate", onPop);
    }, []);

    const openLayer = useCallback((next: Layer) => {
        if (!pushed.current) { window.history.pushState({ reiseLayer: true }, ""); pushed.current = true; }
        setLayer(next);
    }, []);

    const closeLayer = useCallback(() => {
        if (pushed.current) window.history.back(); else setLayer(null);
    }, []);

    const openExam = useCallback((regionNumber: number, locked: boolean, origin: Point) => {
        hide();
        dive();
        openLayer({ kind: "exam", regionNumber, locked, origin, radius: coverRadius(origin) });
    }, [hide, openLayer]);

    function onOpen(station: Station, region: Region, origin: Point) {
        if (station.state === "locked") {
            warn();
            setShaking(station.id);
            window.setTimeout(() => setShaking(null), 450);
            if (station.kind === "exam") {
                show("Die Prüfung öffnet, wenn alle Stationen der Region gekocht sind.",
                    <button type="button" className={toastActionClass} onClick={() => openExam(region.number, true, origin)}>Vorschau</button>);
            } else {
                show(currentStation ? `Erst Station ${currentStation.number} kochen.` : "Noch gesperrt.");
            }
            return;
        }
        if (station.kind === "exam" && station.state === "current") return openExam(region.number, false, origin);
        dive();
        openLayer({ kind: "station", stationId: station.id, origin, radius: coverRadius(origin) });
    }

    function startTasting(mode: TastingMode, stationId: string | null, tone: string) {
        tick();
        if (!pushed.current) { window.history.pushState({ reiseLayer: true }, ""); pushed.current = true; }
        setSheet(null);
        setLayer({ kind: "tasting", mode, stationId, tone, result: tastingResult(mode, stationId) });
    }

    function tastingResult(mode: TastingMode, stationId: string | null): TastingResult {
        if (mode === "exam-pass") return MOCK_EXAM_RESULT(true);
        if (mode === "exam-fail") return MOCK_EXAM_RESULT(false);
        if (mode === "replay") {
            const station = allStations.find((item) => item.station.id === stationId)?.station;
            return replayResult(station ? bestScore(station) : 0);
        }
        return MOCK_TASTING;
    }

    function finishTasting(mode: TastingMode, stationId: string | null, result: TastingResult) {
        setXp((value) => value + result.xp);
        if (stationId && (mode === "station" || mode === "replay")) {
            setWorlds((current) => mapStations(current, worldId, (station, index, all) => {
                if (station.id === stationId) {
                    const attempt = { id: `${station.id}-${station.attempts.length + 1}`, date: "10. Dez.", score: weightedScore(result.criteria), emoji: station.emoji, note: result.next };
                    return { ...station, state: "done", attempts: [...station.attempts, attempt] };
                }
                const completedIndex = all.findIndex((item) => item.id === stationId);
                if (mode === "station" && index === completedIndex + 1 && station.state === "locked") return { ...station, state: "current" };
                return station;
            }));
            if (mode === "station") setArrivedFrom(stationId);
        }
        closeLayer();
    }

    function reset() {
        tick();
        setWorlds(MOCK_WORLDS);
        setXp(MOCK_XP);
        setGenerated(new Set());
        setArrivedFrom(null);
        setSheet(null);
        show("Mockup zurückgesetzt.");
    }

    const openStation = layer?.kind === "station" ? allStations.find((item) => item.station.id === layer.stationId) ?? null : null;

    return <MotionConfig reducedMotion="user">
        <main className={`reise-${look} flex-1 bg-r-bg text-r-ink`} style={cssVars({ "--r-accent": accent })}>
            <header className="sticky top-0 z-30 border-b border-r-line bg-r-bg/80 pt-[env(safe-area-inset-top)] backdrop-blur-xl backdrop-saturate-150">
                <div className="mx-auto max-w-2xl px-4 py-2.5">
                    <div className="flex items-center gap-2">
                        <button type="button" onClick={() => { tick(); setSheet("worlds"); }} className="-ml-1 flex min-w-0 items-center gap-2.5 rounded-full py-1 pr-2.5 pl-1 transition active:scale-95" aria-label={`Welt wechseln, aktuell ${world.name}`}>
                            <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-r-accent/20 text-xl">{world.emoji}</span>
                            <span className="truncate font-display text-xl font-semibold">{world.name}</span>
                            <ChevronDown size={16} className="shrink-0 text-r-muted" aria-hidden="true" />
                        </button>
                        <span className="ml-auto flex shrink-0 items-center gap-1 rounded-full bg-r-surface px-2.5 py-1.5 text-xs font-bold tabular-nums" aria-label={`${stars.earned} von ${stars.total} Sternen in dieser Welt`}>
                            <Star size={13} className="fill-r-gold text-r-gold" aria-hidden="true" />{stars.earned}/{stars.total}
                        </span>
                        <button type="button" onClick={() => { tick(); setSheet("demo"); }} className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-r-surface text-r-muted transition active:scale-90" aria-label="Mockup-Optionen">
                            <Sparkles size={16} aria-hidden="true" />
                        </button>
                    </div>
                    <div className="mt-2 flex items-center gap-3">
                        <span className="grid h-10 w-10 shrink-0 place-items-end overflow-hidden rounded-full bg-r-accent/15 pt-1"><ChefAvatar {...avatarProps(progress.rank)} size={30} /></span>
                        <div className="min-w-0 flex-1">
                            <div className="flex items-baseline justify-between gap-2">
                                <AnimatePresence mode="wait" initial={false}>
                                    <motion.span key={progress.index} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -6 }} className="truncate text-sm font-semibold">{rankLabel(progress.rank)}</motion.span>
                                </AnimatePresence>
                                <span className="shrink-0 text-xs text-r-muted tabular-nums">{xp.toLocaleString("de-DE")}{progress.next && ` / ${progress.next.xp.toLocaleString("de-DE")}`} XP</span>
                            </div>
                            <XpBar ratio={progress.ratio} className="mt-1.5 h-1.5" />
                        </div>
                    </div>
                </div>
            </header>

            <div className="mx-auto max-w-2xl px-5 pt-5">
                <p className="text-sm leading-6 text-r-muted">{world.tagline}</p>
                <div className="mt-2 flex flex-wrap gap-1.5">{world.rules.map((rule) => <span key={rule} className="rounded-full border border-r-line px-2.5 py-1 text-[11px] font-semibold text-r-muted">{rule}</span>)}</div>
            </div>

            <div className="mx-auto max-w-2xl pb-[calc(5rem+env(safe-area-inset-bottom))]">
                <motion.div key={world.id} initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 0.5, ease }}>
                    <ReiseMap world={world} rank={progress.rank} generated={generated} arrivedFrom={arrivedFrom} shaking={shaking} onOpen={onOpen} />
                </motion.div>
            </div>

            <AnimatePresence>
                {layer?.kind === "station" && openStation && <StationView key={`station-${layer.stationId}`} station={openStation.station} region={openStation.region} origin={layer.origin} radius={layer.radius}
                    needsGeneration={openStation.station.state === "current" && !generated.has(openStation.station.id)}
                    onGenerated={() => setGenerated((current) => new Set(current).add(openStation.station.id))}
                    onClose={closeLayer}
                    onTaste={() => startTasting(openStation.station.state === "current" ? "station" : "replay", openStation.station.id, openStation.region.tone)}
                    onSave={() => { tick(); show("Rezept gespeichert – ohne Lernkarten, nur das Rezept."); }} />}
                {layer?.kind === "exam" && <ExamIntro key="exam" origin={layer.origin} radius={layer.radius} regionNumber={layer.regionNumber} locked={layer.locked}
                    onClose={closeLayer} onStart={() => startTasting("exam-pass", null, "var(--r-exam)")} />}
                {layer?.kind === "tasting" && <Tasting key={`tasting-${layer.mode}`} result={layer.result} kind={layer.mode.startsWith("exam") ? "exam" : "station"} tone={layer.tone} xpBefore={xp}
                    onDone={() => finishTasting(layer.mode, layer.stationId, layer.result)} />}
            </AnimatePresence>

            <AnimatePresence>
                {sheet === "worlds" && <Sheet key="worlds" title="Deine Welten" onClose={() => setSheet(null)}>
                    <ul className="space-y-2">
                        {worlds.map((item) => {
                            const itemStars = worldStars(item);
                            const active = item.id === world.id;
                            const region = item.regions.find((r) => r.stations.some((s) => s.state === "current")) ?? item.regions[item.regions.length - 1];
                            return <li key={item.id}>
                                <button type="button" onClick={() => { tick(); setWorldId(item.id); setArrivedFrom(null); setSheet(null); }}
                                    className={`flex w-full items-center gap-3 rounded-[1.4rem] border p-3 text-left transition active:scale-[0.98] ${active ? "border-r-accent bg-r-accent/10" : "border-r-line bg-r-surface"}`}
                                    style={cssVars({ "--r-accent": item.accent[look] })}>
                                    <span className="grid h-14 w-14 shrink-0 place-items-center rounded-2xl bg-r-accent/20 text-3xl">{item.emoji}</span>
                                    <span className="min-w-0 flex-1">
                                        <span className="block font-display text-lg leading-tight font-semibold">{item.name}</span>
                                        <span className="mt-0.5 block truncate text-xs text-r-muted">{item.tagline}</span>
                                        <span className="mt-1 flex items-center gap-2 text-xs font-semibold text-r-muted">Region {region.number} · {region.name}<span className="flex items-center gap-0.5"><Star size={11} className="fill-r-gold text-r-gold" aria-hidden="true" />{itemStars.earned}/{itemStars.total}</span></span>
                                    </span>
                                    {active && <Check size={18} className="shrink-0 text-r-accent" aria-hidden="true" />}
                                </button>
                            </li>;
                        })}
                    </ul>
                    <button type="button" onClick={() => { tick(); show("Kommt in Phase 1: Thema eintippen, die KI baut die Welt."); }}
                        className="mt-3 flex min-h-14 w-full items-center justify-center gap-2 rounded-[1.4rem] border-2 border-dashed border-r-line text-sm font-semibold text-r-muted transition active:scale-[0.98]">
                        <Plus size={16} aria-hidden="true" />Neue Welt erschaffen
                    </button>
                </Sheet>}
                {sheet === "demo" && <Sheet key="demo" title="Mockup · Phase 0" onClose={() => setSheet(null)}>
                    <p className="text-xs font-semibold tracking-[0.16em] text-r-muted uppercase">Look</p>
                    <div className="mt-2 grid grid-cols-2 gap-1 rounded-full bg-r-surface p-1">
                        {([["dark", "Dunkel", Moon], ["light", "Hell", Sun]] as const).map(([value, label, Icon]) => <button key={value} type="button" onClick={() => { tick(); setReiseLook(value); }} aria-pressed={look === value}
                            className={`flex min-h-11 items-center justify-center gap-2 rounded-full text-sm font-semibold transition ${look === value ? "bg-r-accent text-r-on-accent shadow" : "text-r-muted"}`}>
                            <Icon size={15} aria-hidden="true" />{label}
                        </button>)}
                    </div>
                    <p className="mt-5 text-xs font-semibold tracking-[0.16em] text-r-muted uppercase">Szenen</p>
                    <div className="mt-2 grid gap-2">
                        <DemoButton icon={<ScrollText size={16} aria-hidden="true" />} label="Prüfungs-Intro" onClick={() => { setSheet(null); openExam(2, true, screenCenter()); }} />
                        <DemoButton icon={<Check size={16} aria-hidden="true" />} label="Prüfung bestanden" onClick={() => startTasting("exam-pass", null, "var(--r-exam)")} />
                        <DemoButton icon={<X size={16} aria-hidden="true" />} label="Prüfung nicht bestanden" onClick={() => startTasting("exam-fail", null, "var(--r-exam)")} />
                        <DemoButton icon={<RotateCcw size={16} aria-hidden="true" />} label="Mockup zurücksetzen" onClick={reset} />
                    </div>
                    <p className="mt-4 text-xs leading-5 text-r-muted">Tipp: Tippe auf die leuchtende Station 9, koche sie „fertig“ und schau, was passiert. Erledigte Stationen kannst du für ★★★ nachkochen.</p>
                </Sheet>}
            </AnimatePresence>

            <Toast toast={toast} onDismiss={hide} />
        </main>
    </MotionConfig>;
}

function DemoButton({ icon, label, onClick }: { icon: ReactNode; label: string; onClick: () => void }) {
    return <button type="button" onClick={onClick} className="flex min-h-12 items-center gap-3 rounded-2xl border border-r-line bg-r-surface px-4 text-left text-sm font-semibold transition active:scale-[0.98]">
        <span className="text-r-accent">{icon}</span>{label}
    </button>;
}

/** Unteres Blatt, lässt sich nach unten wegwischen. */
function Sheet({ title, children, onClose }: { title: string; children: ReactNode; onClose: () => void }) {
    return <motion.div className="fixed inset-0 z-[65]" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
        <button type="button" aria-label="Schließen" onClick={onClose} className="absolute inset-0 bg-black/50 backdrop-blur-[2px]" />
        <motion.div role="dialog" aria-modal="true" aria-label={title}
            className="absolute inset-x-0 bottom-0 mx-auto max-h-[85vh] max-w-xl overflow-y-auto rounded-t-[2rem] border border-b-0 border-r-line bg-r-raised px-5 pt-3 pb-[calc(1.5rem+env(safe-area-inset-bottom))] shadow-2xl"
            initial={{ y: "100%" }} animate={{ y: 0 }} exit={{ y: "100%" }} transition={{ type: "spring", stiffness: 380, damping: 36 }}
            drag="y" dragConstraints={{ top: 0, bottom: 0 }} dragElastic={{ top: 0, bottom: 0.6 }}
            onDragEnd={(_, info) => { if (info.offset.y > 80 || info.velocity.y > 500) onClose(); }}>
            <span className="mx-auto block h-1.5 w-10 rounded-full bg-r-line" aria-hidden="true" />
            <h2 className="mt-4 mb-4 font-display text-2xl font-semibold">{title}</h2>
            {children}
        </motion.div>
    </motion.div>;
}
