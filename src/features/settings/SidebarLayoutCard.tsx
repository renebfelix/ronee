"use client";

import { useState, type DragEvent } from "react";
import { ArrowDown, ArrowUp, ChevronDown, ChevronUp, GripVertical, PanelLeft, Plus, RotateCcw, Trash2 } from "lucide-react";
import { Button, Card, CardHeader, IconButton } from "@/components/ui";
import { newBlockId, useSidebarLayout, type SidebarBlock, type SidebarLayout } from "@/hooks/useSidebarLayout";
import { cn } from "@/lib/utils/cn";
import styles from "./SettingsView.module.scss";

/* ───────── Operações puras sobre o layout ───────── */

/** Tira o módulo de onde estiver e o coloca no bloco, antes de `beforeId` (ou no fim). */
function moveItem(layout: SidebarLayout, id: string, toBlock: string, beforeId: string | null): SidebarLayout {
  const blocks = layout.blocks.map((b) => ({ ...b, items: b.items.filter((x) => x !== id) }));
  const target = blocks.find((b) => b.id === toBlock);
  if (!target) return layout;
  const at = beforeId ? target.items.indexOf(beforeId) : -1;
  target.items.splice(at < 0 ? target.items.length : at, 0, id);
  return { blocks };
}

/** Uma posição para cima/baixo; na borda do bloco, passa para o bloco vizinho. */
function shiftItem(layout: SidebarLayout, id: string, dir: -1 | 1): SidebarLayout {
  const bi = layout.blocks.findIndex((b) => b.items.includes(id));
  const block = layout.blocks[bi];
  const i = block.items.indexOf(id);
  const j = i + dir;
  if (j >= 0 && j < block.items.length) {
    const items = [...block.items];
    [items[i], items[j]] = [items[j], items[i]];
    return { blocks: layout.blocks.map((b, k) => (k === bi ? { ...b, items } : b)) };
  }
  const neighbor = layout.blocks[bi + dir];
  if (!neighbor) return layout;
  return moveItem(layout, id, neighbor.id, dir === 1 ? (neighbor.items[0] ?? null) : null);
}

function moveBlock(layout: SidebarLayout, id: string, dir: -1 | 1): SidebarLayout {
  const i = layout.blocks.findIndex((b) => b.id === id);
  const j = i + dir;
  if (j < 0 || j >= layout.blocks.length) return layout;
  const blocks = [...layout.blocks];
  [blocks[i], blocks[j]] = [blocks[j], blocks[i]];
  return { blocks };
}

/** Exclui o bloco; os módulos dele vão para o fim do bloco anterior (ou para o seguinte, se for o primeiro). */
function removeBlock(layout: SidebarLayout, id: string): SidebarLayout {
  const i = layout.blocks.findIndex((b) => b.id === id);
  if (layout.blocks.length < 2 || i < 0) return layout;
  const heir = i > 0 ? i - 1 : 1;
  const moved = layout.blocks[i].items;
  return {
    blocks: layout.blocks
      .map((b, k) => (k === heir ? { ...b, items: i > 0 ? [...b.items, ...moved] : [...moved, ...b.items] } : b))
      .filter((b) => b.id !== id),
  };
}

/* ───────── Componentes ───────── */

/** Título do bloco: edita localmente e grava ao sair do campo (ou Enter). */
function BlockTitle({ block, onSave }: { block: SidebarBlock; onSave: (title: string) => void }) {
  const [value, setValue] = useState(block.title);
  const [prev, setPrev] = useState(block.title);
  if (block.title !== prev) {
    // O título mudou por fora (outro aparelho, restaurar padrão): acompanha.
    setPrev(block.title);
    setValue(block.title);
  }
  const commit = () => value.trim() !== block.title && onSave(value.trim());
  return (
    <input
      className={styles.blockTitle}
      value={value}
      onChange={(e) => setValue(e.target.value)}
      onBlur={commit}
      onKeyDown={(e) => e.key === "Enter" && (e.preventDefault(), e.currentTarget.blur())}
      placeholder="Bloco sem título"
      aria-label="Título do bloco"
      maxLength={30}
    />
  );
}

/** Configurações → Menu lateral: blocos com título e a ordem dos módulos dentro de cada um. */
export function SidebarLayoutCard() {
  const { layout, save, setDraft, reset, moduleById } = useSidebarLayout();
  const [dragId, setDragId] = useState<string | null>(null);
  const [error, setError] = useState(false);

  const commit = (next: SidebarLayout) => {
    setError(false);
    save(next).catch(() => setError(true));
  };

  const dragTo = (e: DragEvent, blockId: string, beforeId: string | null) => {
    if (!dragId) return;
    e.preventDefault();
    e.stopPropagation();
    if (beforeId === dragId) return;
    setDraft(moveItem(layout, dragId, blockId, beforeId));
  };


  return (
    <Card className={styles.full}>
      <CardHeader
        icon={PanelLeft}
        title="Menu lateral"
        subtitle="Reordene os módulos e separe-os em blocos com título. As mudanças aparecem no menu na hora."
        actions={
          <Button variant="ghost" size="sm" icon={RotateCcw} onClick={() => reset().catch(() => setError(true))}>
            Restaurar padrão
          </Button>
        }
      />

      <p className={styles.note}>
        Arraste os módulos (ou use as setas) para mudar a ordem e levar de um bloco para outro. Blocos vazios não aparecem
        no menu, e os módulos “Em breve” ficam sempre no fim.
      </p>

      <div className={styles.blocks}>
        {layout.blocks.map((block, bi) => (
          <section
            key={block.id}
            className={styles.block}
            onDragOver={(e) => dragTo(e, block.id, null)}
            onDrop={(e) => e.preventDefault()}
          >
            <div className={styles.blockHead}>
              <BlockTitle
                block={block}
                onSave={(title) => commit({ blocks: layout.blocks.map((b) => (b.id === block.id ? { ...b, title } : b)) })}
              />
              <IconButton icon={ChevronUp} label="Subir bloco" size="sm" disabled={bi === 0} onClick={() => commit(moveBlock(layout, block.id, -1))} />
              <IconButton
                icon={ChevronDown}
                label="Descer bloco"
                size="sm"
                disabled={bi === layout.blocks.length - 1}
                onClick={() => commit(moveBlock(layout, block.id, 1))}
              />
              <IconButton
                icon={Trash2}
                label="Excluir bloco (os módulos vão para o bloco vizinho)"
                size="sm"
                disabled={layout.blocks.length < 2}
                onClick={() => commit(removeBlock(layout, block.id))}
              />
            </div>

            {block.items.length === 0 ? (
              <p className={styles.blockEmpty}>Arraste módulos para cá.</p>
            ) : (
              <ul className={styles.navItems}>
                {block.items.map((id) => {
                  const item = moduleById(id);
                  if (!item) return null;
                  const Icon = item.icon;
                  // Sem para onde ir (primeiro do primeiro bloco / último do último), a seta fica desativada.
                  const up = shiftItem(layout, id, -1);
                  const down = shiftItem(layout, id, 1);
                  return (
                    <li
                      key={id}
                      className={cn(styles.navItem, dragId === id && styles.navItemDragging)}
                      draggable
                      onDragStart={(e) => {
                        e.dataTransfer.effectAllowed = "move";
                        e.dataTransfer.setData("text/plain", id);
                        setDragId(id);
                      }}
                      onDragOver={(e) => dragTo(e, block.id, id)}
                      onDragEnd={() => {
                        setDragId(null);
                        commit(layout);
                      }}
                    >
                      <GripVertical size={16} className={styles.grip} aria-hidden />
                      <span className={cn(styles.navIcon, styles[`accent-${item.accent}`])}>
                        <Icon size={16} aria-hidden />
                      </span>
                      <span className={styles.navLabel}>{item.label}</span>
                      <IconButton icon={ArrowUp} label={`Mover ${item.label} para cima`} size="sm" disabled={up === layout} onClick={() => commit(up)} />
                      <IconButton
                        icon={ArrowDown}
                        label={`Mover ${item.label} para baixo`}
                        size="sm"
                        disabled={down === layout}
                        onClick={() => commit(down)}
                      />
                    </li>
                  );
                })}
              </ul>
            )}
          </section>
        ))}
      </div>

      <div className={styles.blockActions}>
        <Button
          variant="outline"
          icon={Plus}
          onClick={() => commit({ blocks: [...layout.blocks, { id: newBlockId(), title: "Novo bloco", items: [] }] })}
        >
          Adicionar bloco
        </Button>
        {error && <span className={styles.error}>Não foi possível salvar. Verifique sua conexão.</span>}
      </div>
    </Card>
  );
}
