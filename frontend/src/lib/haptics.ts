// Android vibriert; iOS-Safari kennt keine Vibration und ignoriert alles still.
function vibrate(pattern: number | number[]) {
    try { navigator.vibrate?.(pattern); } catch { /* egal */ }
}

/** Kurzes Antippen-Feedback. */
export function tick() { vibrate(8); }

/** Etwas ist fertig und da – z. B. neue Ideen sind angekommen. */
export function success() { vibrate([10, 70, 16]); }

/** Etwas hat nicht geklappt oder fehlt noch. */
export function warn() { vibrate([22, 50, 22]); }
