"use client";
/* eslint-disable @next/next/no-img-element -- icons are generated data URLs */
import { useEffect, useState } from "react";
import { eventApi } from "@/lib/events";

/** Die Farbe jeder Stufe, von Gold über Orange nach Rot. */
export const TIER_TONE: Record<string, string> = { light: "#f2c14b", medium: "#f3904a", heavy: "#f0696b" };

// AI-generated icons, loaded once per page session and shared by every HandicapIcon.
let cache: Record<string, string> | null = null;
let pending: Promise<Record<string, string>> | null = null;
const listeners = new Set<(icons: Record<string, string>) => void>();

export function loadHandicapIcons(force = false): Promise<Record<string, string>> {
    if (cache && !force) return Promise.resolve(cache);
    if (!pending || force) {
        pending = eventApi<{ icons: Record<string, string> }>("/handicaps/icons")
            .then((result) => { cache = result.icons; listeners.forEach((listener) => listener(result.icons)); return result.icons; })
            .catch(() => cache ?? {})
            .finally(() => { pending = null; });
    }
    return pending;
}

function useHandicapIcons() {
    const [icons, setIcons] = useState<Record<string, string>>(cache ?? {});
    useEffect(() => {
        listeners.add(setIcons);
        void loadHandicapIcons();
        return () => { listeners.delete(setIcons); };
    }, []);
    return icons;
}

/** Generated icon; until it exists, a tier-coloured placeholder with the first letter of the title. */
export function HandicapIcon({ id, tier, title = "", size = 18, className = "h-10 w-10", shape = "rounded-2xl" }: { id: string; tier: string; title?: string; size?: number; className?: string; shape?: string }) {
    const src = useHandicapIcons()[id];
    return src
        ? <img src={src} alt="" aria-hidden="true" draggable={false} className={`${className} ${shape} shrink-0 object-cover`} />
        : <span className={`${className} ${shape} grid shrink-0 place-items-center font-display font-semibold`} style={{ fontSize: size, color: TIER_TONE[tier] ?? TIER_TONE.heavy, background: `radial-gradient(circle at 50% 30%, color-mix(in oklab, ${TIER_TONE[tier] ?? TIER_TONE.heavy} 38%, #231c15), #231c15 80%)` }} aria-hidden="true">{title.replace(/^(Der|Die|Das)\s+/, "").charAt(0) || "?"}</span>;
}
