"use client";

import { useState, type CSSProperties } from "react";
import { CalendarCheck, ChevronLeft, ChevronRight, Plus } from "lucide-react";
import { PageHeader } from "@/components/layout";
import { Button, IconButton } from "@/components/ui";
import { getNavSubItem } from "@/config/navigation";
import { addDays, longDateLabel, today } from "@/features/calendar/lib/dates";
import { slotKey, useNutrition } from "./data/NutritionDataProvider";
import { MealForm } from "./components/MealForm";
import { WaterCard } from "./components/WaterCard";
import { DEFAULT_TIME, MEAL_COLOR, MEAL_ICON, MEAL_LABEL, MEAL_TYPES, compareMeals, formatMl, mealTypeForTime, nowTime } from "./lib/nutrition";
import type { Meal, MealInput, MealType } from "./lib/types";
import styles from "./components/Nutrition.module.scss";

type FormState = { editing: Meal | null; initial: Pick<MealInput, "date" | "time" | "type"> & Partial<MealInput> };

export function DiaryView() {
  const n = useNutrition();
  const { label, icon } = getNavSubItem("nutrition-diary");
  const [date, setDate] = useState(today());
  const [form, setForm] = useState<FormState | null>(null);
  const isToday = date === today();

  const meals = [...(n.mealsByDate[date] ?? [])].sort(compareMeals);
  const byType = (t: MealType) => meals.filter((m) => m.type === t);
  const itemCount = meals.reduce((s, m) => s + m.items.length, 0);
  const water = n.waterByDate[date]?.ml ?? 0;

  /** Horário padrão: agora (se for hoje e a refeição combinar) ou o típico da refeição. */
  const defaultTime = (type: MealType) => (isToday && mealTypeForTime(nowTime()) === type ? nowTime() : DEFAULT_TIME[type]);

  const openNew = (type?: MealType) => {
    const t = type ?? (isToday ? mealTypeForTime(nowTime()) : "lunch");
    setForm({ editing: null, initial: { date, type: t, time: defaultTime(t) } });
  };

  return (
    <>
      <PageHeader
        icon={icon}
        title={label}
        description="Registre o que comeu em cada refeição e acompanhe a água do dia."
        actions={
          <Button icon={Plus} onClick={() => openNew()}>
            Registrar refeição
          </Button>
        }
      />

      <div className={styles.toolbar}>
        <div className={styles.dateNav}>
          <IconButton icon={ChevronLeft} label="Dia anterior" size="sm" onClick={() => setDate(addDays(date, -1))} />
          <strong>{longDateLabel(date)}</strong>
          <IconButton icon={ChevronRight} label="Próximo dia" size="sm" onClick={() => setDate(addDays(date, 1))} />
        </div>
        {!isToday && (
          <Button variant="ghost" icon={CalendarCheck} onClick={() => setDate(today())}>
            Hoje
          </Button>
        )}
      </div>

      <div className={styles.diaryLayout}>
        <aside className={styles.side}>
          <WaterCard date={date} />
          <div className={styles.dayStats}>
            <div className={styles.stat}>
              <span>Refeições</span>
              <strong>{meals.length}</strong>
            </div>
            <div className={styles.stat}>
              <span>Alimentos</span>
              <strong>{itemCount}</strong>
            </div>
            <div className={styles.stat}>
              <span>Água</span>
              <strong>{formatMl(water)}</strong>
            </div>
          </div>
        </aside>

        <div className={styles.meals}>
          {MEAL_TYPES.map((type) => {
            const Icon = MEAL_ICON[type];
            const list = byType(type);
            // Receitas do cardápio para esta refeição que ainda não foram registradas no dia.
            const planned = (n.menuBySlot[slotKey(date, type)] ?? []).filter(
              (e) => n.recipesById[e.recipeId] && !list.some((m) => m.recipeId === e.recipeId),
            );
            return (
              <section key={type} className={styles.mealCard} style={{ "--meal": MEAL_COLOR[type] } as CSSProperties}>
                <div className={styles.mealHead}>
                  <span className={styles.mealIcon}>
                    <Icon size={18} aria-hidden />
                  </span>
                  <div className={styles.mealTitle}>
                    {MEAL_LABEL[type]}
                    {list.length > 0 && <small>{list.length === 1 ? "1 registro" : `${list.length} registros`}</small>}
                  </div>
                  <IconButton icon={Plus} label={`Registrar ${MEAL_LABEL[type].toLowerCase()}`} size="sm" onClick={() => openNew(type)} />
                </div>

                {list.length === 0 ? (
                  <p className={styles.emptyMeal}>Nada registrado.</p>
                ) : (
                  <ul className={styles.entries}>
                    {list.map((m) => (
                      <li key={m.id}>
                        <button type="button" className={styles.entry} onClick={() => setForm({ editing: m, initial: m })}>
                          <span className={styles.entryTime}>{m.time}</span>
                          <span className={styles.entryBody}>
                            <span className={styles.itemList}>
                              {m.items.map((it, i) => (
                                <span key={i}>
                                  {it.name}
                                  {it.portion && <em> · {it.portion}</em>}
                                  {i < m.items.length - 1 && ","}
                                </span>
                              ))}
                            </span>
                            {m.notes && <span className={styles.entryNotes}>{m.notes}</span>}
                          </span>
                        </button>
                      </li>
                    ))}
                  </ul>
                )}

                {planned.length > 0 && (
                  <div className={styles.planned}>
                    <span>No cardápio:</span>
                    {planned.map((e) => {
                      const r = n.recipesById[e.recipeId];
                      return (
                        <button
                          key={e.id}
                          type="button"
                          className={styles.plannedChip}
                          title="Registrar no diário"
                          onClick={() =>
                            setForm({
                              editing: null,
                              initial: {
                                date,
                                type,
                                time: defaultTime(type),
                                items: [{ name: r.name, portion: "1 porção" }],
                                recipeId: r.id,
                              },
                            })
                          }
                        >
                          <Plus size={12} aria-hidden /> {r.name}
                        </button>
                      );
                    })}
                  </div>
                )}
              </section>
            );
          })}
        </div>
      </div>

      {form && <MealForm key={form.editing?.id ?? "new"} editing={form.editing} initial={form.initial} onClose={() => setForm(null)} />}
    </>
  );
}
