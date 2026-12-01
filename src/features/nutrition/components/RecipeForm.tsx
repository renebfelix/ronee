"use client";

import { useState, type CSSProperties } from "react";
import { Field, FieldGroup, ui } from "@/features/finance/components/kit";
import { RegistryForm } from "@/features/finance/registries/RegistryView";
import { cn } from "@/lib/utils/cn";
import { useNutrition } from "../data/NutritionDataProvider";
import { MEAL_COLOR, MEAL_ICON, MEAL_LABEL, MEAL_TYPES } from "../lib/nutrition";
import type { MealType, Recipe } from "../lib/types";
import styles from "./Nutrition.module.scss";

export function RecipeForm({
  editing,
  defaultType = "lunch",
  onClose,
  onCreated,
}: {
  editing: Recipe | null;
  defaultType?: MealType;
  onClose: () => void;
  onCreated?: (id: string) => void;
}) {
  const n = useNutrition();
  const [name, setName] = useState(editing?.name ?? "");
  const [mealType, setMealType] = useState<MealType>(editing?.mealType ?? defaultType);
  const [notes, setNotes] = useState(editing?.notes ?? "");

  return (
    <RegistryForm
      title={editing ? "Editar receita" : "Nova receita"}
      onClose={onClose}
      onSubmit={async () => {
        const nm = name.trim();
        if (!nm) return "Informe o nome da receita.";
        const data = { name: nm, mealType, notes: notes.trim() };
        if (editing) {
          await n.updateRecipe(editing.id, data);
        } else {
          // Salva antes: em `onCreated?.(await ...)` os argumentos nem são avaliados sem `onCreated`.
          const id = await n.addRecipe(data);
          onCreated?.(id);
        }
      }}
    >
      <Field label="Nome">
        <input className={ui.input} value={name} onChange={(e) => setName(e.target.value)} placeholder="Ex.: Omelete de legumes" maxLength={60} autoFocus />
      </Field>
      <FieldGroup label="Refeição mais comum">
        <div className={styles.typePick} role="radiogroup" aria-label="Refeição mais comum">
          {MEAL_TYPES.map((t) => {
            const Icon = MEAL_ICON[t];
            return (
              <button
                key={t}
                type="button"
                role="radio"
                aria-checked={mealType === t}
                className={cn(styles.typeBtn, mealType === t && styles.typeOn)}
                style={{ "--meal": MEAL_COLOR[t] } as CSSProperties}
                onClick={() => setMealType(t)}
              >
                <Icon size={18} aria-hidden />
                {MEAL_LABEL[t]}
              </button>
            );
          })}
        </div>
      </FieldGroup>
      <Field label="Ingredientes e preparo (opcional)">
        <textarea className={ui.textarea} rows={5} value={notes} onChange={(e) => setNotes(e.target.value)} maxLength={2000} />
      </Field>
    </RegistryForm>
  );
}
