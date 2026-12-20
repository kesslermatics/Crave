import { useEffect, useRef } from "react";

/**
 * The phone's back button closes the open overlay instead of leaving the page (same approach as in
 * Forge). While an overlay is mounted it owns a history entry; back pops that entry and closes it.
 * When the overlay closes another way its entry is removed again, so history stays clean. Overlays
 * stack: back always closes the top one.
 */

// A sheet closed by code calls history.back(); a sheet opened in the same tick must wait for that
// popstate, otherwise the back would pop the new sheet's entry instead of the old one.
let pendingBack = false;
const waiting: (() => void)[] = [];
const liveOverlays = new Set<string>();
// The popstate of such a code-triggered back: open overlays must not read it as the user's back.
let consumedPop: Event | null = null;
type OverlayState = { craveOverlay?: string } | null;
const overlayKey = () => (window.history.state as OverlayState)?.craveOverlay;

if (typeof window !== "undefined") {
    window.addEventListener("popstate", (event) => {
        if (pendingBack) {
            pendingBack = false;
            consumedPop = event;
            waiting.splice(0).forEach((push) => push());
            return;
        }
        // Landing on the entry of an overlay that is no longer open (it closed while the app moved
        // on): skip it, so one back press always reaches the previous screen.
        const key = overlayKey();
        if (key && !liveOverlays.has(key)) window.history.back();
    });
}

/** True when the current history entry belongs to an overlay (pages can ignore such pops). */
export const isOverlayEntry = () => typeof window !== "undefined" && Boolean(overlayKey());

export function useBackDismiss(onClose: () => void, active = true) {
    const onCloseRef = useRef(onClose);
    useEffect(() => { onCloseRef.current = onClose; }, [onClose]);

    useEffect(() => {
        if (!active) return;
        const key = Math.random().toString(36).slice(2);
        let pushed = false;
        let closedByBack = false;
        const push = () => {
            window.history.pushState({ ...(window.history.state ?? {}), craveOverlay: key }, "");
            pushed = true;
        };
        liveOverlays.add(key);
        const onPop = (event: PopStateEvent) => {
            if (!pushed || closedByBack || event === consumedPop) return;
            // Still on (or back on) this overlay's entry: an overlay above it was closed.
            if (overlayKey() === key) return;
            closedByBack = true;
            onCloseRef.current();
        };
        if (pendingBack) waiting.push(push);
        else push();
        window.addEventListener("popstate", onPop);
        return () => {
            liveOverlays.delete(key);
            window.removeEventListener("popstate", onPop);
            const index = waiting.indexOf(push);
            if (index >= 0) waiting.splice(index, 1);
            if (pushed && !closedByBack && overlayKey() === key) {
                pendingBack = true;
                window.history.back();
            }
        };
    }, [active]);
}
