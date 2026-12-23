"use client";

import Link from "next/link";
import { useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { ChevronDown } from "lucide-react";

import { HandicapIcon } from "@/components/handicap-icons";
import { ease } from "@/components/reise-ui";
import { EventDetail } from "@/lib/events";
import { tick } from "@/lib/haptics";

type Entry = EventDetail["handicaps"][number];
const ORDER = { heavy: 0, medium: 1, light: 2 };

/** Die Handicaps eines Events, schwere zuerst, gleiche zusammengefasst.
 *  expanded: Beschreibung steht gleich da, sonst klappt sie beim Antippen auf. solved: Es ist vorbei, jetzt steht da, was sie angerichtet haben. */
export function HandicapList({ handicaps, expanded = false, solved = false }: { handicaps: Entry[]; expanded?: boolean; solved?: boolean }) {
    const grouped = [...handicaps.reduce((map, entry) => map.set(entry.handicap, [...(map.get(entry.handicap) ?? []), entry]), new Map<string, Entry[]>()).values()].sort((a, b) => ORDER[a[0].tier] - ORDER[b[0].tier]);
    return <ul className="mt-2">{grouped.map((same) => <Row key={same[0].handicap} same={same} expanded={expanded} solved={solved} />)}</ul>;
}

function Row({ same, expanded, solved }: { same: Entry[]; expanded: boolean; solved: boolean }) {
    const [open, setOpen] = useState(false);
    const [entry] = same;
    const hit = same.map((each) => each.ingredient).filter(Boolean).join(", ");
    const details = [...new Set(same.map((each) => each.detail).filter(Boolean))].join(" ");
    const title = <span className="block text-[15px] font-semibold text-r-ink">{entry.title}{same.length > 1 && <span className="font-normal text-r-muted">, {same.length}-mal</span>}</span>;
    const icon = <HandicapIcon id={entry.handicap} tier={entry.tier} title={entry.title} size={20} className="h-12 w-12" />;
    if (expanded || solved) return <li className="flex items-start gap-3.5 border-b border-r-line/70 py-3.5 last:border-b-0">{icon}
        <span className="min-w-0 self-center">{title}{solved ? (details || hit) && <span className="mt-0.5 block text-sm leading-6 break-words text-r-muted">{details || hit}</span> : entry.description && <span className="mt-0.5 block text-sm leading-6 text-r-muted">{entry.description}</span>}</span>
    </li>;
    return <li className="border-b border-r-line/70 last:border-b-0">
        <button type="button" onClick={() => { tick(); setOpen(!open); }} aria-expanded={open} className="flex min-h-[4.75rem] w-full items-center gap-3.5 py-3 text-left transition active:opacity-70">{icon}<span className="min-w-0 flex-1">{title}</span>
            <motion.span animate={{ rotate: open ? 180 : 0 }} transition={{ duration: 0.25, ease }} className="grid shrink-0 text-r-muted" aria-hidden="true"><ChevronDown size={18} /></motion.span></button>
        <AnimatePresence initial={false}>{open && <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: "auto", opacity: 1 }} exit={{ height: 0, opacity: 0 }} transition={{ duration: 0.3, ease }} className="overflow-hidden">
            <p className="pl-[3.875rem] text-sm leading-6 text-r-muted">{entry.description}</p>
            <Link href={`/handicaps#${entry.handicap}`} className="ml-[3.875rem] inline-flex min-h-11 items-center pb-2 text-sm font-semibold text-r-accent">Im Handicap-Shop ansehen</Link>
        </motion.div>}</AnimatePresence>
    </li>;
}
