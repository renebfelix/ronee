import { redirect } from "next/navigation";

// "/alimentacao" abre a página principal do módulo.
export default function NutritionPage() {
  redirect("/alimentacao/diario");
}
