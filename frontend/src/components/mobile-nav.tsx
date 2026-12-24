"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { AnimatePresence, MotionConfig, motion } from "framer-motion";
import { BookOpen, Gift, House, LucideIcon, Map as MapIcon, ShoppingBasket } from "lucide-react";
import { MouseEvent, useEffect, useState } from "react";

import { tick } from "@/lib/haptics";
import { useShoppingList } from "@/lib/shopping-list";

type Tab = { href: string; icon: LucideIcon; label: string; matches: (path: string) => boolean; emblem?: boolean };

const tabs: Tab[] = [
    // Verlauf und Vorschläge gehören thematisch zur Startseite.
    { href: "/", icon: House, label: "Start", matches: (path) => path === "/" || path.startsWith("/history") || path.startsWith("/suggestions") },
    { href: "/recipes", icon: BookOpen, label: "Rezepte", matches: (path) => path.startsWith("/recipes") },
    // Die Reise ist ein Spiel in der App: in der Mitte als leicht erhobenes Emblem, damit sie als eigener Ort erkennbar ist.
    { href: "/reise", icon: MapIcon, label: "Reise", matches: (path) => path.startsWith("/reise"), emblem: true },
    { href: "/einkaufsliste", icon: ShoppingBasket, label: "Einkauf", matches: (path) => path.startsWith("/einkaufsliste") },
    { href: "/events", icon: Gift, label: "Events", matches: (path) => path.startsWith("/events") || path.startsWith("/handicaps") || path.startsWith("/admin") },
];

/** Seiten ohne Navigation: vor dem Anmelden und wo ein Ablauf den ganzen Bildschirm braucht. */
const bareRoutes = ["/login", "/signup", "/reise/kochbuch", "/events/neu"];

const isTextField = (element: Element | null) =>
    element instanceof HTMLTextAreaElement || element instanceof HTMLSelectElement
    || (element instanceof HTMLInputElement && !["checkbox", "radio", "range", "button", "submit", "reset", "file", "color", "image"].includes(element.type))
    || (element instanceof HTMLElement && element.isContentEditable);

/**
 * Ob gerade die Bildschirmtastatur offen ist: ein Textfeld hat den Fokus *und* der sichtbare Bereich ist
 * geschrumpft. So taucht die Leiste auch wieder auf, wenn die Tastatur per Zurück-Taste (Android) zugeht,
 * während das Feld noch fokussiert ist.
 */
function useKeyboardOpen() {
    const [open, setOpen] = useState(false);
    useEffect(() => {
        const viewport = window.visualViewport;
        let frame = 0;
        const update = () => {
            cancelAnimationFrame(frame);
            // Erst nach dem Fokuswechsel auswerten – während focusout zeigt activeElement noch nichts Sinnvolles.
            frame = requestAnimationFrame(() => {
                const shrunk = viewport ? viewport.height < window.innerHeight - 120 : true;
                setOpen(isTextField(document.activeElement) && shrunk);
            });
        };
        document.addEventListener("focusin", update);
        document.addEventListener("focusout", update);
        viewport?.addEventListener("resize", update);
        return () => {
            cancelAnimationFrame(frame);
            document.removeEventListener("focusin", update);
            document.removeEventListener("focusout", update);
            viewport?.removeEventListener("resize", update);
        };
    }, []);
    return open;
}

export function MobileNav() {
    const pathname = usePathname();
    const shoppingCount = useShoppingList().length;
    const keyboardOpen = useKeyboardOpen();
    // In der dunklen Reise und bei allem rund um die Events wird auch die Leiste dunkel, sonst reißt sie die Bühne auf.
    const dark = ["/reise", "/events", "/handicaps", "/admin"].some((path) => pathname.startsWith(path));
    // Der helle Punkt hinter dem aktiven Symbol. Die Reise (Emblem) zeigt ihren eigenen Zustand; dort blendet der
    // Punkt aus und bleibt, wo er war, damit er beim nächsten Tab von dort aus weitergleitet.
    const activeIndex = tabs.findIndex((tab) => !tab.emblem && tab.matches(pathname));
    const [pillIndex, setPillIndex] = useState(Math.max(activeIndex, 0));
    if (activeIndex >= 0 && activeIndex !== pillIndex) setPillIndex(activeIndex);

    if (bareRoutes.some((route) => pathname.startsWith(route))) return null;

    function onTabClick(event: MouseEvent<HTMLAnchorElement>, tab: Tab) {
        if (pathname === tab.href) {
            // Wie in nativen Apps: aktiven Tab nochmal antippen = nach oben scrollen.
            event.preventDefault();
            window.scrollTo({ top: 0, behavior: "smooth" });
            return;
        }
        tick();
    }

    return <MotionConfig reducedMotion="user">
        <nav aria-label="Schnellnavigation" className={`fixed inset-x-0 bottom-0 z-40 transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] md:hidden ${keyboardOpen ? "translate-y-full" : ""}`}>
            <div className={`border-t pb-[env(safe-area-inset-bottom)] backdrop-blur-xl backdrop-saturate-150 transition-colors duration-300 ${dark ? "border-white/[0.07] bg-[#15110d]/85" : "border-espresso/[0.07] bg-linen/85"}`}>
                <ul className="relative mx-auto grid max-w-md grid-cols-5 px-1">
                    {/* Gleitet per transform statt als Layout-Animation: bleibt flüssig, während die neue Seite lädt. */}
                    <span aria-hidden="true" className="pointer-events-none absolute inset-y-0 right-1 left-1">
                        <span className="absolute inset-y-0 left-0 w-1/5 transition-transform duration-300 ease-[cubic-bezier(0.23,1,0.32,1)] motion-reduce:transition-none"
                            style={{ transform: `translateX(${pillIndex * 100}%)` }}>
                            <span className={`absolute top-2 left-1/2 h-8 w-12 -translate-x-1/2 rounded-full transition-[opacity,background-color] duration-200 ${activeIndex >= 0 ? "opacity-100" : "opacity-0"} ${dark ? "bg-white/12" : "bg-saffron/25"}`} />
                        </span>
                    </span>
                    {tabs.map((tab) => {
                        const active = tab.matches(pathname);
                        const badge = tab.href === "/einkaufsliste" && shoppingCount > 0 ? (shoppingCount > 99 ? "99+" : String(shoppingCount)) : null;
                        if (tab.emblem) return <li key={tab.href}><Emblem tab={tab} active={active} dark={dark} onClick={(event) => onTabClick(event, tab)} /></li>;
                        return <li key={tab.href}>
                            <Link href={tab.href} onClick={(event) => onTabClick(event, tab)} aria-current={active ? "page" : undefined}
                                aria-label={badge ? `${tab.label}, ${badge} offen` : undefined}
                                className="group flex flex-col items-center gap-1 pt-2 pb-1.5 select-none [-webkit-touch-callout:none] focus-visible:outline-none">
                                <span className="relative grid h-8 w-12 place-items-center">
                                    <span className="absolute inset-0 rounded-full ring-caramel/50 group-focus-visible:ring-2" aria-hidden="true" />
                                    <tab.icon size={22} strokeWidth={active ? 2.2 : 1.8} aria-hidden="true"
                                        className={`relative transition duration-200 group-active:scale-[0.84] ${active ? (dark ? "text-[#f8f1e3]" : "text-espresso") : (dark ? "text-[#f8f1e3]/55" : "text-bark/65")}`} />
                                    <AnimatePresence initial={false}>
                                        {badge && <motion.span key="badge" initial={{ scale: 0.5, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} exit={{ scale: 0.5, opacity: 0 }} transition={{ type: "spring", stiffness: 600, damping: 26 }}
                                            className={`absolute -top-0.5 right-0 grid h-[18px] min-w-[18px] place-items-center rounded-full bg-caramel px-1 text-[10px] leading-none font-semibold text-white tabular-nums ring-2 ${dark ? "ring-[#15110d]" : "ring-linen"}`} aria-hidden="true">
                                            <motion.span key={badge} initial={{ scale: 1.5, opacity: 0.4 }} animate={{ scale: 1, opacity: 1 }} transition={{ type: "spring", stiffness: 500, damping: 22 }}>{badge}</motion.span>
                                        </motion.span>}
                                    </AnimatePresence>
                                </span>
                                <span className={`text-[11px] leading-none transition-colors duration-200 ${active ? `font-semibold ${dark ? "text-[#f8f1e3]" : "text-espresso"}` : `font-medium ${dark ? "text-[#f8f1e3]/65" : "text-bark/80"}`}`}>{tab.label}</span>
                            </Link>
                        </li>;
                    })}
                </ul>
            </div>
        </nav>
    </MotionConfig>;
}

/**
 * Die Reise als Emblem: ein runder, leicht angehobener Knopf im dunklen Reise-Look mit Safran-Rand. Ruhend glimmt er
 * sanft, aktiv leuchtet er warm. Bewusst zurückhaltender als ein Spiel-Emblem: Er sticht heraus, ohne die Leiste zu dominieren.
 */
function Emblem({ tab, active, dark, onClick }: { tab: Tab; active: boolean; dark: boolean; onClick: (event: MouseEvent<HTMLAnchorElement>) => void }) {
    return <Link href={tab.href} onClick={onClick} aria-current={active ? "page" : undefined}
        className="group relative flex flex-col items-center gap-1 pt-2 pb-1.5 select-none [-webkit-touch-callout:none] focus-visible:outline-none">
        <span className="relative grid h-8 w-12 place-items-center">
            <motion.span aria-hidden="true" className="absolute top-[-11px] left-1/2 grid h-[46px] w-[46px] -translate-x-1/2 place-items-center rounded-full transition-[box-shadow,border-color] duration-300 group-active:scale-[0.9] group-focus-visible:ring-2 group-focus-visible:ring-[#f0b429]/60"
                style={{
                    background: "radial-gradient(circle at 50% 32%, #3a2a1a 0%, #1a130d 72%)",
                    border: `1.5px solid ${active ? "rgba(240,180,41,0.85)" : "rgba(240,180,41,0.38)"}`,
                    boxShadow: active
                        ? `0 0 0 3px ${dark ? "rgba(21,17,13,0.95)" : "rgba(247,241,230,0.95)"}, 0 0 18px rgba(240,180,41,0.5), inset 0 0 12px rgba(240,180,41,0.22)`
                        : `0 0 0 3px ${dark ? "rgba(21,17,13,0.95)" : "rgba(247,241,230,0.95)"}, 0 5px 14px rgba(0,0,0,0.28), inset 0 0 8px rgba(240,180,41,0.1)`,
                }}
                animate={active ? undefined : { boxShadow: [
                    `0 0 0 3px ${dark ? "rgba(21,17,13,0.95)" : "rgba(247,241,230,0.95)"}, 0 5px 14px rgba(0,0,0,0.28), 0 0 0px rgba(240,180,41,0), inset 0 0 8px rgba(240,180,41,0.1)`,
                    `0 0 0 3px ${dark ? "rgba(21,17,13,0.95)" : "rgba(247,241,230,0.95)"}, 0 5px 14px rgba(0,0,0,0.28), 0 0 14px rgba(240,180,41,0.28), inset 0 0 8px rgba(240,180,41,0.18)`,
                    `0 0 0 3px ${dark ? "rgba(21,17,13,0.95)" : "rgba(247,241,230,0.95)"}, 0 5px 14px rgba(0,0,0,0.28), 0 0 0px rgba(240,180,41,0), inset 0 0 8px rgba(240,180,41,0.1)`,
                ] }}
                transition={{ duration: 3.2, repeat: Infinity, ease: "easeInOut" }}>
                <tab.icon size={21} strokeWidth={active ? 2.3 : 2} className={active ? "text-[#f6c445]" : "text-[#f0d9a8]"} />
            </motion.span>
        </span>
        <span className={`text-[11px] leading-none transition-colors duration-200 ${active ? "font-semibold text-[#d99a1e]" : `font-medium ${dark ? "text-[#f8f1e3]/65" : "text-bark/80"}`}`}>{tab.label}</span>
    </Link>;
}
