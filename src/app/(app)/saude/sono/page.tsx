import type { Metadata } from "next";
import { SleepView } from "@/features/sleep";

export const metadata: Metadata = { title: "Sono" };

export const instant = false;

export default function SleepPage() {
  return <SleepView />;
}
