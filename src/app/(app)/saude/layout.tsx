import type { ReactNode } from "react";
import { SleepDataProvider } from "@/features/sleep";

export const instant = false;

export default function HealthLayout({ children }: { children: ReactNode }) {
  return <SleepDataProvider>{children}</SleepDataProvider>;
}
