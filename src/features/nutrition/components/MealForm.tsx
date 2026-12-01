"use client";

import { useId, useMemo, useState, type CSSProperties } from "react";
import { Plus, Trash2, X } from "lucide-react";
import { Button, IconButton, Modal } from "@/components/ui";
import { ConfirmModal, ErrorText, Field, FieldGroup, ui } from "@/features/finance/components/kit";
import { cn } from "@/lib/utils/cn";
import { useNutrition } from "../data/NutritionDataProvider";
import { MEAL_COLOR, MEAL_ICON, MEAL_LABEL, MEAL_TYPES } from "../lib/nutrition";
import type { Meal, MealInput, MealItem, MealType } from "../lib/types";
import styles from "./Nutrition.module.scss";

const emptyItem = (): MealItem => ({ name: "", portion: "" });

/** Criação/edição de uma refeição do diário. */
export function MealForm({
  editing,
  initial,
  onClose,
}: {
  editing: Meal | null;
  /** Valores iniciais ao criar (data, horário, tipo, itens vindos do cardápio...). */
  initial: Pick<MealInput, "date" | "time" | "type"> & Partial<MealInput>;
  onClose: () => void;
}) {
  const n = useNutrition();
  const listId = useId();
  const base = editing ?? initial;
  const [type, setType] = useState<MealType>(base.type);
  const [date, setDate] = useState(base.date);
  const [time, setTime] = useState(base.time);
  const [items, setItems] = useState<MealItem[]>(base.items?.length ? base.items.map((i) => ({ ...i })) : [emptyItem()]);
  const [notes, setNotes] = useState(base.notes ?? "");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [confirmDelete, setConfirmDelete] = useState(false);

  // Alimentos já registrados (sugestões) e a última porção usada de cada um.
  const lastPortion = useMemo(() => {
    const map = new Map<string, string>();
    [...n.meals].reverse().forEach((m) => m.items.forEach((i) => map.set(i.name.toLowerCase(), i.portion)));
    return map;
  }, [n.meals]);
  const suggestions = useMemo(() => {
    const names = new Map<string, string>();
    n.meals.forEach((m) => m.items.forEach((i) => names.set(i.name.toLowerCase(), i.name)));
    return [...names.values()].sort((a, b) => a.localeCompare(b, "pt-BR"));
  }, [n.meals]);

  const setItem = (idx: number, patch: Partial<MealItem>) =>
    setItems((list) => list.map((it, i) => (i === idx ? { ...it, ...patch } : it)));

  const onName = (idx: number, name: string) => {
    const known = lastPortion.get(name.trim().toLowerCase());
    setItems((list) => list.map((it, i) => (i === idx ? { name, portion: it.portion || known || "" } : it)));
  };

  const submit = async () => {
    const clean = items.map((i) => ({ name: i.name.trim(), portion: i.portion.trim() })).filter((i) => i.name);
    if (clean.length === 0) return setError("Informe pelo menos um alimento.");
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return setError("Informe a data.");
    if (!/^\d{2}:\d{2}$/.test(time)) return setError("Informe o horário.");
    setError("");
    setSaving(true);
    try {
      const data: MealInput = { type, date, time, items: clean, notes: notes.trim(), recipeId: base.recipeId ?? null };
      if (editing) await n.updateMeal(editing.id, data);
      else await n.addMeal(data);
      onClose();
    } catch {
      setError("Não foi possível salvar. Verifique sua conexão e tente de novo.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <>
      <Modal
        open
        onClose={onClose}
        title={editing ? "Editar refeição" : "Registrar refeição"}
        footer={
          <div className={styles.formFoot}>
            {editing ? (
              <Button variant="ghost" icon={Trash2} onClick={() => setConfirmDelete(true)}>
                Excluir
              </Button>
            ) : (
              <span />
            )}
            <Button variant="ghost" onClick={onClose}>
              Cancelar
            </Button>
            <Button onClick={submit} loading={saving}>
              Salvar
            </Button>
          </div>
        }
      >
        <form
          className={ui.stack}
          onSubmit={(e) => {
            e.preventDefault();
            submit();
          }}
        >
          <FieldGroup label="Refeição">
            <div className={styles.typePick} role="radiogroup" aria-label="Refeição">
              {MEAL_TYPES.map((t) => {
                const Icon = MEAL_ICON[t];
                return (
                  <button
                    key={t}
                    type="button"
                    role="radio"
                    aria-checked={type === t}
                    className={cn(styles.typeBtn, type === t && styles.typeOn)}
                    style={{ "--meal": MEAL_COLOR[t] } as CSSProperties}
                    onClick={() => setType(t)}
                  >
                    <Icon size={18} aria-hidden />
                    {MEAL_LABEL[t]}
                  </button>
                );
              })}
            </div>
          </FieldGroup>

          <div className={ui.grid2}>
            <Field label="Data">
              <input className={ui.input} type="date" value={date} onChange={(e) => setDate(e.target.value)} />
            </Field>
            <Field label="Horário">
              <input className={ui.input} type="time" value={time} onChange={(e) => setTime(e.target.value)} />
            </Field>
          </div>

          <FieldGroup label="O que comeu" hint="A porção é livre: “2 fatias”, “150 g”, “1 prato raso”…">
            <div className={styles.itemRows}>
              {items.map((it, idx) => (
                <div key={idx} className={styles.itemRow}>
                  <input
                    className={ui.input}
                    value={it.name}
                    onChange={(e) => onName(idx, e.target.value)}
                    placeholder="Alimento"
                    aria-label={`Alimento ${idx + 1}`}
                    list={listId}
                    maxLength={60}
                    autoFocus={idx === 0 && !editing && !it.name}
                  />
                  <input
                    className={ui.input}
                    value={it.portion}
                    onChange={(e) => setItem(idx, { portion: e.target.value })}
                    placeholder="Porção"
                    aria-label={`Porção ${idx + 1}`}
                    maxLength={40}
                  />
                  <IconButton
                    icon={X}
                    label="Remover alimento"
                    size="sm"
                    disabled={items.length === 1}
                    onClick={() => setItems((list) => list.filter((_, i) => i !== idx))}
                  />
                </div>
              ))}
              <datalist id={listId}>
                {suggestions.map((s) => (
                  <option key={s} value={s} />
                ))}
              </datalist>
              <div>
                <Button variant="outline" size="sm" icon={Plus} onClick={() => setItems((list) => [...list, emptyItem()])}>
                  Adicionar alimento
                </Button>
              </div>
            </div>
          </FieldGroup>

          <Field label="Observações (opcional)">
            <textarea
              className={ui.textarea}
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Ex.: comi fora, estava com muita fome…"
              maxLength={300}
            />
          </Field>

          {error && <ErrorText>{error}</ErrorText>}
          <button type="submit" hidden />
        </form>
      </Modal>

      <ConfirmModal
        open={confirmDelete}
        onClose={() => setConfirmDelete(false)}
        onConfirm={async () => {
          if (editing) await n.removeMeal(editing.id);
          setConfirmDelete(false);
          onClose();
        }}
        title="Excluir refeição"
        text="Este registro será removido do diário."
      />
    </>
  );
}
