"use client";

import { useState } from "react";
import { Star, Trash2 } from "lucide-react";
import { Button, Modal } from "@/components/ui";
import { ConfirmModal, ErrorText, Field, FieldGroup, Hint, Segmented, ui } from "@/features/finance/components/kit";
import { cn } from "@/lib/utils/cn";
import { useSleep } from "../data/SleepDataProvider";
import { HABITS, MOOD_LABEL, QUALITY_LABEL, formatDuration, nightStats, shortDay } from "../lib/sleep";
import type { Mood, Night, NightInput } from "../lib/types";
import styles from "./Sleep.module.scss";

const isDateTime = (v: string) => /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(v);
const toInt = (v: string) => Math.max(0, Math.round(Number(v) || 0));

/** Registro/edição de uma noite de sono. */
export function NightForm({
  editing,
  initial,
  onClose,
}: {
  editing: Night | null;
  initial: Pick<NightInput, "bedTime" | "wakeTime"> & Partial<NightInput>;
  onClose: () => void;
}) {
  const s = useSleep();
  const base = editing ?? initial;
  const [bedTime, setBedTime] = useState(base.bedTime);
  const [wakeTime, setWakeTime] = useState(base.wakeTime);
  const [latency, setLatency] = useState(String(base.latencyMin ?? 15));
  const [awakenings, setAwakenings] = useState(String(base.awakenings ?? 0));
  const [awakeMin, setAwakeMin] = useState(String(base.awakeMin ?? 0));
  const [quality, setQuality] = useState(base.quality ?? 3);
  const [mood, setMood] = useState<Mood>(base.mood ?? "ok");
  const [tags, setTags] = useState<string[]>(base.tags ?? []);
  const [notes, setNotes] = useState(base.notes ?? "");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [confirmDelete, setConfirmDelete] = useState(false);

  const valid = isDateTime(bedTime) && isDateTime(wakeTime);
  const stats = valid ? nightStats({ bedTime, wakeTime, latencyMin: toInt(latency), awakeMin: toInt(awakeMin) }) : null;
  const wakeDay = valid ? wakeTime.slice(0, 10) : "";
  const replaces = valid && wakeDay !== editing?.id && !!s.nightsById[wakeDay];

  const toggleTag = (k: string) => setTags((t) => (t.includes(k) ? t.filter((x) => x !== k) : [...t, k]));

  const submit = async () => {
    if (!valid) return setError("Informe quando deitou e quando acordou.");
    const inBed = stats!.inBed;
    if (inBed <= 0) return setError("O horário de acordar precisa ser depois do horário de deitar.");
    if (inBed > 20 * 60) return setError("A noite passou de 20 horas. Confira as datas.");
    if (toInt(latency) + toInt(awakeMin) >= inBed) return setError("O tempo para dormir e acordado não pode ocupar a noite toda.");
    setError("");
    setSaving(true);
    try {
      await s.saveNight(
        {
          bedTime,
          wakeTime,
          latencyMin: toInt(latency),
          awakenings: toInt(awakenings),
          awakeMin: toInt(awakeMin),
          quality,
          mood,
          tags: HABITS.map((h) => h.key).filter((k) => tags.includes(k)),
          notes: notes.trim(),
        },
        editing?.id,
      );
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
        title={editing ? "Editar noite" : "Registrar noite"}
        size="lg"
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
          <div className={ui.grid2}>
            <Field label="Deitou">
              <input className={ui.input} type="datetime-local" value={bedTime} onChange={(e) => setBedTime(e.target.value)} />
            </Field>
            <Field label="Acordou">
              <input className={ui.input} type="datetime-local" value={wakeTime} onChange={(e) => setWakeTime(e.target.value)} />
            </Field>
          </div>

          <div className={ui.grid2}>
            <Field label="Minutos até dormir">
              <input className={ui.input} type="number" inputMode="numeric" min={0} step={5} value={latency} onChange={(e) => setLatency(e.target.value)} />
            </Field>
            <Field label="Despertares na noite">
              <input className={ui.input} type="number" inputMode="numeric" min={0} value={awakenings} onChange={(e) => setAwakenings(e.target.value)} />
            </Field>
          </div>
          {toInt(awakenings) > 0 && (
            <Field label="Minutos acordado durante a noite (somando)">
              <input className={ui.input} type="number" inputMode="numeric" min={0} step={5} value={awakeMin} onChange={(e) => setAwakeMin(e.target.value)} />
            </Field>
          )}

          {stats && stats.inBed > 0 && (
            <div className={styles.computed} aria-live="polite">
              <span>
                Na cama: <strong>{formatDuration(stats.inBed)}</strong>
              </span>
              <span>
                Dormindo: <strong>{formatDuration(stats.asleep)}</strong>
              </span>
              <span>
                Eficiência: <strong>{Math.round(stats.efficiency * 100)}%</strong>
              </span>
            </div>
          )}

          <FieldGroup label={`Qualidade do sono${quality ? ` · ${QUALITY_LABEL[quality]}` : ""}`}>
            <div className={styles.qualityPick} role="radiogroup" aria-label="Qualidade do sono">
              {[1, 2, 3, 4, 5].map((q) => (
                <button
                  key={q}
                  type="button"
                  role="radio"
                  aria-checked={quality === q}
                  aria-label={`${q} - ${QUALITY_LABEL[q]}`}
                  className={cn(styles.starBtn, q <= quality && styles.starOn)}
                  onClick={() => setQuality(q)}
                >
                  <Star size={24} fill={q <= quality ? "currentColor" : "none"} aria-hidden />
                </button>
              ))}
            </div>
          </FieldGroup>

          <FieldGroup label="Como acordou">
            <Segmented
              label="Como acordou"
              value={mood}
              onChange={setMood}
              options={(Object.keys(MOOD_LABEL) as Mood[]).map((m) => ({ value: m, label: MOOD_LABEL[m] }))}
            />
          </FieldGroup>

          <FieldGroup label="Hábitos do dia anterior" hint="Com o tempo, a Análise mostra como cada hábito se relaciona com o seu sono.">
            <div className={ui.chips}>
              {HABITS.map((h) => {
                const on = tags.includes(h.key);
                return (
                  <button key={h.key} type="button" className={cn(ui.chip, on && ui.chipOn)} style={{ paddingLeft: 12 }} aria-pressed={on} onClick={() => toggleTag(h.key)}>
                    {h.label}
                  </button>
                );
              })}
            </div>
          </FieldGroup>

          <Field label="Observações (opcional)">
            <textarea className={ui.textarea} rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} maxLength={300} />
          </Field>

          {replaces && <Hint warn>Já existe uma noite que terminou em {shortDay(wakeDay)}: ela será substituída.</Hint>}
          {error && <ErrorText>{error}</ErrorText>}
          <button type="submit" hidden />
        </form>
      </Modal>

      <ConfirmModal
        open={confirmDelete}
        onClose={() => setConfirmDelete(false)}
        onConfirm={async () => {
          if (editing) await s.removeNight(editing.id);
          setConfirmDelete(false);
          onClose();
        }}
        title="Excluir noite"
        text="Este registro de sono será removido."
      />
    </>
  );
}
