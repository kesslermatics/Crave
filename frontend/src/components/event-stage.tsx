"use client";

import { ReactNode, useId } from "react";
import { motion } from "framer-motion";

import { EventSummary, Opener, formatDay } from "@/lib/events";

/** Wo ein Event gerade steht – daraus ergeben sich Aussehen, Texte und Reihenfolge (Übersicht und Detailseite). */
export type Stage =
    | { kind: "preparing" }
    | { kind: "failed" }
    | { kind: "upcoming"; daysToStart: number }
    | { kind: "running"; day: number; total: number; daysLeft: number }
    | { kind: "cookday" }
    | { kind: "jury"; judged: boolean }
    | { kind: "finished" };

export const ease = [0.22, 1, 0.36, 1] as const;

/** Die Farbe eines Events: die seines Gegenstands, sonst eine feste je nach Titel. */
const TONES = ["#ef7f86", "#f0a24a", "#7cc3a0", "#9db0f5", "#d79be0"];
export const toneOf = (event: { title: string; opener?: Opener | null }) => event.opener?.color ?? TONES[[...event.title].reduce((sum, letter) => sum + letter.charCodeAt(0), 0) % TONES.length];

/** Länge des längsten Worts: Danach richtet sich die Größe von Überschriften, damit „Weihnachtsessen“ in eine Zeile passt. */
export const longestWord = (title: string) => Math.max(...title.split(/[\s-]+/).map((word) => word.length));
/** Trennt nur lange Wörter, nie „lan-ger“. */
export const hyphenate = "break-words hyphens-auto [hyphenate-limit-chars:12_5_5]";

const DAY_MS = 86_400_000;
const dayNumber = (iso: string) => Math.round(Date.parse(`${iso}T00:00:00Z`) / DAY_MS);

export const plural = (count: number, one: string, many: string) => `${count} ${count === 1 ? one : many}`;
/** Anzeigename aus der E-Mail: „lena@…“ → „Lena“, man selbst ist „Du“. */
export function playerName(email: string, isMe = false) {
    if (isMe) return "Du";
    const handle = email.split("@")[0] || email;
    return handle.charAt(0).toUpperCase() + handle.slice(1);
}
/** Datum, das nie mitten im Wort umbricht („So.,⏎6. Dez.“). */
export const day = (iso: string, options?: Intl.DateTimeFormatOptions) => formatDay(iso, options).replace(/ /g, " ");

/** Gleicher Kalendertag wie im Backend (Europe/Berlin) – unabhängig von der Zeitzone des Geräts. */
export function todayInBerlin() {
    const parts = Object.fromEntries(new Intl.DateTimeFormat("de-DE", { timeZone: "Europe/Berlin", year: "numeric", month: "2-digit", day: "2-digit" })
        .formatToParts(new Date()).map((part) => [part.type, part.value]));
    return `${parts.year}-${parts.month}-${parts.day}`;
}

export function stageOf(event: Pick<EventSummary, "status" | "phase" | "is_cook_day" | "start_date" | "cook_date">, today: string): Stage {
    if (event.status === "generating") return { kind: "preparing" };
    if (event.status === "failed") return { kind: "failed" };
    if (event.phase === "finished") return { kind: "finished" };
    if (event.phase === "judging" || event.phase === "judged") return { kind: "jury", judged: event.phase === "judged" };
    if (event.is_cook_day) return { kind: "cookday" };
    const now = dayNumber(today);
    const start = dayNumber(event.start_date);
    const cook = dayNumber(event.cook_date);
    if (now < start) return { kind: "upcoming", daysToStart: start - now };
    const total = Math.max(cook - start, 1);
    return { kind: "running", day: Math.min(now - start + 1, total), total, daysLeft: cook - now };
}

/** Zweiter Schritt einer folgenreichen Aktion – mit Erklärung statt Browser-Dialog. */
export function ConfirmPanel({ title, children, confirmLabel, busyLabel, busy = false, variant = "danger", onConfirm, onCancel }: {
    title: string; children: ReactNode; confirmLabel: string; busyLabel: string; busy?: boolean; variant?: "danger" | "light" | "dark"; onConfirm: () => void; onCancel: () => void;
}) {
    const id = useId();
    const box = variant === "danger" ? "bg-red-50" : variant === "dark" ? "bg-espresso text-white" : "bg-cream/70";
    const heading = variant === "danger" ? "text-red-900" : variant === "dark" ? "text-white" : "text-espresso";
    const body = variant === "danger" ? "text-red-800" : variant === "dark" ? "text-white/75" : "text-bark";
    const confirm = variant === "danger" ? "bg-red-600 text-white" : variant === "dark" ? "bg-saffron text-espresso" : "bg-espresso text-white";
    return <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, transition: { duration: 0.12 } }} transition={{ duration: 0.25, ease }}
        role="alertdialog" aria-labelledby={`${id}-title`} aria-describedby={`${id}-text`} className={`rounded-[1.75rem] p-5 ${box}`}>
        <p id={`${id}-title`} className={`font-semibold ${heading}`}>{title}</p>
        <p id={`${id}-text`} className={`mt-1 text-sm leading-6 ${body}`}>{children}</p>
        <div className="mt-4 grid grid-cols-2 gap-2">
            <button type="button" onClick={onCancel} disabled={busy} autoFocus className="min-h-11 rounded-full bg-white text-sm font-semibold text-espresso ring-1 ring-espresso/10 transition active:scale-95">Abbrechen</button>
            <button type="button" onClick={onConfirm} disabled={busy} className={`min-h-11 rounded-full text-sm font-semibold transition active:scale-95 disabled:opacity-60 ${confirm}`}>{busy ? busyLabel : confirmLabel}</button>
        </div>
    </motion.div>;
}
