"use client";

import { useState, type CSSProperties, type DragEvent } from "react";
import Link from "next/link";
import { CalendarCheck, ChefHat, ChevronLeft, ChevronRight, GripVertical, Plus, X } from "lucide-react";
import { PageHeader } from "@/components/layout";
import { Button, EmptyState, IconButton, Modal } from "@/components/ui";
import { getNavSubItem } from "@/config/navigation";
import { addDays, today } from "@/features/calendar/lib/dates";
import { ui } from "@/features/finance/components/kit";
import { cn } from "@/lib/utils/cn";
import { slotKey, useNutrition } from "./data/NutritionDataProvider";
import { RecipeForm } from "./components/RecipeForm";
import { MEAL_COLOR, MEAL_ICON, MEAL_LABEL, MEAL_TYPES, dayHeader, weekDays, weekRangeLabel, weekStart } from "./lib/nutrition";
import type { MealType } from "./lib/types";
import styles from "./components/Nutrition.module.scss";

/** Tipos do dataTransfer: receita nova vinda do painel ou entrada já no cardápio. */
const RECIPE_MIME = "application/x-ronee-recipe";
const ENTRY_MIME = "application/x-ronee-menu-entry";

const mealVar = (t: MealType) => ({ "--meal": MEAL_COLOR[t] }) as CSSProperties;

interface Slot {
  date: string;
  mealType: MealType;
}

/** Escolha de receita para um dia/refeição (alternativa ao arrastar, útil no celular). */
function RecipePicker({ slot, onClose }: { slot: Slot; onClose: () => void }) {
  const n = useNutrition();
  const [query, setQuery] = useState("");
  const [creating, setCreating] = useState(false);
  const q = query.trim().toLowerCase();
  // Receitas da refeição primeiro, depois as demais.
  const list = n.recipes
    .filter((r) => !q || r.name.toLowerCase().includes(q))
    .sort((a, b) => Number(b.mealType === slot.mealType) - Number(a.mealType === slot.mealType));
  const { weekday, day } = dayHeader(slot.date);

  const pick = async (recipeId: string) => {
    await n.addToMenu(slot.date, slot.mealType, recipeId);
    onClose();
  };

  if (creating) {
    return <RecipeForm editing={null} defaultType={slot.mealType} onClose={() => setCreating(false)} onCreated={(id) => pick(id)} />;
  }

  return (
    <Modal
      open
      onClose={onClose}
      title={`${MEAL_LABEL[slot.mealType]} · ${weekday} ${day}`}
      footer={
        <Button variant="outline" icon={Plus} onClick={() => setCreating(true)}>
          Nova receita
        </Button>
      }
    >
      <div className={styles.pickList}>
        {n.recipes.length > 6 && (
          <input
            className={ui.input}
            style={{ marginBottom: 8 }}
            placeholder="Buscar receita"
            aria-label="Buscar receita"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            autoFocus
          />
        )}
        {list.length === 0 ? (
          <p className={styles.muted}>{n.recipes.length === 0 ? "Você ainda não tem receitas." : "Nenhuma receita encontrada."}</p>
        ) : (
          list.map((r) => (
            <button key={r.id} type="button" className={styles.pickItem} style={mealVar(r.mealType)} onClick={() => pick(r.id)}>
              <span className={styles.dot} aria-hidden />
              <span style={{ flex: 1 }}>{r.name}</span>
              <span className={styles.muted}>{MEAL_LABEL[r.mealType]}</span>
            </button>
          ))
        )}
      </div>
    </Modal>
  );
}

export function MenuView() {
  const n = useNutrition();
  const { label, icon } = getNavSubItem("nutrition-menu");
  const [start, setStart] = useState(() => weekStart(today()));
  const [over, setOver] = useState<string | null>(null);
  const [dragId, setDragId] = useState<string | null>(null);
  const [picking, setPicking] = useState<Slot | null>(null);
  const [creating, setCreating] = useState(false);
  const days = weekDays(start);
  const thisWeek = start === weekStart(today());

  const plannedCount = days.reduce((s, d) => s + MEAL_TYPES.reduce((x, t) => x + (n.menuBySlot[slotKey(d, t)]?.length ?? 0), 0), 0);

  const onDrop = (e: DragEvent, slot: Slot) => {
    e.preventDefault();
    setOver(null);
    setDragId(null);
    const recipeId = e.dataTransfer.getData(RECIPE_MIME);
    const entryId = e.dataTransfer.getData(ENTRY_MIME);
    if (recipeId) n.addToMenu(slot.date, slot.mealType, recipeId);
    else if (entryId) {
      const entry = n.menu.find((x) => x.id === entryId);
      if (entry && (entry.date !== slot.date || entry.mealType !== slot.mealType)) n.moveInMenu(entryId, slot.date, slot.mealType);
    }
  };

  const acceptsDrag = (e: DragEvent) => e.dataTransfer.types.includes(RECIPE_MIME) || e.dataTransfer.types.includes(ENTRY_MIME);

  return (
    <>
      <PageHeader
        icon={icon}
        title={label}
        description="Arraste as receitas para os dias da semana. No celular, toque no + de cada refeição."
        actions={
          <Button icon={Plus} variant="outline" onClick={() => setCreating(true)}>
            Nova receita
          </Button>
        }
      />

      <div className={styles.toolbar}>
        <div className={styles.dateNav}>
          <IconButton icon={ChevronLeft} label="Semana anterior" size="sm" onClick={() => setStart(addDays(start, -7))} />
          <strong>{weekRangeLabel(start)}</strong>
          <IconButton icon={ChevronRight} label="Próxima semana" size="sm" onClick={() => setStart(addDays(start, 7))} />
        </div>
        {!thisWeek && (
          <Button variant="ghost" icon={CalendarCheck} onClick={() => setStart(weekStart(today()))}>
            Esta semana
          </Button>
        )}
        <span className={styles.muted}>{plannedCount === 1 ? "1 prato planejado" : `${plannedCount} pratos planejados`}</span>
      </div>

      <div className={styles.menuLayout}>
        <aside className={styles.recipePanel} aria-label="Receitas">
          <div className={styles.sectionTitle}>Receitas</div>
          {n.recipes.length === 0 ? (
            <EmptyState
              icon={ChefHat}
              title="Nenhuma receita"
              description="Crie receitas para montar o cardápio."
              action={
                <Button size="sm" icon={Plus} onClick={() => setCreating(true)}>
                  Nova receita
                </Button>
              }
            />
          ) : (
            <>
              <div className={styles.recipePool}>
                {n.recipes.map((r) => (
                  <div
                    key={r.id}
                    className={styles.recipeChip}
                    style={mealVar(r.mealType)}
                    draggable
                    onDragStart={(e) => {
                      e.dataTransfer.setData(RECIPE_MIME, r.id);
                      e.dataTransfer.effectAllowed = "copy";
                    }}
                    title={`${r.name} · arraste para um dia`}
                  >
                    <GripVertical size={14} aria-hidden />
                    <span>{r.name}</span>
                  </div>
                ))}
              </div>
              <Link href="/alimentacao/receitas" className={styles.muted}>
                Gerenciar receitas
              </Link>
            </>
          )}
        </aside>

        <div className={styles.week}>
          {days.map((date) => {
            const h = dayHeader(date);
            return (
              <div key={date} className={cn(styles.day, h.isToday && styles.dayToday)}>
                <div className={styles.dayHead}>
                  <strong>{h.day}</strong>
                  <span>{h.weekday}</span>
                </div>
                {MEAL_TYPES.map((type) => {
                  const key = slotKey(date, type);
                  const entries = n.menuBySlot[key] ?? [];
                  const Icon = MEAL_ICON[type];
                  return (
                    <div
                      key={type}
                      className={cn(styles.slot, over === key && styles.slotOver)}
                      style={mealVar(type)}
                      onDragOver={(e) => {
                        if (!acceptsDrag(e)) return;
                        e.preventDefault();
                        e.dataTransfer.dropEffect = e.dataTransfer.types.includes(ENTRY_MIME) ? "move" : "copy";
                        if (over !== key) setOver(key);
                      }}
                      onDragLeave={(e) => {
                        if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setOver((o) => (o === key ? null : o));
                      }}
                      onDrop={(e) => onDrop(e, { date, mealType: type })}
                    >
                      <div className={styles.slotHead}>
                        <span>
                          <Icon size={12} aria-hidden /> {MEAL_LABEL[type]}
                        </span>
                        <button
                          type="button"
                          className={styles.slotAdd}
                          aria-label={`Adicionar receita em ${MEAL_LABEL[type]} de ${h.weekday} ${h.day}`}
                          onClick={() => setPicking({ date, mealType: type })}
                        >
                          <Plus size={14} aria-hidden />
                        </button>
                      </div>
                      {entries.map((e) => {
                        const r = n.recipesById[e.recipeId];
                        if (!r) return null;
                        return (
                          <div
                            key={e.id}
                            className={cn(styles.planItem, dragId === e.id && styles.dragging)}
                            draggable
                            onDragStart={(ev) => {
                              ev.dataTransfer.setData(ENTRY_MIME, e.id);
                              ev.dataTransfer.effectAllowed = "move";
                              setDragId(e.id);
                            }}
                            onDragEnd={() => {
                              setDragId(null);
                              setOver(null);
                            }}
                            title={r.name}
                          >
                            <span>{r.name}</span>
                            <button type="button" aria-label={`Remover ${r.name}`} onClick={() => n.removeFromMenu(e.id)}>
                              <X size={12} aria-hidden />
                            </button>
                          </div>
                        );
                      })}
                    </div>
                  );
                })}
              </div>
            );
          })}
        </div>
      </div>

      {picking && <RecipePicker slot={picking} onClose={() => setPicking(null)} />}
      {creating && <RecipeForm editing={null} onClose={() => setCreating(false)} />}
    </>
  );
}
