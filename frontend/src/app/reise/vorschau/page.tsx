import type { Metadata } from "next";
import { Fraunces } from "next/font/google";

import { AuthGate } from "@/components/auth-gate";
import { ReiseVorschau } from "@/components/reise-vorschau";

const fraunces = Fraunces({ subsets: ["latin"], variable: "--font-fraunces" });

/** Versteckte Vorschau: Enthüllung eines Gerichts und Vorstellung neuer Zutaten. Nirgends verlinkt. */
export const metadata: Metadata = { title: "Vorschau · Crave", robots: { index: false, follow: false } };

export default function VorschauPage() {
    return <AuthGate>
        <div className={`${fraunces.variable} flex flex-1 flex-col`}><ReiseVorschau /></div>
    </AuthGate>;
}
