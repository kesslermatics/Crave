import type { Metadata } from "next";

import { AuthGate } from "@/components/auth-gate";
import { LiveEvent } from "@/components/event-page";
import { SiteHeader } from "@/components/site-header";

export const metadata: Metadata = { title: "Event · Crave" };

export default async function EventPage({ params }: { params: Promise<{ eventId: string }> }) {
    const { eventId } = await params;
    return <AuthGate>
        <div className="flex flex-1 flex-col">
            <div className="hidden md:block"><SiteHeader /></div>
            <LiveEvent key={eventId} eventId={eventId} />
        </div>
    </AuthGate>;
}
