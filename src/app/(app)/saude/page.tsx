import { redirect } from "next/navigation";

// "/saude" abre a página principal do módulo.
export default function HealthPage() {
  redirect("/saude/sono");
}
