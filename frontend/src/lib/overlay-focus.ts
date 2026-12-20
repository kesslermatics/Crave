import { RefObject, useEffect, useRef } from "react";

const FOCUSABLE = 'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

// Open overlays in stacking order: only the top one reacts to the keyboard.
const stack: symbol[] = [];

/**
 * The keyboard for an overlay (sheet, dialog): when it opens the focus moves into it, Tab stays
 * inside, Escape closes it, and when it closes the focus goes back to where it was. The element in
 * `ref` needs `tabIndex={-1}`.
 */
export function useOverlayFocus(ref: RefObject<HTMLElement | null>, onClose: () => void) {
    const closeRef = useRef(onClose);
    useEffect(() => { closeRef.current = onClose; }, [onClose]);

    useEffect(() => {
        const id = Symbol("overlay");
        stack.push(id);
        const previous = document.activeElement instanceof HTMLElement ? document.activeElement : null;
        const panel = ref.current;
        // An autofocused field inside keeps its focus.
        if (panel && !panel.contains(document.activeElement)) panel.focus({ preventScroll: true });
        const items = () => [...(panel?.querySelectorAll<HTMLElement>(FOCUSABLE) ?? [])];
        const onKeyDown = (event: KeyboardEvent) => {
            if (stack[stack.length - 1] !== id) return;
            if (event.key === "Escape") { event.preventDefault(); closeRef.current(); return; }
            if (event.key !== "Tab") return;
            const list = items();
            if (!list.length) { event.preventDefault(); return; }
            const first = list[0];
            const last = list[list.length - 1];
            if (event.shiftKey && (document.activeElement === first || document.activeElement === panel)) { event.preventDefault(); last.focus(); }
            else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
        };
        document.addEventListener("keydown", onKeyDown);
        return () => {
            document.removeEventListener("keydown", onKeyDown);
            const index = stack.indexOf(id);
            if (index >= 0) stack.splice(index, 1);
            if (previous?.isConnected) previous.focus({ preventScroll: true });
        };
    }, [ref]);
}
