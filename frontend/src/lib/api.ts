const localApiUrl = "http://localhost:8000";

// NEXT_PUBLIC_* values are compiled into the browser bundle, so NEXT_PUBLIC_API_URL must be
// passed as a build arg in Dokploy. A deploy may pass an empty build argument, so use `||`
// rather than `??` to keep requests away from the frontend origin in that case.
export const apiUrl = (process.env.NEXT_PUBLIC_API_URL || localApiUrl).replace(/\/$/, "");

// ── Login token ──────────────────────────────────────────────────────────────────────────────
// Kept in localStorage, so the installed app stays signed in after it is closed. Tokens do not
// expire; only a rejected one signs out (AuthGate). Before, the token lived in sessionStorage:
// one found there is moved over once, so nobody is signed out by this change.

const TOKEN_KEY = "crave_access_token";

export function getToken(): string | null {
    if (typeof window === "undefined") return null;
    const stored = localStorage.getItem(TOKEN_KEY);
    if (stored) return stored;
    const legacy = sessionStorage.getItem(TOKEN_KEY);
    if (legacy) {
        localStorage.setItem(TOKEN_KEY, legacy);
        sessionStorage.removeItem(TOKEN_KEY);
    }
    return legacy;
}

export function setToken(token: string) {
    localStorage.setItem(TOKEN_KEY, token);
    sessionStorage.removeItem(TOKEN_KEY);
}

export function clearToken() {
    localStorage.removeItem(TOKEN_KEY);
    sessionStorage.removeItem(TOKEN_KEY);
}

// ── Errors in German ─────────────────────────────────────────────────────────────────────────

/** Shown when a request never reached the server (offline, dead zone, DNS). */
const OFFLINE_MESSAGE = "Keine Verbindung zu Crave. Prüf dein Internet und versuch es nochmal.";

export class ApiError extends Error {
    status: number;
    constructor(message: string, status: number) {
        super(message);
        this.status = status;
    }
}

/** A German sentence for a failed response that carries no message of its own. */
export function statusMessage(status: number): string {
    if (status === 401) return "Du bist nicht mehr angemeldet. Bitte melde dich neu an.";
    if (status === 403) return "Dafür fehlt dir die Berechtigung.";
    if (status === 404) return "Das gibt es nicht mehr. Lade die Seite neu.";
    if (status === 409) return "Das wurde gerade an anderer Stelle geändert. Lade die Seite neu und versuch es nochmal.";
    if (status === 413) return "Die Datei ist zu groß.";
    if (status === 422) return "Bitte prüf deine Eingaben.";
    if (status === 429) return "Gerade zu viele Anfragen. Warte kurz und versuch es nochmal.";
    if (status >= 500) return "Crave ist gerade nicht erreichbar. Versuch es in einer Minute nochmal.";
    return "Das hat nicht geklappt. Bitte versuche es erneut.";
}

/**
 * The backend's own message (Crave writes them in German), else a German sentence for the status.
 * FastAPI's automatic input checks are English ("Field required"): those become one German sentence,
 * while a validator's own text ("Value error, …") is kept without the prefix.
 */
export function errorText(payload: unknown, status: number): string {
    const detail = payload && typeof payload === "object" ? (payload as { detail?: unknown }).detail : undefined;
    if (typeof detail === "string" && detail.trim()) return detail;
    if (Array.isArray(detail)) {
        const own = detail
            .map((item) => (item && typeof item === "object" && typeof (item as { msg?: unknown }).msg === "string" ? (item as { msg: string }).msg : ""))
            .filter((message) => message.startsWith("Value error, "))
            .map((message) => message.slice("Value error, ".length));
        return own.length ? own.join(" · ") : statusMessage(422);
    }
    return statusMessage(status);
}

/** fetch, but a network failure becomes a German message. A cancelled request stays an AbortError. */
export async function send(input: string, init?: RequestInit): Promise<Response> {
    try {
        return await fetch(input, init);
    } catch (error) {
        if (error instanceof DOMException && error.name === "AbortError") throw error;
        throw new ApiError(OFFLINE_MESSAGE, 0);
    }
}
