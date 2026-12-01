import type { Metadata } from "next";
import { MenuSettingsView } from "@/features/settings";

export const metadata: Metadata = { title: "Menu" };

export const instant = false;

export default function MenuSettingsPage() {
  return <MenuSettingsView />;
}
