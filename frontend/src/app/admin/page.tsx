import type { Metadata } from "next";

import { AdminHandicapIcons } from "@/components/admin-handicap-icons";
import { AuthGate } from "@/components/auth-gate";
import { SiteHeader } from "@/components/site-header";

export const metadata: Metadata = { title: "Handicap-Symbole · Crave" };

/** Werkzeug für Admins, erreichbar über den Handicap-Shop. Events werden unter /events/neu geplant. */
export default function AdminPage() {
    return <AuthGate>
        <div className="flex flex-1 flex-col">
            <div className="hidden md:block"><SiteHeader /></div>
            <AdminHandicapIcons />
        </div>
    </AuthGate>;
}
