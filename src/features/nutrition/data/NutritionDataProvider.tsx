"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import {
  addDoc,
  arrayUnion,
  collection,
  deleteDoc,
  doc,
  increment,
  onSnapshot,
  setDoc,
  updateDoc,
  writeBatch,
  type DocumentReference,
} from "firebase/firestore";
import { useAuth } from "@/components/providers";
import { Alert, Spinner } from "@/components/ui";
import { getDb } from "@/lib/firebase";
import { compareMeals } from "../lib/nutrition";
import {
  DEFAULT_SETTINGS,
  type Meal,
  type MealInput,
  type MealType,
  type MenuEntry,
  type NutritionSettings,
  type Recipe,
  type RecipeInput,
  type WaterDay,
} from "../lib/types";

/**
 * Dados em `users/{uid}/modules/nutrition`:
 * - o próprio documento → { settings: { waterGoalMl, glassMl } }
 * - `meals/{id}`   → diário: { date, time, type, items: [{ name, portion }], notes, recipeId, createdAt }
 * - `recipes/{id}` → { name, mealType, notes, createdAt }
 * - `menu/{id}`    → cardápio: { date, mealType, recipeId, order }
 * - `water/{date}` → { ml, log: [{ at, ml }] }
 */
type Col = "meals" | "recipes" | "menu" | "water";
const COLS: Col[] = ["meals", "recipes", "menu", "water"];

export interface NutritionData {
  settings: NutritionSettings;
  meals: Meal[];
  mealsByDate: Record<string, Meal[]>;
  recipes: Recipe[];
  recipesById: Record<string, Recipe>;
  menu: MenuEntry[];
  /** Chave `${date}|${mealType}`, já ordenado. */
  menuBySlot: Record<string, MenuEntry[]>;
  waterByDate: Record<string, WaterDay>;

  saveSettings: (data: Partial<NutritionSettings>) => Promise<void>;

  addMeal: (data: MealInput) => Promise<void>;
  updateMeal: (id: string, data: MealInput) => Promise<void>;
  removeMeal: (id: string) => Promise<void>;

  addRecipe: (data: RecipeInput) => Promise<string>;
  updateRecipe: (id: string, data: RecipeInput) => Promise<void>;
  /** Exclui a receita e as entradas dela no cardápio (o diário não muda). */
  removeRecipe: (id: string) => Promise<void>;

  addToMenu: (date: string, mealType: MealType, recipeId: string) => Promise<void>;
  moveInMenu: (id: string, date: string, mealType: MealType) => Promise<void>;
  removeFromMenu: (id: string) => Promise<void>;

  addWater: (date: string, ml: number) => Promise<void>;
  /** Desfaz o último registro de água do dia. */
  undoWater: (date: string) => Promise<void>;
}

export const slotKey = (date: string, mealType: MealType) => `${date}|${mealType}`;

const NutritionContext = createContext<NutritionData | null>(null);

interface Raw {
  meals: Meal[];
  recipes: Recipe[];
  menu: MenuEntry[];
  water: WaterDay[];
}

export function NutritionDataProvider({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  const uid = user!.uid;
  const [raw, setRaw] = useState<Raw>({ meals: [], recipes: [], menu: [], water: [] });
  const [settings, setSettings] = useState<NutritionSettings>(DEFAULT_SETTINGS);
  const [ready, setReady] = useState<Record<string, boolean>>({});
  const [error, setError] = useState(false);

  const moduleDoc = useCallback(() => doc(getDb(), "users", uid, "modules", "nutrition"), [uid]);
  const col = useCallback((name: Col) => collection(moduleDoc(), name), [moduleDoc]);
  const ref = useCallback((name: Col, id: string) => doc(moduleDoc(), name, id) as DocumentReference, [moduleDoc]);

  useEffect(() => {
    const unsubs = COLS.map((name) =>
      onSnapshot(
        col(name),
        (snap) => {
          const docs = snap.docs.map((d) => ({ ...d.data(), id: d.id }));
          setRaw((prev) => ({ ...prev, [name]: docs }));
          setReady((r) => ({ ...r, [name]: true }));
        },
        () => setError(true),
      ),
    );
    unsubs.push(
      onSnapshot(
        moduleDoc(),
        (snap) => {
          setSettings({ ...DEFAULT_SETTINGS, ...(snap.data()?.settings as Partial<NutritionSettings> | undefined) });
          setReady((r) => ({ ...r, settings: true }));
        },
        () => setError(true),
      ),
    );
    return () => unsubs.forEach((u) => u());
  }, [col, moduleDoc]);

  const meals = useMemo(
    () =>
      raw.meals
        .map((m) => ({ ...m, items: m.items ?? [], notes: m.notes ?? "", recipeId: m.recipeId ?? null }))
        .sort((a, b) => b.date.localeCompare(a.date) || compareMeals(a, b)),
    [raw.meals],
  );
  const mealsByDate = useMemo(() => {
    const map: Record<string, Meal[]> = {};
    meals.forEach((m) => (map[m.date] ??= []).push(m));
    return map;
  }, [meals]);
  const recipes = useMemo(
    () => raw.recipes.map((r) => ({ ...r, notes: r.notes ?? "" })).sort((a, b) => a.name.localeCompare(b.name, "pt-BR")),
    [raw.recipes],
  );
  const recipesById = useMemo(() => Object.fromEntries(recipes.map((r) => [r.id, r])), [recipes]);
  const menu = useMemo(() => [...raw.menu].sort((a, b) => a.order - b.order), [raw.menu]);
  const menuBySlot = useMemo(() => {
    const map: Record<string, MenuEntry[]> = {};
    menu.forEach((e) => (map[slotKey(e.date, e.mealType)] ??= []).push(e));
    return map;
  }, [menu]);
  const waterByDate = useMemo(
    () => Object.fromEntries(raw.water.map((w) => [w.id, { ...w, ml: w.ml ?? 0, log: w.log ?? [] }])),
    [raw.water],
  );

  const value = useMemo<NutritionData>(
    () => ({
      settings,
      meals,
      mealsByDate,
      recipes,
      recipesById,
      menu,
      menuBySlot,
      waterByDate,

      saveSettings: (data) => setDoc(moduleDoc(), { settings: { ...settings, ...data } }, { merge: true }),

      addMeal: async (data) => {
        await addDoc(col("meals"), { ...data, createdAt: Date.now() });
      },
      updateMeal: (id, data) => updateDoc(ref("meals", id), { ...data }),
      removeMeal: (id) => deleteDoc(ref("meals", id)),

      addRecipe: async (data) => {
        const r = await addDoc(col("recipes"), { ...data, createdAt: Date.now() });
        return r.id;
      },
      updateRecipe: (id, data) => updateDoc(ref("recipes", id), { ...data }),
      removeRecipe: async (id) => {
        const batch = writeBatch(getDb());
        raw.menu.filter((e) => e.recipeId === id).forEach((e) => batch.delete(ref("menu", e.id)));
        batch.delete(ref("recipes", id));
        await batch.commit();
      },

      addToMenu: async (date, mealType, recipeId) => {
        await addDoc(col("menu"), { date, mealType, recipeId, order: Date.now() });
      },
      moveInMenu: (id, date, mealType) => updateDoc(ref("menu", id), { date, mealType, order: Date.now() }),
      removeFromMenu: (id) => deleteDoc(ref("menu", id)),

      addWater: (date, ml) =>
        setDoc(ref("water", date), { ml: increment(ml), log: arrayUnion({ at: Date.now(), ml }) }, { merge: true }),
      undoWater: async (date) => {
        const day = waterByDate[date];
        if (!day || day.log.length === 0) return;
        const log = [...day.log].sort((a, b) => a.at - b.at);
        const last = log.pop()!;
        await updateDoc(ref("water", date), { ml: Math.max(0, day.ml - last.ml), log });
      },
    }),
    [settings, meals, mealsByDate, recipes, recipesById, menu, menuBySlot, waterByDate, raw.menu, col, ref, moduleDoc],
  );

  if (error) {
    return (
      <Alert tone="danger" title="Não foi possível carregar sua alimentação">
        Verifique sua conexão e se as regras do Firestore permitem acesso a <code>{"users/{uid}/**"}</code>.
      </Alert>
    );
  }
  if (!ready.settings || COLS.some((c) => !ready[c])) {
    return (
      <div style={{ display: "flex", justifyContent: "center", padding: "4rem 0", color: "var(--color-primary)" }}>
        <Spinner label="Carregando alimentação" />
      </div>
    );
  }

  return <NutritionContext.Provider value={value}>{children}</NutritionContext.Provider>;
}

export function useNutrition(): NutritionData {
  const ctx = useContext(NutritionContext);
  if (!ctx) throw new Error("useNutrition precisa ser usado dentro de <NutritionDataProvider>.");
  return ctx;
}
