import { redirect } from "next/navigation";

// "/configuracoes" abre a página principal do módulo.
export default function SettingsPage() {
  redirect("/configuracoes/conta");
}
