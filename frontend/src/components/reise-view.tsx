"use client";
/* eslint-disable @next/next/no-img-element -- Welt-Icons sind generierte Data-URLs */

import { ReactNode, useCallback, useEffect, useRef, useState } from "react";
import { AnimatePresence, MotionConfig, animate, motion, useDragControls, useMotionValue } from "framer-motion";
import { Archive, ArchiveRestore, BookOpen, Check, ChevronDown, Compass, LoaderCircle, Palette, Plus, RotateCcw, Sparkles, Star, Trash2, UtensilsCrossed, X } from "lucide-react";

import { dive, success, tick, warn } from "@/lib/haptics";
import { Chef, EXAM_JURY, KitchenProfile, Region, SkillInfo, StageDetail, Station, Street, World, WorldSummary, examType, juryName, rankLabel, stationLabel, streetSlots, worldStars, xpProgress } from "@/lib/reise";
import { SubmissionInput, reiseApi } from "@/lib/reise-api";
import { Certificates, GearGrid, LexiconView, SkillNet, WishForm } from "@/components/reise-collection";
import { KitchenProfileForm, WorldCreator } from "@/components/reise-create";
import { ExamIntro } from "@/components/reise-exam";
import { Point, ReiseMap } from "@/components/reise-map";
import { StationContext, StationView } from "@/components/reise-station";
import { TastingLoader } from "@/components/reise-tasting";
import { Guestbook } from "@/components/reise-visit";
import { ThemeForm } from "@/components/reise-theme";
import { CircumstancesForm, ExtraForm, LimitsForm } from "@/components/reise-extra";
import { SaffronBar, SaffronIcon, SaffronProvider, useSaffron } from "@/components/reise-saffron";
import { Shop } from "@/components/reise-shop";
import { ForkCard, Milestones, NewBranch, PathBar } from "@/components/reise-course";
import { RivalProfile } from "@/components/reise-rival";
import { StreetButton, StreetLayer, StreetLink, StreetTarget } from "@/components/reise-street";
import { ChefPortrait, MetaLine, Notice, SectionTitle, XpBar, compactRules, cssVars, ease } from "@/components/reise-ui";
import { MuskatProvider, MuskatReplay, MuskatStage, SleepyMuskat, useMuskat } from "@/components/reise-muskat";
import { AWAY_DAYS, TutorialStep } from "@/lib/muskat";
import { Toast, useToast } from "@/components/toast";
import { isOverlayEntry, useBackDismiss } from "@/lib/back-dismiss";
import { useOverlayFocus } from "@/lib/overlay-focus";

const WORLD_KEY = "crave_reise_world";
/** Welten, deren Abzweigungs-Karte weggeklickt wurde („Später“); der Umschalter bleibt. */
const FORK_LATER_KEY = "crave_reise_fork_later";
const NO_EXAMS: number[] = [];

type Layer =
    | { kind: "station"; stationId: string; origin: Point; radius: number }
    | { kind: "exam"; stationId: string; origin: Point; radius: number }
    // Nach der Abgabe: Die Jury probiert, dann die Verkostungs-Show. first: Die Station war vorher die aktuelle,
    // danach hüpft der Koch weiter (bei einer Prüfung zur nächsten Station oder zur Nachhilfe).
    | { kind: "tasting"; attemptId: string; stationId: string; first: boolean; photo: string; tone: string; exam: boolean }
    | { kind: "create" };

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
        meal: world.meal, recipe_type: world.recipe_type, tagline: world.tagline, rules: world.rules, accent: world.accent,
        started: world.started, planning: world.planning, plan_error: world.plan_error, theme: world.theme, archived: world.archived, skin: world.skin,
        region: region ? { number: region.number, name: region.name } : null, done,
    };
}

/** Die Reise mit ihrer Safran-Leiste: Fliegende Fäden aus Verkostung, Einspruch und Geschenk landen dort. */
export function ReiseView() {
    return <SaffronProvider><MuskatProvider><ReiseApp /></MuskatProvider></SaffronProvider>;
}

function ReiseApp() {
    const saffron = useSaffron();
    const { load: loadSeen, play: playMuskat } = useMuskat();
    // Muskats Willkommen zurück: wie lange man weg war (nur aus dem ersten Laden des Tages), und ob sie schon begrüßt hat.
    const [away, setAway] = useState(0);
    const welcomed = useRef(false);
    const [profile, setProfile] = useState<KitchenProfile | null>(null);
    const [gift, setGift] = useState(0);
    const [wishExtra, setWishExtra] = useState(false);
    const [worlds, setWorlds] = useState<WorldSummary[] | null>(null);
    const [worldId, setWorldId] = useState<string | null>(null);
    const [world, setWorld] = useState<World | null>(null);
    const [loadError, setLoadError] = useState<string | null>(null);
    const [arrivedFrom, setArrivedFrom] = useState<string | null>(null);
    const [shaking, setShaking] = useState<string | null>(null);
    const [layer, setLayer] = useState<Layer | null>(null);
    const [sheet, setSheet] = useState<"worlds" | "profile" | "lexicon" | "wish" | "theme" | "shop" | "branch" | "circumstances" | "extra" | null>(null);
    // Zweige: der Vorschlag, mit dem das Blatt aufgeht, und der Weg, auf den gerade umgeschaltet wird (undefined: keiner).
    const [branchPick, setBranchPick] = useState<number | null>(null);
    const [switching, setSwitching] = useState<string | null | undefined>(undefined);
    const [forkLater, setForkLater] = useState<string[]>(() => typeof window === "undefined" ? [] : JSON.parse(localStorage.getItem(FORK_LATER_KEY) ?? "[]"));
    const [archiveOpen, setArchiveOpen] = useState(false);
    const [sparkle, setSparkle] = useState<string | null>(null);
    const [deleting, setDeleting] = useState<string | null>(null);
    const { toast, show, hide } = useToast(4000);
    const pushed = useRef(false);
    // Phase 9: die Straße als eigene Ebene (über Karte und Verkostung), ihr Stand für die Münze oben, und eine Station,
    // die nach dem Wechsel der Welt aufgeht (Probekochen aus einem Restaurant).
    const [street, setStreet] = useState<{ origin: Point; radius: number; target: StreetTarget } | null>(null);
    const [streetInfo, setStreetInfo] = useState<Street | null>(null);
    const cookAt = useRef<{ worldId: string; stageId: string } | null>(null);
    // Phase 9e: Stationen der versteckten Testküche öffnen sich, ohne die Karte zu wechseln.
    const [labWorld, setLabWorld] = useState<World | null>(null);

    const shownWorld = world && world.id === worldId ? world : null;
    // Archivierte Welten stehen nur noch im Archiv-Teil der Welten-Auswahl.
    const activeWorlds = worlds?.filter((item) => !item.archived) ?? null;
    const archivedWorlds = worlds?.filter((item) => item.archived) ?? [];
    const cleared = profile?.cleared ?? NO_EXAMS;
    const progress = xpProgress(profile?.xp ?? 0, cleared);
    const stars = shownWorld ? worldStars(shownWorld) : null;
    const allStations = shownWorld ? shownWorld.regions.flatMap((region) => region.stations.map((station) => ({ station, region }))) : [];
    const currentStation = allStations.find(({ station }) => station.state === "current")?.station ?? null;
    const wishTarget = shownWorld?.wish?.left && shownWorld.wish.target ? allStations.find(({ station }) => station.id === shownWorld.wish?.target)?.station ?? null : null;
    // Extra-Wunsch aus dem Laden: dieselbe Zielstation, auch wenn kein freier Wunsch mehr da ist.
    const wishSheetTarget = shownWorld?.wish?.target ? allStations.find(({ station }) => station.id === shownWorld.wish?.target)?.station ?? null : null;
    const latestGear = profile?.gear.length ? profile.gear[profile.gear.length - 1].key : null;

    const loadAll = useCallback(() => {
        Promise.all([reiseApi.profile(), reiseApi.worlds()])
            .then(([nextProfile, list]) => {
                setProfile(nextProfile);
                loadSeen(nextProfile.tutorials ?? []);
                if ((nextProfile.away ?? 0) >= AWAY_DAYS) setAway(nextProfile.away ?? 0);
                // Safran für alles, was schon vor dem Laden gekocht war: einmal als Geschenk zum Einsammeln.
                if (nextProfile.gift) setGift(nextProfile.gift);
                setWorlds(list);
                setLoadError(null);
                const stored = localStorage.getItem(WORLD_KEY);
                const active = list.filter((item) => !item.archived);
                setWorldId((current) => active.some((item) => item.id === current) ? current : (active.find((item) => item.id === stored) ?? active[active.length - 1])?.id ?? null);
            })
            .catch((error) => setLoadError(message(error)));
    }, [loadSeen]);

    /** Probekochen aus einem Restaurant: Sobald seine Welt geladen ist, geht die Station auf. */
    const openCooked = useCallback((next: World) => {
        const wanted = cookAt.current;
        if (!wanted || wanted.worldId !== next.id) return;
        cookAt.current = null;
        const found = next.regions.flatMap((region) => region.stations).find((station) => station.id === wanted.stageId);
        if (!found) { show("Die Station liegt auf einem anderen Weg dieser Welt."); return; }
        setLayer({ kind: "station", stationId: found.id, origin: screenCenter(), radius: coverRadius(screenCenter()) });
    }, [show]);

    const refreshWorld = useCallback((id: string) => {
        reiseApi.world(id)
            .then((next) => {
                setWorld(next);
                setWorlds((list) => list?.map((item) => item.id === next.id ? summarize(next) : item) ?? list);
                openCooked(next);
            })
            .catch((error) => setLoadError(message(error)));
    }, [openCooked]);

    useEffect(() => { loadAll(); }, [loadAll]);

    // Der Stand vom Server; die Leiste zieht nach, sobald keine Fäden mehr fliegen und keine Verkostung sie festhält.
    const { sync } = saffron;
    const serverSaffron = profile?.saffron ?? null;
    const gifting = gift > 0;
    useEffect(() => { if (serverSaffron !== null) sync(gifting ? serverSaffron - gift : serverSaffron); }, [serverSaffron, gifting, gift, sync]);

    useEffect(() => {
        if (!worldId) return;
        localStorage.setItem(WORLD_KEY, worldId);
        refreshWorld(worldId);
    }, [worldId, refreshWorld]);

    // Solange die KI im Hintergrund arbeitet (Region planen, Icon malen, Station kochen, Prüfung bewerten), die Karte nachladen.
    // Eine Prüfung schaltet erst mit dem Urteil weiter – das soll auch ankommen, wenn man die Verkostung vorher schließt.
    // Solange eine Ebene offen ist, wartet das, damit Tor und Koch sichtbar weiterziehen.
    const busy = Boolean(shownWorld && (shownWorld.planning || shownWorld.course?.suggesting || shownWorld.icon_pending || shownWorld.regions.some((region) => region.landmark.pending) || allStations.some(({ station }) =>
        station.phase === "generating" || (!layer && station.kind === "exam" && station.attempts.some((attempt) => attempt.phase === "judging")))));
    useEffect(() => {
        if (!busy || !worldId) return;
        const timer = window.setInterval(() => refreshWorld(worldId), 2500);
        return () => window.clearInterval(timer);
    }, [busy, worldId, refreshWorld]);

    // Willkommen zurück nach einer Woche oder mehr: Muskat begrüßt, zeigt volle Kassen und die nächste Station.
    useEffect(() => {
        if (!away || !shownWorld || welcomed.current) return;
        welcomed.current = true;
        const full = streetInfo?.restaurants.some((restaurant) => restaurant.phase === "ready" && restaurant.cash >= Math.max(1, restaurant.cap * 0.5)) ?? false;
        const steps: TutorialStep[] = [{ text: `Da bist du ja wieder! **${away} Tage** – ich hab die Küche warm gehalten.`, pose: "hallo" }];
        if (full) steps.push({ target: "strasse-knopf", text: "Deine **Kassen** sind voll. Hol dir das Geld ab, wenn du magst.", optional: true });
        steps.push({ target: "station-aktuell", text: "Und hier geht es weiter: deine **nächste Station**.", optional: true, pose: "jubelt" });
        playMuskat({ key: "zurueck", title: "Willkommen zurück", trigger: "", steps });
    }, [away, shownWorld, streetInfo, playMuskat]);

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
    const covered = layer !== null || sheet !== null || street !== null;
    useEffect(() => {
        if (!covered) return;
        const previous = document.body.style.overflow;
        document.body.style.overflow = "hidden";
        return () => { document.body.style.overflow = previous; };
    }, [covered]);

    // Zurück-Taste/-Geste schließt die offene Ebene statt die Seite zu verlassen.
    useEffect(() => {
        const onPop = () => {
            // Zurück auf einem Blatt (das schließt sich selbst) oder auf der Ebene darunter: Ebene bleibt.
            const state = window.history.state as { reiseLayer?: boolean } | null;
            if (state?.reiseLayer || isOverlayEntry()) return;
            pushed.current = false; setLayer(null); setStreet(null);
        };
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

    /** Die Straße öffnen: vom Knopf oben, vom Scout in der Verkostung oder gleich mit einem Lokal. */
    const openStreet = useCallback((target: StreetTarget = {}, from?: Element) => {
        const rect = from?.getBoundingClientRect();
        const origin = rect ? { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 } : screenCenter();
        if (!pushed.current) { window.history.pushState({ reiseLayer: true }, ""); pushed.current = true; }
        dive();
        setStreet({ origin, radius: coverRadius(origin), target });
    }, []);

    const closeStreet = useCallback(() => {
        // Lag eine Ebene darunter (die Verkostung mit dem Scout), bleibt sie offen.
        if (pushed.current && !layer) window.history.back(); else setStreet(null);
    }, [layer]);

    // Der Stand der Straße für die Münze oben: ab dem ersten Platz beim Laden und alle paar Minuten.
    const streetOpen = streetSlots(progress.index) > 0;
    useEffect(() => {
        if (!streetOpen) return;
        const load = () => { reiseApi.street().then(setStreetInfo).catch(() => {}); };
        load();
        const timer = window.setInterval(load, 5 * 60_000);
        return () => window.clearInterval(timer);
    }, [streetOpen]);

    /** Probekochen: Die Straße geht zu, die Welt des Gerichts auf, dann die Station. */
    const cook = useCallback((targetWorld: string, stageId: string) => {
        if (worlds && !worlds.some((item) => item.id === targetWorld)) {
            // Die Testküche ist keine Welt der Liste: ihre Station geht direkt auf, die Karte bleibt, wo sie ist.
            reiseApi.world(targetWorld).then((lab) => {
                setLabWorld(lab);
                setStreet(null);
                setLayer({ kind: "station", stationId: stageId, origin: screenCenter(), radius: coverRadius(screenCenter()) });
            }).catch((error) => show(message(error)));
            return;
        }
        setStreet(null);
        cookAt.current = { worldId: targetWorld, stageId };
        setArrivedFrom(null);
        if (targetWorld === worldId) refreshWorld(targetWorld); else setWorldId(targetWorld);
    }, [worldId, refreshWorld, worlds, show]);

    function onOpen(station: Station, region: Region, origin: Point) {
        if (station.state === "locked") {
            warn();
            setShaking(station.id);
            window.setTimeout(() => setShaking(null), 450);
            show(station.retake ? "Die Nachprüfung öffnet nach der Nachhilfe-Station."
                : station.kind === "exam" ? "Die Prüfung öffnet, wenn alle Stationen der Region gekocht sind."
                : currentStation ? `Erst ${currentStation.kind === "exam" ? "die Prüfung" : `Station ${currentStation.number}`} kochen.` : "Noch gesperrt.");
            return;
        }
        hide();
        dive();
        const kind = station.kind === "exam" && station.state === "current" && station.phase !== "ready" ? "exam" : "station";
        openLayer({ kind, stationId: station.id, origin, radius: coverRadius(origin) });
    }

    /** Abgabe hochladen, dann übernimmt die Verkostung. Die Karte lädt erst danach neu, damit der Koch sichtbar weiterhüpft. */
    async function submit(stage: StageDetail, input: SubmissionInput) {
        const result = await reiseApi.submit(stage.id, input);
        success();
        const region = allStations.find((item) => item.station.id === stage.id)?.region;
        setLayer({
            kind: "tasting", attemptId: result.attempt_id, stationId: stage.id, photo: input.photo, exam: result.exam,
            first: Boolean(region) && (result.first_time || (result.exam && stage.state === "current")), tone: result.exam ? "var(--r-exam)" : region?.tone ?? "var(--r-accent)",
        });
    }

    /** Die Jury ist fertig: XP und Fähigkeiten stehen im Profil. */
    const judged = useCallback(() => { reiseApi.profile().then(setProfile).catch(() => {}); }, []);

    function tastingDone(stationId: string, first: boolean) {
        closeLayer();
        if (first) setArrivedFrom(stationId);
        if (worldId) refreshWorld(worldId);
        reiseApi.profile().then(setProfile).catch(() => {});
    }

    async function save(stage: StageDetail) {
        try {
            const result = await reiseApi.save(stage.id);
            success();
            show(result.already_saved ? "Steht schon in deinem Kochbuch." : "Rezept im Kochbuch gespeichert.");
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
            const active = rest.filter((item) => !item.archived);
            setWorlds(rest);
            setDeleting(null);
            if (worldId === id) { setWorld(null); setWorldId(active[active.length - 1]?.id ?? null); }
            if (!rest.length) setSheet(null);
        } catch (error) {
            show(message(error));
        }
    }

    /** Ins Archiv oder zurück. Eine zurückgeholte Welt wird gleich geöffnet. */
    async function archiveWorld(item: WorldSummary, archived: boolean) {
        tick();
        try {
            await reiseApi.archive(item.id, archived);
            const next = (worlds ?? []).map((entry) => entry.id === item.id ? { ...entry, archived } : entry);
            const active = next.filter((entry) => !entry.archived);
            setWorlds(next);
            setDeleting(null);
            if (archived) {
                if (worldId === item.id) { setWorld(null); setArrivedFrom(null); setWorldId(active[active.length - 1]?.id ?? null); }
                show(`„${item.name}“ ist im Archiv.`);
            } else {
                setArrivedFrom(null);
                setWorldId(item.id);
                setSheet(null);
                show(`„${item.name}“ ist zurück.`);
            }
        } catch (error) {
            warn();
            show(message(error));
        }
    }

    /** Auf einen anderen Weg der Welt umschalten: Hauptweg oder Zweig, jeder mit eigenem Fortschritt. */
    async function switchPath(key: string | null) {
        if (!shownWorld) return;
        setSwitching(key);
        try {
            const next = await reiseApi.switchBranch(shownWorld.id, key);
            dive();
            setWorld(next);
            setWorlds((list) => list?.map((item) => item.id === next.id ? summarize(next) : item) ?? list);
        } catch (error) {
            warn();
            show(message(error));
        }
        setSwitching(undefined);
    }

    function openBranchSheet(option: number | null) {
        setBranchPick(option);
        setSheet("branch");
    }

    /** Abzweigungs-Karte wegklicken: Zweige gibt es weiter über den Umschalter. */
    function forkLaterFor(id: string) {
        const next = [...forkLater.filter((item) => item !== id), id];
        setForkLater(next);
        localStorage.setItem(FORK_LATER_KEY, JSON.stringify(next));
    }

    /** Thema gesetzt, gewechselt oder herausgenommen. */
    function themed(next: World, note: string) {
        setWorld(next);
        setWorlds((list) => list?.map((item) => item.id === next.id ? summarize(next) : item) ?? list);
        setSheet(null);
        show(note);
    }

    /** Der Wunsch ist eingeplant: Die Station funkelt auf der Karte. */
    function wished(next: World) {
        const target = shownWorld?.wish?.target ?? null;
        setWorld(next);
        setWorlds((list) => list?.map((item) => item.id === next.id ? summarize(next) : item) ?? list);
        setSheet(null);
        setSparkle(target);
        window.setTimeout(() => setSparkle(null), 2600);
        const station = next.regions.flatMap((region) => region.stations).find((item) => item.id === target);
        show(station ? `Dein Wunsch: ${station.title}` : "Dein Wunsch ist eingeplant.");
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
        closeLayer();
    }

    const labStations = labWorld ? labWorld.regions.flatMap((region) => region.stations.map((station) => ({ station, region }))) : [];
    const extraStations = shownWorld?.extras ?? [];
    const open = layer && (layer.kind === "station" || layer.kind === "exam")
        ? allStations.find((item) => item.station.id === layer.stationId) ?? extraStations.find((item) => item.station.id === layer.stationId)
            ?? labStations.find((item) => item.station.id === layer.stationId) ?? null : null;
    const chef = profile?.chef ?? "m";
    const stationContext: StationContext = {
        recipeType: shownWorld?.recipe_type ?? "meal", cleared, chef, rank: progress.index, onSubmit: submit, onJudged: judged, notify: show,
        onWorld: (next) => { setWorld(next); setWorlds((list) => list?.map((item) => item.id === next.id ? summarize(next) : item) ?? list); },
        onProfile: () => { reiseApi.profile().then(setProfile).catch(() => {}); },
    };
    const accent = shownWorld?.accent ?? worlds?.find((item) => item.id === worldId)?.accent ?? "#f0b429";

    return <MotionConfig reducedMotion="user"><StreetLink.Provider value={openStreet}>
        <main className="reise flex-1 bg-r-bg text-r-ink" style={cssVars({ "--r-accent": accent })}>
            <header className="sticky top-0 z-30 border-b border-r-line bg-r-bg/80 pt-[env(safe-area-inset-top)] backdrop-blur-xl backdrop-saturate-150">
                <div className="mx-auto max-w-2xl px-4 py-2.5">
                    <div className="flex items-center gap-2">
                        {worlds?.length
                            ? <button type="button" onClick={() => { tick(); setDeleting(null); setSheet("worlds"); }} className="-ml-1 flex min-w-0 items-center gap-2.5 rounded-full py-1 pr-2.5 pl-1 transition active:scale-95 relative hit"
                                aria-label={`Welt wechseln${shownWorld ? `, aktuell ${shownWorld.name}` : ""}`}>
                                <WorldIcon world={shownWorld ?? worlds.find((item) => item.id === worldId) ?? null} size="h-9 w-9" text="text-xl" />
                                <span className="truncate font-display text-xl font-semibold">{shownWorld?.name ?? "Reise"}</span>
                                <ChevronDown size={16} className="shrink-0 text-r-muted" aria-hidden="true" />
                            </button>
                            : <span className="px-1 font-display text-xl font-semibold">Reise</span>}
                        <div className="ml-auto flex shrink-0 items-center gap-1.5">
                            {stars && stars.earned > 0 && <span className="flex items-center gap-1 px-1.5 text-sm font-bold tabular-nums" aria-label={`${stars.earned} von ${stars.total} Sternen in dieser Welt`}>
                                <Star size={16} className="fill-r-gold text-r-gold drop-shadow-[0_0_6px_rgba(240,180,41,0.55)]" aria-hidden="true" /><span>{stars.earned}<span className="font-medium text-r-muted">/{stars.total}</span></span>
                            </span>}
                            {worlds?.length ? <button type="button" onClick={() => { tick(); setSheet("lexicon"); }} aria-label="Lexikon"
                                className="grid h-9 w-9 place-items-center rounded-full bg-r-surface text-r-ink transition active:scale-90 relative hit"><BookOpen size={17} aria-hidden="true" /></button> : null}
                        </div>
                    </div>
                    <div className="mt-2 flex items-center gap-3">
                    <button type="button" data-tut="rang" onClick={() => { if (profile) { tick(); setSheet("profile"); } }} className="flex min-w-0 flex-1 items-center gap-3 rounded-2xl text-left transition active:scale-[0.99]" aria-label="Deine Figur und dein Küchenprofil">
                        <Avatar profile={profile} size={40} />
                        <div className="min-w-0 flex-1">
                            <div className="flex items-baseline justify-between gap-2">
                                <AnimatePresence mode="wait" initial={false}>
                                    <motion.span key={progress.index} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -6 }} className="truncate text-sm font-semibold">{rankLabel(progress.rank)}</motion.span>
                                </AnimatePresence>
                            </div>
                            <XpBar ratio={progress.ratio} className="mt-1.5 h-1.5" />
                            {/* Die XP klein unter dem Balken: Der Rang hat oben die ganze Breite, daneben steht der Safran. */}
                            <span className="mt-1 block text-right text-[10px] leading-none text-r-muted tabular-nums">{(profile?.xp ?? 0).toLocaleString("de-DE")}{progress.next && ` / ${progress.next.xp.toLocaleString("de-DE")}`} XP</span>
                        </div>
                    </button>
                    {/* Straße und Safran neben Rang und XP: die Münze zeigt volle Kassen, ein Antippen des Safrans öffnet den Laden. */}
                    {profile && worlds?.length ? <StreetButton rank={progress.index} street={streetInfo} onOpen={(from) => openStreet({}, from)} /> : null}
                    {profile && <span data-tut="safran" className="shrink-0 rounded-full"><SaffronBar onClick={() => { tick(); setSheet("shop"); }} /></span>}
                    </div>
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
                        ? <Welcome chef={chef} onCreate={openCreator} />
                        : !activeWorlds?.length
                            ? <Centered>
                                <Archive size={30} className="text-r-muted" aria-hidden="true" />
                                <p className="mt-4 font-display text-2xl text-r-ink">Alle Welten liegen im Archiv</p>
                                <p className="mt-2 text-sm leading-6 text-r-muted">Hol eine zurück oder erschaffe eine neue. Sterne, XP und Fortschritt sind alle noch da.</p>
                                <button type="button" onClick={() => { tick(); setArchiveOpen(true); setSheet("worlds"); }} className="mt-6 inline-flex min-h-12 items-center gap-2 rounded-full bg-r-accent px-6 text-sm font-bold text-r-on-accent"><ArchiveRestore size={16} aria-hidden="true" />Archiv öffnen</button>
                                <button type="button" onClick={openCreator} className="mt-2 inline-flex min-h-12 items-center gap-2 rounded-full px-6 text-sm font-semibold text-r-muted"><Plus size={16} aria-hidden="true" />Neue Welt erschaffen</button>
                            </Centered>
                        : !shownWorld
                            ? <Centered><LoaderCircle size={28} className="animate-spin text-r-accent" aria-label="Lädt" /></Centered>
                            : <>
                                <div className="relative mx-auto max-w-2xl px-5 pt-6">
                                    {/* Muskat schläft am Rand; antippen gibt einen Küchentipp. */}
                                    <SleepyMuskat className="absolute top-1 right-2 z-10" />
                                    {/* Die Welt in einem Satz, darunter ihre Regeln als ruhige Zeile, das Thema als Textlink. */}
                                    <p className="pr-16 font-display text-[1.3rem] leading-snug text-r-ink">{shownWorld.tagline}</p>
                                    <MetaLine className="mt-2" items={[
                                        <><UtensilsCrossed size={14} className="text-r-accent" aria-hidden="true" />Jede Station: {shownWorld.meal}</>,
                                        ...compactRules(shownWorld.rules),
                                    ]} />
                                    <button type="button" onClick={() => { tick(); setSheet("theme"); }} aria-label={shownWorld.theme ? `Thema: ${shownWorld.theme.label}. Ändern oder herausnehmen` : "Thema wählen"}
                                        className={`mt-2 -ml-0.5 inline-flex min-h-9 items-center gap-1.5 text-sm font-semibold transition active:opacity-60 ${shownWorld.theme ? "text-r-accent" : "text-r-muted"}`}>
                                        {shownWorld.theme ? <><span aria-hidden="true">{shownWorld.theme.emoji}</span>Thema: {shownWorld.theme.label}</> : <><Palette size={15} aria-hidden="true" />Thema wählen</>}
                                        <ChevronDown size={15} className="-rotate-90 opacity-70" aria-hidden="true" />
                                    </button>
                                    {/* Die Umstände (Cut, Aufbau, Comfort Food …): wirken auf die Gerichte, Lernstand und Pfad bleiben. */}
                                    <button type="button" data-tut="umstaende" onClick={() => { tick(); setSheet("circumstances"); }} aria-label={shownWorld.circumstances ? `Umstände: ${shownWorld.circumstances}. Ändern` : "Umstände festlegen"}
                                        className={`-ml-0.5 flex min-h-9 max-w-full items-center gap-1.5 text-sm font-semibold transition active:opacity-60 ${shownWorld.circumstances ? "text-r-ink/85" : "text-r-muted"}`}>
                                        <Compass size={15} className="shrink-0 text-r-accent" aria-hidden="true" />
                                        <span className="truncate">{shownWorld.circumstances ? `Umstände: ${shownWorld.circumstances}` : "Umstände festlegen"}</span>
                                        <ChevronDown size={15} className="shrink-0 -rotate-90 opacity-70" aria-hidden="true" />
                                    </button>
                                    {shownWorld.course?.fork != null && <div data-tut="wege"><PathBar course={shownWorld.course} switching={switching} onSwitch={switchPath} onNew={() => openBranchSheet(null)} /></div>}
                                    <AnimatePresence initial={false}>
                                        {shownWorld.course?.fork != null && shownWorld.course.paths.length === 1 && !forkLater.includes(shownWorld.id)
                                            && <ForkCard key="fork" course={shownWorld.course} onOpen={openBranchSheet} onLater={() => forkLaterFor(shownWorld.id)} />}
                                    </AnimatePresence>
                                    {(shownWorld.holiday || wishTarget) && <div className="mt-4 space-y-2">
                                        {shownWorld.holiday && <div data-tut="feiertag"><Notice color="var(--r-gold)"
                                            icon={<motion.span animate={{ rotate: [0, -10, 10, -6, 0] }} transition={{ duration: 1.2, repeat: Infinity, repeatDelay: 2.4 }} className="block text-2xl" aria-hidden="true">{shownWorld.holiday.emoji}</motion.span>}
                                            title={`${shownWorld.holiday.label} steht an`} text={`Das nächste Gericht, das hier neu gekocht wird, ist ein Gericht ${shownWorld.holiday.occasion}.`} /></div>}
                                        {wishTarget && <div data-tut="wunsch"><Notice color="var(--r-gold)" icon={<Sparkles size={20} aria-hidden="true" />} title="Wunsch-Station frei"
                                            text={`Wähl selbst, was du als ${stationLabel(wishTarget)} kochst.`} onClick={() => setSheet("wish")} /></div>}
                                    </div>}
                                </div>
                                <div className="mx-auto max-w-2xl pb-[calc(5rem+env(safe-area-inset-bottom))]">
                                    {/* Jeder Weg ist eine eigene Karte: Beim Umschalten blendet sie neu ein. */}
                                    <motion.div key={`${shownWorld.id}-${shownWorld.course?.active ?? "main"}`} initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 0.5, ease }}>
                                        <ReiseMap world={shownWorld} rankIndex={progress.index} chef={chef} gear={latestGear} arrivedFrom={arrivedFrom} shaking={shaking} sparkle={sparkle} onOpen={onOpen} onRetryPlan={retryPlan} onWish={() => setSheet("extra")} />
                                    </motion.div>
                                </div>
                            </>}

            <AnimatePresence>
                {layer?.kind === "station" && open && <StationView key={`station-${layer.stationId}`} station={open.station} region={open.region} origin={layer.origin} radius={layer.radius}
                    context={stationContext} onClose={() => { closeLayer(); if (worldId) refreshWorld(worldId); }} onSave={save} />}
                {layer?.kind === "exam" && open && <ExamIntro key="exam" origin={layer.origin} radius={layer.radius} type={examType(open.station.role)} retake={open.station.retake}
                    regionNumber={open.region.number} regionName={open.region.name} quote={open.region.exam_quote}
                    onClose={closeLayer} onStart={() => setLayer({ kind: "station", stationId: layer.stationId, origin: screenCenter(), radius: coverRadius(screenCenter()) })} />}
                {layer?.kind === "tasting" && <TastingLoader key={`tasting-${layer.attemptId}`} attemptId={layer.attemptId} photo={layer.photo} tone={layer.tone}
                    jury={layer.exam ? EXAM_JURY : juryName(cleared)} exam={layer.exam} cleared={cleared} chef={chef} objectable={!layer.exam}
                    onJudged={judged} onDone={() => tastingDone(layer.stationId, layer.first)} />}
                {layer?.kind === "create" && profile && <WorldCreator key="create" profile={profile} onProfileSaved={setProfile} onClose={closeLayer} onCreated={created} />}
            </AnimatePresence>

            <AnimatePresence>
                {sheet === "worlds" && worlds && <Sheet key="worlds" title="Deine Welten" onClose={() => setSheet(null)}>
                    <ul className="space-y-2">
                        {(activeWorlds ?? []).map((item) => {
                            const active = item.id === worldId;
                            return <li key={item.id} className="relative">
                                <button type="button" onClick={() => { tick(); setArrivedFrom(null); setWorldId(item.id); setSheet(null); }}
                                    className={`flex w-full items-center gap-3 rounded-[1.4rem] border p-3 pr-24 text-left transition active:scale-[0.98] ${active ? "border-r-accent bg-r-accent/10" : "border-r-line bg-r-surface"}`}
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
                                            <button type="button" onClick={() => setDeleting(null)} aria-label="Abbrechen" className="grid h-9 w-9 place-items-center rounded-full text-r-muted relative hit"><X size={16} aria-hidden="true" /></button>
                                        </span>
                                        : <span className="flex items-center">
                                            <button type="button" onClick={() => archiveWorld(item, true)} aria-label={`${item.name} archivieren`} className="grid h-10 w-10 place-items-center rounded-full text-r-muted transition active:scale-90 relative hit"><Archive size={16} aria-hidden="true" /></button>
                                            <button type="button" onClick={() => { tick(); setDeleting(item.id); }} aria-label={`${item.name} löschen`} className="grid h-10 w-10 place-items-center rounded-full text-r-muted transition active:scale-90 relative hit"><Trash2 size={16} aria-hidden="true" /></button>
                                        </span>}
                                </div>
                            </li>;
                        })}
                    </ul>
                    <button type="button" onClick={openCreator}
                        className="mt-3 flex min-h-14 w-full items-center justify-center gap-2 rounded-[1.4rem] border-2 border-dashed border-r-line text-sm font-semibold text-r-muted transition active:scale-[0.98]">
                        <Plus size={16} aria-hidden="true" />Neue Welt erschaffen
                    </button>
                    {archivedWorlds.length > 0 && <section className="mt-6">
                        <button type="button" onClick={() => { tick(); setArchiveOpen((open) => !open); }} aria-expanded={archiveOpen}
                            className="flex w-full items-center gap-2 py-1 text-left text-sm font-semibold text-r-muted transition active:scale-[0.99] relative hit">
                            <Archive size={15} aria-hidden="true" />Archiv<span className="font-normal tabular-nums">· {archivedWorlds.length}</span>
                            <ChevronDown size={15} className={`ml-auto transition-transform ${archiveOpen ? "rotate-180" : ""}`} aria-hidden="true" />
                        </button>
                        <AnimatePresence initial={false}>
                            {archiveOpen && <motion.ul key="archive" initial={{ height: 0, opacity: 0 }} animate={{ height: "auto", opacity: 1 }} exit={{ height: 0, opacity: 0 }} transition={{ duration: 0.28, ease }} className="overflow-hidden">
                                {archivedWorlds.map((item) => <li key={item.id} className="mt-2 flex items-center gap-3 rounded-[1.4rem] border border-r-line p-3" style={cssVars({ "--r-accent": item.accent })}>
                                    <span className="opacity-60 grayscale-[0.5]"><WorldIcon world={item} size="h-11 w-11" text="text-2xl" /></span>
                                    <span className="min-w-0 flex-1">
                                        <span className="block truncate font-display text-base leading-tight font-semibold text-r-ink/80">{item.name}</span>
                                        <span className="mt-0.5 block truncate text-xs text-r-muted">{item.region ? `Region ${item.region.number}` : item.meal}{item.done ? ` · ${item.done} gekocht` : ""}</span>
                                    </span>
                                    {deleting === item.id
                                        ? <span className="flex shrink-0 items-center gap-1 rounded-full border border-r-line bg-r-raised p-1 shadow-lg">
                                            <button type="button" onClick={() => removeWorld(item.id)} className="min-h-9 rounded-full bg-r-exam px-3 text-xs font-bold text-white">Löschen</button>
                                            <button type="button" onClick={() => setDeleting(null)} aria-label="Abbrechen" className="grid h-9 w-9 place-items-center rounded-full text-r-muted relative hit"><X size={16} aria-hidden="true" /></button>
                                        </span>
                                        : <span className="flex shrink-0 items-center gap-0.5">
                                            <button type="button" onClick={() => archiveWorld(item, false)} className="flex min-h-9 items-center gap-1.5 rounded-full bg-r-accent/15 px-3 text-xs font-bold text-r-accent transition active:scale-95">
                                                <ArchiveRestore size={14} aria-hidden="true" />Zurückholen
                                            </button>
                                            <button type="button" onClick={() => { tick(); setDeleting(item.id); }} aria-label={`${item.name} löschen`} className="grid h-9 w-9 place-items-center rounded-full text-r-muted transition active:scale-90 relative hit"><Trash2 size={15} aria-hidden="true" /></button>
                                        </span>}
                                </li>)}
                            </motion.ul>}
                        </AnimatePresence>
                    </section>}
                </Sheet>}
                {sheet === "profile" && profile && <Sheet key="profile" title={chef === "f" ? "Deine Köchin" : "Dein Koch"} onClose={() => setSheet(null)}>
                    {/* Die Spielerkarte: Figur mit Leuchtring, Rang groß, die XP-Leiste bis zum nächsten Rang. */}
                    <div data-tut="profil" className="flex items-center gap-4">
                        <motion.span className="relative shrink-0" initial={{ scale: 0.85, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ type: "spring", stiffness: 300, damping: 18 }}>
                            <span aria-hidden="true" className="absolute -inset-3 rounded-full bg-[radial-gradient(circle,color-mix(in_oklab,var(--r-accent)_45%,transparent),transparent_70%)] blur-md" />
                            <Avatar profile={profile} size={84} />
                        </motion.span>
                        <div className="min-w-0">
                            <p className="font-display text-[1.9rem] leading-tight font-semibold">{progress.rank.title}</p>
                            {progress.rank.sub && <p className="text-[15px] font-semibold text-r-accent">{progress.rank.sub}</p>}
                        </div>
                    </div>
                    <XpBar ratio={progress.ratio} className="mt-5 h-3" />
                    <p className="mt-2 flex justify-between gap-3 text-sm text-r-muted">
                        <span className="tabular-nums"><span className="font-semibold text-r-ink">{profile.xp.toLocaleString("de-DE")}</span>{progress.next ? ` / ${progress.next.xp.toLocaleString("de-DE")}` : ""} XP</span>
                        {progress.next && <span className="truncate">Nächster Rang: {rankLabel(progress.next)}</span>}
                    </p>
                    {progress.blocked && progress.next && <Notice className="mt-4" color="var(--r-gold)" icon={<Star size={19} aria-hidden="true" />} title={`Die XP für ${rankLabel(progress.next)} hast du`}
                        text={progress.next.exam === "Inspektor"
                            ? "Es fehlt nur noch der Stern vom Inspektor: Er kommt unangekündigt zu einer deiner nächsten fünf Stationen und will mindestens 85 Punkte sehen."
                            : `Es fehlt nur noch die ${progress.next.exam}: Deine nächste Regionsprüfung – egal in welcher Welt – wird dazu.`} />}
                    <GearGrid gear={profile.gear} />
                    <Certificates certificates={profile.certificates} />
                    <Milestones items={profile.milestones ?? []} />
                    {profile.rival && <RivalProfile rival={profile.rival} />}
                    <Guestbook inspections={profile.inspections ?? 0} showInspections={cleared.includes(9)} />
                    <Skills skills={profile.skills} />
                    <section className="mt-9">
                        <SectionTitle>Freischaltungen</SectionTitle>
                        <Notice className="mt-3" color={profile.wishes ? "var(--r-gold)" : "var(--r-muted)"} icon={<Sparkles size={19} aria-hidden="true" />}
                            title={profile.wishes ? "Wunsch-Stationen frei" : "Wunsch-Stationen"}
                            text={profile.wishes
                                ? `${profile.wishes === 1 ? "Eine Station" : "Zwei Stationen"} pro Region wählst du selbst.${profile.wishes === 1 ? " Ab der Meisterprüfung zwei." : ""}`
                                : "Ab der Gesellenprüfung wählst du pro Region eine Station selbst."} />
                    </section>
                    <MuskatReplay notify={show} />
                    <SectionTitle className="mt-9">Küchenprofil</SectionTitle>
                    <p className="mt-1 text-sm leading-6 text-r-muted">Gilt für alle Welten. Die KI hält sich bei jedem Gericht daran.</p>
                    <KitchenProfileForm initial={profile} submitLabel="Speichern" onSubmit={async (input) => {
                        setProfile(await reiseApi.saveProfile(input));
                        success();
                        setSheet(null);
                        show("Küchenprofil gespeichert.");
                    }} />
                </Sheet>}
                {sheet === "lexicon" && <Sheet key="lexicon" title="Lexikon" onClose={() => setSheet(null)}><div data-tut="lexikon"><LexiconView /></div></Sheet>}
                {sheet === "branch" && shownWorld?.course?.fork != null && <Sheet key="branch" title="Neuer Zweig" onClose={() => setSheet(null)}>
                    <NewBranch world={shownWorld} initial={branchPick} onWorld={setWorld} onOpened={(next, title) => {
                        setWorld(next);
                        setWorlds((list) => list?.map((item) => item.id === next.id ? summarize(next) : item) ?? list);
                        setSheet(null);
                        show(`Zweig „${title}“ geöffnet – seine erste Region wird geplant.`);
                    }} />
                </Sheet>}
                {sheet === "circumstances" && shownWorld && <Sheet key="circumstances" title="Umstände der Welt" onClose={() => setSheet(null)}>
                    <CircumstancesForm world={shownWorld} onChanged={themed} />
                    <LimitsForm world={shownWorld} onChanged={themed} />
                </Sheet>}
                {sheet === "extra" && shownWorld && <Sheet key="extra" title="Extra-Station" onClose={() => setSheet(null)}>
                    <ExtraForm world={shownWorld} onAdded={(next) => themed(next, "Deine Extra-Station ist da – sie hängt an deiner aktuellen Station.")} />
                </Sheet>}
                {sheet === "theme" && shownWorld && <Sheet key="theme" title="Thema der Welt" onClose={() => setSheet(null)}>
                    <ThemeForm world={shownWorld} onChanged={themed} />
                </Sheet>}
                {sheet === "wish" && shownWorld && wishSheetTarget && <Sheet key="wish" title={wishExtra ? "Extra-Wunsch-Station" : "Wunsch-Station"} onClose={() => setSheet(null)}>
                    <WishForm world={shownWorld} stationLabel={stationLabel(wishSheetTarget)} extra={wishExtra} onWished={(next) => {
                        if (wishExtra) reiseApi.profile().then((fresh) => { saffron.spend(150, fresh.saffron); setProfile(fresh); }).catch(() => {});
                        setWishExtra(false);
                        wished(next);
                    }} />
                </Sheet>}
                {sheet === "shop" && profile && <Sheet key="shop" title="Laden" onClose={() => setSheet(null)}>
                    <div data-tut="laden"><Shop profile={profile} world={shownWorld} onProfile={setProfile} notify={show}
                        onWorld={(next) => { setWorld(next); setWorlds((list) => list?.map((item) => item.id === next.id ? summarize(next) : item) ?? list); }}
                        onWish={() => { setWishExtra(!shownWorld?.wish?.left); setSheet("wish"); }} /></div>
                </Sheet>}
            </AnimatePresence>

            <AnimatePresence>
                {street && <StreetLayer key="street" origin={street.origin} radius={street.radius} rank={progress.index} target={street.target}
                    onClose={closeStreet} onCook={cook} onStreet={setStreetInfo} notify={show} />}
            </AnimatePresence>

            <AnimatePresence>
                {gift > 0 && <GiftCard key="gift" amount={gift} onCollect={(from) => { saffron.fly(from, gift, (profile?.saffron ?? gift)); setGift(0); }} />}
            </AnimatePresence>

            {/* Muskat über allem, was gerade offen ist. */}
            <MuskatStage />

            {/* Über Station, Blättern und Straße (z-60/65/72), damit „Auf der Einkaufsliste“ oder „Gespeichert“ dort auch zu sehen ist. */}
            <div className="relative z-[78]"><Toast toast={toast} onDismiss={hide} lifted={layer !== null || street !== null} /></div>
        </main>
    </StreetLink.Provider></MotionConfig>;
}

/** Safran für den bisherigen Fortschritt: einmal, beim ersten Öffnen nach Phase 7. Einsammeln lässt die Fäden fliegen. */
function GiftCard({ amount, onCollect }: { amount: number; onCollect: (from: Element) => void }) {
    const button = useRef<HTMLButtonElement>(null);
    return <motion.div className="fixed inset-0 z-[85] grid place-items-center bg-black/60 px-6 backdrop-blur-[2px]" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
        <motion.div role="dialog" aria-modal="true" aria-label="Safran für deinen Fortschritt" initial={{ scale: 0.85, y: 20 }} animate={{ scale: 1, y: 0 }} exit={{ scale: 0.9, opacity: 0 }}
            transition={{ type: "spring", stiffness: 320, damping: 22 }}
            className="w-full max-w-sm rounded-[2rem] border border-[#ff6a24]/40 bg-r-raised bg-[radial-gradient(circle_at_50%_0%,rgba(255,106,36,0.28),transparent_60%)] p-6 text-center shadow-2xl">
            <motion.span className="mx-auto grid h-24 w-24 place-items-center rounded-full bg-[linear-gradient(135deg,rgba(216,52,28,0.4),rgba(255,122,47,0.15))]"
                animate={{ rotate: [0, -6, 6, -3, 0], scale: [1, 1.06, 1] }} transition={{ duration: 1.6, repeat: Infinity, repeatDelay: 1.2 }}>
                <SaffronIcon size={60} />
            </motion.span>
            <p className="mt-4 text-sm text-r-muted">Neu in der Reise</p>
            <p className="font-display text-3xl leading-tight font-semibold text-r-ink">Safran</p>
            <p className="mt-2 text-sm leading-6 text-r-muted">Die Währung der Reise: Du verdienst sie mit Sternen, Prüfungen, Siegeln und Besuchen – und gibst sie im Laden aus. Für alles, was du schon gekocht hast:</p>
            <p className="mt-3 flex items-center justify-center gap-2 font-display text-5xl font-semibold text-r-ink tabular-nums"><SaffronIcon size={34} />+{amount}</p>
            <button ref={button} type="button" onClick={() => { if (button.current) onCollect(button.current); }}
                className="mt-6 min-h-14 w-full rounded-full bg-[linear-gradient(135deg,#c72e1a,#ff7a2f)] text-[15px] font-bold text-white shadow-[0_14px_34px_-12px_#ff6a24] transition active:scale-[0.98]">Einsammeln</button>
        </motion.div>
    </motion.div>;
}

/** Das generierte Welt-Icon; solange es gemalt wird, das Emoji mit sanftem Schimmern. */
function WorldIcon({ world, size, text }: { world: WorldSummary | null; size: string; text: string }) {
    if (world?.icon) return <img src={world.icon} alt="" className={`${size} shrink-0 rounded-xl object-cover shadow-md`} />;
    return <span className={`grid ${size} shrink-0 place-items-center rounded-xl bg-r-accent/20 ${text} ${world?.icon_pending ? "animate-shimmer" : ""}`}>{world?.emoji ?? "🗺️"}</span>;
}

/** Der Koch im Porträt des erreichten Rangs. */
function Avatar({ profile, size }: { profile: KitchenProfile | null; size: number }) {
    return <ChefPortrait rank={xpProgress(profile?.xp ?? 0, profile?.cleared).index} chef={profile?.chef} size={size} className="border-2 border-r-accent/60" />;
}

/** Fähigkeiten mit Stufe (steigt nur) und Form (Schnitt der letzten drei Bewertungen). Schwache Form plant die KI erneut ein. */
function Skills({ skills }: { skills: SkillInfo[] }) {
    return <section className="mt-9" data-tut={skills.length ? "faehigkeiten" : undefined}>
        <SectionTitle>Fähigkeiten</SectionTitle>
        {skills.length === 0
            ? <p className="mt-1.5 text-sm leading-6 text-r-muted">Noch keine. Jede Verkostung bewertet die Fähigkeiten der Station – so wachsen die Stufen.</p>
            : <>
                <SkillNet skills={skills} />
                <p className="text-sm leading-6 text-r-muted">Die Stufe steigt mit jeder Station. Die Form ist dein Schnitt der letzten drei Bewertungen.</p>
                <ul className="mt-2">
                    {skills.map((skill) => {
                        const ratio = skill.next ? (skill.xp - skill.floor) / (skill.next - skill.floor) : 1;
                        return <li key={skill.key} className="border-b border-r-line/70 py-3.5 last:border-b-0">
                            <div className="flex items-baseline justify-between gap-3">
                                <span className="text-[15px] font-semibold text-r-ink">{skill.name}</span>
                                <span className="flex shrink-0 items-baseline gap-1.5"><span className="text-xs text-r-muted">Stufe</span><span className="font-display text-2xl leading-none font-semibold text-r-accent">{skill.level}</span></span>
                            </div>
                            <XpBar ratio={Math.min(1, Math.max(0, ratio))} className="mt-2.5 h-2" />
                            <p className={`mt-1.5 text-sm ${skill.weak ? "text-r-exam" : "text-r-muted"}`}>
                                Form {skill.form?.toLocaleString("de-DE") ?? "–"} von 10{skill.weak ? " – kommt in der nächsten Region nochmal dran" : ""}
                            </p>
                        </li>;
                    })}
                </ul>
            </>}
    </section>;
}

function Centered({ children }: { children: ReactNode }) {
    return <div className="mx-auto flex min-h-[60vh] max-w-sm flex-col items-center justify-center px-6 text-center">{children}</div>;
}

/** Noch keine Welt: Einladung zur ersten. */
function Welcome({ chef, onCreate }: { chef: Chef; onCreate: () => void }) {
    return <Centered>
        <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.6, ease }} className="flex flex-col items-center">
            <motion.span animate={{ y: [0, -6, 0] }} transition={{ duration: 2.6, repeat: Infinity, ease: "easeInOut" }}><ChefPortrait rank={0} chef={chef} size={112} className="border-4 border-r-accent/70 shadow-[0_18px_40px_-14px_var(--r-accent)]" /></motion.span>
            <h1 className="mt-6 font-display text-[2.4rem] leading-[1.05] font-semibold text-r-ink">Deine Reise beginnt</h1>
            <p className="mt-3 text-[15px] leading-7 text-r-muted">Wähle ein Thema, und die KI baut dir eine Welt: Station für Station lernst du kochen – vom ersten Handgriff bis zu drei Sternen.</p>
            <button type="button" data-tut="erste-welt" onClick={onCreate} className="mt-8 flex min-h-14 w-full items-center justify-center gap-2 rounded-full bg-r-accent px-8 text-[15px] font-bold text-r-on-accent shadow-[0_14px_34px_-12px_var(--r-accent)] transition active:scale-[0.98]">
                <Plus size={18} aria-hidden="true" />Erste Welt erschaffen
            </button>
        </motion.div>
    </Centered>;
}

/**
 * Unteres Blatt. Gezogen wird am Griff und am Titel (ein schneller Wisch reicht), der Inhalt darunter
 * scrollt ganz normal. Der Hintergrund hellt beim Ziehen mit auf. Die Zurück-Taste und Escape schließen es.
 */
function Sheet({ title, children, onClose }: { title: string; children: ReactNode; onClose: () => void }) {
    const controls = useDragControls();
    const shade = useMotionValue(1);
    const panel = useRef<HTMLDivElement>(null);
    useBackDismiss(onClose);
    useOverlayFocus(panel, onClose);
    return <motion.div className="fixed inset-0 z-[65]" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
        <motion.button type="button" aria-label="Schließen" onClick={onClose} style={{ opacity: shade }} className="absolute inset-0 bg-black/50 backdrop-blur-[2px]" />
        <motion.div ref={panel} tabIndex={-1} role="dialog" aria-modal="true" aria-label={title}
            className="absolute inset-x-0 bottom-0 mx-auto max-h-[85dvh] max-w-xl overflow-y-auto overscroll-contain rounded-t-[2rem] border border-b-0 border-r-line bg-r-raised px-5 pb-[calc(1.5rem+env(safe-area-inset-bottom))] shadow-2xl outline-none"
            initial={{ y: "100%" }} animate={{ y: 0 }} exit={{ y: "100%" }} transition={{ type: "spring", stiffness: 380, damping: 36 }}
            drag="y" dragListener={false} dragControls={controls} dragConstraints={{ top: 0, bottom: 0 }} dragElastic={{ top: 0, bottom: 0.6 }}
            onDrag={(_, info) => shade.set(1 - Math.min(1, Math.max(0, info.offset.y) / 400))}
            onDragEnd={(_, info) => { if (info.offset.y > 80 || info.velocity.y > 500) onClose(); else animate(shade, 1, { duration: 0.2 }); }}>
            <div className="cursor-grab touch-none pt-3 select-none active:cursor-grabbing" onPointerDown={(event) => controls.start(event)}>
                <span className="mx-auto block h-1.5 w-10 rounded-full bg-r-line" aria-hidden="true" />
                <h2 className="mt-4 pb-4 font-display text-2xl font-semibold">{title}</h2>
            </div>
            {children}
        </motion.div>
    </motion.div>;
}
