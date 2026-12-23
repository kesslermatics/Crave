import { useEffect } from "react";

const DARK = "#15110d";

/** Statusleiste und Overscroll-Hintergrund im dunklen Reise-Look (PWA), solange die Seite offen ist. */
export function useDarkChrome() {
    useEffect(() => {
        const meta = document.querySelector<HTMLMetaElement>('meta[name="theme-color"]');
        const before = meta?.content;
        if (meta) meta.content = DARK;
        document.documentElement.style.backgroundColor = DARK;
        document.body.style.backgroundColor = DARK;
        return () => {
            if (meta && before) meta.content = before;
            document.documentElement.style.backgroundColor = "";
            document.body.style.backgroundColor = "";
        };
    }, []);
}
