const fractions: [number, string][] = [[0.25, "¼"], [1 / 3, "⅓"], [0.5, "½"], [2 / 3, "⅔"], [0.75, "¾"]];
const preciseUnits = new Set(["g", "kg", "ml", "l"]);
const number = (value: number, digits: number) => new Intl.NumberFormat("de-DE", { maximumFractionDigits: digits }).format(value);

/**
 * Formatiert Mengen gut lesbar: 1½ EL, 250 g, 0,3 l.
 * Gewichte/Volumen werden sinnvoll gerundet, Stück/EL/TL als Brüche dargestellt.
 */
export function formatAmount(amount: number, unit = ""): string {
    if (!Number.isFinite(amount) || amount <= 0) return "";
    if (preciseUnits.has(unit.toLowerCase())) {
        if (amount >= 100) return number(Math.round(amount / 5) * 5, 0);
        if (amount >= 10) return number(Math.round(amount), 0);
        return number(amount, 2);
    }
    const whole = Math.floor(amount);
    const rest = amount - whole;
    if (rest < 0.08) return number(whole, 0);
    if (rest > 0.92) return number(whole + 1, 0);
    const fraction = fractions.find(([valueOf]) => Math.abs(rest - valueOf) < 0.06);
    if (fraction) return `${whole > 0 ? whole : ""}${fraction[1]}`;
    return number(amount, 1);
}

/** Menge + Einheit als ein String, z. B. "200 g" oder "2 Stück". */
export function formatQuantity(amount: number | null, unit: string): string {
    if (amount === null || amount <= 0) return unit;
    const formatted = formatAmount(amount, unit);
    return unit ? `${formatted} ${unit}` : formatted;
}

export type StepPart = { text: string; amount: boolean };

/** "(40 g)", "(0,5 TL)", "(2)" – so schreibt die Rezept-KI die Menge hinter jede Zutat eines Schritts. */
const stepAmount = /\((\d+(?:,\d+)?)(?:\s+([^()\d]+?))?\)/g;

/**
 * Zerlegt einen Schritt in Text und Mengenangaben und rechnet die Mengen mit `factor` auf die gewählte Portionenzahl um.
 * Nur Einheiten aus der Zutatenliste zählen als Menge, damit z. B. "(180 °C)" oder "(10 Min.)" unverändert bleiben.
 */
export function stepParts(step: string, factor: number, units: string[]): StepPart[] {
    const known = new Set(units.map((unit) => unit.trim().toLowerCase()));
    const parts: StepPart[] = [];
    let last = 0;
    for (const match of step.matchAll(stepAmount)) {
        const unit = (match[2] ?? "").trim();
        if (!known.has(unit.toLowerCase())) continue;
        const amount = Number(match[1].replace(",", "."));
        const scaled = unit === "%" ? amount : amount * factor;
        if (match.index > last) parts.push({ text: step.slice(last, match.index), amount: false });
        parts.push({ text: `(${formatQuantity(scaled, unit)})`, amount: true });
        last = match.index + match[0].length;
    }
    if (last < step.length) parts.push({ text: step.slice(last), amount: false });
    return parts;
}

/** Schritt als reiner Text mit umgerechneten Mengen, z. B. zum Teilen. */
export function scaleStepText(step: string, factor: number, units: string[]): string {
    return stepParts(step, factor, units).map((part) => part.text).join("");
}
