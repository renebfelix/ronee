"use client";

import { useEffect, useMemo, useState } from "react";
import { BedDouble, ChartColumn, Moon, Plus, Settings2, Star, Sunrise } from "lucide-react";
import { Bar, BarChart, CartesianGrid, Cell, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { PageHeader } from "@/components/layout";
import { Badge, Button, EmptyState } from "@/components/ui";
import { getNavSubItem } from "@/config/navigation";
import { addDays, parseDate, today } from "@/features/calendar/lib/dates";
import { cn } from "@/lib/utils/cn";
import { useSleep } from "./data/SleepDataProvider";
import { NightForm } from "./components/NightForm";
import { SleepGoalForm } from "./components/SleepGoalForm";
import {
  HABIT_LABEL,
  MOOD_LABEL,
  clockFromNoon,
  formatDuration,
  lastDays,
  mean,
  nightStats,
  nightsBetween,
  nowDateTime,
  parseDateTime,
  shortDay,
  sleepDebt,
  stdDev,
  timeOf,
} from "./lib/sleep";
import type { Night, NightInput } from "./lib/types";
import styles from "./components/Sleep.module.scss";

export const AXIS = { stroke: "var(--color-text-subtle)", fontSize: 12 } as const;
export const TOOLTIP = {
  contentStyle: {
    background: "var(--color-surface)",
    border: "1px solid var(--color-border)",
    borderRadius: 12,
    color: "var(--color-text)",
  },
  cursor: { fill: "var(--color-surface-2)" },
} as const;

type FormState = { editing: Night | null; initial: Pick<NightInput, "bedTime" | "wakeTime"> & Partial<NightInput> };

export function Stars({ value }: { value: number }) {
  return (
    <span className={styles.stars} aria-label={`Qualidade ${value} de 5`}>
      {[1, 2, 3, 4, 5].map((q) => (
        <Star key={q} size={12} fill="currentColor" className={q > value ? styles.starOff : undefined} aria-hidden />
      ))}
    </span>
  );
}

/** Regularidade: desvio do horário de deitar, em minutos. */
export function regularityTone(min: number) {
  return min <= 30 ? styles.good : min <= 60 ? styles.warn : styles.bad;
}

/** "Vou dormir" / "Acordei": registro em 1 toque. */
export function BedtimeCard({ onWake }: { onWake: (bedTime: string) => void }) {
  const s = useSleep();
  const [now, setNow] = useState(() => Date.now());
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!s.bedSince) return;
    const id = setInterval(() => setNow(Date.now()), 30_000);
    return () => clearInterval(id);
  }, [s.bedSince]);

  if (s.bedSince) {
    // `now` é atualizado a cada 30s enquanto o sono está em andamento.
    const elapsed = Math.max(0, Math.round((now - parseDateTime(s.bedSince).getTime()) / 60_000));
    return (
      <section className={styles.bedtime} aria-label="Sono em andamento">
        <div className={styles.bedtimeHead}>
          <Moon size={20} aria-hidden /> Dormindo desde {timeOf(s.bedSince)}
        </div>
        <div className={styles.bedtimeBig}>{formatDuration(elapsed)}</div>
        <div className={styles.bedtimeActions}>
          <Button icon={Sunrise} onClick={() => onWake(s.bedSince!)}>
            Acordei
          </Button>
          <Button variant="outline" onClick={() => s.cancelSleep()}>
            Cancelar
          </Button>
        </div>
      </section>
    );
  }

  return (
    <section className={styles.bedtime} aria-label="Hora de dormir">
      <div className={styles.bedtimeHead}>
        <BedDouble size={20} aria-hidden /> Hora de dormir?
      </div>
      <p>
        Toque ao deitar e, ao acordar, em “Acordei”. Sua meta: {formatDuration(s.settings.goalHours * 60)}, deitando às{" "}
        {s.settings.targetBed}.
      </p>
      <div className={styles.bedtimeActions}>
        <Button
          icon={Moon}
          loading={busy}
          onClick={async () => {
            setBusy(true);
            try {
              await s.startSleep(nowDateTime());
            } finally {
              setBusy(false);
            }
          }}
        >
          Vou dormir
        </Button>
      </div>
    </section>
  );
}

/** Card "Hora de dormir" com o registro da noite (usado fora da página de Sono, ex.: Dashboard). */
export function BedtimeQuick() {
  const [bedTime, setBedTime] = useState<string | null>(null);
  return (
    <>
      <BedtimeCard onWake={setBedTime} />
      {bedTime && <NightForm editing={null} initial={{ bedTime, wakeTime: nowDateTime() }} onClose={() => setBedTime(null)} />}
    </>
  );
}

export function SleepView() {
  const s = useSleep();
  const { label, icon } = getNavSubItem("health-sleep");
  const [form, setForm] = useState<FormState | null>(null);
  const [editingGoal, setEditingGoal] = useState(false);
  const [shown, setShown] = useState(14);
  const goalMin = s.settings.goalHours * 60;

  const data = useMemo(() => {
    const [w0, w1] = lastDays(7);
    const [r0, r1] = lastDays(14);
    const week = nightsBetween(s.nights, w0, w1);
    const two = nightsBetween(s.nights, r0, r1);
    const last = s.nights[0];
    const chart = Array.from({ length: 14 }, (_, i) => {
      const date = addDays(r0, i);
      const n = s.nightsById[date];
      const asleep = n ? nightStats(n).asleep : 0;
      return { date, label: shortDay(date), hours: Math.round((asleep / 60) * 10) / 10, has: !!n, quality: n?.quality ?? 0 };
    });
    return {
      last,
      lastStats: last ? nightStats(last) : null,
      weekAvg: week.length ? mean(week.map((n) => nightStats(n).asleep)) : null,
      weekCount: week.length,
      debt: sleepDebt(week, s.settings.goalHours),
      regularity: two.length >= 3 ? stdDev(two.map((n) => clockFromNoon(n.bedTime))) : null,
      chart,
    };
  }, [s.nights, s.nightsById, s.settings.goalHours]);

  /** Nova noite: ontem no horário-alvo de deitar até hoje no de acordar. */
  const openNew = () => {
    const t = today();
    const bedDay = s.settings.targetBed >= "12:00" ? addDays(t, -1) : t;
    setForm({ editing: null, initial: { bedTime: `${bedDay}T${s.settings.targetBed}`, wakeTime: `${t}T${s.settings.targetWake}` } });
  };

  return (
    <>
      <PageHeader
        icon={icon}
        title={label}
        description="Registre suas noites, acompanhe a meta e veja o débito de sono e a regularidade."
        actions={
          <>
            <Button variant="outline" icon={Settings2} onClick={() => setEditingGoal(true)}>
              Meta
            </Button>
            <Button icon={Plus} onClick={openNew}>
              Registrar noite
            </Button>
          </>
        }
      />

      <div className={styles.layout}>
        <aside className={styles.side}>
          <BedtimeCard onWake={(bedTime) => setForm({ editing: null, initial: { bedTime, wakeTime: nowDateTime() } })} />

          <div className={cn(styles.kpis, styles.kpisSide)}>
            <div className={styles.kpi}>
              <span>Última noite</span>
              <strong className={data.lastStats ? (data.lastStats.asleep >= goalMin ? styles.good : styles.warn) : undefined}>
                {data.lastStats ? formatDuration(data.lastStats.asleep) : "–"}
              </strong>
              <small>{data.last ? `${shortDay(data.last.id)} · ${Math.round(data.lastStats!.efficiency * 100)}% eficiência` : "sem registros"}</small>
            </div>
            <div className={styles.kpi}>
              <span>Média em 7 dias</span>
              <strong className={data.weekAvg !== null ? (data.weekAvg >= goalMin ? styles.good : styles.warn) : undefined}>
                {data.weekAvg !== null ? formatDuration(data.weekAvg) : "–"}
              </strong>
              <small>meta {formatDuration(goalMin)}</small>
            </div>
            <div className={styles.kpi}>
              <span>Débito em 7 dias</span>
              <strong className={data.weekCount ? (data.debt <= 60 ? styles.good : data.debt <= 180 ? styles.warn : styles.bad) : undefined}>
                {data.weekCount ? formatDuration(data.debt) : "–"}
              </strong>
              <small>
                em {data.weekCount} {data.weekCount === 1 ? "noite" : "noites"}
              </small>
            </div>
            <div className={styles.kpi}>
              <span>Regularidade</span>
              <strong className={data.regularity !== null ? regularityTone(data.regularity) : undefined}>
                {data.regularity !== null ? `±${formatDuration(data.regularity)}` : "–"}
              </strong>
              <small>variação ao deitar (14 dias)</small>
            </div>
          </div>
        </aside>

        <div className={styles.mainCol}>
          <section className={styles.panel}>
            <h2 className={styles.panelTitle}>
              <ChartColumn size={18} aria-hidden /> <span>Horas dormidas · últimos 14 dias</span>
            </h2>
            <div className={styles.chartBox}>
              <ResponsiveContainer>
                <BarChart data={data.chart} margin={{ left: -20, right: 4, top: 8 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="var(--color-border)" vertical={false} />
                  <XAxis dataKey="label" {...AXIS} interval="preserveStartEnd" minTickGap={8} />
                  <YAxis {...AXIS} domain={[0, (max: number) => Math.max(Math.ceil(max), s.settings.goalHours + 1)]} allowDecimals={false} />
                  <Tooltip
                    {...TOOLTIP}
                    formatter={(v, _n, item) => [(item.payload as { has: boolean }).has ? formatDuration(Number(v) * 60) : "sem registro", "Sono"]}
                  />
                  <ReferenceLine
                    y={s.settings.goalHours}
                    stroke="var(--color-success)"
                    strokeDasharray="6 4"
                    label={{ value: "meta", position: "insideTopRight", fill: "var(--color-success)", fontSize: 12 }}
                  />
                  <Bar dataKey="hours" radius={[4, 4, 0, 0]}>
                    {data.chart.map((d) => (
                      <Cell key={d.date} fill={d.hours * 60 >= goalMin ? "var(--color-primary)" : "var(--color-warning)"} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          </section>

          <section className={styles.panel}>
            <h2 className={styles.panelTitle}>
              <Moon size={18} aria-hidden /> <span>Noites</span>
            </h2>
            {s.nights.length === 0 ? (
              <EmptyState
                icon={BedDouble}
                title="Nenhuma noite registrada"
                description="Use “Vou dormir” ao deitar ou registre a noite passada."
                action={
                  <Button icon={Plus} onClick={openNew}>
                    Registrar noite
                  </Button>
                }
              />
            ) : (
              <>
                <ul className={styles.nights}>
                  {s.nights.slice(0, shown).map((n) => {
                    const st = nightStats(n);
                    const d = parseDate(n.id);
                    return (
                      <li key={n.id}>
                        <button type="button" className={styles.night} onClick={() => setForm({ editing: n, initial: n })}>
                          <span className={styles.nightDate}>
                            <strong>{d.getDate()}</strong>
                            <small>{d.toLocaleDateString("pt-BR", { weekday: "short", month: "short" }).replace(/\./g, "")}</small>
                          </span>
                          <span className={styles.nightBody}>
                            <span className={styles.nightLine}>
                              <span>
                                <Moon size={13} aria-hidden /> {timeOf(n.bedTime)}
                              </span>
                              <span>
                                <Sunrise size={13} aria-hidden /> {timeOf(n.wakeTime)}
                              </span>
                              <Stars value={n.quality} />
                              <span>{MOOD_LABEL[n.mood]}</span>
                              {n.awakenings > 0 && <span>{n.awakenings === 1 ? "1 despertar" : `${n.awakenings} despertares`}</span>}
                            </span>
                            {n.tags.length > 0 && (
                              <span className={styles.tagRow}>
                                {n.tags.map((t) => (
                                  <Badge key={t}>{HABIT_LABEL[t] ?? t}</Badge>
                                ))}
                              </span>
                            )}
                          </span>
                          <span className={styles.nightDuration}>
                            <strong className={st.asleep >= goalMin ? styles.good : styles.warn}>{formatDuration(st.asleep)}</strong>
                            <small className={styles.muted}>{Math.round(st.efficiency * 100)}% efic.</small>
                          </span>
                        </button>
                      </li>
                    );
                  })}
                </ul>
                {s.nights.length > shown && (
                  <Button variant="ghost" onClick={() => setShown((n) => n + 30)}>
                    Mostrar mais ({s.nights.length - shown})
                  </Button>
                )}
              </>
            )}
          </section>
        </div>
      </div>

      {form && <NightForm key={form.editing?.id ?? "new"} editing={form.editing} initial={form.initial} onClose={() => setForm(null)} />}
      {editingGoal && <SleepGoalForm onClose={() => setEditingGoal(false)} />}
    </>
  );
}
