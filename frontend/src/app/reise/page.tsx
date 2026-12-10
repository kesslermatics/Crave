import type { Metadata } from "next";
import { Fraunces } from "next/font/google";

import { AuthGate } from "@/components/auth-gate";
import { ReiseView } from "@/components/reise-view";
import { SiteHeader } from "@/components/site-header";

// Serifenschrift nur für die Reise: Titel sollen sich wie ein Bilderbuch anfühlen.
const fraunces = Fraunces({ subsets: ["latin"], variable: "--font-fraunces" });

export const metadata: Metadata = { title: "Reise · Crave" };

export default function ReisePage() {
    return <AuthGate>
        <div className={`${fraunces.variable} flex flex-1 flex-col`}>
            {/* Auf dem Handy ist die Reise randlos; am Desktop bleibt die normale Navigation. */}
            <div className="hidden md:block"><SiteHeader /></div>
            <ReiseView />
        </div>
    </AuthGate>;
}
