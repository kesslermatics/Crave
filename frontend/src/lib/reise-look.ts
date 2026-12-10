import { useSyncExternalStore } from "react";

/**
 * Phase 0: Die Reise gibt es zum Vergleichen hell und dunkel. Die Wahl liegt im localStorage und wird von der
 * Reise-Seite und der unteren Navigation gemeinsam gelesen.
 */
export type Look = "dark" | "light";

const storageKey = "crave_reise_look";
const changeEvent = "crave-reise-look";

function read(): Look {
    try { return localStorage.getItem(storageKey) === "light" ? "light" : "dark"; } catch { return "dark"; }
}

function subscribe(callback: () => void) {
    window.addEventListener(changeEvent, callback);
    window.addEventListener("storage", callback);
    return () => {
        window.removeEventListener(changeEvent, callback);
        window.removeEventListener("storage", callback);
    };
}

export function useReiseLook(): Look {
    return useSyncExternalStore(subscribe, read, () => "dark");
}

export function setReiseLook(look: Look) {
    try { localStorage.setItem(storageKey, look); } catch { /* privat-Modus: gilt dann nur bis zum Neuladen nicht */ }
    window.dispatchEvent(new Event(changeEvent));
}
