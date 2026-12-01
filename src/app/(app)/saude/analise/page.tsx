import type { Metadata } from "next";
import { SleepAnalysisView } from "@/features/sleep";

export const metadata: Metadata = { title: "Análise do sono" };

export const instant = false;

export default function SleepAnalysisPage() {
  return <SleepAnalysisView />;
}
