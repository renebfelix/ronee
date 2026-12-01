export type MealType = "breakfast" | "lunch" | "dinner" | "snack";

/** Um alimento da refeição, com a porção em texto livre ("2 fatias", "150 g", "1 copo"). */
export interface MealItem {
  name: string;
  portion: string;
}

/** Registro do diário: uma refeição feita em um dia e horário. */
export interface Meal {
  id: string;
  /** "YYYY-MM-DD" */
  date: string;
  /** "HH:MM" */
  time: string;
  type: MealType;
  items: MealItem[];
  notes: string;
  /** Receita do cardápio que originou o registro, quando veio de lá. */
  recipeId: string | null;
  createdAt: number;
}

export type MealInput = Omit<Meal, "id" | "createdAt">;

/** Receita usada para montar o cardápio semanal. */
export interface Recipe {
  id: string;
  name: string;
  /** Refeição em que ela costuma entrar (sugestão ao registrar). */
  mealType: MealType;
  /** Ingredientes/modo de preparo, texto livre. */
  notes: string;
  createdAt: number;
}

export type RecipeInput = Pick<Recipe, "name" | "mealType" | "notes">;

/** Uma receita colocada em um dia/refeição do cardápio. */
export interface MenuEntry {
  id: string;
  date: string;
  mealType: MealType;
  recipeId: string;
  order: number;
}

export interface WaterLog {
  at: number;
  ml: number;
}

/** Água de um dia; o id do documento é a data ("YYYY-MM-DD"). */
export interface WaterDay {
  id: string;
  ml: number;
  log: WaterLog[];
}

export interface NutritionSettings {
  waterGoalMl: number;
  glassMl: number;
}

export const DEFAULT_SETTINGS: NutritionSettings = { waterGoalMl: 2000, glassMl: 250 };
