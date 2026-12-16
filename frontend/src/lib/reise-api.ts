import { IngredientPage, Pantry } from "@/lib/enthuellung";
import { eventApi as api } from "@/lib/events";
import { AttemptDetail, ChatMessage, Cookbook, DishCard, Empire, ExtraIdea, EmpireStation, ExamInfo, GuestbookEntry, KitchenProfile, Lexicon, RestaurantDetail, School, ShowChat, SkillKey, SkinKey, StageDetail, Street, VisitKey, VisitResult, World, WorldCheck, WorldDraft, WorldLimits, WorldSummary } from "@/lib/reise";

export type WorldAnswer = { id: string; question: string; answer: string | string[]; profile: "equipment" | null; options: string[] };
export type ProfileInput = Pick<KitchenProfile, "allergies" | "dislikes" | "equipment" | "missing_equipment" | "chef">;
/** Abgabe: Foto vom fertigen Gericht, bis zu zwei Zwischenfotos (in Prüfungen Pflicht) und die Selbsteinschätzung.
 *  second_photo: der zweite Gang der Meisterprüfung. visit_photos und explanation: was ein angekündigter Besuch
 *  verlangt (Kontrollfotos, die Antwort an den Kochschüler). */
export type SubmissionInput = {
    photo: string; step_photos: string[]; second_photo?: string | null; visit_photos?: string[]; explanation?: string;
    check: { taste: number; scales: { label: string; value: string }[]; minutes: number | null; issue: string };
};
/** first_time: Die Station war die aktuelle und ist jetzt erledigt. exam: Prüfung – was weitergeht, entscheidet erst die Jury. */
export type SubmitResult = { attempt_id: string; first_time: boolean; exam: boolean };

/** Alle Aufrufe der Reise ans Backend (siehe backend/app/reise.py). */
export const reiseApi = {
    profile: () => api<KitchenProfile>("/reise/profile"),
    saveProfile: (body: ProfileInput) => api<KitchenProfile>("/reise/profile", { method: "PUT", body }),
    /** Muskat: ein Tutorial ist gesehen (oder übersprungen) – bzw. soll beim nächsten Mal nochmal kommen. */
    seeTutorial: (key: string) => api<void>(`/reise/tutorials/${key}`, { method: "POST" }),
    replayTutorial: (key: string) => api<void>(`/reise/tutorials/${key}`, { method: "DELETE" }),
    worlds: () => api<WorldSummary[]>("/reise/worlds"),
    world: (id: string) => api<World>(`/reise/worlds/${id}`),
    checkWorld: (text: string) => api<WorldCheck>("/reise/worlds/check", { method: "POST", body: { text } }),
    createWorld: (body: { text: string; world: WorldDraft; answers: WorldAnswer[] }) => api<WorldSummary>("/reise/worlds", { method: "POST", body }),
    deleteWorld: (id: string) => api<void>(`/reise/worlds/${id}`, { method: "DELETE" }),
    retryPlanning: (id: string) => api<WorldSummary>(`/reise/worlds/${id}/plan`, { method: "POST" }),
    stage: (id: string) => api<StageDetail>(`/reise/stages/${id}`),
    /** waiting: Der Kühlschrank-Check wartet auf das Foto vom Kühlschrank (fridge) oder aufs Überspringen (skip). */
    generate: (id: string, body?: { fridge?: string; skip?: boolean }) => api<{ phase: string; waiting?: boolean }>(`/reise/stages/${id}/generate`, { method: "POST", body }),
    submit: (id: string, body: SubmissionInput) => api<SubmitResult>(`/reise/stages/${id}/submit`, { method: "POST", body }),
    attempt: (id: string) => api<AttemptDetail>(`/reise/attempts/${id}`),
    rejudge: (id: string) => api<AttemptDetail>(`/reise/attempts/${id}/judge`, { method: "POST" }),
    /** Theorie: eine Antwort pro Frage, sofort aufgelöst, danach nicht mehr änderbar. */
    answer: (id: string, question: number, choice: number) => api<ExamInfo>(`/reise/stages/${id}/answer`, { method: "POST", body: { question, choice } }),
    /** Große Prüfungen: den Plan einmal abgeben. */
    plan: (id: string, plan: string) => api<ExamInfo>(`/reise/stages/${id}/plan`, { method: "POST", body: { plan } }),
    save: (id: string) => api<{ id: string; already_saved: boolean }>(`/reise/stages/${id}/save`, { method: "POST" }),
    /** Wunsch-Station: Die KI passt das Gericht in die Welt ein (oder sagt, warum es nicht passt) und gibt die Welt zurück.
     *  extra: ein Wunsch über die freien hinaus, bezahlt mit Safran (erst, wenn er passt). */
    wish: (worldId: string, text: string, extra = false) => api<World>(`/reise/worlds/${worldId}/wish`, { method: "POST", body: { text, extra } }),
    /** Welt-Thema: Die KI prüft, ob es zur Welt passt (sonst Fehler mit Begründung), und gibt die Welt zurück. */
    setTheme: (worldId: string, text: string) => api<World>(`/reise/worlds/${worldId}/theme`, { method: "PUT", body: { text } }),
    /** Umstände der Welt in eigenen Worten (leer: herausnehmen). */
    setCircumstances: (worldId: string, text: string) => api<World>(`/reise/worlds/${worldId}/circumstances`, { method: "PUT", body: { text } }),
    /** Die Zahlen der Umstände von Hand: kcal von–bis, Protein mindestens, Minuten höchstens (ohne KI). */
    setLimits: (worldId: string, limits: WorldLimits) => api<World>(`/reise/worlds/${worldId}/limits`, { method: "PUT", body: { limits } }),
    /** Drei Vorschläge für eine Extra-Station aus dem, was weg muss (Text und/oder Kühlschrankfoto); exclude: schon gezeigte. */
    extraIdeas: (worldId: string, body: { text: string; photo?: string; exclude?: string[] }) =>
        api<{ have: string; ideas: ExtraIdea[] }>(`/reise/worlds/${worldId}/extra/ideas`, { method: "POST", body }),
    /** Eine offene Extra-Station entfernen (gekochte bleiben). */
    removeExtra: (stageId: string) => api<World>(`/reise/stages/${stageId}/extra`, { method: "DELETE" }),
    /** Der gewählte Vorschlag wird zur Extra-Station neben dem Pfad. */
    addExtra: (worldId: string, wish: string, idea: ExtraIdea) => api<World>(`/reise/worlds/${worldId}/extra`, { method: "POST", body: { wish, idea } }),
    clearTheme: (worldId: string) => api<World>(`/reise/worlds/${worldId}/theme`, { method: "DELETE" }),
    archive: (worldId: string, archived: boolean) => api<{ id: string; archived: boolean }>(`/reise/worlds/${worldId}/archive`, { method: "POST", body: { archived } }),
    /** Enthüllung: open (das Gericht ist enthüllt), learn (diese Zutat ist vorgestellt), done (alles gesehen oder übersprungen). */
    reveal: (id: string, step: "open" | "learn" | "done", key?: string) => api<void>(`/reise/stages/${id}/reveal`, { method: "POST", body: { step, key } }),
    pantry: () => api<Pantry>("/reise/ingredients"),
    ingredient: (key: string) => api<IngredientPage>(`/reise/ingredients/${encodeURIComponent(key)}`),
    lexicon: () => api<Lexicon>("/reise/lexicon"),
    /** Alle Besuche bisher, neueste zuerst (Gästebuch und Zeitungsarchiv). */
    guestbook: () => api<{ visits: GuestbookEntry[] }>("/reise/guestbook"),

    /* Phase 7: Safran und Laden. Alles, was Safran kostet, wird erst abgebucht, wenn es geklappt hat. */
    buySkin: (skin: SkinKey) => api<KitchenProfile>("/reise/shop/skins", { method: "POST", body: { skin } }),
    setSkin: (worldId: string, skin: SkinKey | null) => api<{ id: string; skin: SkinKey | null }>(`/reise/worlds/${worldId}/skin`, { method: "PUT", body: { skin } }),
    guests: () => api<{ guests: VisitKey[] }>("/reise/shop/guests"),
    invite: (guest: VisitKey) => api<KitchenProfile>("/reise/shop/invite", { method: "POST", body: { guest } }),
    training: (worldId: string, skill: SkillKey) => api<World>(`/reise/worlds/${worldId}/training`, { method: "POST", body: { skill } }),
    swap: (stageId: string) => api<World>(`/reise/stages/${stageId}/swap`, { method: "POST" }),
    joker: (stageId: string, question: number) => api<ExamInfo>(`/reise/stages/${stageId}/joker`, { method: "POST", body: { question } }),
    objection: (attemptId: string, text: string, photo?: string | null) => api<AttemptDetail & { saffron: number }>(`/reise/attempts/${attemptId}/objection`, { method: "POST", body: { text, photo: photo ?? null } }),
    review: (attemptId: string) => api<{ review: VisitResult; saffron: number }>(`/reise/attempts/${attemptId}/review`, { method: "POST" }),
    /** Den Kritiker ins Restaurant einladen: Er schreibt über den besten Versuch ohne Kritik; die Kritik hängt im Lokal. */
    /** Das Ereignis des Tages beantworten (0 oder 1); spent: was es aus der Kasse der Straße gekostet hat. */
    event: (choice: number) => api<Street & { spent: number }>("/reise/restaurants/event", { method: "POST", body: { choice } }),
    /** Der Brief des Inspektors ist gesehen (er erscheint einmal groß). */
    inspectionSeen: (id: string) => api<RestaurantDetail>(`/reise/restaurants/${id}/inspection/seen`, { method: "POST" }),
    /* Phase 9d: Einrichtung kaufen, Lieferant, Werbung, etwas fürs Team. spent: was es aus der Kasse der Straße gekostet hat. */
    buy: (id: string, key: string) => api<RestaurantDetail>(`/reise/restaurants/${id}/equipment`, { method: "POST", body: { key } }),
    setSupplier: (id: string, tier: number) => api<RestaurantDetail>(`/reise/restaurants/${id}/supplier`, { method: "PUT", body: { tier } }),
    ad: (id: string, key: string) => api<RestaurantDetail>(`/reise/restaurants/${id}/ad`, { method: "POST", body: { key } }),
    care: (id: string, key: string, action: "raise" | "off") => api<RestaurantDetail>(`/reise/restaurants/${id}/staff/${key}/care`, { method: "POST", body: { action } }),
    teamMeal: (id: string) => api<RestaurantDetail>(`/reise/restaurants/${id}/teamessen`, { method: "POST" }),
    /* Phase 9e: die Sammlung aller gekochten Gerichte und die Speisekarte (ohne das Signature-Gericht, das immer drauf ist). */
    cards: (id: string) => api<{ cards: DishCard[]; size: number; locked: Record<string, string> }>(`/reise/restaurants/${id}/cards`),
    develop: (id: string, idea: string, course: string) => api<RestaurantDetail>(`/reise/restaurants/${id}/testkueche`, { method: "POST", body: { idea, course } }),
    setMenu: (id: string, stageIds: string[]) => api<RestaurantDetail>(`/reise/restaurants/${id}/menu`, { method: "PUT", body: { stage_ids: stageIds } }),
    critic: (id: string) => api<RestaurantDetail & { saffron: number }>(`/reise/restaurants/${id}/critic`, { method: "POST" }),
    repaint: (worldId: string, target: "icon" | "landmark", hint: string, regionId?: string) =>
        api<World>(`/reise/worlds/${worldId}/repaint`, { method: "POST", body: { target, hint, region_id: regionId ?? null } }),
    /** Nach einem Abschluss: eine der vorgeschlagenen Spezialisierungen wählen; ihre Etappen und die nächste Region folgen im Hintergrund. */
    /** Neuer Zweig nach dem Lehrplan: ein Vorschlag (option) oder ein eigenes Spezialgebiet (text, die KI prüft es). */
    openBranch: (worldId: string, body: { option: number } | { text: string }) => api<World>(`/reise/worlds/${worldId}/branches`, { method: "POST", body }),
    /** Die Karte auf einen anderen Weg stellen: einen Zweig oder den Hauptweg (null). */
    switchBranch: (worldId: string, key: string | null) => api<World>(`/reise/worlds/${worldId}/branch`, { method: "PUT", body: { key } }),
    suggestions: (worldId: string) => api<World>(`/reise/worlds/${worldId}/suggestions`, { method: "POST" }),
    chat: (stageId: string, text: string, photo?: string | null) => api<{ chat: ChatMessage[] }>(`/reise/stages/${stageId}/chat`, { method: "POST", body: { text, photo: photo ?? null } }),

    /* Phase 9: Deine Straße (backend/app/restaurant.py). Jeder Aufruf bucht vorher die Stunden seit dem letzten. */
    street: () => api<Street>("/reise/restaurants"),
    openRestaurant: (stageId: string, district = "altstadt", flagship = false) => api<Street>("/reise/restaurants", { method: "POST", body: { stage_id: stageId, district, flagship } }),
    restaurant: (id: string) => api<RestaurantDetail>(`/reise/restaurants/${id}`),
    collect: (id: string) => api<RestaurantDetail>(`/reise/restaurants/${id}/collect`, { method: "POST" }),
    hire: (id: string, key: string) => api<RestaurantDetail>(`/reise/restaurants/${id}/hire`, { method: "POST", body: { key } }),
    fire: (id: string, key: string) => api<RestaurantDetail>(`/reise/restaurants/${id}/fire`, { method: "POST", body: { key } }),
    setPrice: (id: string, tier: number) => api<RestaurantDetail>(`/reise/restaurants/${id}/price`, { method: "PUT", body: { tier } }),
    upgrade: (id: string) => api<RestaurantDetail>(`/reise/restaurants/${id}/upgrade`, { method: "POST" }),

    /* Die Kochschule (backend/app/kochschule.py): Meisterkurse, bezahlt mit dem Geld der Straße. */
    school: () => api<School>("/reise/kochschule"),
    buyCourse: (key: string) => api<School & { spent: number }>(`/reise/kochschule/courses/${key}`, { method: "POST" }),
    replanCourse: (key: string) => api<School>(`/reise/kochschule/courses/${key}/plan`, { method: "POST" }),

    /* Phase 11: das Imperium (backend/app/imperium.py). spent: was es aus der Kasse der Straße gekostet hat. */
    empire: () => api<Empire>("/reise/imperium"),
    empireName: (name: string) => api<Empire>("/reise/imperium/name", { method: "PUT", body: { name } }),
    buyDistrict: (key: string) => api<Empire & { spent: number }>(`/reise/imperium/districts/${key}`, { method: "POST" }),
    promote: (district: string, key: string, policy: string) => api<Empire>(`/reise/imperium/districts/${district}/manager`, { method: "POST", body: { key, policy } }),
    setPolicy: (district: string, policy: string) => api<Empire>(`/reise/imperium/districts/${district}/manager`, { method: "PUT", body: { policy } }),
    dismiss: (district: string) => api<Empire>(`/reise/imperium/districts/${district}/manager`, { method: "DELETE" }),
    takeWish: (district: string) => api<Empire & { station: EmpireStation }>(`/reise/imperium/districts/${district}/wish`, { method: "POST" }),
    openFiliale: (restaurantId: string, district: string) => api<Empire & { spent: number; branch: string }>(`/reise/imperium/restaurants/${restaurantId}/branch`, { method: "POST", body: { district } }),
    collectAll: () => api<Empire & { collected: number; saffron_reward: number; saffron: number }>("/reise/imperium/collect", { method: "POST" }),
    buyTruck: () => api<Empire & { spent: number }>("/reise/imperium/trucks", { method: "POST" }),
    editTruck: (id: string, body: { name?: string; dishes?: string[]; route?: (string | null)[]; driver?: boolean }) => api<Empire>(`/reise/imperium/trucks/${id}`, { method: "PUT", body }),
    upgradeTruck: (id: string) => api<Empire & { spent: number }>(`/reise/imperium/trucks/${id}/upgrade`, { method: "POST" }),
    collectTruck: (id: string) => api<Empire & { collected: number; saffron_reward: number; saffron: number }>(`/reise/imperium/trucks/${id}/collect`, { method: "POST" }),
    enterFestival: () => api<Empire & { station: EmpireStation }>("/reise/imperium/festival", { method: "POST" }),
    buildProject: (key: string) => api<Empire & { spent: number }>(`/reise/imperium/projects/${key}`, { method: "POST" }),
    recordShow: (idea: string) => api<Empire & { station: EmpireStation }>("/reise/imperium/show", { method: "POST", body: { idea } }),
    showChat: (stageId: string) => api<ShowChat>(`/reise/imperium/show/${stageId}/chat`),
    printCookbook: (title: string) => api<Empire & { spent: number; book: string }>("/reise/imperium/cookbooks", { method: "POST", body: { title } }),
    cookbook: (id: string) => api<Cookbook>(`/reise/imperium/cookbooks/${id}`),
    startFinale: () => api<Empire & { station: EmpireStation }>("/reise/imperium/finale", { method: "POST" }),
    empireCards: () => api<{ cards: DishCard[] }>("/reise/imperium/cards"),
};
