"use client";
/* eslint-disable @next/next/no-img-element -- Welt-Icons und Avatar sind generierte Data-URLs */

import { ReactNode, useCallback, useEffect, useRef, useState } from "react";
import { AnimatePresence, MotionConfig, motion } from "framer-motion";
import { Check, ChefHat, ChevronDown, LoaderCircle, Plus, RotateCcw, ScrollText, Sparkles, Star, Trash2, UtensilsCrossed, X } from "lucide-react";

import { dive, success, tick, warn } from "@/lib/haptics";
import { KitchenProfile, Region, StageDetail, Station, World, WorldSummary, avatarProps, rankLabel, worldStars, xpProgress } from "@/lib/reise";
import { reiseApi } from "@/lib/reise-api";
import { MOCK_EXAM_RESULT, MOCK_TASTING, TastingResult } from "@/lib/reise-mock";
import { KitchenProfileForm, WorldCreator } from "@/components/reise-create";
import { ExamIntro } from "@/components/reise-exam";
import { Point, ReiseMap } from "@/components/reise-map";
import { StationView } from "@/components/reise-station";
import { Cooked, Tasting } from "@/components/reise-tasting";
import { ChefAvatar, XpBar, cssVars, ease } from "@/components/reise-ui";
import { Toast, useToast } from "@/components/toast";

const WORLD_KEY = "crave_reise_world";
const EXAM_NOTE = "Noch ohne Theorie, Zeitvorgabe und strenge Jury – das kommt mit Phase 3. Bis dahin kochst du das Prüfungsgericht wie eine Station.";

type Layer =
    | { kind: "station"; stationId: string; origin: Point; radius: number }
    | { kind: "exam"; stationId: string; origin: Point; radius: number }
    | { kind: "cooked"; station: Station; again: boolean; planning: boolean }
    | { kind: "create" }
    // Vorschau kommender Phasen (✨-Menü)
    | { kind: "preview-exam"; origin: Point; radius: number }
    | { kind: "preview-tasting"; exam: boolean; result: TastingResult };

const coverRadius = (origin: Point) => Math.hypot(Math.max(origin.x, window.innerWidth - origin.x), Math.max(origin.y, window.innerHeight - origin.y)) + 20;
const screenCenter = (): Point => ({ x: window.innerWidth / 2, y: window.innerHeight / 2 });
const message = (error: unknown) => error instanceof Error ? error.message : "Das hat nicht geklappt. Bitte versuche es erneut.";

/** Listeneintrag aus der vollen Welt, wie GET /reise/worlds ihn liefert. */
function summarize(world: World): WorldSummary {
    const { regions } = world;
    const region = regions.find((item) => item.stations.some((station) => station.state === "current")) ?? regions[regions.length - 1];
    const done = regions.flatMap((item) => item.stations).filter((station) => station.kind === "station" && station.state === "done").length;
    return {
        id: world.id, name: world.name, emoji: world.emoji, icon: world.icon, icon_pending: world.icon_pending,
        meal: world.meal, tagline: world.tagline, rules: world.rules, accent: world.accent,
        started: world.started, planning: world.planning, plan_error: world.plan_error,
        region: region ? { number: region.number, name: region.name } : null, done,
    };
}

export function ReiseView() {
    const [profile, setProfile] = useState<KitchenProfile | null>(null);
    const [worlds, setWorlds] = useState<WorldSummary[] | null>(null);
    const [worldId, setWorldId] = useState<string | null>(null);
    const [world, setWorld] = useState<World | null>(null);
    const [loadError, setLoadError] = useState<string | null>(null);
    const [arrivedFrom, setArrivedFrom] = useState<string | null>(null);
    const [shaking, setShaking] = useState<string | null>(null);
    const [layer, setLayer] = useState<Layer | null>(null);
    const [sheet, setSheet] = useState<"worlds" | "demo" | "profile" | null>(null);
    const [deleting, setDeleting] = useState<string | null>(null);
    const [awaitAvatar, setAwaitAvatar] = useState(0);
    const { toast, show, hide } = useToast(4000);
    const pushed = useRef(false);

    const shownWorld = world && world.id === worldId ? world : null;
    const progress = xpProgress(profile?.xp ?? 0);
    const stars = shownWorld ? worldStars(shownWorld) : null;
    const allStations = shownWorld ? shownWorld.regions.flatMap((region) => region.stations.map((station) => ({ station, region }))) : [];
    const currentStation = allStations.find(({ station }) => station.state === "current")?.station ?? null;

    const loadAll = useCallback(() => {
        Promise.all([reiseApi.profile(), reiseApi.worlds()])
            .then(([nextProfile, list]) => {
                setProfile(nextProfile);
                setWorlds(list);
                setLoadError(null);
                const stored = localStorage.getItem(WORLD_KEY);
                setWorldId((current) => list.some((item) => item.id === current) ? current : (list.find((item) => item.id === stored) ?? list[list.length - 1])?.id ?? null);
            })
            .catch((error) => setLoadError(message(error)));
    }, []);

    const refreshWorld = useCallback((id: string) => {
        reiseApi.world(id)
            .then((next) => {
                setWorld(next);
                setWorlds((list) => list?.map((item) => item.id === next.id ? summarize(next) : item) ?? list);
            })
            .catch((error) => setLoadError(message(error)));
    }, []);

    useEffect(() => { loadAll(); }, [loadAll]);

    useEffect(() => {
        if (!worldId) return;
        localStorage.setItem(WORLD_KEY, worldId);
        refreshWorld(worldId);
    }, [worldId, refreshWorld]);

    // Solange die KI im Hintergrund arbeitet (Region planen, Icon malen, Station kochen), die Karte nachladen.
    const busy = Boolean(shownWorld && (shownWorld.planning || shownWorld.icon_pending || allStations.some(({ station }) => station.phase === "generating")));
    useEffect(() => {
        if (!busy || !worldId) return;
        const timer = window.setInterval(() => refreshWorld(worldId), 2500);
        return () => window.clearInterval(timer);
    }, [busy, worldId, refreshWorld]);

    // Der eigene Koch wird nach der ersten Welt gemalt: kurz nachfragen, bis er da ist.
    const waitingForAvatar = Boolean(profile && !profile.avatar && (profile.avatar_pending || awaitAvatar > 0));
    useEffect(() => {
        if (!waitingForAvatar) return;
        const timer = window.setTimeout(async () => {
            try {
                const next = await reiseApi.profile();
                setProfile(next);
                setAwaitAvatar((count) => next.avatar ? 0 : Math.max(0, count - 1));
            } catch { setAwaitAvatar(0); }
        }, 3500);
        return () => window.clearTimeout(timer);
    }, [waitingForAvatar, profile, awaitAvatar]);

    // Statusleiste und Overscroll-Hintergrund im dunklen Reise-Look (PWA).
    useEffect(() => {
        const meta = document.querySelector<HTMLMetaElement>('meta[name="theme-color"]');
        const previousMeta = meta?.content;
        const color = "#15110d";
        if (meta) meta.content = color;
        document.documentElement.style.backgroundColor = color;
        document.body.style.backgroundColor = color;
        return () => {
            if (meta && previousMeta) meta.content = previousMeta;
            document.documentElement.style.backgroundColor = "";
            document.body.style.backgroundColor = "";
        };
    }, []);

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

    function onOpen(station: Station, region: Region, origin: Point) {
        if (station.state === "locked") {
            warn();
            setShaking(station.id);
            window.setTimeout(() => setShaking(null), 450);
            show(station.kind === "exam" ? "Die Prüfung öffnet, wenn alle Stationen der Region gekocht sind."
                : currentStation ? `Erst ${currentStation.kind === "exam" ? "die Prüfung" : `Station ${currentStation.number}`} kochen.` : "Noch gesperrt.");
            return;
        }
        hide();
        dive();
        const kind = station.kind === "exam" && station.state === "current" && station.phase !== "ready" ? "exam" : "station";
        openLayer({ kind, stationId: station.id, origin, radius: coverRadius(origin) });
    }

    async function cook(stage: StageDetail) {
        try {
            const result = await reiseApi.complete(stage.id);
            success();
            setLayer({ kind: "cooked", station: stage, again: !result.first_time, planning: result.planning });
            if (result.first_time) setArrivedFrom(stage.id);
            if (worldId) refreshWorld(worldId);
        } catch (error) {
            warn();
            show(message(error));
        }
    }

    async function save(stage: StageDetail) {
        try {
            const result = await reiseApi.save(stage.id);
            success();
            show(result.already_saved ? "Steht schon in deinem Kochbuch." : "Im Kochbuch gespeichert – nur das Rezept, ohne Lernkarten.");
            return true;
        } catch (error) {
            warn();
            show(message(error));
            return false;
        }
    }

    async function retryPlan() {
        if (!shownWorld) return;
        tick();
        try {
            await reiseApi.retryPlanning(shownWorld.id);
            refreshWorld(shownWorld.id);
        } catch (error) {
            show(message(error));
        }
    }

    async function removeWorld(id: string) {
        try {
            await reiseApi.deleteWorld(id);
            tick();
            const rest = (worlds ?? []).filter((item) => item.id !== id);
            setWorlds(rest);
            setDeleting(null);
            if (worldId === id) { setWorld(null); setWorldId(rest[rest.length - 1]?.id ?? null); }
            if (!rest.length) setSheet(null);
        } catch (error) {
            show(message(error));
        }
    }

    function openCreator() {
        tick();
        setSheet(null);
        openLayer({ kind: "create" });
    }

    function created(summary: WorldSummary) {
        setWorlds((list) => [...(list ?? []), summary]);
        setWorld(null);
        setArrivedFrom(null);
        setWorldId(summary.id);
        if (profile && !profile.avatar) setAwaitAvatar(30);
        closeLayer();
    }

    function preview(next: Layer) {
        tick();
        setSheet(null);
        openLayer(next);
    }

    const open = layer && (layer.kind === "station" || layer.kind === "exam") ? allStations.find((item) => item.station.id === layer.stationId) ?? null : null;
    const accent = shownWorld?.accent ?? worlds?.find((item) => item.id === worldId)?.accent ?? "#f0b429";

    return <MotionConfig reducedMotion="user">
        <main className="reise flex-1 bg-r-bg text-r-ink" style={cssVars({ "--r-accent": accent })}>
            <header className="sticky top-0 z-30 border-b border-r-line bg-r-bg/80 pt-[env(safe-area-inset-top)] backdrop-blur-xl backdrop-saturate-150">
                <div className="mx-auto max-w-2xl px-4 py-2.5">
                    <div className="flex items-center gap-2">
                        {worlds?.length
                            ? <button type="button" onClick={() => { tick(); setDeleting(null); setSheet("worlds"); }} className="-ml-1 flex min-w-0 items-center gap-2.5 rounded-full py-1 pr-2.5 pl-1 transition active:scale-95"
                                aria-label={`Welt wechseln${shownWorld ? `, aktuell ${shownWorld.name}` : ""}`}>
                                <WorldIcon world={shownWorld ?? worlds.find((item) => item.id === worldId) ?? null} size="h-9 w-9" text="text-xl" />
                                <span className="truncate font-display text-xl font-semibold">{shownWorld?.name ?? "Reise"}</span>
                                <ChevronDown size={16} className="shrink-0 text-r-muted" aria-hidden="true" />
                            </button>
                            : <span className="px-1 font-display text-xl font-semibold">Reise</span>}
                        {stars && stars.earned > 0 && <span className="ml-auto flex shrink-0 items-center gap-1 rounded-full bg-r-surface px-2.5 py-1.5 text-xs font-bold tabular-nums" aria-label={`${stars.earned} von ${stars.total} Sternen in dieser Welt`}>
                            <Star size={13} className="fill-r-gold text-r-gold" aria-hidden="true" />{stars.earned}/{stars.total}
                        </span>}
                        <button type="button" onClick={() => { tick(); setSheet("demo"); }} className={`grid h-9 w-9 shrink-0 place-items-center rounded-full bg-r-surface text-r-muted transition active:scale-90 ${stars && stars.earned > 0 ? "" : "ml-auto"}`} aria-label="Vorschau kommender Phasen">
                            <Sparkles size={16} aria-hidden="true" />
                        </button>
                    </div>
                    <button type="button" onClick={() => { if (profile) { tick(); setSheet("profile"); } }} className="mt-2 flex w-full items-center gap-3 rounded-2xl text-left transition active:scale-[0.99]" aria-label="Dein Koch und dein Küchenprofil">
                        <Avatar profile={profile} size={40} />
                        <div className="min-w-0 flex-1">
                            <div className="flex items-baseline justify-between gap-2">
                                <AnimatePresence mode="wait" initial={false}>
                                    <motion.span key={progress.index} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -6 }} className="truncate text-sm font-semibold">{rankLabel(progress.rank)}</motion.span>
                                </AnimatePresence>
                                <span className="shrink-0 text-xs text-r-muted tabular-nums">{(profile?.xp ?? 0).toLocaleString("de-DE")}{progress.next && ` / ${progress.next.xp.toLocaleString("de-DE")}`} XP</span>
                            </div>
                            <XpBar ratio={progress.ratio} className="mt-1.5 h-1.5" />
                        </div>
                    </button>
                </div>
            </header>

            {loadError && !shownWorld
                ? <Centered>
                    <p className="font-display text-2xl text-r-ink">Die Reise ist gerade nicht erreichbar.</p>
                    <p className="mt-2 text-sm leading-6 text-r-muted">{loadError}</p>
                    <button type="button" onClick={() => { tick(); setLoadError(null); loadAll(); }} className="mt-6 inline-flex min-h-12 items-center gap-2 rounded-full bg-r-accent px-6 text-sm font-bold text-r-on-accent"><RotateCcw size={16} aria-hidden="true" />Erneut laden</button>
                </Centered>
                : worlds === null || profile === null
                    ? <Centered><LoaderCircle size={28} className="animate-spin text-r-accent" aria-label="Lädt" /></Centered>
                    : worlds.length === 0
                        ? <Welcome onCreate={openCreator} />
                        : !shownWorld
                            ? <Centered><LoaderCircle size={28} className="animate-spin text-r-accent" aria-label="Lädt" /></Centered>
                            : <>
                                <div className="mx-auto max-w-2xl px-5 pt-5">
                                    <p className="text-sm leading-6 text-r-muted">{shownWorld.tagline}</p>
                                    <div className="mt-2 flex flex-wrap gap-1.5">
                                        <span className="flex items-center gap-1.5 rounded-full bg-r-accent/15 px-2.5 py-1 text-[11px] font-semibold text-r-accent"><UtensilsCrossed size={12} aria-hidden="true" />Jede Station: {shownWorld.meal}</span>
                                        {shownWorld.rules.map((rule) => <span key={rule} className="rounded-full border border-r-line px-2.5 py-1 text-[11px] font-semibold text-r-muted">{rule}</span>)}
                                    </div>
                                </div>
                                <div className="mx-auto max-w-2xl pb-[calc(5rem+env(safe-area-inset-bottom))]">
                                    <motion.div key={shownWorld.id} initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 0.5, ease }}>
                                        <ReiseMap world={shownWorld} rank={progress.rank} avatarImage={profile.avatar} arrivedFrom={arrivedFrom} shaking={shaking} onOpen={onOpen} onRetryPlan={retryPlan} />
                                    </motion.div>
                                </div>
                            </>}

            <AnimatePresence>
                {layer?.kind === "station" && open && <StationView key={`station-${layer.stationId}`} station={open.station} region={open.region} origin={layer.origin} radius={layer.radius}
                    onClose={() => { closeLayer(); if (worldId) refreshWorld(worldId); }} onCook={cook} onSave={save} />}
                {layer?.kind === "exam" && open && <ExamIntro key="exam" origin={layer.origin} radius={layer.radius} regionNumber={open.region.number} regionName={open.region.name} quote={open.region.exam_quote} note={EXAM_NOTE}
                    onClose={closeLayer} onStart={() => setLayer({ kind: "station", stationId: layer.stationId, origin: screenCenter(), radius: coverRadius(screenCenter()) })} />}
                {layer?.kind === "cooked" && <Cooked key="cooked" station={layer.station} again={layer.again} planning={layer.planning} onDone={closeLayer} />}
                {layer?.kind === "create" && profile && <WorldCreator key="create" profile={profile} onProfileSaved={setProfile} onClose={closeLayer} onCreated={created} />}
                {layer?.kind === "preview-exam" && <ExamIntro key="preview-exam" origin={layer.origin} radius={layer.radius} regionNumber={2} regionName="Die Röststraße"
                    quote="Zeig mir, dass du Hitze lesen kannst – ohne dass ich dir sage, wann." note="Vorschau auf Phase 3. Gedrückt halten springt zum Ergebnis."
                    onClose={closeLayer} onStart={() => setLayer({ kind: "preview-tasting", exam: true, result: MOCK_EXAM_RESULT(true) })} />}
                {layer?.kind === "preview-tasting" && <Tasting key={`tasting-${layer.exam}-${layer.result.xp}`} result={layer.result} kind={layer.exam ? "exam" : "station"} tone={layer.exam ? "var(--r-exam)" : "var(--r-accent)"}
                    xpBefore={profile?.xp ?? 0} onDone={closeLayer} />}
            </AnimatePresence>

            <AnimatePresence>
                {sheet === "worlds" && worlds && <Sheet key="worlds" title="Deine Welten" onClose={() => setSheet(null)}>
                    <ul className="space-y-2">
                        {worlds.map((item) => {
                            const active = item.id === worldId;
                            return <li key={item.id} className="relative">
                                <button type="button" onClick={() => { tick(); setArrivedFrom(null); setWorldId(item.id); setSheet(null); }}
                                    className={`flex w-full items-center gap-3 rounded-[1.4rem] border p-3 pr-14 text-left transition active:scale-[0.98] ${active ? "border-r-accent bg-r-accent/10" : "border-r-line bg-r-surface"}`}
                                    style={cssVars({ "--r-accent": item.accent })}>
                                    <WorldIcon world={item} size="h-14 w-14" text="text-3xl" />
                                    <span className="min-w-0 flex-1">
                                        <span className="block font-display text-lg leading-tight font-semibold">{item.name}</span>
                                        <span className="mt-0.5 block truncate text-xs text-r-muted">{item.meal} · {item.tagline}</span>
                                        <span className="mt-1 block text-xs font-semibold text-r-muted">{item.region ? `Region ${item.region.number} · ${item.region.name}` : "Wird geplant …"}{item.done ? ` · ${item.done} gekocht` : ""}</span>
                                    </span>
                                    {active && <Check size={18} className="shrink-0 text-r-accent" aria-hidden="true" />}
                                </button>
                                <div className="absolute top-1/2 right-2 -translate-y-1/2">
                                    {deleting === item.id
                                        ? <span className="flex items-center gap-1 rounded-full border border-r-line bg-r-raised p-1 shadow-lg">
                                            <button type="button" onClick={() => removeWorld(item.id)} className="min-h-9 rounded-full bg-r-exam px-3 text-xs font-bold text-white">Löschen</button>
                                            <button type="button" onClick={() => setDeleting(null)} aria-label="Abbrechen" className="grid h-9 w-9 place-items-center rounded-full text-r-muted"><X size={16} aria-hidden="true" /></button>
                                        </span>
                                        : <button type="button" onClick={() => { tick(); setDeleting(item.id); }} aria-label={`${item.name} löschen`} className="grid h-10 w-10 place-items-center rounded-full text-r-muted transition active:scale-90"><Trash2 size={16} aria-hidden="true" /></button>}
                                </div>
                            </li>;
                        })}
                    </ul>
                    <button type="button" onClick={openCreator}
                        className="mt-3 flex min-h-14 w-full items-center justify-center gap-2 rounded-[1.4rem] border-2 border-dashed border-r-line text-sm font-semibold text-r-muted transition active:scale-[0.98]">
                        <Plus size={16} aria-hidden="true" />Neue Welt erschaffen
                    </button>
                </Sheet>}
                {sheet === "profile" && profile && <Sheet key="profile" title="Dein Koch" onClose={() => setSheet(null)}>
                    <div className="flex items-center gap-4">
                        <Avatar profile={profile} size={72} />
                        <div>
                            <p className="font-display text-2xl leading-tight font-semibold">{progress.rank.title}</p>
                            {progress.rank.sub && <p className="text-sm font-semibold text-r-accent">{progress.rank.sub}</p>}
                            <p className="mt-1 text-xs text-r-muted">{profile.xp.toLocaleString("de-DE")} XP{progress.next ? ` · nächster Rang: ${rankLabel(progress.next)}` : ""}</p>
                        </div>
                    </div>
                    <h3 className="mt-7 font-display text-xl font-semibold">Küchenprofil</h3>
                    <p className="text-xs leading-5 text-r-muted">Gilt für alle Welten. Die KI hält sich bei jedem Gericht daran.</p>
                    <KitchenProfileForm initial={profile} submitLabel="Speichern" onSubmit={async (input) => {
                        setProfile(await reiseApi.saveProfile(input));
                        success();
                        setSheet(null);
                        show("Küchenprofil gespeichert.");
                    }} />
                </Sheet>}
                {sheet === "demo" && <Sheet key="demo" title="Vorschau" onClose={() => setSheet(null)}>
                    <p className="text-sm leading-6 text-r-muted">So sieht es aus, wenn die Jury (Phase 2) und die Prüfungen (Phase 3) dazukommen.</p>
                    <div className="mt-4 grid gap-2">
                        <DemoButton icon={<ChefHat size={16} aria-hidden="true" />} label="Verkostung einer Station" onClick={() => preview({ kind: "preview-tasting", exam: false, result: MOCK_TASTING })} />
                        <DemoButton icon={<ScrollText size={16} aria-hidden="true" />} label="Prüfungs-Intro" onClick={() => preview({ kind: "preview-exam", origin: screenCenter(), radius: coverRadius(screenCenter()) })} />
                        <DemoButton icon={<Check size={16} aria-hidden="true" />} label="Prüfung bestanden" onClick={() => preview({ kind: "preview-tasting", exam: true, result: MOCK_EXAM_RESULT(true) })} />
                        <DemoButton icon={<X size={16} aria-hidden="true" />} label="Prüfung nicht bestanden" onClick={() => preview({ kind: "preview-tasting", exam: true, result: MOCK_EXAM_RESULT(false) })} />
                    </div>
                </Sheet>}
            </AnimatePresence>

            <Toast toast={toast} onDismiss={hide} />
        </main>
    </MotionConfig>;
}

/** Das generierte Welt-Icon; solange es gemalt wird, das Emoji mit sanftem Schimmern. */
function WorldIcon({ world, size, text }: { world: WorldSummary | null; size: string; text: string }) {
    if (world?.icon) return <img src={world.icon} alt="" className={`${size} shrink-0 rounded-xl object-cover shadow-md`} />;
    return <span className={`grid ${size} shrink-0 place-items-center rounded-xl bg-r-accent/20 ${text} ${world?.icon_pending ? "animate-shimmer" : ""}`}>{world?.emoji ?? "🗺️"}</span>;
}

/** Der eigene, generierte Koch – bis er gemalt ist, der gezeichnete mit der Mütze des Rangs. */
function Avatar({ profile, size }: { profile: KitchenProfile | null; size: number }) {
    const rank = xpProgress(profile?.xp ?? 0).rank;
    if (profile?.avatar) return <img src={profile.avatar} alt="" style={{ width: size, height: size }} className="shrink-0 rounded-full border-2 border-r-accent/60 object-cover" />;
    return <span style={{ width: size, height: size }} className={`grid shrink-0 place-items-end overflow-hidden rounded-full bg-r-accent/15 pt-1 ${profile?.avatar_pending ? "animate-shimmer" : ""}`}>
        <ChefAvatar {...avatarProps(rank)} size={size * 0.75} />
    </span>;
}

function Centered({ children }: { children: ReactNode }) {
    return <div className="mx-auto flex min-h-[60vh] max-w-sm flex-col items-center justify-center px-6 text-center">{children}</div>;
}

/** Noch keine Welt: Einladung zur ersten. */
function Welcome({ onCreate }: { onCreate: () => void }) {
    return <Centered>
        <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.6, ease }} className="flex flex-col items-center">
            <motion.span animate={{ y: [0, -6, 0] }} transition={{ duration: 2.6, repeat: Infinity, ease: "easeInOut" }}><ChefAvatar hat={0} size={84} /></motion.span>
            <h1 className="mt-6 font-display text-[2.4rem] leading-[1.05] font-semibold text-r-ink">Deine Reise beginnt</h1>
            <p className="mt-3 text-[15px] leading-7 text-r-muted">Wähle ein Thema, und die KI baut dir eine Welt: Station für Station lernst du kochen – vom ersten Handgriff bis zu drei Sternen.</p>
            <button type="button" onClick={onCreate} className="mt-8 flex min-h-14 w-full items-center justify-center gap-2 rounded-full bg-r-accent px-8 text-[15px] font-bold text-r-on-accent shadow-[0_14px_34px_-12px_var(--r-accent)] transition active:scale-[0.98]">
                <Plus size={18} aria-hidden="true" />Erste Welt erschaffen
            </button>
        </motion.div>
    </Centered>;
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
