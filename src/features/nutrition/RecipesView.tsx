"use client";

import { useMemo, useState, type CSSProperties } from "react";
import { ChefHat, Plus, Trash2 } from "lucide-react";
import { PageHeader } from "@/components/layout";
import { Badge, Button, EmptyState, IconButton } from "@/components/ui";
import { getNavSubItem } from "@/config/navigation";
import { ConfirmModal } from "@/features/finance/components/kit";
import { useNutrition } from "./data/NutritionDataProvider";
import { RecipeForm } from "./components/RecipeForm";
import { MEAL_COLOR, MEAL_LABEL } from "./lib/nutrition";
import type { Recipe } from "./lib/types";
import styles from "./components/Nutrition.module.scss";

export function RecipesView() {
  const n = useNutrition();
  const { label, icon } = getNavSubItem("nutrition-recipes");
  const [editing, setEditing] = useState<Recipe | "new" | null>(null);
  const [deleting, setDeleting] = useState<Recipe | null>(null);

  const usage = useMemo(() => {
    const map: Record<string, number> = {};
    n.menu.forEach((e) => (map[e.recipeId] = (map[e.recipeId] ?? 0) + 1));
    return map;
  }, [n.menu]);

  return (
    <>
      <PageHeader
        icon={icon}
        title={label}
        description="Pratos que você costuma preparar, usados para montar o cardápio semanal."
        actions={
          <Button icon={Plus} onClick={() => setEditing("new")}>
            Nova receita
          </Button>
        }
      />

      {n.recipes.length === 0 ? (
        <EmptyState
          icon={ChefHat}
          title="Nenhuma receita"
          description="Cadastre os pratos que você costuma fazer para arrastá-los para o cardápio."
          action={
            <Button icon={Plus} onClick={() => setEditing("new")}>
              Nova receita
            </Button>
          }
        />
      ) : (
        <div className={styles.recipeGrid}>
          {n.recipes.map((r) => (
            <div
              key={r.id}
              role="button"
              tabIndex={0}
              className={styles.recipeCard}
              style={{ "--meal": MEAL_COLOR[r.mealType] } as CSSProperties}
              onClick={() => setEditing(r)}
              onKeyDown={(e) => (e.key === "Enter" || e.key === " ") && (e.preventDefault(), setEditing(r))}
            >
              <div style={{ display: "flex", alignItems: "flex-start", gap: 8 }}>
                <div className={styles.recipeName} style={{ flex: 1 }}>
                  {r.name}
                </div>
                <IconButton
                  icon={Trash2}
                  label={`Excluir ${r.name}`}
                  size="sm"
                  onClick={(e) => {
                    e.stopPropagation();
                    setDeleting(r);
                  }}
                />
              </div>
              <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
                <Badge>{MEAL_LABEL[r.mealType]}</Badge>
                {usage[r.id] > 0 && <Badge tone="info">{usage[r.id] === 1 ? "1 vez no cardápio" : `${usage[r.id]} vezes no cardápio`}</Badge>}
              </div>
              {r.notes && <p className={styles.recipeNotes}>{r.notes}</p>}
            </div>
          ))}
        </div>
      )}

      {editing && <RecipeForm editing={editing === "new" ? null : editing} onClose={() => setEditing(null)} />}
      <ConfirmModal
        open={!!deleting}
        onClose={() => setDeleting(null)}
        onConfirm={async () => {
          if (deleting) await n.removeRecipe(deleting.id);
          setDeleting(null);
        }}
        title="Excluir receita"
        text={
          deleting && usage[deleting.id]
            ? `“${deleting.name}” também sairá do cardápio (${usage[deleting.id]} ${usage[deleting.id] === 1 ? "vez" : "vezes"}). O diário não muda.`
            : `“${deleting?.name ?? ""}” será excluída. O diário não muda.`
        }
      />
    </>
  );
}
