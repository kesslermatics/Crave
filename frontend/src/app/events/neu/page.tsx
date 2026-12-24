import type { Metadata } from "next";

import { AuthGate } from "@/components/auth-gate";
import { EventCreate } from "@/components/event-create";
import { SiteHeader } from "@/components/site-header";

export const metadata: Metadata = { title: "Neues Event · Crave" };

export default function NewEventPage() {
    return <AuthGate>
        <div className="flex flex-1 flex-col">
            <div className="hidden md:block"><SiteHeader /></div>
            <EventCreate />
        </div>
    </AuthGate>;
}
