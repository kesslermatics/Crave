import type { Metadata } from "next";

import { AuthGate } from "@/components/auth-gate";
import { EventVorschau } from "@/components/event-vorschau";

/** Versteckte Vorschau: das Event im Look der Reise, gespielt mit dem letzten abgeschlossenen Event. Nirgends verlinkt, ändert nichts. */
export const metadata: Metadata = { title: "Event-Vorschau · Crave", robots: { index: false, follow: false } };

export default function EventVorschauPage() {
    return <AuthGate><EventVorschau /></AuthGate>;
}
