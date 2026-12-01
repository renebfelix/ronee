"use client";

import { useState } from "react";
import { GlassWater, Plus, Settings2, Undo2 } from "lucide-react";
import { Button, IconButton } from "@/components/ui";
import { Field, Hint, ui } from "@/features/finance/components/kit";
import { RegistryForm } from "@/features/finance/registries/RegistryView";
import { cn } from "@/lib/utils/cn";
import { useNutrition } from "../data/NutritionDataProvider";
import { formatMl } from "../lib/nutrition";
import styles from "./Nutrition.module.scss";

function WaterGoalForm({ onClose }: { onClose: () => void }) {
  const n = useNutrition();
  const [goal, setGoal] = useState(String(n.settings.waterGoalMl));
  const [glass, setGlass] = useState(String(n.settings.glassMl));

  return (
    <RegistryForm
      title="Meta de água"
      onClose={onClose}
      onSubmit={async () => {
        const g = Math.round(Number(goal));
        const c = Math.round(Number(glass));
        if (!(g >= 100 && g <= 10000)) return "A meta precisa ficar entre 100 e 10.000 ml.";
        if (!(c >= 20 && c <= 2000)) return "O copo precisa ter entre 20 e 2.000 ml.";
        await n.saveSettings({ waterGoalMl: g, glassMl: c });
      }}
    >
      <Field label="Meta diária (ml)">
        <input className={ui.input} type="number" inputMode="numeric" min={100} step={50} value={goal} onChange={(e) => setGoal(e.target.value)} autoFocus />
      </Field>
      <Field label="Tamanho do copo (ml)">
        <input className={ui.input} type="number" inputMode="numeric" min={20} step={10} value={glass} onChange={(e) => setGlass(e.target.value)} />
      </Field>
      {Number(goal) > 0 && Number(glass) > 0 && (
        <Hint>Equivale a cerca de {Math.ceil(Number(goal) / Number(glass))} copos por dia.</Hint>
      )}
    </RegistryForm>
  );
}

/** Contador de água do dia: por copos ou por ml, com meta diária. */
export function WaterCard({ date }: { date: string }) {
  const n = useNutrition();
  const { waterGoalMl: goal, glassMl: glass } = n.settings;
  const day = n.waterByDate[date];
  const ml = day?.ml ?? 0;
  const [custom, setCustom] = useState("");
  const [editingGoal, setEditingGoal] = useState(false);
  const [busy, setBusy] = useState(false);

  const pct = goal > 0 ? Math.min(100, (ml / goal) * 100) : 0;
  const totalGlasses = Math.max(1, Math.ceil(goal / glass));
  const fullGlasses = Math.floor(ml / glass);
  const done = ml >= goal;

  const add = async (amount: number) => {
    if (!(amount > 0)) return;
    setBusy(true);
    try {
      await n.addWater(date, amount);
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className={styles.water} aria-label="Água">
      <div className={styles.waterHead}>
        <span className={styles.waterIcon}>
          <GlassWater size={18} aria-hidden />
        </span>
        <div>
          <div className={styles.waterTitle}>Água</div>
          <div className={styles.muted}>Meta: {formatMl(goal)} · copo de {formatMl(glass)}</div>
        </div>
        <IconButton icon={Settings2} label="Ajustar meta de água" size="sm" onClick={() => setEditingGoal(true)} />
      </div>

      <div className={styles.waterAmount}>
        <strong>{formatMl(ml)}</strong>
        <span className={styles.muted}>
          {done ? "meta atingida" : `faltam ${formatMl(goal - ml)}`}
        </span>
      </div>

      <div className={styles.waterTrack} role="progressbar" aria-valuenow={Math.round(pct)} aria-valuemin={0} aria-valuemax={100} aria-label="Progresso da meta de água">
        <span className={cn(styles.waterBar, done && styles.waterDone)} style={{ width: `${pct}%` }} />
      </div>

      {totalGlasses <= 16 && (
        <div className={styles.glasses} aria-hidden>
          {Array.from({ length: totalGlasses }, (_, i) => (
            <GlassWater key={i} size={20} className={i < fullGlasses ? styles.glassFull : undefined} />
          ))}
        </div>
      )}

      <div className={styles.waterActions}>
        <Button icon={Plus} onClick={() => add(glass)} loading={busy}>
          1 copo
        </Button>
        <Button variant="outline" onClick={() => add(glass * 2)} disabled={busy}>
          +2 copos
        </Button>
        <IconButton
          icon={Undo2}
          label="Desfazer último registro"
          variant="outline"
          disabled={!day?.log.length || busy}
          onClick={() => n.undoWater(date)}
        />
      </div>

      <form
        className={styles.customMl}
        onSubmit={(e) => {
          e.preventDefault();
          const v = Math.round(Number(custom));
          if (v > 0 && v <= 5000) add(v).then(() => setCustom(""));
        }}
      >
        <input
          className={ui.input}
          type="number"
          inputMode="numeric"
          min={1}
          max={5000}
          placeholder="Outra quantidade (ml)"
          aria-label="Quantidade de água em ml"
          value={custom}
          onChange={(e) => setCustom(e.target.value)}
        />
        <Button type="submit" variant="secondary" disabled={!(Number(custom) > 0) || busy}>
          Adicionar
        </Button>
      </form>

      {editingGoal && <WaterGoalForm onClose={() => setEditingGoal(false)} />}
    </section>
  );
}
