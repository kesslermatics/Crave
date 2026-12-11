"use client";

import Link from "next/link";
import { ReactNode } from "react";
import { motion } from "framer-motion";
import { Check, ShoppingBasket } from "lucide-react";

import { toastActionClass } from "@/components/toast";
import { success, tick } from "@/lib/haptics";
import { addShoppingItems, onShoppingList, useShoppingList, type ShoppingDraft } from "@/lib/shopping-list";

/** Einzelne Zutaten auf die Einkaufsliste legen (ohne KI, sofort) und wissen, welche für dieses Rezept schon draufstehen.
 *  source: der Name, unter dem die Liste die Zutat führt („für Tiramisu“). notify: der Toast der Seite. */
export function useIngredientCart(source: string, notify: (message: string, action?: ReactNode) => void) {
    const items = useShoppingList();
    const has = (name: string) => onShoppingList(items, name, source);

    /** label: wie die Liste die Quelle nennt, falls anders als source (z. B. mit Portionsangabe „Tiramisu (4 P.)“). */
    function add(drafts: ShoppingDraft[], label = source) {
        const view = <Link href="/einkaufsliste" className={toastActionClass}>Ansehen</Link>;
        const fresh = drafts.filter((draft) => !has(draft.name));
        if (!fresh.length) {
            tick();
            notify(drafts.length === 1 ? "Steht schon auf der Liste" : "Steht schon alles auf der Liste", view);
            return;
        }
        const { added, merged } = addShoppingItems(fresh, label);
        success();
        const count = added + merged;
        notify(fresh.length === 1 ? `${fresh[0].name} auf der Liste` : `${count} Zutaten auf der Liste${merged ? ` · ${merged} zusammengefasst` : ""}`, view);
    }

    return { has, add };
}

/** Das Wagen-Symbol rechts neben einer Zutat; ein Häkchen, sobald sie auf der Liste steht. */
export function CartButton({ name, active, onClick, className }: { name: string; active: boolean; onClick: () => void; className: string }) {
    return <button type="button" onClick={onClick} aria-label={active ? `${name} steht auf der Einkaufsliste` : `${name} auf die Einkaufsliste`} className={className}>
        <motion.span key={String(active)} initial={active ? { scale: 0.4 } : false} animate={{ scale: 1 }} transition={{ type: "spring", stiffness: 600, damping: 22 }} className="grid">
            {active ? <Check size={17} strokeWidth={2.5} aria-hidden="true" /> : <ShoppingBasket size={17} aria-hidden="true" />}
        </motion.span>
    </button>;
}
