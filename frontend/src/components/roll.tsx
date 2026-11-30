"use client";

import { AnimatePresence, motion, type Transition } from "framer-motion";

const spring: Transition = { type: "spring", stiffness: 520, damping: 36 };

/** Wert rollt beim Ändern heraus/herein (Zähler, Mengen, Portionen). */
export function Roll({ value, from }: { value: string | number; from: "above" | "below" }) {
    const offset = from === "above" ? "-70%" : "70%";
    return <span className="relative inline-flex overflow-hidden align-bottom tabular-nums">
        <AnimatePresence mode="popLayout" initial={false}>
            <motion.span key={value} initial={{ y: offset, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: from === "above" ? "70%" : "-70%", opacity: 0 }} transition={spring}>{value}</motion.span>
        </AnimatePresence>
    </span>;
}
