import type { Metadata } from "next";
import { NotificationsSettingsView } from "@/features/settings";

export const metadata: Metadata = { title: "Notificações" };

export const instant = false;

export default function NotificationsSettingsPage() {
  return <NotificationsSettingsView />;
}
