import type { Metadata } from "next";
import { RecipesView } from "@/features/nutrition";

export const metadata: Metadata = { title: "Receitas" };

export const instant = false;

export default function RecipesPage() {
  return <RecipesView />;
}
