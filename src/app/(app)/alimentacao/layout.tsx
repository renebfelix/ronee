import type { ReactNode } from "react";
import { NutritionDataProvider } from "@/features/nutrition";

export const instant = false;

export default function NutritionLayout({ children }: { children: ReactNode }) {
  return <NutritionDataProvider>{children}</NutritionDataProvider>;
}
