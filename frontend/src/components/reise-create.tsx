"use client";

import { FormEvent, ReactNode, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { ArrowRight, Check, ChevronLeft, Info, LoaderCircle, Plus, Sparkles, TriangleAlert, UtensilsCrossed, Wand2, X } from "lucide-react";

import { success, tick, warn } from "@/lib/haptics";
import { Chef, KitchenProfile, WORLD_ACCENTS, WorldCheck, WorldSummary } from "@/lib/reise";
import { ProfileInput, WorldAnswer, reiseApi } from "@/lib/reise-api";
import { ChefPortrait, CyclingLine, MetaLine, compactRules, cssVars, ease } from "@/components/reise-ui";

const ALLERGY_SUGGESTIONS = ["Erdnüsse", "Nüsse", "Gluten", "Laktose", "Eier", "Fisch", "Schalentiere", "Soja", "Sesam", "Sellerie", "Senf"];
const DISLIKE_SUGGESTIONS = ["Koriander", "Pilze", "Oliven", "Rosinen", "Fenchel", "Innereien", "Kapern", "Rote Bete"];
// Was über die Standardküche (Herd, Ofen, Pfanne, Topf, Messer, Brett, Reibe, Waage, Blech) hinausgeht. Was hier nicht
// angehakt ist, gilt als „nicht vorhanden“ – deshalb nur echte Extras, keine Grundausstattung.
const EQUIPMENT_GROUPS: { label: string; items: string[] }[] = [
    { label: "Pfannen und Töpfe", items: ["Edelstahlpfanne", "Gusseisenpfanne", "Grillpfanne", "Wok", "Bräter", "Gusseisentopf (Dutch Oven)", "Schnellkochtopf", "Dämpfeinsatz"] },
    { label: "Formen", items: ["Auflaufform", "Springform", "Kastenform", "Muffinblech", "Tarteform", "Pizzastein"] },
    { label: "Geräte", items: ["Airfryer", "Mikrowelle", "Reiskocher", "Sous-vide-Stick", "Kontaktgrill", "Grill", "Waffeleisen", "Toaster"] },
    { label: "Schneiden, Mixen, Messen", items: ["Küchenthermometer", "Stabmixer", "Standmixer", "Handrührgerät", "Küchenmaschine", "Mandoline", "Spiralschneider", "Mörser", "Nudelmaschine", "Eismaschine"] },
    { label: "Kaffee und Bar", items: ["Siebträger", "Kaffeevollautomat", "French Press", "Mokkakanne", "Handfilter", "Kaffeemühle", "Milchaufschäumer", "Cocktailshaker"] },
];
const EQUIPMENT = EQUIPMENT_GROUPS.flatMap((group) => group.items);
const EXAMPLES = ["Mittagessen im Cut: wenig Kalorien, viel Protein", "Kaffee wie im Lieblingscafé", "Brot backen von Grund auf", "Schnelles asiatisches Abendessen", "Kuchen für Anfänger"];

const CHEFS: { id: Chef; label: string }[] = [{ id: "m", label: "Koch" }, { id: "f", label: "Köchin" }];

const includes = (list: string[], value: string) => list.some((item) => item.toLowerCase() === value.toLowerCase());
const toggle = (list: string[], value: string) => includes(list, value) ? list.filter((item) => item.toLowerCase() !== value.toLowerCase()) : [...list, value];

/** Koch oder Köchin: begleitet die Person über die Karte und bekommt mit jedem Rang ein neues Outfit. */
function ChefChoice({ value, onChange }: { value: Chef; onChange: (chef: Chef) => void }) {
    return <section className="mt-7">
        <h3 id="chef-choice" className="text-sm font-semibold text-r-ink">Deine Figur</h3>
        <p className="mt-0.5 text-xs leading-5 text-r-muted">Sie läuft mit dir über die Karte und bekommt mit jedem Rang ein neues Outfit.</p>
        <div role="radiogroup" aria-labelledby="chef-choice" className="mt-3 grid grid-cols-2 gap-3">
            {CHEFS.map(({ id, label }) => {
                const on = value === id;
                return <button key={id} type="button" role="radio" aria-checked={on} onClick={() => { if (!on) { tick(); onChange(id); } }}
                    className={`relative flex flex-col items-center gap-2 rounded-[1.5rem] border px-3 pt-4 pb-3 transition active:scale-[0.97] ${on ? "border-r-accent bg-r-accent/12" : "border-r-line bg-r-surface"}`}>
                    <ChefPortrait rank={0} chef={id} size={80} className={`border-2 ${on ? "border-r-accent" : "border-transparent opacity-75"}`} />
                    <span className={`text-sm font-semibold ${on ? "text-r-ink" : "text-r-muted"}`}>{label}</span>
                    {on && <span className="absolute top-3 right-3 grid h-6 w-6 place-items-center rounded-full bg-r-accent text-r-on-accent"><Check size={14} strokeWidth={3} aria-hidden="true" /></span>}
                </button>;
            })}
        </div>
    </section>;
}

/** Eine Auswahl als Liste in zwei Spalten: ein Häkchen-Feld (mehrere) oder ein Kreis (eins) vor jedem Eintrag – statt Chips. */
function Choices({ options, isOn, onToggle, multi }: { options: string[]; isOn: (option: string) => boolean; onToggle: (option: string) => void; multi: boolean }) {
    return <div className="grid grid-cols-2 gap-x-4">
        {options.map((option) => {
            const on = isOn(option);
            return <button key={option} type="button" aria-pressed={on} onClick={() => { tick(); onToggle(option); }}
                className="flex min-h-11 items-center gap-2.5 border-b border-r-line/60 py-2 text-left transition active:opacity-60">
                <span aria-hidden="true" className={`grid h-5 w-5 shrink-0 place-items-center border-2 transition-colors ${multi ? "rounded-md" : "rounded-full"} ${on ? "border-r-accent bg-r-accent text-r-on-accent" : "border-r-line"}`}>
                    {on && <motion.span initial={{ scale: 0.5, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ type: "spring", stiffness: 600, damping: 20 }}>
                        {multi ? <Check size={12} strokeWidth={3.5} /> : <span className="block h-2 w-2 rounded-full bg-r-on-accent" />}
                    </motion.span>}
                </span>
                <span className={`min-w-0 flex-1 text-sm leading-tight ${on ? "font-semibold text-r-ink" : "text-r-ink/85"}`}>{option}</span>
            </button>;
        })}
    </div>;
}

/** Vorschläge zum Abhaken plus ein Feld für eigene Einträge. */
function ChipField({ label, hint, suggestions, values, onChange, placeholder, groups }: {
    label: string; hint?: string; suggestions: string[]; values: string[]; onChange: (values: string[]) => void; placeholder: string;
    /** Lange Listen in Gruppen mit kleiner Überschrift; eigene Einträge stehen am Ende. */
    groups?: { label: string; items: string[] }[];
}) {
    const [draft, setDraft] = useState("");
    const options = [...suggestions, ...values.filter((value) => !includes(suggestions, value))];
    function add(event: FormEvent) {
        event.preventDefault();
        const value = draft.trim();
        if (value && !includes(values, value)) { tick(); onChange([...values, value]); }
        setDraft("");
    }
    return <section className="mt-7">
        <h3 className="text-[17px] font-semibold text-r-ink">{label}</h3>
        {hint && <p className="mt-0.5 text-sm leading-6 text-r-muted">{hint}</p>}
        {groups
            ? <>
                {groups.map((group) => <div key={group.label} className="mt-3">
                    <p className="text-xs font-semibold tracking-wide text-r-muted uppercase">{group.label}</p>
                    <div className="mt-1"><Choices options={group.items} multi isOn={(option) => includes(values, option)} onToggle={(option) => onChange(toggle(values, option))} /></div>
                </div>)}
                {options.length > suggestions.length && <div className="mt-3">
                    <p className="text-xs font-semibold tracking-wide text-r-muted uppercase">Eigene</p>
                    <div className="mt-1"><Choices options={options.slice(suggestions.length)} multi isOn={(option) => includes(values, option)} onToggle={(option) => onChange(toggle(values, option))} /></div>
                </div>}
            </>
            : <div className="mt-2"><Choices options={options} multi isOn={(option) => includes(values, option)} onToggle={(option) => onChange(toggle(values, option))} /></div>}
        <form onSubmit={add} className="mt-3 flex gap-2">
            <input value={draft} onChange={(event) => setDraft(event.target.value)} placeholder={placeholder} maxLength={60} aria-label={placeholder}
                className="min-h-11 min-w-0 flex-1 rounded-full border border-r-line bg-r-surface px-4 text-sm text-r-ink placeholder:text-r-muted focus:border-r-accent focus:outline-none" />
            <button type="submit" disabled={!draft.trim()} aria-label="Hinzufügen" className="grid h-11 w-11 shrink-0 place-items-center rounded-full border border-r-line bg-r-raised text-r-ink transition active:scale-90 disabled:opacity-40"><Plus size={18} aria-hidden="true" /></button>
        </form>
    </section>;
}

/** Das Küchenprofil gilt für alle Welten: Allergien, Abneigungen und Geräte fragt keine Welt erneut. */
export function KitchenProfileForm({ initial, submitLabel, onSubmit }: { initial: KitchenProfile; submitLabel: string; onSubmit: (input: ProfileInput) => Promise<void> }) {
    const [allergies, setAllergies] = useState(initial.allergies);
    const [dislikes, setDislikes] = useState(initial.dislikes);
    const [equipment, setEquipment] = useState(initial.equipment);
    const [chef, setChef] = useState<Chef>(initial.chef ?? "m");
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState<string | null>(null);

    async function submit() {
        setBusy(true);
        setError(null);
        // Angezeigte, aber nicht angetippte Geräte gelten als „nicht vorhanden“; Antworten aus Welten bleiben erhalten.
        const missing = [...EQUIPMENT, ...initial.missing_equipment].filter((item, index, all) => !includes(equipment, item) && all.findIndex((other) => other.toLowerCase() === item.toLowerCase()) === index);
        try {
            await onSubmit({ allergies, dislikes, equipment, missing_equipment: missing, chef });
        } catch (caught) {
            setError(caught instanceof Error ? caught.message : "Das hat nicht geklappt.");
        } finally {
            setBusy(false);
        }
    }

    return <div>
        <ChefChoice value={chef} onChange={setChef} />
        <ChipField label="Allergien & Unverträglichkeiten" hint="Strikt verboten – auch als Spur." suggestions={ALLERGY_SUGGESTIONS} values={allergies} onChange={setAllergies} placeholder="Weitere eintragen" />
        <ChipField label="Mag ich nicht" hint="Die KI lässt es weg, wo es geht." suggestions={DISLIKE_SUGGESTIONS} values={dislikes} onChange={setDislikes} placeholder="Zutat eintragen" />
        <ChipField label="Meine Geräte" hint="Herd, Ofen, Pfanne, Topf, Messer, Reibe, Waage und Backblech setzt die Reise voraus. Tippe an, was du zusätzlich hast – was nicht angetippt ist, nimmt die Reise nicht." suggestions={EQUIPMENT} groups={EQUIPMENT_GROUPS} values={equipment} onChange={setEquipment} placeholder="Weiteres Gerät" />
        {error && <p className="mt-5 rounded-2xl bg-r-exam/12 px-4 py-3 text-sm text-r-ink">{error}</p>}
        <button type="button" onClick={submit} disabled={busy} className="mt-8 flex min-h-14 w-full items-center justify-center gap-2 rounded-full bg-r-accent text-[15px] font-bold text-r-on-accent shadow-[0_14px_34px_-12px_var(--r-accent)] transition active:scale-[0.98]">
            {busy ? <LoaderCircle size={18} className="animate-spin" aria-hidden="true" /> : <Check size={18} aria-hidden="true" />}{submitLabel}
        </button>
    </div>;
}

type Step = "kitchen" | "describe" | "checking" | "review" | "creating";

/** Was der Weltenbauer tut, während die KI die Beschreibung prüft (10–20 Sekunden). */
const CHECK_LINES = [
    "Er prüft deine Beschreibung …",
    "Er sucht das Format deiner Welt …",
    "Er achtet auf Regeln wie Kalorien oder Ernährungsform …",
    "Er überlegt, was er dich fragen muss …",
];

/**
 * Eine neue Welt: (einmalig das Küchenprofil,) dann beschreiben, der Weltenbauer prüft und fragt nach, was für
 * genau diese Welt zählt, dann entsteht sie.
 */
export function WorldCreator({ profile, onProfileSaved, onClose, onCreated }: {
    profile: KitchenProfile; onProfileSaved: (profile: KitchenProfile) => void; onClose: () => void; onCreated: (world: WorldSummary) => void;
}) {
    const reduceMotion = useReducedMotion();
    const [step, setStep] = useState<Step>(profile.configured ? "describe" : "kitchen");
    const [text, setText] = useState("");
    const [check, setCheck] = useState<WorldCheck | null>(null);
    const [name, setName] = useState("");
    const [answers, setAnswers] = useState<Record<string, string | string[]>>({});
    const [error, setError] = useState<string | null>(null);

    async function saveKitchen(input: ProfileInput) {
        onProfileSaved(await reiseApi.saveProfile(input));
        success();
        setStep("describe");
    }

    async function runCheck() {
        tick();
        setError(null);
        setStep("checking");
        try {
            const result = await reiseApi.checkWorld(text.trim());
            setCheck(result);
            setName(result.world.name);
            setAnswers({});
            if (result.ok) success(); else warn();
            setStep("review");
        } catch (caught) {
            warn();
            setError(caught instanceof Error ? caught.message : "Das hat nicht geklappt.");
            setStep("describe");
        }
    }

    async function create() {
        if (!check) return;
        tick();
        setError(null);
        setStep("creating");
        const list = check.questions.flatMap((question): WorldAnswer[] => {
            const answer = answers[question.id];
            if (question.profile === "equipment") return [{ id: question.id, question: question.text, answer: answer ?? [], profile: "equipment", options: question.options }];
            if (answer === undefined || (Array.isArray(answer) ? !answer.length : !answer.trim())) return [];
            return [{ id: question.id, question: question.text, answer, profile: null, options: question.options }];
        });
        try {
            const world = await reiseApi.createWorld({ text: text.trim(), world: { ...check.world, name: name.trim() || check.world.name }, answers: list });
            success();
            window.setTimeout(() => onCreated(world), reduceMotion ? 0 : 900);
        } catch (caught) {
            warn();
            setError(caught instanceof Error ? caught.message : "Das hat nicht geklappt.");
            setStep("review");
        }
    }

    const back = step === "review" ? () => { tick(); setStep("describe"); } : step === "describe" && !profile.configured ? () => { tick(); setStep("kitchen"); } : null;

    return <motion.div className="fixed inset-0 z-[60] bg-r-bg" role="dialog" aria-modal="true" aria-label="Neue Welt erschaffen"
        initial={{ opacity: 0, y: 40 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: 40 }} transition={{ duration: 0.4, ease }}>
        <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 top-0 h-80 bg-[radial-gradient(ellipse_at_50%_0%,color-mix(in_oklab,var(--r-accent)_30%,transparent),transparent_70%)]" />
        <div className="relative h-full overflow-y-auto overscroll-contain">
            <div className="mx-auto w-full max-w-xl px-5 pt-[calc(0.75rem+env(safe-area-inset-top))] pb-[calc(2.5rem+env(safe-area-inset-bottom))]">
                <div className="flex h-12 items-center justify-between">
                    {back
                        ? <button type="button" onClick={back} aria-label="Zurück" className="grid h-11 w-11 place-items-center rounded-full border border-r-line bg-r-raised/80 text-r-ink transition active:scale-90"><ChevronLeft size={22} aria-hidden="true" /></button>
                        : <span className="w-11" />}
                    <p className="text-sm font-semibold text-r-muted">Neue Welt</p>
                    <button type="button" onClick={onClose} aria-label="Schließen" className="grid h-11 w-11 place-items-center rounded-full border border-r-line bg-r-raised/80 text-r-ink transition active:scale-90"><X size={20} aria-hidden="true" /></button>
                </div>

                <AnimatePresence mode="wait">
                    {step === "kitchen" && <Panel key="kitchen">
                        <h1 className="mt-6 font-display text-[2.4rem] leading-[1.05] font-semibold text-r-ink">Erst du und deine Küche</h1>
                        <p className="mt-3 text-[15px] leading-7 text-r-muted">Einmal ausfüllen, dann gilt es für jede Welt. Du kannst es jederzeit über deine Figur oben ändern.</p>
                        <div data-tut="kuechenprofil"><KitchenProfileForm initial={profile} submitLabel="Weiter" onSubmit={saveKitchen} /></div>
                    </Panel>}

                    {step === "describe" && <Panel key="describe">
                        <h1 className="mt-6 font-display text-[2.4rem] leading-[1.05] font-semibold text-r-ink">Was willst du lernen?</h1>
                        <p className="mt-3 text-[15px] leading-7 text-r-muted">Beschreib deine Welt in eigenen Worten. Jede Welt hat ein Format – zum Beispiel nur Mittagessen oder nur Kaffee.</p>
                        <textarea data-tut="welt-idee" value={text} onChange={(event) => setText(event.target.value)} maxLength={600} rows={4} autoFocus
                            placeholder="z. B. Mittagessen im Cut: wenig Kalorien, viel Protein, gern asiatisch"
                            className="mt-6 min-h-36 w-full resize-none rounded-[1.5rem] border border-r-line bg-r-surface px-4 py-3.5 text-[15px] leading-7 text-r-ink placeholder:text-r-muted/70 focus:border-r-accent focus:outline-none" />
                        <p className="mt-4 text-sm font-semibold text-r-muted">Zum Beispiel</p>
                        <ul className="mt-1">
                            {EXAMPLES.map((example) => <li key={example}>
                                <button type="button" onClick={() => { tick(); setText(example); }}
                                    className="flex w-full items-center gap-2 border-b border-r-line/60 py-2.5 text-left text-[15px] text-r-ink transition active:opacity-60 relative hit">
                                    <Sparkles size={15} className="shrink-0 text-r-accent" aria-hidden="true" /><span className="min-w-0 flex-1">{example}</span>
                                </button>
                            </li>)}
                        </ul>
                        {error && <p className="mt-5 flex gap-2 rounded-2xl bg-r-exam/12 px-4 py-3 text-sm leading-6 text-r-ink"><TriangleAlert size={16} className="mt-1 shrink-0 text-r-exam" aria-hidden="true" />{error}</p>}
                        <button type="button" onClick={runCheck} disabled={text.trim().length < 3}
                            className="mt-8 flex min-h-14 w-full items-center justify-center gap-2 rounded-full bg-r-accent text-[15px] font-bold text-r-on-accent shadow-[0_14px_34px_-12px_var(--r-accent)] transition active:scale-[0.98] disabled:opacity-40 disabled:shadow-none">
                            <Wand2 size={18} aria-hidden="true" />Welt prüfen
                        </button>
                    </Panel>}

                    {(step === "checking" || step === "creating") && <Panel key={step}>
                        <div className="flex min-h-[60vh] flex-col items-center justify-center text-center">
                            <div className="relative grid h-36 w-36 place-items-center">
                                <motion.span aria-hidden="true" className="absolute inset-0 rounded-full opacity-60 [mask-image:radial-gradient(circle,black_35%,transparent_70%)]"
                                    style={{ background: "repeating-conic-gradient(from 0deg, var(--r-accent) 0deg 5deg, transparent 5deg 20deg)" }}
                                    animate={reduceMotion ? undefined : { rotate: 360 }} transition={{ duration: step === "creating" ? 3 : 12, repeat: Infinity, ease: "linear" }} />
                                <span className="relative grid h-20 w-20 place-items-center rounded-full border border-r-line bg-r-raised text-4xl shadow-xl">
                                    {step === "creating" ? check?.world.emoji : <Sparkles size={34} className="text-r-accent" aria-hidden="true" />}
                                </span>
                            </div>
                            <p className="mt-8 font-display text-2xl text-r-ink">{step === "checking" ? "Der Weltenbauer liest …" : "Die Welt entsteht …"}</p>
                            {step === "checking"
                                ? <>
                                    <div className="mt-2 flex min-h-12 max-w-xs items-start justify-center"><CyclingLine lines={CHECK_LINES} className="text-sm leading-6 text-r-muted" /></div>
                                    <p className="mt-2 text-xs text-r-muted/70">Dauert etwa 10 bis 20 Sekunden.</p>
                                </>
                                : <p className="mt-2 max-w-xs text-sm leading-6 text-r-muted">Ihr Icon wird gemalt und die erste Region geplant.</p>}
                        </div>
                    </Panel>}

                    {step === "review" && check && <Panel key="review">
                        {!check.ok
                            ? <>
                                <h1 className="mt-6 font-display text-[2.2rem] leading-[1.05] font-semibold text-r-ink">Da passt noch etwas nicht</h1>
                                <ul className="mt-5 space-y-2">
                                    {check.problems.map((problem) => <li key={problem} className="flex gap-3 rounded-2xl bg-r-exam/12 px-4 py-3 text-sm leading-6 text-r-ink"><TriangleAlert size={16} className="mt-1 shrink-0 text-r-exam" aria-hidden="true" />{problem}</li>)}
                                </ul>
                                <button type="button" onClick={() => { tick(); setStep("describe"); }} className="mt-8 flex min-h-14 w-full items-center justify-center gap-2 rounded-full bg-r-accent text-[15px] font-bold text-r-on-accent">
                                    Beschreibung anpassen
                                </button>
                            </>
                            : <>
                                <WorldPreview check={check} name={name} onName={setName} />
                                {check.hints.length > 0 && <ul className="mt-4 space-y-1.5">
                                    {check.hints.map((hint) => <li key={hint} className="flex gap-2 text-xs leading-5 text-r-muted"><Info size={14} className="mt-0.5 shrink-0" aria-hidden="true" />{hint}</li>)}
                                </ul>}
                                {check.questions.length > 0 && <h2 className="mt-8 font-display text-2xl font-semibold text-r-ink">Ein paar Fragen</h2>}
                                {check.questions.map((question) => <Question key={question.id} label={question.text} note={question.profile === "equipment" ? "Landet in deinem Küchenprofil – keine Welt fragt das erneut." : undefined}>
                                    {question.kind === "text"
                                        ? <input value={(answers[question.id] as string | undefined) ?? ""} onChange={(event) => setAnswers({ ...answers, [question.id]: event.target.value })} maxLength={200} placeholder="Optional"
                                            className="min-h-11 w-full rounded-full border border-r-line bg-r-surface px-4 text-sm text-r-ink placeholder:text-r-muted focus:border-r-accent focus:outline-none" />
                                        : <Choices options={question.options} multi={question.kind === "multi"}
                                            isOn={(option) => { const value = answers[question.id]; return question.kind === "multi" ? Array.isArray(value) && value.includes(option) : value === option; }}
                                            onToggle={(option) => {
                                                const value = answers[question.id];
                                                if (question.kind === "multi") setAnswers({ ...answers, [question.id]: toggle(Array.isArray(value) ? value : [], option) });
                                                else setAnswers({ ...answers, [question.id]: value === option ? "" : option });
                                            }} />}
                                </Question>)}
                                {error && <p className="mt-5 flex gap-2 rounded-2xl bg-r-exam/12 px-4 py-3 text-sm leading-6 text-r-ink"><TriangleAlert size={16} className="mt-1 shrink-0 text-r-exam" aria-hidden="true" />{error}</p>}
                                <button type="button" onClick={create} className="mt-9 flex min-h-14 w-full items-center justify-center gap-2 rounded-full bg-r-accent text-[15px] font-bold text-r-on-accent shadow-[0_14px_34px_-12px_var(--r-accent)] transition active:scale-[0.98]">
                                    Welt erschaffen<ArrowRight size={18} aria-hidden="true" />
                                </button>
                            </>}
                    </Panel>}
                </AnimatePresence>
            </div>
        </div>
    </motion.div>;
}

function Panel({ children }: { children: ReactNode }) {
    return <motion.div initial={{ opacity: 0, x: 24 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -24 }} transition={{ duration: 0.35, ease }}>{children}</motion.div>;
}

function Question({ label, note, children }: { label: string; note?: string; children: ReactNode }) {
    return <section className="mt-6">
        <h3 className="text-sm font-semibold text-r-ink">{label}</h3>
        {note && <p className="mt-0.5 text-xs leading-5 text-r-muted">{note}</p>}
        <div className="mt-3">{children}</div>
    </section>;
}

/** Steckbrief der neuen Welt; der Name lässt sich direkt ändern. */
function WorldPreview({ check, name, onName }: { check: WorldCheck; name: string; onName: (name: string) => void }) {
    const { world } = check;
    const accent = WORLD_ACCENTS[world.accent as keyof typeof WORLD_ACCENTS] ?? WORLD_ACCENTS.safran;
    return <motion.div initial={{ opacity: 0, scale: 0.94 }} animate={{ opacity: 1, scale: 1 }} transition={{ type: "spring", stiffness: 260, damping: 22 }}
        className="mt-6 rounded-[2rem] border border-r-line bg-r-raised p-5 shadow-[0_30px_60px_-30px_rgba(0,0,0,0.8)]" style={cssVars({ "--r-accent": accent })}>
        <div className="flex items-center gap-4">
            <span className="grid h-16 w-16 shrink-0 place-items-center rounded-[1.25rem] bg-r-accent/20 text-4xl">{world.emoji}</span>
            <div className="min-w-0 flex-1">
                <p className="text-sm text-r-muted">Deine neue Welt</p>
                <input value={name} onChange={(event) => onName(event.target.value)} maxLength={80} aria-label="Name der Welt"
                    className="mt-0.5 w-full border-b border-transparent bg-transparent font-display text-[1.7rem] leading-tight font-semibold text-r-ink focus:border-r-accent focus:outline-none" />
            </div>
        </div>
        <p className="mt-4 font-display text-lg leading-snug text-r-ink">{world.tagline}</p>
        <MetaLine className="mt-2" items={[
            <><UtensilsCrossed size={14} className="text-r-accent" aria-hidden="true" />Jede Station: {world.meal}</>,
            ...compactRules(world.rules),
        ]} />
    </motion.div>;
}
