import { eventApi as api } from "@/lib/events";
import { KitchenProfile, StageDetail, World, WorldCheck, WorldDraft, WorldSummary } from "@/lib/reise";

export type WorldAnswer = { id: string; question: string; answer: string | string[]; profile: "equipment" | null; options: string[] };
export type ProfileInput = Pick<KitchenProfile, "allergies" | "dislikes" | "equipment" | "missing_equipment">;

/** Alle Aufrufe der Reise ans Backend (siehe backend/app/reise.py). */
export const reiseApi = {
    profile: () => api<KitchenProfile>("/reise/profile"),
    saveProfile: (body: ProfileInput) => api<KitchenProfile>("/reise/profile", { method: "PUT", body }),
    worlds: () => api<WorldSummary[]>("/reise/worlds"),
    world: (id: string) => api<World>(`/reise/worlds/${id}`),
    checkWorld: (text: string) => api<WorldCheck>("/reise/worlds/check", { method: "POST", body: { text } }),
    createWorld: (body: { text: string; world: WorldDraft; answers: WorldAnswer[] }) => api<WorldSummary>("/reise/worlds", { method: "POST", body }),
    deleteWorld: (id: string) => api<void>(`/reise/worlds/${id}`, { method: "DELETE" }),
    retryPlanning: (id: string) => api<WorldSummary>(`/reise/worlds/${id}/plan`, { method: "POST" }),
    stage: (id: string) => api<StageDetail>(`/reise/stages/${id}`),
    generate: (id: string) => api<{ phase: string }>(`/reise/stages/${id}/generate`, { method: "POST" }),
    complete: (id: string) => api<{ first_time: boolean; planning: boolean }>(`/reise/stages/${id}/complete`, { method: "POST" }),
    save: (id: string) => api<{ id: string; already_saved: boolean }>(`/reise/stages/${id}/save`, { method: "POST" }),
};
