import type { Metadata } from "next";
import { MenuView } from "@/features/nutrition";

export const metadata: Metadata = { title: "Cardápio semanal" };

export const instant = false;

export default function MenuPage() {
  return <MenuView />;
}
