import type { Metadata } from "next";

import { AuthGate } from "@/components/auth-gate";
import { ReiseView } from "@/components/reise-view";
import { SiteHeader } from "@/components/site-header";

export const metadata: Metadata = { title: "Reise · Crave" };

export default function ReisePage() {
    return <AuthGate>
        <div className="flex flex-1 flex-col">
            {/* Auf dem Handy ist die Reise randlos; am Desktop bleibt die normale Navigation. */}
            <div className="hidden md:block"><SiteHeader /></div>
            <ReiseView />
        </div>
    </AuthGate>;
}
