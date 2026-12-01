"use client";

import { useState } from "react";
import { Field, Hint, ui } from "@/features/finance/components/kit";
import { RegistryForm } from "@/features/finance/registries/RegistryView";
import { useSleep } from "../data/SleepDataProvider";
import { formatDuration } from "../lib/sleep";

const isTime = (v: string) => /^\d{2}:\d{2}$/.test(v);

export function SleepGoalForm({ onClose }: { onClose: () => void }) {
  const s = useSleep();
  const [goal, setGoal] = useState(String(s.settings.goalHours));
  const [bed, setBed] = useState(s.settings.targetBed);
  const [wake, setWake] = useState(s.settings.targetWake);

  // Janela entre os horários-alvo (atravessando a meia-noite).
  const span = isTime(bed) && isTime(wake) ? (() => {
    const toMin = (t: string) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3));
    return (toMin(wake) - toMin(bed) + 1440) % 1440;
  })() : null;

  return (
    <RegistryForm
      title="Meta de sono"
      onClose={onClose}
      onSubmit={async () => {
        const g = Number(goal.replace(",", "."));
        if (!(g >= 3 && g <= 14)) return "A meta precisa ficar entre 3 e 14 horas.";
        if (!isTime(bed) || !isTime(wake)) return "Informe os horários-alvo.";
        await s.saveSettings({ goalHours: Math.round(g * 4) / 4, targetBed: bed, targetWake: wake });
      }}
    >
      <Field label="Horas de sono por noite">
        <input className={ui.input} type="number" inputMode="decimal" min={3} max={14} step={0.25} value={goal} onChange={(e) => setGoal(e.target.value)} autoFocus />
      </Field>
      <div className={ui.grid2}>
        <Field label="Horário para deitar">
          <input className={ui.input} type="time" value={bed} onChange={(e) => setBed(e.target.value)} />
        </Field>
        <Field label="Horário para acordar">
          <input className={ui.input} type="time" value={wake} onChange={(e) => setWake(e.target.value)} />
        </Field>
      </div>
      {span !== null && (
        <Hint warn={span < Number(goal) * 60}>
          Janela de {formatDuration(span)} na cama
          {span < Number(goal) * 60 ? ": menor que a meta de sono." : "."}
        </Hint>
      )}
    </RegistryForm>
  );
}
