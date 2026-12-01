"use client";

import { useState, type FormEvent } from "react";
import { Check, ListChecks, Plus, RotateCcw, Trash2, X } from "lucide-react";
import { Button, Card, EmptyState, IconButton } from "@/components/ui";
import { ConfirmModal } from "@/features/finance/components/kit";
import { cn } from "@/lib/utils/cn";
import { useTravel } from "../data/TravelDataProvider";
import type { ChecklistItem, Trip } from "../lib/types";
import styles from "./Travel.module.scss";

/** Checklist da viagem (mala, documentos, reservas…). Colar várias linhas cria um item por linha. */
export function TripChecklist({ trip }: { trip: Trip }) {
  const t = useTravel();
  const items = t.checklistByTrip[trip.id] ?? [];
  const done = items.filter((i) => i.done);
  const [text, setText] = useState("");
  const [editing, setEditing] = useState<{ id: string; text: string } | null>(null);
  const [clearing, setClearing] = useState(false);

  const add = async (e: FormEvent) => {
    e.preventDefault();
    const lines = text.split(/\r?\n/);
    if (!lines.some((l) => l.trim())) return;
    setText("");
    await t.addChecklistItems(trip.id, lines);
  };

  const saveEdit = async (item: ChecklistItem) => {
    if (!editing) return;
    const value = editing.text.trim();
    setEditing(null);
    if (value && value !== item.text) await t.updateChecklistItem(item.id, { text: value });
  };

  const pct = items.length ? Math.round((done.length / items.length) * 100) : 0;

  return (
    <>
      <form className={styles.checkAdd} onSubmit={add}>
        <input
          className={styles.checkInput}
          value={text}
          onChange={(e) => setText(e.target.value)}
          onPaste={(e) => {
            const pasted = e.clipboardData.getData("text");
            if (!pasted.includes("\n")) return;
            e.preventDefault();
            t.addChecklistItems(trip.id, pasted.split(/\r?\n/));
          }}
          placeholder="Adicionar item (ex.: passaporte, carregador, seguro viagem…)"
          aria-label="Novo item do checklist"
          maxLength={200}
        />
        <Button type="submit" icon={Plus} disabled={!text.trim()}>
          Adicionar
        </Button>
      </form>

      {items.length > 0 && (
        <div className={styles.checkProgress}>
          <div className={styles.checkBar} role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100} aria-label="Progresso do checklist">
            <span style={{ width: `${pct}%` }} />
          </div>
          <span className={styles.muted}>
            {done.length} de {items.length} concluídos
          </span>
          <div className={styles.checkBulk}>
            {done.length > 0 && (
              <Button size="sm" variant="ghost" icon={RotateCcw} onClick={() => t.setChecklistDone(trip.id, false)}>
                Desmarcar todos
              </Button>
            )}
            {done.length > 0 && (
              <Button size="sm" variant="ghost" icon={Trash2} onClick={() => setClearing(true)}>
                Remover concluídos
              </Button>
            )}
          </div>
        </div>
      )}

      <Card padding="none">
        {items.length === 0 ? (
          <EmptyState
            icon={ListChecks}
            title="Checklist vazio"
            description="Liste o que levar e o que resolver antes de viajar. Cole uma lista com um item por linha para adicionar vários de uma vez."
          />
        ) : (
          <ul className={styles.places}>
            {items.map((item) => (
              <li key={item.id} className={cn(styles.place, styles.checkItem)}>
                <button
                  type="button"
                  className={cn(styles.visitBtn, styles.checkBtn, item.done && styles.visitOn)}
                  onClick={() => t.updateChecklistItem(item.id, { done: !item.done })}
                  aria-pressed={item.done}
                  aria-label={item.done ? `Desmarcar ${item.text}` : `Marcar ${item.text} como concluído`}
                >
                  <Check size={14} aria-hidden />
                </button>
                {editing?.id === item.id ? (
                  <input
                    className={cn(styles.checkInput, styles.checkEdit)}
                    value={editing.text}
                    autoFocus
                    maxLength={200}
                    aria-label="Editar item"
                    onChange={(e) => setEditing({ id: item.id, text: e.target.value })}
                    onBlur={() => saveEdit(item)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") e.currentTarget.blur();
                      if (e.key === "Escape") setEditing(null);
                    }}
                  />
                ) : (
                  <button
                    type="button"
                    className={cn(styles.checkText, item.done && styles.placeVisited)}
                    onClick={() => setEditing({ id: item.id, text: item.text })}
                    title="Clique para editar"
                  >
                    {item.text}
                  </button>
                )}
                <div className={styles.placeActions}>
                  <IconButton icon={X} size="sm" label={`Remover ${item.text}`} onClick={() => t.removeChecklistItems([item.id])} />
                </div>
              </li>
            ))}
          </ul>
        )}
      </Card>

      <ConfirmModal
        open={clearing}
        onClose={() => setClearing(false)}
        onConfirm={async () => {
          setClearing(false);
          await t.removeChecklistItems(done.map((i) => i.id));
        }}
        title="Remover concluídos"
        text={`Remover ${done.length} ${done.length === 1 ? "item concluído" : "itens concluídos"} do checklist?`}
      />
    </>
  );
}
