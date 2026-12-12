/**
 * Android vibriert über navigator.vibrate. iOS-Safari kennt das nicht, gibt aber (ab iOS 18) beim Umschalten eines
 * `<input type="checkbox" switch>` einen leichten Haptik-Tick – den lösen wir unsichtbar aus. Muster werden dort zu
 * einzelnen Ticks am Anfang jedes Vibrationsabschnitts. Alles andere ignoriert die Aufrufe still.
 */
function iosTick() {
    const label = document.createElement("label");
    label.setAttribute("aria-hidden", "true");
    label.style.display = "none";
    const input = document.createElement("input");
    input.type = "checkbox";
    input.setAttribute("switch", "");
    label.appendChild(input);
    document.head.appendChild(label);
    label.click();
    label.remove();
}

function vibrate(pattern: number | number[]) {
    try {
        if (typeof navigator.vibrate === "function") {
            navigator.vibrate(pattern);
            return;
        }
        if (!window.matchMedia("(pointer: coarse)").matches) return;
        let at = 0;
        (typeof pattern === "number" ? [pattern] : pattern).forEach((duration, index) => {
            if (index % 2 === 0) {
                if (at === 0) iosTick(); else window.setTimeout(iosTick, at);
            }
            at += duration;
        });
    } catch { /* egal */ }
}

/** Kurzes Antippen-Feedback. */
export function tick() { vibrate(8); }

/** Etwas ist fertig und da – z. B. neue Ideen sind angekommen. */
export function success() { vibrate([10, 70, 16]); }

/** Etwas hat nicht geklappt oder fehlt noch. */
export function warn() { vibrate([22, 50, 22]); }

/** Ein Stern, ein Treffer: kurzer, knackiger Puls. */
export function pop() { vibrate(16); }

/** Schwerer Aufschlag – der Prüfungsstempel. */
export function thud() { vibrate([45, 35, 80]); }

/** Eintauchen in eine Station: anschwellende Pulse. */
export function dive() { vibrate([6, 60, 9, 45, 14, 30, 22]); }

/** Der große Moment – Rang-Aufstieg, Prüfung bestanden. */
export function celebrate() { vibrate([12, 60, 12, 60, 28, 90, 60]); }

/** Muskat schnurrt: viele winzige Pulse hintereinander. */
export function purr() { vibrate([4, 26, 4, 26, 4, 26, 4, 26, 4, 26, 4, 26, 4, 26, 4]); }
