import { CakeSlice, Coffee, CookingPot, CupSoda, LucideIcon, Martini, Soup, Wheat } from "lucide-react";

/** Rezeptkategorien (recipe_type aus backend/app/recipe_enums.py) – Reihenfolge = Reihenfolge in Liste und Editor. */
export type RecipeTypeInfo = {
    type: string;
    /** Einzahl, z. B. auf Karten: „Getränk“ */
    label: string;
    /** Mehrzahl für Überschriften und Filter: „Getränke“ */
    plural: string;
    /** Kurz für Chips */
    short: string;
    icon: LucideIcon;
};

export const RECIPE_TYPES: RecipeTypeInfo[] = [
    { type: "meal", label: "Mahlzeit", plural: "Mahlzeiten", short: "Mahlzeiten", icon: Soup },
    { type: "bowl", label: "Oats & Bowls", plural: "Oats & Bowls", short: "Oats & Bowls", icon: Wheat },
    { type: "baking", label: "Backen & Dessert", plural: "Backen & Desserts", short: "Backen", icon: CakeSlice },
    { type: "cafe", label: "Café", plural: "Café", short: "Café", icon: Coffee },
    { type: "drink", label: "Getränk", plural: "Getränke", short: "Getränke", icon: CupSoda },
    { type: "cocktail", label: "Cocktail", plural: "Cocktails", short: "Cocktails", icon: Martini },
    { type: "basic", label: "Grundrezept", plural: "Grundrezepte", short: "Grundrezepte", icon: CookingPot },
];

export const recipeTypeInfo = (type: string) => RECIPE_TYPES.find((item) => item.type === type) ?? RECIPE_TYPES[0];
