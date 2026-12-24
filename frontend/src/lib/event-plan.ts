/** Rechnen mit Kalendertagen (ISO, ohne Uhrzeit) und die Vorschläge beim Planen eines Events. */

const DAY_MS = 86_400_000;
export const addDays = (iso: string, days: number) => new Date(Date.parse(`${iso}T00:00:00Z`) + days * DAY_MS).toISOString().slice(0, 10);
export const daysBetween = (from: string, to: string) => Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / DAY_MS);

/** So viele Tage darf ein Event höchstens dauern (wie im Backend). */
export const MAX_DAYS = 60;
/** Grob geschätzt: So viele Zutaten eines Gerichts muss jemand mitbringen. */
const INGREDIENTS_PER_DISH = 9;
export const ingredientsOf = (dishes: number) => dishes * INGREDIENTS_PER_DISH;

/** Der erste Tag, bei dem jeden Tag für alle etwas in den Päckchen ist. */
export function suggestStart(cook: string, dishes: number, players: number, today: string) {
    const days = Math.min(MAX_DAYS, Math.max(1, Math.ceil(ingredientsOf(dishes) / players)));
    const start = addDays(cook, -days);
    return start < today ? today : start;
}

/** Ostersonntag nach der Gaußschen Osterformel (gregorianisch). */
function easter(year: number) {
    const a = year % 19, b = Math.floor(year / 100), c = year % 100;
    const h = (19 * a + b - Math.floor(b / 4) - Math.floor((b - Math.floor((b + 8) / 25) + 1) / 3) + 15) % 30;
    const l = (32 + 2 * (b % 4) + 2 * Math.floor(c / 4) - h - (c % 4)) % 7;
    const m = Math.floor((a + 11 * h + 22 * l) / 451);
    const at = h + l - 7 * m + 114;
    return `${year}-${String(Math.floor(at / 31)).padStart(2, "0")}-${String((at % 31) + 1).padStart(2, "0")}`;
}

/** Die nächsten Anlässe im Jahr, die sich noch vorbereiten lassen. */
export function nextOccasions(count: number, today: string): { title: string; date: string }[] {
    const year = Number(today.slice(0, 4));
    return [year, year + 1].flatMap((y) => [
        { title: "Valentinstag", date: `${y}-02-14` }, { title: "Osterbrunch", date: easter(y) }, { title: "Halloween", date: `${y}-10-31` },
        { title: "Nikolausabend", date: `${y}-12-06` }, { title: "Weihnachten", date: `${y}-12-24` }, { title: "Silvester", date: `${y}-12-31` },
    ]).filter(({ date }) => daysBetween(today, date) >= 2).slice(0, count);
}
