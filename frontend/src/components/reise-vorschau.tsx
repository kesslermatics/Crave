"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { AnimatePresence } from "framer-motion";
import { ChevronRight, LoaderCircle } from "lucide-react";

import { RevealShow } from "@/components/reise-reveal";
import { SectionTitle, cssVars } from "@/components/reise-ui";
import { tick } from "@/lib/haptics";
import { Run, RunStep, SceneKey, StepKey, vorschauApi } from "@/lib/vorschau";

const DISHES: { key: string; scene: SceneKey; tone: string; title: string; text: string }[] = [
    { key: "glocke", scene: "cloche", tone: "#c48a4e", title: "Servierglocke", text: "Der Standard: Die Glocke klappert und fliegt weg." },
    { key: "wok", scene: "wok", tone: "#c2564b", title: "Wok", text: "Gebratenes und Scharfes: Stichflamme über den ganzen Bildschirm." },
    { key: "ofen", scene: "oven", tone: "#b07a4f", title: "Ofen", text: "Gebäck und Aufläufe: Der Teig geht auf, die Klappe fällt." },
    { key: "topf", scene: "pot", tone: "#e07a3f", title: "Topf", text: "Suppen, Pasta, Geschmortes: Deckel hoch, alles voller Dampf." },
    { key: "shaker", scene: "shaker", tone: "#86a06e", title: "Shaker", text: "Getränke: schütteln, bis der Deckel fliegt." },
];
const STEP_LABELS: Record<StepKey, string> = { recipe: "Rezept mit Nährwerten", match: "Zutaten abgleichen", texts: "Erklärungen", photo: "Gerichtsfoto", pictures: "Zutatenbilder" };
const KNOWN_KEY = "crave_vorschau_zutaten";

const readKnown = (): string[] => {
    try { return JSON.parse(localStorage.getItem(KNOWN_KEY) ?? "[]") as string[]; } catch { return []; }
};

type Show = { scene: SceneKey; tone: string; replay: boolean };

/** Nochmal ansehen: dieselben Daten, das Laden läuft in fünf Sekunden durch. */
function useReplay(run: Run | null, active: boolean): Run | null {
    const [tickCount, setTickCount] = useState(0);
    useEffect(() => {
        if (!active) return;
        const started = performance.now();
        const timer = window.setInterval(() => setTickCount(Math.min(5, Math.floor((performance.now() - started) / 1000))), 250);
        return () => { window.clearInterval(timer); setTickCount(0); };
    }, [active]);
    return useMemo(() => {
        if (!run || !active) return null;
        const state = (from: number, to: number): RunStep["state"] => tickCount >= to ? "done" : tickCount >= from ? "active" : "waiting";
        const plan: Record<StepKey, [number, number]> = { recipe: [0, 2], match: [2, 3], texts: [3, 4], photo: [3, 5], pictures: [3, 5] };
        return { ...run, phase: tickCount >= 5 ? "ready" as const : "generating" as const, steps: run.steps.map((step) => ({ ...step, state: state(...plan[step.key]), seconds: 18 })) };
    }, [run, active, tickCount]);
}

export function ReiseVorschau() {
    const [run, setRun] = useState<Run | null>(null);
    const [loaded, setLoaded] = useState(false);
    const [known, setKnown] = useState<string[]>([]);
    const [show, setShow] = useState<Show | null>(null);
    const [error, setError] = useState<string | null>(null);

    useEffect(() => {
        let active = true;
        vorschauApi.read().then((value) => { if (active) { setRun(value); setKnown(readKnown()); setLoaded(true); } })
            .catch((caught) => { if (active) { setError(caught instanceof Error ? caught.message : "Die Vorschau ist nicht erreichbar."); setLoaded(true); } });
        return () => { active = false; };
    }, []);

    const polling = run !== null && !run.complete;
    useEffect(() => {
        if (!polling) return;
        const timer = window.setInterval(() => { vorschauApi.read().then((value) => { if (value) setRun(value); }).catch(() => {}); }, 1500);
        return () => window.clearInterval(timer);
    }, [polling]);

    const start = useCallback(async (dish: (typeof DISHES)[number]) => {
        tick();
        setError(null);
        try {
            const started = await vorschauApi.start(dish.key, readKnown());
            const running = DISHES.find((entry) => entry.key === started.dish) ?? dish;
            setRun(started);
            setShow({ scene: running.scene, tone: running.tone, replay: false });
        } catch (caught) {
            setShow(null);
            setError(caught instanceof Error ? caught.message : "Das hat nicht geklappt.");
        }
    }, []);

    const replay = useReplay(run, show?.replay === true);
    const shown = show?.replay ? replay : run;
    const current = run ? DISHES.find((dish) => dish.key === run.dish) : undefined;

    function finish() {
        if (run && !show?.replay) {
            const next = [...new Set([...readKnown(), ...run.new.map((item) => item.name)])].slice(-60);
            localStorage.setItem(KNOWN_KEY, JSON.stringify(next));
            setKnown(next);
        }
        setShow(null);
    }

    return <main className="reise flex-1 bg-r-bg text-r-ink" style={cssVars({ "--r-accent": "#f0b429" })}>
        <div className="mx-auto max-w-xl px-5 pt-[calc(2rem+env(safe-area-inset-top))] pb-28">
            <h1 className="font-display text-[2.2rem] leading-tight font-semibold">Enthüllung und neue Zutaten</h1>
            <p className="mt-3 text-[15px] leading-6 text-r-muted">Vorschau, noch nicht in der Reise. Jeder Start erzeugt ein echtes Rezept mit Foto und stellt höchstens drei neue Zutaten vor. Das dauert etwa eine Minute und kostet rund 0,15 $.</p>
            {error && <p role="alert" className="mt-4 text-[15px] leading-6 text-r-exam">{error}</p>}

            {run?.recipe && run.phase === "ready" && !show && <section className="mt-9">
                <SectionTitle>{run.recipe.title}</SectionTitle>
                <p className="mt-1.5 text-sm leading-6 text-r-muted">Nochmal ansehen, auch mit den anderen Enthüllungen. Das kostet nichts.</p>
                <ul className="mt-2 divide-y divide-r-line">
                    {DISHES.map((dish) => <li key={dish.key}><button type="button" onClick={() => { tick(); setShow({ scene: dish.scene, tone: dish.tone, replay: true }); }} className="flex min-h-12 w-full items-center justify-between gap-3 text-left text-[15px] font-semibold active:opacity-70">
                        <span>{dish.title}{dish.key === current?.key && <span className="font-normal text-r-muted"> · passt zum Gericht</span>}</span><ChevronRight size={18} className="shrink-0 text-r-muted" aria-hidden="true" />
                    </button></li>)}
                </ul>

                <SectionTitle className="mt-9">So wurden die Zutaten erkannt</SectionTitle>
                <ul className="mt-2 divide-y divide-r-line text-[15px]">
                    {run.recipe.ingredients.map((item, index) => <li key={index} className="flex items-baseline justify-between gap-4 py-2.5">
                        <span className="min-w-0">{item.name}{item.match.toLowerCase() !== item.name.toLowerCase() && <span className="text-r-muted"> → {item.match}</span>}</span>
                        <span className={`shrink-0 text-sm ${item.state === "known" ? "text-r-muted" : "font-semibold text-r-accent"}`}>{item.state === "known" ? "kanntest du" : item.state === "new" ? "vorgestellt" : "auch neu"}</span>
                    </li>)}
                </ul>

                <SectionTitle className="mt-9">Was die Pipeline gemacht hat</SectionTitle>
                <ul className="mt-2 divide-y divide-r-line text-[15px]">
                    {run.steps.map((step) => <li key={step.key} className="flex items-baseline justify-between gap-4 py-2.5">
                        <span className="min-w-0">{STEP_LABELS[step.key]}{step.detail && <span className="block text-sm text-r-muted">{step.detail}</span>}</span>
                        <span className="shrink-0 text-sm text-r-muted tabular-nums">{step.state === "done" ? `${step.seconds.toLocaleString("de-DE")} s` : "läuft noch"}</span>
                    </li>)}
                </ul>
            </section>}

            <section className="mt-9">
                <SectionTitle>{run?.recipe ? "Neues Gericht erzeugen" : "Womit willst du anfangen?"}</SectionTitle>
                {!loaded ? <LoaderCircle size={22} className="mt-5 animate-spin text-r-muted" aria-label="Lädt" /> : <ul className="mt-2 divide-y divide-r-line">
                    {DISHES.map((dish) => <li key={dish.key}><button type="button" onClick={() => void start(dish)} className="flex w-full items-center justify-between gap-4 py-3.5 text-left active:opacity-70">
                        <span><span className="block text-[17px] font-semibold">{dish.title}</span><span className="block text-sm leading-5 text-r-muted">{dish.text}</span></span><ChevronRight size={18} className="shrink-0 text-r-muted" aria-hidden="true" />
                    </button></li>)}
                </ul>}
            </section>

            <section className="mt-9">
                <SectionTitle>Deine Zutatenliste</SectionTitle>
                <p className="mt-1.5 text-[15px] leading-6 text-r-muted">{known.length ? known.join(", ") : "Noch leer. Vorgestellte Zutaten landen hier und kommen im nächsten Gericht nicht nochmal."}</p>
                <p className="mt-2 text-sm leading-6 text-r-muted">Grundzutaten wie Salz und Butter gelten nur hier in der Vorschau schon als bekannt. In der Reise startet die Liste leer.</p>
                {known.length > 0 && <button type="button" onClick={() => { tick(); localStorage.removeItem(KNOWN_KEY); setKnown([]); }} className="mt-2 min-h-11 text-[15px] font-semibold text-r-accent">Liste leeren</button>}
            </section>
        </div>
        <AnimatePresence>
            {show && shown && <RevealShow key={`${shown.id}-${show.scene}-${show.replay}`} run={shown} scene={show.scene} tone={show.tone} done={show.replay ? "Fertig" : "Zum Rezept"} onDone={finish} onClose={() => setShow(null)}
                onRetry={show.replay || !current ? undefined : () => void start(current)} />}
        </AnimatePresence>
    </main>;
}
