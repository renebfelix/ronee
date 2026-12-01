import { Coffee, Cookie, Moon, Sun, type LucideIcon } from "lucide-react";
import { addDays, parseDate, today, weekday } from "@/features/calendar/lib/dates";
import type { Meal, MealType } from "./types";

export const MEAL_TYPES: MealType[] = ["breakfast", "lunch", "dinner", "snack"];

export const MEAL_LABEL: Record<MealType, string> = {
  breakfast: "Café da manhã",
  lunch: "Almoço",
  dinner: "Jantar",
  snack: "Lanches",
};

export const MEAL_ICON: Record<MealType, LucideIcon> = {
  breakfast: Coffee,
  lunch: Sun,
  dinner: Moon,
  snack: Cookie,
};

/** Cor de cada refeição (variáveis do tema, funcionam no claro e no escuro). */
export const MEAL_COLOR: Record<MealType, string> = {
  breakfast: "var(--color-warning)",
  lunch: "var(--color-success)",
  dinner: "var(--color-primary)",
  snack: "var(--color-info)",
};

const pad = (n: number) => String(n).padStart(2, "0");

export function nowTime() {
  const d = new Date();
  return `${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

/** Refeição mais provável para um horário (usada como padrão ao registrar). */
export function mealTypeForTime(time: string): MealType {
  const h = Number(time.slice(0, 2));
  if (h >= 5 && h < 11) return "breakfast";
  if (h >= 11 && h < 15) return "lunch";
  if (h >= 18 && h < 23) return "dinner";
  return "snack";
}

/** Horário sugerido para cada refeição quando o registro não é de agora. */
export const DEFAULT_TIME: Record<MealType, string> = {
  breakfast: "07:30",
  lunch: "12:30",
  dinner: "19:30",
  snack: "16:00",
};

export function compareMeals(a: Meal, b: Meal) {
  return a.time.localeCompare(b.time) || a.createdAt - b.createdAt;
}

/** Segunda-feira da semana da data. */
export function weekStart(date: string) {
  return addDays(date, -((weekday(date) + 6) % 7));
}

export function weekDays(start: string) {
  return Array.from({ length: 7 }, (_, i) => addDays(start, i));
}

export function weekRangeLabel(start: string) {
  const end = addDays(start, 6);
  const fmt = (d: string, opts: Intl.DateTimeFormatOptions) => parseDate(d).toLocaleDateString("pt-BR", opts);
  const sameMonth = start.slice(0, 7) === end.slice(0, 7);
  return sameMonth
    ? `${fmt(start, { day: "numeric" })} a ${fmt(end, { day: "numeric", month: "long" })}`
    : `${fmt(start, { day: "numeric", month: "short" })} a ${fmt(end, { day: "numeric", month: "short" })}`;
}

export function dayHeader(date: string) {
  const d = parseDate(date);
  const wd = d.toLocaleDateString("pt-BR", { weekday: "short" }).replace(".", "");
  return { weekday: wd.charAt(0).toUpperCase() + wd.slice(1), day: d.getDate(), isToday: date === today() };
}

/** "1.250 ml" / "1,5 L" */
export function formatMl(ml: number) {
  return ml >= 1000 && ml % 100 === 0
    ? `${(ml / 1000).toLocaleString("pt-BR", { maximumFractionDigits: 1 })} L`
    : `${ml.toLocaleString("pt-BR")} ml`;
}

export function itemsLabel(meal: Meal) {
  return meal.items.map((i) => (i.portion ? `${i.name} (${i.portion})` : i.name)).join(", ");
}
