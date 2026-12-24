"use client";
/* eslint-disable @next/next/no-img-element -- Zutatenbilder sind Data-URLs */

import { ReactNode } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Lock } from "lucide-react";

import { HandicapName, HandicapPicture } from "@/components/handicap-visual";
import { ARCH } from "@/components/reise-reveal";
import { RevealObject } from "@/components/reise-reveal-scenes";
import { ease } from "@/components/reise-ui";
import { DropItem, formatAmount } from "@/lib/events";

/** Was ein Handicap anrichtet, an einem Beispiel: erst ohne, dann schlägt es zu. Die Beispiele rechnen so, wie es das Spiel tut
 *  (backend/app/handicaps.py), sehen aus wie in der Küche und nutzen nur Zutatenbilder, die es schon gibt. */

type Row = { name: string; amount?: string; hide?: "name" | "amount" | "all" };
type Group = { title?: string; rows: Row[] };
type Talk = { from: "user" | "cook"; text: string };
type Dish = { title: string; look: "soup" | "tart" | "cloche"; blurred?: boolean };
/** note: steht mit in der Kopfzeile des Beispiels. */
type Side = { item?: DropItem; groups?: Group[]; talk?: Talk[]; closed?: string; dish?: Dish; note?: string; phones?: { title: string; rows?: Row[]; talk?: Talk[] }[] };
export type Demo = { before: Side; after: Side };

const row = (name: string, amount: string, hide?: Row["hide"]): Row => ({ name, amount, hide });
const list = (...rows: Row[]): Side => ({ groups: [{ rows }] });
const ask = (text: string): Talk => ({ from: "user", text });
const say = (text: string): Talk => ({ from: "cook", text });

const GRATIN = [row("Kartoffeln", "800 g"), row("Sahne", "300 ml"), row("Käse", "150 g")];
const CURRY = [row("Kokosmilch", "400 ml"), row("Reis", "150 g"), row("Currypaste", "2 EL")];
const DOUGH = [row("Mehl", "200 g"), row("Wasser", "100 ml"), row("Zucker", "80 g"), row("Butter", "120 g")];
const PANCAKES = [row("Mehl", "250 g"), row("Milch", "400 ml"), row("Eier", "3 Stück")];
const HEAT = ask("Was kommt zuerst in die Pfanne?");
const HEAT_ANSWER = say("Zuerst das Gemüse, bei großer Hitze etwa vier Minuten.");

/** Handicaps, die das ganze Event verändern. Die leichten bringen ihr Beispiel vom Server mit. */
const DEMOS: Record<string, Demo> = {
    telegramm: { before: { talk: [HEAT, HEAT_ANSWER] }, after: { talk: [HEAT, say("Gemüse zuerst anbraten.")] } },
    ein_schuss: {
        before: { talk: [HEAT, HEAT_ANSWER, ask("Und wann die Soße?"), say("Wenn das Gemüse Farbe hat.")] },
        after: { talk: [HEAT, say("Zuerst das Gemüse, bei großer Hitze etwa vier Minuten. Dann die Soße dazu und alles kurz ziehen lassen.")], closed: "Der Chat ist zu" },
    },
    philosoph: {
        before: { talk: [ask("Wie weich muss der Teig sein?"), say("Weich und glatt. Er darf nicht mehr an den Händen kleben.")] },
        after: { talk: [ask("Wie weich muss der Teig sein?"), say("Weich wie ein Ohrläppchen, klebt nicht wie ein ungewollter Gast.")] },
    },
    schwarzes_loch: { before: list(row("Butter", "120 g"), row("Zucker", "80 g"), row("Eier", "2 Stück")), after: list(row("Butter", "? g"), row("Zucker", "80 g"), row("Eier", "2 Stück")) },
    bild_embargo: { before: { dish: { title: "Tomatensuppe", look: "soup" } }, after: { dish: { title: "Tomatensuppe", look: "soup", blurred: true } } },
    kategorien_salat: {
        before: { groups: [{ title: "Tomatensuppe", rows: [row("Tomaten", "800 g"), row("Sahne", "100 ml")] }, { title: "Apfelkuchen", rows: [row("Äpfel", "4 Stück"), row("Mehl", "250 g")] }] },
        after: { groups: [{ title: "Alle Zutaten", rows: [row("Äpfel", "4 Stück"), row("Sahne", "100 ml"), row("Tomaten", "800 g"), row("Mehl", "250 g")] }] },
    },
    kuckucksei: { before: { groups: [{ title: "Kartoffelgratin", rows: GRATIN }] }, after: { groups: [{ title: "Kartoffelgratin", rows: [GRATIN[0], GRATIN[1], row("Rosinen", "50 g"), GRATIN[2]] }] } },
    mengen_tausch: { before: list(row("Nudeln", "500 g"), row("Salz", "15 g"), row("Tomaten", "400 g")), after: list(row("Nudeln", "15 g"), row("Salz", "500 g"), row("Tomaten", "400 g")) },
    proportionen: {
        before: { groups: [{ title: "Für 2 Personen", rows: [row("Reis", "160 g"), row("Kokosmilch", "400 ml"), row("Eier", "2 Stück")] }] },
        after: { groups: [{ title: "Für 7 Personen", rows: [row("Reis", "560 g"), row("Kokosmilch", "1.400 ml"), row("Eier", "7 Stück")] }] },
    },
    einheiten_lotto: {
        before: list(row("Mehl", "200 g"), row("Milch", "100 ml"), row("Eier", "2 Stück"), row("Salz", "1 TL")),
        after: list(row("Mehl", "200 TL"), row("Milch", "100 Stück"), row("Eier", "2 ml"), row("Salz", "1 g")),
    },
    geteiltes_bewusstsein: {
        before: list(...PANCAKES),
        after: { phones: [{ title: "Dein Handy", rows: PANCAKES.map((entry) => ({ ...entry, hide: "amount" })) }, { title: "Das andere Handy", rows: PANCAKES.map((entry) => ({ ...entry, hide: "name" })) }] },
    },
    stille_post: {
        before: { talk: [HEAT, HEAT_ANSWER] },
        after: { phones: [{ title: "Dein Handy", talk: [HEAT] }, { title: "Das andere Handy", talk: [HEAT_ANSWER] }] },
    },
    blindverkostung: { before: { dish: { title: "Tomatensuppe", look: "soup" } }, after: { dish: { title: "Geheimes Gericht 1", look: "cloche" } } },
    memory: { before: list(...PANCAKES), after: { ...list(...PANCAKES.map((entry) => ({ ...entry, hide: "all" as const }))), note: "nach drei Minuten" } },
    good_cop_bad_cop: {
        before: { talk: [ask("Wie kommen die Eier in den Teig?"), say("Eier trennen, den Schnee ganz zum Schluss unterheben.")] },
        after: { talk: [ask("Wie kommen die Eier in den Teig?"), say("1) Eier trennen, den Schnee ganz zum Schluss unterheben.\n2) Eier im Ganzen zugeben und lange kräftig rühren.")] },
    },
    frankenstein: { before: list(...DOUGH), after: list(row("Mehl-Wasser-Gemisch", "300 g"), row("Zucker-Butter-Gemisch", "200 g")) },
    phantom: { before: list(row("Hähnchenbrust", "500 g"), ...CURRY), after: list(...CURRY) },
    dreifach_saboteur: {
        before: { groups: [{ title: "Kartoffelgratin", rows: GRATIN }] },
        after: { groups: [{ title: "Kartoffelgratin", rows: [row("Rosinen", "50 g"), GRATIN[0], row("Zimt", "2 TL"), GRATIN[1], GRATIN[2], row("Kokosraspel", "40 g")] }] },
    },
    prozente: { before: list(row("Kartoffeln", "800 g"), row("Milch", "185 ml"), row("Salz", "15 g")), after: list(row("Kartoffeln", "80 %"), row("Milch", "18,5 %"), row("Salz", "1,5 %")) },
    paralleles_universum: { before: { dish: { title: "Tomatensuppe", look: "soup" } }, after: { dish: { title: "Tomatensuppe", look: "tart" } } },
};

/** Gezeichnete Tomate, falls die Sammlung noch keine hat. */
const DRAWN_TOMATO = `data:image/svg+xml,${encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 200"><defs><radialGradient id="g" cx="50%" cy="40%" r="70%"><stop offset="0" stop-color="#fcfbf6"/><stop offset="1" stop-color="#f4efcf"/></radialGradient></defs><rect width="200" height="200" fill="url(#g)"/><ellipse cx="100" cy="168" rx="58" ry="12" fill="#e6dcc0"/><circle cx="100" cy="108" r="56" fill="#e0412f"/><circle cx="82" cy="90" r="14" fill="#f27a68" opacity=".7"/><path d="M100 54c-12-16-30-14-34-10 14 2 22 8 26 14-14-4-26 0-30 6 14-2 26 0 38 4 12-4 24-6 38-4-4-6-16-10-30-6 4-6 12-12 26-14-4-4-22-6-34 10z" fill="#3f8a3a"/></svg>')}`;

/** Ein Handicap, zu dem es noch kein Beispiel gibt, bleibt ohne. */
export function demoOf(id: string, example: DropItem | null, pictures: Record<string, string>): Demo | null {
    if (!example) return DEMOS[id] ?? null;
    const image_data = pictures.Tomate ?? DRAWN_TOMATO;
    return { before: { item: { name: "Tomate", amount: 200, unit: "g", image_data, handicap: null } }, after: { item: { ...example, image_data } } };
}

/* ---------------------------------------------------------------- Darstellung */

/** ghost: unsichtbare Kopien von „ohne“ und „mit“ halten den Platz frei, damit beim Umschalten nichts springt. */
export function DemoStage({ demo, struck, pictures }: { demo: Demo; struck: boolean; pictures: Record<string, string> }) {
    return <div className="grid [&>*]:col-start-1 [&>*]:row-start-1 [&>*]:min-w-0">
        {[demo.before, demo.after].map((side, index) => <div key={index} className="invisible" aria-hidden="true" inert><SideView side={side} pictures={{}} ghost /></div>)}
        <div><SideView side={struck ? demo.after : demo.before} other={struck ? demo.before : undefined} pictures={pictures} /></div>
    </div>;
}

/** other: die Seite ohne Handicap. Was davon abweicht, bekommt die Farbe des Handicaps. */
function SideView({ side, other, pictures, ghost = false }: { side: Side; other?: Side; pictures: Record<string, string>; ghost?: boolean }) {
    if (side.item) return <ItemView item={side.item} other={other?.item} ghost={ghost} />;
    if (side.dish) return <DishView dish={side.dish} ghost={ghost} />;
    if (side.phones) return <div className="grid grid-cols-2 gap-4">{side.phones.map((phone, index) => <motion.div key={phone.title} initial={ghost ? false : { opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.35, delay: index * 0.12, ease }}>
        <p className="text-sm font-semibold text-r-accent">{phone.title}</p>
        {phone.rows ? <Rows rows={phone.rows} pictures={pictures} ghost={ghost} /> : <div className="mt-2.5"><Talks talk={phone.talk ?? []} ghost={ghost} /></div>}
    </motion.div>)}</div>;
    if (side.talk) return <div>
        <Talks talk={side.talk} ghost={ghost} />
        {side.closed && <motion.p initial={ghost ? false : { opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.35, duration: 0.3, ease }} className="mt-4 flex items-center justify-center gap-2 text-[15px] font-semibold text-r-accent"><Lock size={16} aria-hidden="true" />{side.closed}</motion.p>}
    </div>;
    const plain = new Map(other?.groups?.flatMap((group) => group.rows).map((entry) => [entry.name, entry.amount]));
    return <div className="space-y-4">
        {side.groups?.map((group, index) => <div key={index}>
            {group.title && <p className="font-display text-[1.2rem] leading-tight font-semibold text-r-ink"><Swap text={group.title} ghost={ghost} changed={Boolean(other) && !other?.groups?.some((each) => each.title === group.title)} /></p>}
            <Rows rows={group.rows} plain={other && plain} pictures={pictures} ghost={ghost} />
        </div>)}
    </div>;
}

/** Text, der beim Wechsel kurz von unten nachrückt. */
function Swap({ text, changed = false, ghost = false }: { text: string; changed?: boolean; ghost?: boolean }) {
    const colour = `inline-block transition-colors duration-300 ${changed ? "text-r-accent" : ""}`;
    return ghost ? <span className={colour}>{text}</span> : <motion.span key={text} className={colour} initial={{ opacity: 0, y: 9 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.28, ease }}>{text}</motion.span>;
}

/** Eine Zutatenliste wie in der Küche. Bleibt eine Zutat, wandert ihre Zeile an den neuen Platz. */
function Rows({ rows, plain, pictures, ghost }: { rows: Row[]; plain?: Map<string, string | undefined>; pictures: Record<string, string>; ghost: boolean }) {
    const content = (entry: Row): ReactNode => {
        const nameless = entry.hide === "name" || entry.hide === "all";
        const picture = entry.hide === "all" || entry.hide === "amount" ? undefined : pictures[entry.name === "Tomaten" ? "Tomate" : entry.name];
        const changed = plain?.has(entry.name) === true && plain.get(entry.name) !== entry.amount;
        return <>
            <span className={`relative block h-12 w-[2.6rem] shrink-0 overflow-hidden bg-r-bg ${ARCH}`}>{picture ? <img src={picture} alt="" className="absolute inset-0 h-full w-full object-cover" /> : <span className="absolute inset-0 grid place-items-center font-display text-lg text-r-ink/40">{nameless ? "?" : entry.name.slice(0, 1)}</span>}</span>
            <span className="min-w-0 flex-1 text-[16px] leading-snug text-r-ink">{nameless ? <span className="block h-4 w-3/5 rounded-full bg-r-ink/15 blur-[3px]"><span className="sr-only">Name verborgen</span></span> : entry.name}</span>
            {(!entry.hide || entry.hide === "name") && entry.amount && <span className="shrink-0 text-[15px] font-medium text-r-muted tabular-nums"><Swap text={entry.amount} changed={changed} ghost={ghost} /></span>}
        </>;
    };
    const line = "flex min-h-[3.9rem] items-center gap-3.5 border-b border-r-line/70 py-1.5 last:border-b-0";
    if (ghost) return <ul>{rows.map((entry) => <li key={entry.name} className={line}>{content(entry)}</li>)}</ul>;
    return <ul className="relative"><AnimatePresence initial={false} mode="popLayout">{rows.map((entry) => <motion.li key={entry.name} layout="position" initial={{ opacity: 0, x: 26 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, scale: 0.9, transition: { duration: 0.18 } }} transition={{ type: "spring", stiffness: 420, damping: 34 }} className={line}>{content(entry)}</motion.li>)}</AnimatePresence></ul>;
}

/** Sprechblasen wie im Chat am Kochtag. */
function Talks({ talk, ghost }: { talk: Talk[]; ghost: boolean }) {
    return <ul className="space-y-2.5">{talk.map((entry) => <motion.li key={entry.text} initial={ghost ? false : { opacity: 0, y: 10, scale: 0.96 }} animate={{ opacity: 1, y: 0, scale: 1 }} transition={{ duration: 0.3, delay: entry.from === "cook" ? 0.12 : 0, ease }} className={`flex ${entry.from === "user" ? "justify-end" : ""}`}>
        <span className="sr-only">{entry.from === "user" ? "Frage: " : "Antwort: "}</span>
        <span className={`max-w-[88%] rounded-[1.3rem] px-4 py-2.5 text-[15px] leading-6 whitespace-pre-line ${entry.from === "user" ? "rounded-br-md bg-r-ink/12 text-r-ink" : "rounded-bl-md border border-r-line bg-r-bg text-r-ink"}`}>{entry.text}</span>
    </motion.li>)}</ul>;
}

/** Eine einzelne Zutat im Bogen, wie beim Auspacken. */
function ItemView({ item, other, ghost }: { item: DropItem; other?: DropItem; ghost: boolean }) {
    const amount = formatAmount(item.amount, item.unit);
    return <div className="pb-1 text-center">
        <span className={`relative mx-auto block aspect-[4/5] w-[min(39vw,10.25rem)] overflow-hidden bg-[#2a2019] ${ARCH}`}>{!ghost && <AnimatePresence initial={false}><motion.span key={item.handicap?.id ?? "plain"} className="absolute inset-0 block" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.3 }}><HandicapPicture item={item} size="h-full w-full" /></motion.span></AnimatePresence>}</span>
        <span className="mt-2.5 block font-display text-[1.6rem] leading-tight font-semibold break-words text-r-ink">{ghost ? item.name : <motion.span key={item.name + (item.handicap?.id ?? "")} className={`inline-block ${other && (other.name !== item.name || item.handicap?.id === "spiegelwelt") ? "text-r-accent" : ""}`} initial={{ opacity: 0, y: 9 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.28, ease }}><HandicapName item={item} /></motion.span>}</span>
        <span className="mt-0.5 block text-[16px] text-r-muted tabular-nums"><Swap text={amount} ghost={ghost} changed={Boolean(other) && formatAmount(other?.amount ?? null, other?.unit ?? "") !== amount} /></span>
    </div>;
}

function DishView({ dish, ghost }: { dish: Dish; ghost: boolean }) {
    return <div className="pb-1 text-center">
        <span className="relative mx-auto block aspect-square w-[min(44vw,12rem)]">{!ghost && <AnimatePresence initial={false}><motion.span key={dish.look} className="absolute inset-0 block" initial={{ opacity: 0, scale: 0.92 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.35, ease }}>
            {dish.look === "cloche" ? <RevealObject scene="cloche" heat={0.2} open={false} tone="var(--r-accent)" /> : <span className={`block h-full w-full transition-[filter] duration-500 ${dish.blurred ? "blur-[22px]" : ""}`}><PlateArt look={dish.look} /></span>}
        </motion.span></AnimatePresence>}</span>
        <span className="mt-2.5 block font-display text-[1.4rem] leading-tight font-semibold text-r-ink"><Swap text={dish.title} ghost={ghost} changed={dish.look === "cloche"} /></span>
    </div>;
}

/* ---------------------------------------------------------------- Gezeichnete Teller */

const around = (count: number, radius: number, turn = 0) => Array.from({ length: count }, (_, index) => {
    const angle = (index / count) * Math.PI * 2 + turn;
    return { x: Math.round((100 + Math.cos(angle) * radius) * 10) / 10, y: Math.round((100 + Math.sin(angle) * radius) * 10) / 10, turn: Math.round((angle * 180) / Math.PI) };
});
const LEAF = "M0 0C5 -9 17 -11 25 -4C19 5 7 8 0 0Z";

/** Von oben: eine Tomatensuppe, oder eine Erdbeertarte, die sich als Suppe ausgibt. */
function PlateArt({ look }: { look: "soup" | "tart" }) {
    return <svg viewBox="0 0 200 200" className="h-full w-full drop-shadow-[0_18px_22px_rgba(0,0,0,0.55)]" aria-hidden="true">
        <defs>
            <radialGradient id="plate-china" cx="42%" cy="34%" r="75%"><stop offset="0" stopColor="#fffdf7" /><stop offset="0.7" stopColor="#efe7d6" /><stop offset="1" stopColor="#c9bca3" /></radialGradient>
            <radialGradient id="plate-soup" cx="42%" cy="36%" r="70%"><stop offset="0" stopColor="#f58a4b" /><stop offset="0.55" stopColor="#e2552b" /><stop offset="1" stopColor="#a92f14" /></radialGradient>
            <radialGradient id="plate-crust" cx="42%" cy="36%" r="70%"><stop offset="0.6" stopColor="#e9b768" /><stop offset="1" stopColor="#a9692a" /></radialGradient>
            <radialGradient id="plate-berry" cx="36%" cy="32%" r="75%"><stop offset="0" stopColor="#ff8a86" /><stop offset="0.5" stopColor="#e5323f" /><stop offset="1" stopColor="#a4142a" /></radialGradient>
        </defs>
        <circle cx="100" cy="100" r="97" fill="url(#plate-china)" />
        <circle cx="100" cy="100" r="78" fill="none" stroke="#b7a98e" strokeOpacity="0.55" strokeWidth="1.5" />
        {look === "soup" ? <>
            <circle cx="100" cy="100" r="72" fill="#d8ccb4" />
            <circle cx="100" cy="101" r="68" fill="url(#plate-soup)" />
            <path d="M58 104C62 74 104 62 124 82C142 101 122 130 98 124C80 119 82 98 98 97C109 97 111 108 103 111" fill="none" stroke="#fff1dc" strokeWidth="6.5" strokeLinecap="round" opacity="0.92" />
            {[[62, 70, -18], [138, 128, 24], [128, 60, 10], [70, 138, 40]].map(([x, y, turn]) => <g key={x} transform={`translate(${x} ${y}) rotate(${turn})`}><rect x="-8" y="-7" width="16" height="15" rx="3.5" fill="#d99a4e" /><rect x="-8" y="-7" width="16" height="11" rx="3.5" fill="#f0c07a" /></g>)}
            <g transform="translate(100 92)"><path d={LEAF} fill="#4f9a45" transform="rotate(-32)" /><path d={LEAF} fill="#3b7f37" transform="rotate(88)" /><path d={LEAF} fill="#66b055" transform="rotate(198)" /></g>
            {around(14, 52, 0.3).map((dot, index) => <circle key={index} cx={dot.x} cy={dot.y} r={index % 3 ? 1.1 : 1.7} fill="#4a1408" opacity="0.7" />)}
        </> : <>
            {around(26, 71).map((dot, index) => <circle key={index} cx={dot.x} cy={dot.y} r="9.5" fill="url(#plate-crust)" />)}
            <circle cx="100" cy="100" r="71" fill="url(#plate-crust)" />
            <circle cx="100" cy="100" r="62" fill="#ffe6a6" />
            {[...around(13, 49), ...around(8, 28, 0.35), ...around(3, 9, 0.8)].map((berry, index) => <g key={index} transform={`translate(${berry.x} ${berry.y}) rotate(${berry.turn})`}><path d="M13 0C9 10 -4 13 -11 7C-14 3 -14 -3 -11 -7C-4 -13 9 -10 13 0Z" fill="url(#plate-berry)" /><path d="M6 0C3 4 -3 5 -7 3C-8 1 -8 -1 -7 -3C-3 -5 3 -4 6 0Z" fill="#ffb9ae" opacity="0.75" /></g>)}
            <g transform="translate(103 97)"><path d={LEAF} fill="#58a84e" transform="rotate(-50) scale(0.9)" /><path d={LEAF} fill="#3f8a3a" transform="rotate(70) scale(0.8)" /></g>
            {around(22, 40, 0.1).map((dot, index) => <circle key={index} cx={dot.x + (index % 4) * 3 - 5} cy={dot.y + (index % 3) * 4 - 4} r="1.3" fill="#fff" opacity="0.8" />)}
        </>}
    </svg>;
}
