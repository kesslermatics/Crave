import type { Metadata } from "next";
import { Fraunces } from "next/font/google";

import { AuthGate } from "@/components/auth-gate";
import { CookbookView } from "@/components/reise-cookbook";

const fraunces = Fraunces({ subsets: ["latin"], variable: "--font-fraunces" });

export const metadata: Metadata = { title: "Kochbuch · Crave" };

/** Das Kochbuch einer Auflage (Reise, Phase 11): zum Lesen, Drucken oder als PDF speichern. */
export default async function KochbuchPage({ params }: { params: Promise<{ id: string }> }) {
    const { id } = await params;
    return <AuthGate>
        <div className={`${fraunces.variable} flex flex-1 flex-col`}><CookbookView id={id} /></div>
    </AuthGate>;
}
