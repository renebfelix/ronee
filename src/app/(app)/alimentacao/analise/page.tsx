import type { Metadata } from "next";
import { AnalysisView } from "@/features/nutrition";

export const metadata: Metadata = { title: "Análise da alimentação" };

export const instant = false;

export default function NutritionAnalysisPage() {
  return <AnalysisView />;
}
