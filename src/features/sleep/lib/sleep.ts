import { addDays, parseDate, today, weekday } from "@/features/calendar/lib/dates";
import type { Mood, Night } from "./types";

/** Hábitos que podem influenciar o sono (marcados em cada noite). */
export const HABITS: { key: string; label: string }[] = [
  { key: "caffeine", label: "Cafeína depois das 16h" },
  { key: "alcohol", label: "Álcool" },
  { key: "workout", label: "Treino" },
  { key: "screens", label: "Tela antes de dormir" },
  { key: "heavyMeal", label: "Refeição pesada à noite" },
  { key: "stress", label: "Estresse" },
  { key: "nap", label: "Cochilo durante o dia" },
  { key: "medication", label: "Medicamento" },
];
export const HABIT_LABEL: Record<string, string> = Object.fromEntries(HABITS.map((h) => [h.key, h.label]));

export const MOOD_LABEL: Record<Mood, string> = { rested: "Descansado", ok: "Normal", tired: "Cansado" };

export const QUALITY_LABEL = ["", "Péssima", "Ruim", "Regular", "Boa", "Ótima"];

const pad = (n: number) => String(n).padStart(2, "0");

/** "YYYY-MM-DDTHH:MM" → Date local. */
export function parseDateTime(v: string) {
  const [d, t = "00:00"] = v.split("T");
  const date = parseDate(d);
  const [h, m] = t.split(":").map(Number);
  date.setHours(h, m, 0, 0);
  return date;
}

export function toDateTime(d: Date) {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export const nowDateTime = () => toDateTime(new Date());

export function minutesBetween(a: string, b: string) {
  return Math.round((parseDateTime(b).getTime() - parseDateTime(a).getTime()) / 60_000);
}

/** Tempo na cama, tempo dormindo e eficiência (dormindo ÷ na cama). */
export function nightStats(n: Pick<Night, "bedTime" | "wakeTime" | "latencyMin" | "awakeMin">) {
  const inBed = Math.max(0, minutesBetween(n.bedTime, n.wakeTime));
  const asleep = Math.max(0, inBed - (n.latencyMin || 0) - (n.awakeMin || 0));
  return { inBed, asleep, efficiency: inBed > 0 ? asleep / inBed : 0 };
}

/** 450 → "7h30" */
export function formatDuration(min: number) {
  const m = Math.round(Math.abs(min));
  const h = Math.floor(m / 60);
  const r = m % 60;
  const s = h === 0 ? `${r} min` : r === 0 ? `${h}h` : `${h}h${pad(r)}`;
  return min < 0 ? `-${s}` : s;
}

export const timeOf = (v: string) => v.slice(11, 16);

/**
 * Horário do dia em minutos num eixo que começa ao meio-dia (12:00 = 0, 00:00 = 720), para que
 * deitar às 23:30 e à 00:30 fiquem próximos na média e no desvio.
 */
export function clockFromNoon(v: string) {
  const [h, m] = timeOf(v).split(":").map(Number);
  return (((h - 12 + 24) % 24) * 60 + m) % 1440;
}

export function clockFromNoonLabel(min: number) {
  const total = (Math.round(min) + 720) % 1440;
  return `${pad(Math.floor(total / 60))}:${pad(total % 60)}`;
}

export function mean(xs: number[]) {
  return xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : 0;
}

export function stdDev(xs: number[]) {
  if (xs.length < 2) return 0;
  const m = mean(xs);
  return Math.sqrt(mean(xs.map((x) => (x - m) ** 2)));
}

/** Noites cujo dia de acordar está entre `start` e `end` (inclusive). */
export function nightsBetween(nights: Night[], start: string, end: string) {
  return nights.filter((n) => n.id >= start && n.id <= end);
}

/** Últimos `days` dias terminando hoje: [início, fim]. */
export function lastDays(days: number): [string, string] {
  const end = today();
  return [addDays(end, -(days - 1)), end];
}

/** Débito de sono: soma do que faltou para a meta nas noites registradas (o que passou não compensa). */
export function sleepDebt(nights: Night[], goalHours: number) {
  const goal = goalHours * 60;
  return nights.reduce((s, n) => s + Math.max(0, goal - nightStats(n).asleep), 0);
}

/** Fim de semana = acordou no sábado ou domingo. */
export const isWeekendNight = (n: Night) => [0, 6].includes(weekday(n.id));

/**
 * Jet lag social: diferença entre o ponto médio do sono no fim de semana e nos dias úteis (minutos).
 * null quando não há noites dos dois tipos.
 */
export function socialJetLag(nights: Night[]) {
  const mid = (n: Night) => clockFromNoon(n.bedTime) + nightStats(n).inBed / 2;
  const we = nights.filter(isWeekendNight).map(mid);
  const wd = nights.filter((n) => !isWeekendNight(n)).map(mid);
  if (!we.length || !wd.length) return null;
  return mean(we) - mean(wd);
}

export function shortDay(date: string) {
  const d = parseDate(date);
  return `${pad(d.getDate())}/${pad(d.getMonth() + 1)}`;
}
