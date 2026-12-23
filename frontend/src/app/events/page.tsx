import type { Metadata } from "next";

import { AuthGate } from "@/components/auth-gate";
import { LiveOverview } from "@/components/event-overview";
import { SiteHeader } from "@/components/site-header";

export const metadata: Metadata = { title: "Events · Crave" };

export default function EventsPage() {
    return <AuthGate>
        <div className="flex flex-1 flex-col">
            {/* Wie die Reise: auf dem Handy randlos, am Desktop mit der normalen Navigation. */}
            <div className="hidden md:block"><SiteHeader /></div>
            <LiveOverview />
        </div>
    </AuthGate>;
}
