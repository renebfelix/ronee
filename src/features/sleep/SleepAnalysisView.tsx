"use client";

import { useMemo, useState } from "react";
import { ChartColumn, Clock, ListChecks } from "lucide-react";
import { Bar, BarChart, CartesianGrid, Cell, Legend, Line, LineChart, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { PageHeader } from "@/components/layout";
import { EmptyState } from "@/components/ui";
import { getNavSubItem } from "@/config/navigation";
import { Segmented } from "@/features/finance/components/kit";
import { addDays } from "@/features/calendar/lib/dates";
import { cn } from "@/lib/utils/cn";
import { useSleep } from "./data/SleepDataProvider";
import {
  HABITS,
  clockFromNoon,
  clockFromNoonLabel,
  formatDuration,
  lastDays,
  mean,
  nightStats,
  nightsBetween,
  shortDay,
  sleepDebt,
  socialJetLag,
  stdDev,
} from "./lib/sleep";
import { AXIS, TOOLTIP, regularityTone } from "./SleepView";
import styles from "./components/Sleep.module.scss";

type Period = "7" | "30" | "90";

/** "23:00" → minutos a partir do meio-dia (mesmo eixo de `clockFromNoon`). */
const targetFromNoon = (t: string) => clockFromNoon(`2000-01-01T${t}`);

export function SleepAnalysisView() {
  const s = useSleep();
  const { label, icon } = getNavSubItem("health-analysis");
  const [period, setPeriod] = useState<Period>("30");
  const days = Number(period);
  const goalMin = s.settings.goalHours * 60;

  const data = useMemo(() => {
    const [start, end] = lastDays(days);
    const nights = nightsBetween(s.nights, start, end);
    const stats = nights.map((n) => ({ n, ...nightStats(n) }));

    const series = Array.from({ length: days }, (_, i) => {
      const date = addDays(start, i);
      const n = s.nightsById[date];
      const st = n ? nightStats(n) : null;
      return {
        date,
        label: shortDay(date),
        hours: st ? Math.round((st.asleep / 60) * 10) / 10 : null,
        bed: n ? clockFromNoon(n.bedTime) : null,
        wake: n ? clockFromNoon(n.wakeTime) : null,
      };
    });

    // Hábitos: média de sono e de qualidade nas noites com e sem cada um.
    const habits = HABITS.map((h) => {
      const withH = stats.filter((x) => x.n.tags.includes(h.key));
      const without = stats.filter((x) => !x.n.tags.includes(h.key));
      const delta = withH.length && without.length ? mean(withH.map((x) => x.asleep)) - mean(without.map((x) => x.asleep)) : null;
      const qDelta = withH.length && without.length ? mean(withH.map((x) => x.n.quality)) - mean(without.map((x) => x.n.quality)) : null;
      return { ...h, count: withH.length, delta, qDelta };
    })
      .filter((h) => h.count >= 2 && h.delta !== null)
      .sort((a, b) => Math.abs(b.delta!) - Math.abs(a.delta!));

    return {
      count: nights.length,
      avg: stats.length ? mean(stats.map((x) => x.asleep)) : null,
      eff: stats.length ? mean(stats.map((x) => x.efficiency)) : null,
      quality: stats.length ? mean(nights.map((n) => n.quality)) : null,
      debt: sleepDebt(nights, s.settings.goalHours),
      hit: stats.filter((x) => x.asleep >= goalMin).length,
      bedSd: nights.length >= 3 ? stdDev(nights.map((n) => clockFromNoon(n.bedTime))) : null,
      wakeSd: nights.length >= 3 ? stdDev(nights.map((n) => clockFromNoon(n.wakeTime))) : null,
      avgBed: nights.length ? mean(nights.map((n) => clockFromNoon(n.bedTime))) : null,
      avgWake: nights.length ? mean(nights.map((n) => clockFromNoon(n.wakeTime))) : null,
      jetLag: socialJetLag(nights),
      series,
      habits,
    };
  }, [s.nights, s.nightsById, s.settings.goalHours, days, goalMin]);

  return (
    <>
      <PageHeader icon={icon} title={label} description="Duração, regularidade dos horários e como seus hábitos se relacionam com o sono." />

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
        <span className={styles.muted}>
          {data.count} {data.count === 1 ? "noite registrada" : "noites registradas"} em {days} dias
        </span>
      </div>

      {data.count === 0 ? (
        <EmptyState icon={ChartColumn} title="Sem noites no período" description="Registre suas noites em Sono para ver a análise." />
      ) : (
        <>
          <div className={styles.kpis}>
            <div className={styles.kpi}>
              <span>Média de sono</span>
              <strong className={data.avg! >= goalMin ? styles.good : styles.warn}>{formatDuration(data.avg!)}</strong>
              <small>
                meta batida em {data.hit} de {data.count} noites
              </small>
            </div>
            <div className={styles.kpi}>
              <span>Débito no período</span>
              <strong className={data.debt <= 60 ? styles.good : data.debt <= 180 ? styles.warn : styles.bad}>{formatDuration(data.debt)}</strong>
              <small>soma do que faltou para a meta</small>
            </div>
            <div className={styles.kpi}>
              <span>Eficiência média</span>
              <strong className={data.eff! >= 0.85 ? styles.good : styles.warn}>{Math.round(data.eff! * 100)}%</strong>
              <small>tempo dormindo ÷ tempo na cama</small>
            </div>
            <div className={styles.kpi}>
              <span>Qualidade média</span>
              <strong>{data.quality!.toLocaleString("pt-BR", { maximumFractionDigits: 1 })} / 5</strong>
              <small>pela sua avaliação</small>
            </div>
            <div className={styles.kpi}>
              <span>Horário médio</span>
              <strong>
                {clockFromNoonLabel(data.avgBed!)} → {clockFromNoonLabel(data.avgWake!)}
              </strong>
              <small>
                meta {s.settings.targetBed} → {s.settings.targetWake}
              </small>
            </div>
            <div className={styles.kpi}>
              <span>Regularidade ao deitar</span>
              <strong className={data.bedSd !== null ? regularityTone(data.bedSd) : undefined}>
                {data.bedSd !== null ? `±${formatDuration(data.bedSd)}` : "–"}
              </strong>
              <small>quanto menor, melhor</small>
            </div>
            <div className={styles.kpi}>
              <span>Regularidade ao acordar</span>
              <strong className={data.wakeSd !== null ? regularityTone(data.wakeSd) : undefined}>
                {data.wakeSd !== null ? `±${formatDuration(data.wakeSd)}` : "–"}
              </strong>
              <small>quanto menor, melhor</small>
            </div>
            <div className={styles.kpi}>
              <span>Jet lag social</span>
              <strong className={data.jetLag !== null ? regularityTone(Math.abs(data.jetLag)) : undefined}>
                {data.jetLag !== null ? formatDuration(Math.abs(data.jetLag)) : "–"}
              </strong>
              <small>
                {data.jetLag === null
                  ? "precisa de noites úteis e de fim de semana"
                  : data.jetLag >= 0
                    ? "fim de semana mais tarde que dias úteis"
                    : "fim de semana mais cedo que dias úteis"}
              </small>
            </div>
          </div>

          <div className={styles.charts}>
            <section className={cn(styles.panel, styles.wide)}>
              <h2 className={styles.panelTitle}>
                <ChartColumn size={18} aria-hidden /> <span>Horas dormidas por noite</span>
              </h2>
              <div className={styles.chartBox}>
                <ResponsiveContainer>
                  <BarChart data={data.series} margin={{ left: -20, right: 4, top: 8 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="var(--color-border)" vertical={false} />
                    <XAxis dataKey="label" {...AXIS} interval="preserveStartEnd" minTickGap={12} />
                    <YAxis {...AXIS} domain={[0, (max: number) => Math.max(Math.ceil(max), s.settings.goalHours + 1)]} allowDecimals={false} />
                    <Tooltip {...TOOLTIP} formatter={(v) => [v == null ? "sem registro" : formatDuration(Number(v) * 60), "Sono"]} />
                    <ReferenceLine
                      y={s.settings.goalHours}
                      stroke="var(--color-success)"
                      strokeDasharray="6 4"
                      label={{ value: "meta", position: "insideTopRight", fill: "var(--color-success)", fontSize: 12 }}
                    />
                    <Bar dataKey="hours" radius={[4, 4, 0, 0]}>
                      {data.series.map((d) => (
                        <Cell key={d.date} fill={(d.hours ?? 0) * 60 >= goalMin ? "var(--color-primary)" : "var(--color-warning)"} />
                      ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </section>

            <section className={styles.panel}>
              <h2 className={styles.panelTitle}>
                <Clock size={18} aria-hidden /> <span>Horário de deitar e acordar</span>
              </h2>
              <div className={styles.chartBox}>
                <ResponsiveContainer>
                  <LineChart data={data.series} margin={{ left: 0, right: 8, top: 8 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="var(--color-border)" />
                    <XAxis dataKey="label" {...AXIS} interval="preserveStartEnd" minTickGap={12} />
                    <YAxis {...AXIS} width={44} domain={["dataMin - 60", "dataMax + 60"]} tickFormatter={(v: number) => clockFromNoonLabel(v)} />
                    <Tooltip {...TOOLTIP} formatter={(v, name) => [v == null ? "–" : clockFromNoonLabel(Number(v)), name]} />
                    <Legend wrapperStyle={{ fontSize: 12 }} />
                    <ReferenceLine y={targetFromNoon(s.settings.targetBed)} stroke="var(--color-primary)" strokeDasharray="4 4" />
                    <ReferenceLine y={targetFromNoon(s.settings.targetWake)} stroke="var(--color-warning)" strokeDasharray="4 4" />
                    <Line type="monotone" dataKey="bed" name="Deitou" stroke="var(--color-primary)" strokeWidth={2} dot={{ r: 3 }} connectNulls />
                    <Line type="monotone" dataKey="wake" name="Acordou" stroke="var(--color-warning)" strokeWidth={2} dot={{ r: 3 }} connectNulls />
                  </LineChart>
                </ResponsiveContainer>
              </div>
              <p className={styles.muted} style={{ fontSize: "0.75rem" }}>
                Linhas tracejadas: horários-alvo da sua meta.
              </p>
            </section>

            <section className={styles.panel}>
              <h2 className={styles.panelTitle}>
                <ListChecks size={18} aria-hidden /> <span>Hábitos e sono</span>
              </h2>
              {data.habits.length === 0 ? (
                <p className={styles.muted}>
                  Marque os hábitos ao registrar as noites. Cada hábito aparece aqui quando estiver em pelo menos 2 noites do período.
                </p>
              ) : (
                <>
                  <div className={styles.habits}>
                    {data.habits.map((h) => (
                      <div key={h.key} className={styles.habit}>
                        <span>{h.label}</span>
                        <span className={cn(styles.habitDelta, h.delta! >= 0 ? styles.good : styles.bad)}>
                          {h.delta! >= 0 ? "+" : "−"}
                          {formatDuration(Math.abs(h.delta!))}
                        </span>
                        <span className={styles.habitMeta}>
                          {h.count} noites · qualidade {h.qDelta! >= 0 ? "+" : "−"}
                          {Math.abs(h.qDelta!).toLocaleString("pt-BR", { maximumFractionDigits: 1 })} em relação às noites sem
                        </span>
                      </div>
                    ))}
                  </div>
                  <p className={styles.muted} style={{ fontSize: "0.75rem" }}>
                    Diferença de sono nas noites com o hábito em relação às noites sem ele. Mostra uma relação, não uma causa.
                  </p>
                </>
              )}
            </section>
          </div>
        </>
      )}
    </>
  );
}
