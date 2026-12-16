"use client";
/* eslint-disable @next/next/no-img-element -- die Fotos sind gespeicherte Data-URLs */

import { useEffect, useState } from "react";
import { Printer, Star } from "lucide-react";

import { Cookbook } from "@/lib/reise";
import { reiseApi } from "@/lib/reise-api";

/**
 * Das Kochbuch (Reise, Phase 11): die besten Gerichte der ganzen Reise auf Papier – ein Titelblatt, das Inhaltsverzeichnis
 * und pro Rezept eine Seite mit Foto, Punkten, Zutaten, Schritten, Tipps und dem Lob der Jury. „Als PDF speichern“ öffnet
 * den Druckdialog des Browsers; beim Drucken beginnt jedes Rezept auf einer neuen Seite.
 */
export function CookbookView({ id }: { id: string }) {
    const [book, setBook] = useState<Cookbook | null>(null);
    const [error, setError] = useState<string | null>(null);
    useEffect(() => { reiseApi.cookbook(id).then(setBook).catch((caught) => setError(caught instanceof Error ? caught.message : "Das Kochbuch lädt gerade nicht.")); }, [id]);
    if (!book) return <main className="grid min-h-screen place-items-center bg-[#f6efe0] px-6 text-center font-display text-xl text-[#2a1f14]">{error ?? "Das Kochbuch wird aufgeschlagen …"}</main>;
    const date = new Date(book.date).toLocaleDateString("de-DE", { day: "numeric", month: "long", year: "numeric" });
    return <main className="min-h-screen bg-[#e9e0cd] py-8 text-[#2a1f14] print:bg-white print:py-0">
        <div className="fixed top-4 right-4 z-10 print:hidden">
            <button type="button" onClick={() => window.print()} className="flex min-h-12 items-center gap-2 rounded-full bg-[#2a1f14] px-5 text-sm font-bold text-[#f6efe0] shadow-xl">
                <Printer size={17} aria-hidden="true" />Als PDF speichern
            </button>
        </div>
        <article className="mx-auto max-w-[46rem] bg-[#f6efe0] shadow-[0_30px_60px_-30px_rgba(0,0,0,0.5)] print:max-w-none print:shadow-none">
            <section className="flex min-h-[90vh] flex-col items-center justify-center px-10 py-20 text-center print:min-h-[95vh]">
                <p className="text-xs font-bold tracking-[0.3em] uppercase opacity-60">Kochbuch</p>
                <h1 className="mt-4 font-display text-5xl leading-tight font-bold">{book.title}</h1>
                <div className="my-8 h-px w-24 bg-[#2a1f14]/40" />
                <p className="font-display text-lg italic opacity-80">{book.recipes.length} Gerichte aus meiner Reise{book.group ? ` · ${book.group}` : ""}</p>
                <p className="mt-2 text-sm opacity-60">{date}</p>
            </section>
            <section className="break-before-page px-10 py-12">
                <h2 className="font-display text-3xl font-bold">Inhalt</h2>
                <ol className="mt-6 space-y-2">
                    {book.recipes.map((recipe, index) => <li key={`${recipe.title}-${index}`} className="flex items-baseline gap-3">
                        <span className="w-7 text-sm tabular-nums opacity-60">{index + 1}.</span>
                        <a href={`#rezept-${index}`} className="font-display text-lg">{recipe.title}</a>
                        <span className="flex-1 border-b border-dotted border-[#2a1f14]/30" />
                        <span className="text-sm tabular-nums opacity-70">{recipe.score ?? "–"} Punkte</span>
                    </li>)}
                </ol>
            </section>
            {book.recipes.map((recipe, index) => <section key={`${recipe.title}-${index}`} id={`rezept-${index}`} className="break-before-page border-t border-[#2a1f14]/10 px-10 py-12 print:border-0">
                <p className="text-xs font-bold tracking-[0.25em] uppercase opacity-55">{recipe.world}</p>
                <h2 className="mt-2 font-display text-[2.2rem] leading-tight font-bold">{recipe.emoji} {recipe.title}</h2>
                <p className="mt-2 flex items-center gap-1 text-sm">
                    {Array.from({ length: 3 }, (_, star) => <Star key={star} size={15} className={star < recipe.stars ? "fill-[#c98a12] text-[#c98a12]" : "text-[#2a1f14]/25"} aria-hidden="true" />)}
                    <span className="ml-1.5 opacity-70">{recipe.score} Punkte{recipe.date ? ` · gekocht am ${new Date(recipe.date).toLocaleDateString("de-DE")}` : ""}</span>
                </p>
                {recipe.photo && <img src={recipe.photo} alt={recipe.title} className="mt-5 aspect-[4/3] w-full rounded-sm object-cover" />}
                <p className="mt-5 font-display text-lg leading-relaxed italic opacity-85">{recipe.description}</p>
                <p className="mt-3 text-sm opacity-70">{[recipe.servings && `${recipe.servings} ${recipe.servings === 1 ? "Portion" : "Portionen"}`, recipe.minutes && `${recipe.minutes} Minuten`, recipe.kcal && `${recipe.kcal} kcal${recipe.protein ? ` und ${recipe.protein} g Protein` : ""} pro Portion`].filter(Boolean).join(" · ")}</p>
                <div className="mt-6 grid gap-8 sm:grid-cols-[1fr_1.6fr] print:grid-cols-[1fr_1.6fr]">
                    <div>
                        <h3 className="font-display text-xl font-bold">Zutaten</h3>
                        <ul className="mt-2 space-y-1.5 text-[15px] leading-6">{recipe.ingredients.map((item) => <li key={item} className="border-b border-[#2a1f14]/10 pb-1">{item}</li>)}</ul>
                    </div>
                    <div>
                        <h3 className="font-display text-xl font-bold">Zubereitung</h3>
                        <ol className="mt-2 space-y-3 text-[15px] leading-7">{recipe.steps.map((step, number) => <li key={number} className="flex gap-3"><span className="font-display text-lg font-bold opacity-60">{number + 1}</span><span>{step}</span></li>)}</ol>
                    </div>
                </div>
                {recipe.tips.length > 0 && <div className="mt-8 border-l-4 border-[#c98a12] pl-4">
                    <h3 className="font-display text-lg font-bold">Was ich dabei gelernt habe</h3>
                    {recipe.tips.map((tip) => <p key={tip} className="mt-1.5 text-[15px] leading-6">{tip}</p>)}
                </div>}
                {recipe.praise && <p className="mt-6 font-display text-[15px] italic opacity-75">„{recipe.praise}“ – die Jury</p>}
            </section>)}
        </article>
    </main>;
}
