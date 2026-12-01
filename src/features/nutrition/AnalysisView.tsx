"use client";

import { useMemo, useState, type CSSProperties } from "react";
import { ChartColumn, ChartPie, Clock, GlassWater } from "lucide-react";
import { Bar, BarChart, CartesianGrid, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { PageHeader } from "@/components/layout";
import { EmptyState } from "@/components/ui";
import { getNavSubItem } from "@/config/navigation";
import { Segmented } from "@/features/finance/components/kit";
import { addDays, parseDate, today } from "@/features/calendar/lib/dates";
import { useNutrition } from "./data/NutritionDataProvider";
import { MEAL_COLOR, MEAL_LABEL, MEAL_TYPES, formatMl } from "./lib/nutrition";
import type { MealType } from "./lib/types";
import styles from "./components/Nutrition.module.scss";

type Period = "7" | "30" | "90";
type Metric = "meals" | "items";

const AXIS = { stroke: "var(--color-text-subtle)", fontSize: 12 } as const;
const TOOLTIP = {
  contentStyle: {
    background: "var(--color-surface)",
    border: "1px solid var(--color-border)",
    borderRadius: 12,
    color: "var(--color-text)",
  },
  cursor: { fill: "var(--color-surface-2)" },
} as const;

const pad = (n: number) => String(n).padStart(2, "0");
const toMinutes = (t: string) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5));
const fromMinutes = (m: number) => `${pad(Math.floor(m / 60) % 24)}:${pad(Math.round(m % 60))}`;

export function AnalysisView() {
  const n = useNutrition();
  const { label, icon } = getNavSubItem("nutrition-analysis");
  const [period, setPeriod] = useState<Period>("30");
  const [metric, setMetric] = useState<Metric>("meals");

  const end = today();
  const days = Number(period);
  const start = addDays(end, -(days - 1));

  const data = useMemo(() => {
    const meals = n.meals.filter((m) => m.date >= start && m.date <= end);
    const weight = (items: number) => (metric === "meals" ? 1 : items);

    // Por hora do dia, empilhado por refeição.
    const hours = Array.from({ length: 24 }, (_, h) => ({
      hour: `${h}h`,
      h,
      breakfast: 0,
      lunch: 0,
      dinner: 0,
      snack: 0,
    }));
    const byType: Record<MealType, { count: number; minutes: number[] }> = {
      breakfast: { count: 0, minutes: [] },
      lunch: { count: 0, minutes: [] },
      dinner: { count: 0, minutes: [] },
      snack: { count: 0, minutes: [] },
    };
    meals.forEach((m) => {
      const w = weight(m.items.length);
      hours[Number(m.time.slice(0, 2))][m.type] += w;
      byType[m.type].count += w;
      byType[m.type].minutes.push(toMinutes(m.time));
    });
    const totals = hours.map((x) => x.breakfast + x.lunch + x.dinner + x.snack);
    const total = totals.reduce((a, b) => a + b, 0);
    const peak = total > 0 ? totals.indexOf(Math.max(...totals)) : -1;
    const peakType = peak >= 0 ? MEAL_TYPES.reduce((a, b) => (hours[peak][b] > hours[peak][a] ? b : a)) : null;

    // Recorta o gráfico às horas com registros (com 1h de folga), mantendo pelo menos 6h–22h.
    const used = totals.map((v, i) => (v > 0 ? i : -1)).filter((i) => i >= 0);
    const from = Math.max(0, Math.min(6, (used[0] ?? 6) - 1));
    const to = Math.min(23, Math.max(22, (used[used.length - 1] ?? 22) + 1));

    const shares = MEAL_TYPES.map((t) => {
      const mins = byType[t].minutes;
      const avg = mins.length ? mins.reduce((a, b) => a + b, 0) / mins.length : null;
      return { type: t, value: byType[t].count, pct: total > 0 ? (byType[t].count / total) * 100 : 0, avg: avg === null ? null : fromMinutes(avg) };
    });

    const daysWithMeals = new Set(meals.map((m) => m.date)).size;

    const water = Array.from({ length: days }, (_, i) => {
      const date = addDays(start, i);
      const d = parseDate(date);
      return { date, label: `${pad(d.getDate())}/${pad(d.getMonth() + 1)}`, ml: n.waterByDate[date]?.ml ?? 0 };
    });
    const waterDays = water.filter((w) => w.ml > 0);
    const waterAvg = waterDays.length ? waterDays.reduce((s, w) => s + w.ml, 0) / waterDays.length : 0;
    const goalHits = water.filter((w) => w.ml >= n.settings.waterGoalMl).length;

    return { meals, hours: hours.slice(from, to + 1), total, peak, peakType, shares, daysWithMeals, water, waterAvg, goalHits };
  }, [n.meals, n.waterByDate, n.settings.waterGoalMl, start, end, days, metric]);

  const unit = metric === "meals" ? "refeições" : "alimentos";

  return (
    <>
      <PageHeader icon={icon} title={label} description="Em que momento do dia você mais come e como anda a hidratação." />

      <div className={styles.toolbar}>
        <Segmented
          label="Período"
          value={period}
          onChange={setPeriod}
          options={[
            { value: "7", label: "7 dias" },
            { value: "30", label: "30 dias" },
            { value: "90", label: "90 dias" },
          ]}
        />
        <Segmented
          label="Contar"
          value={metric}
          onChange={setMetric}
          options={[
            { value: "meals", label: "Refeições" },
            { value: "items", label: "Alimentos" },
          ]}
        />
      </div>

      <div className={styles.kpis}>
        <div className={styles.kpi}>
          <span>Refeições registradas</span>
          <strong>{data.meals.length}</strong>
          <small>
            em {data.daysWithMeals} de {days} dias
          </small>
        </div>
        <div className={styles.kpi}>
          <span>Média por dia registrado</span>
          <strong>{data.daysWithMeals ? (data.meals.length / data.daysWithMeals).toLocaleString("pt-BR", { maximumFractionDigits: 1 }) : "–"}</strong>
          <small>refeições</small>
        </div>
        <div className={styles.kpi}>
          <span>Horário de pico</span>
          <strong>{data.peak >= 0 ? `${data.peak}h–${data.peak + 1}h` : "–"}</strong>
          <small>{data.peakType ? `principalmente ${MEAL_LABEL[data.peakType].toLowerCase()}` : "sem registros"}</small>
        </div>
        <div className={styles.kpi}>
          <span>Água (média por dia)</span>
          <strong>{data.waterAvg ? formatMl(Math.round(data.waterAvg / 10) * 10) : "–"}</strong>
          <small>
            meta batida em {data.goalHits} de {days} dias
          </small>
        </div>
      </div>

      {data.meals.length === 0 ? (
        <EmptyState icon={ChartColumn} title="Sem refeições no período" description="Registre refeições no Diário para ver a distribuição." />
      ) : (
        <div className={styles.charts}>
          <section className={styles.chartCard}>
            <h2 className={styles.chartTitle}>
              <Clock size={18} aria-hidden /> {unit[0].toUpperCase() + unit.slice(1)} por hora do dia
            </h2>
            <div className={styles.chartBox}>
              <ResponsiveContainer>
                <BarChart data={data.hours} margin={{ left: -20, right: 4, top: 4 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="var(--color-border)" vertical={false} />
                  <XAxis dataKey="hour" {...AXIS} interval="preserveStartEnd" />
                  <YAxis {...AXIS} allowDecimals={false} />
                  <Tooltip {...TOOLTIP} />
                  {MEAL_TYPES.map((t, i) => (
                    <Bar
                      key={t}
                      dataKey={t}
                      name={MEAL_LABEL[t]}
                      stackId="a"
                      fill={MEAL_COLOR[t]}
                      radius={i === MEAL_TYPES.length - 1 ? [4, 4, 0, 0] : 0}
                    />
                  ))}
                </BarChart>
              </ResponsiveContainer>
            </div>
            <div className={styles.legend}>
              {MEAL_TYPES.map((t) => (
                <span key={t} style={{ "--meal": MEAL_COLOR[t] } as CSSProperties}>
                  <span className={styles.dot} aria-hidden /> {MEAL_LABEL[t]}
                </span>
              ))}
            </div>
          </section>

          <section className={styles.chartCard}>
            <h2 className={styles.chartTitle}>
              <ChartPie size={18} aria-hidden /> Distribuição por refeição
            </h2>
            <div className={styles.shares}>
              {data.shares.map((s) => (
                <div key={s.type} className={styles.share} style={{ "--meal": MEAL_COLOR[s.type] } as CSSProperties}>
                  <div className={styles.shareHead}>
                    <span className={styles.dot} aria-hidden />
                    <span>{MEAL_LABEL[s.type]}</span>
                    {s.avg && <em>em média às {s.avg}</em>}
                    <strong>{Math.round(s.pct)}%</strong>
                  </div>
                  <div className={styles.shareTrack} role="img" aria-label={`${MEAL_LABEL[s.type]}: ${s.value} ${unit}`}>
                    <span style={{ width: `${s.pct}%` }} />
                  </div>
                  <span className={styles.muted} style={{ fontSize: "0.75rem" }}>
                    {s.value} {unit}
                  </span>
                </div>
              ))}
            </div>
          </section>
        </div>
      )}

      <div className={styles.charts} style={{ marginTop: 16 }}>
        <section className={`${styles.chartCard} ${styles.chartWide}`}>
          <h2 className={styles.chartTitle}>
            <GlassWater size={18} aria-hidden /> Água por dia
          </h2>
          <div className={styles.chartBox}>
            <ResponsiveContainer>
              <BarChart data={data.water} margin={{ left: -8, right: 4, top: 8 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="var(--color-border)" vertical={false} />
                <XAxis dataKey="label" {...AXIS} interval="preserveStartEnd" minTickGap={16} />
                <YAxis {...AXIS} tickFormatter={(v: number) => (v >= 1000 ? `${v / 1000}L` : `${v}`)} />
                <Tooltip {...TOOLTIP} formatter={(v) => [formatMl(Number(v)), "Água"]} />
                <ReferenceLine y={n.settings.waterGoalMl} stroke="var(--color-success)" strokeDasharray="6 4" label={{ value: "meta", position: "insideTopRight", fill: "var(--color-success)", fontSize: 12 }} />
                <Bar dataKey="ml" name="Água" fill="var(--color-info)" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </section>
      </div>
    </>
  );
}
