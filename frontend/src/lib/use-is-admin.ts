import { useEffect, useState } from "react";

import { apiUrl, getToken, send } from "@/lib/api";

/** Ob die angemeldete Person Events planen darf. Nur für die Anzeige, das Backend prüft selbst. */
export function useIsAdmin() {
    const [isAdmin, setIsAdmin] = useState(false);
    useEffect(() => {
        send(`${apiUrl}/auth/me`, { headers: { Authorization: `Bearer ${getToken()}` } }).then((response) => response.json()).then((me) => setIsAdmin(Boolean(me.is_admin))).catch(() => undefined);
    }, []);
    return isAdmin;
}
