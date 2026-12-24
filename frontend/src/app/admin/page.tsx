import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { AdminHandicapIcons } from "@/components/admin-handicap-icons";
import { AuthGate } from "@/components/auth-gate";
import { SiteHeader } from "@/components/site-header";
export const metadata: Metadata = { title: "Handicap-Symbole · Crave" };
/** Werkzeug für Admins, erreichbar über den Handicap-Shop. Events werden unter /events/neu geplant. */
export default function AdminPage() {
    return <AuthGate><SiteHeader />
        <main className="mx-auto w-full max-w-3xl px-5 pt-4 pb-[calc(8rem+env(safe-area-inset-bottom))] sm:px-8 sm:pt-8">
            <Link href="/handicaps" className="-ml-1 flex min-h-11 w-fit items-center gap-1 px-1 text-sm font-semibold text-caramel"><ArrowLeft size={15} aria-hidden="true" /> Handicap-Shop</Link>
            <AdminHandicapIcons />
        </main>
    </AuthGate>;
}
