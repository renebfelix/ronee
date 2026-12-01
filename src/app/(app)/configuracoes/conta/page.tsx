import type { Metadata } from "next";
import { AccountSettingsView } from "@/features/settings";

export const metadata: Metadata = { title: "Conta" };

export const instant = false;

export default function AccountSettingsPage() {
  return <AccountSettingsView />;
}
