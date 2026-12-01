import type { Metadata } from "next";
import { DiaryView } from "@/features/nutrition";

export const metadata: Metadata = { title: "Diário alimentar" };

export const instant = false;

export default function DiaryPage() {
  return <DiaryView />;
}
