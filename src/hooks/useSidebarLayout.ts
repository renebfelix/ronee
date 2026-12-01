"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { doc, onSnapshot, setDoc } from "firebase/firestore";
import { useAuth } from "@/components/providers";
import { getDb } from "@/lib/firebase";
import { NAVIGATION, type NavItem, type NavSection } from "@/config/navigation";

/**
 * Organização do menu lateral, salva em `users/{uid}/modules/settings` → { sidebar: { blocks } }.
 * Cada bloco tem um título opcional e a ordem dos módulos. Os módulos "Em breve" não entram aqui:
 * continuam numa seção automática no fim do menu.
 */
export interface SidebarBlock {
  id: string;
  title: string;
  items: string[];
}

export interface SidebarLayout {
  blocks: SidebarBlock[];
}

/** Módulos disponíveis, na ordem padrão. */
export const AVAILABLE_MODULES: NavItem[] = NAVIGATION.filter((s) => !s.title).flatMap((s) => s.items);
const MODULE_BY_ID = Object.fromEntries(AVAILABLE_MODULES.map((m) => [m.id, m]));
const COMING_SOON = NAVIGATION.filter((s) => s.title);

export const newBlockId = () => Math.random().toString(36).slice(2, 10);

export const DEFAULT_SIDEBAR: SidebarLayout = {
  blocks: [{ id: "main", title: "", items: AVAILABLE_MODULES.map((m) => m.id) }],
};

/** Ignora módulos que não existem (ou repetidos) e acrescenta os novos no fim do último bloco. */
export function normalizeSidebar(saved: Partial<SidebarLayout> | null | undefined): SidebarLayout {
  const seen = new Set<string>();
  const blocks = (saved?.blocks ?? [])
    .filter((b) => b && typeof b.id === "string")
    .map((b) => ({
      id: b.id,
      title: typeof b.title === "string" ? b.title : "",
      items: (b.items ?? []).filter((id) => MODULE_BY_ID[id] && !seen.has(id) && seen.add(id)),
    }));
  if (blocks.length === 0) return DEFAULT_SIDEBAR;
  const missing = AVAILABLE_MODULES.map((m) => m.id).filter((id) => !seen.has(id));
  if (missing.length) blocks[blocks.length - 1] = { ...blocks[blocks.length - 1], items: [...blocks[blocks.length - 1].items, ...missing] };
  return { blocks };
}

/** Seções prontas para o menu: blocos do usuário (sem os vazios) + "Em breve". */
export function sidebarSections(layout: SidebarLayout): NavSection[] {
  return [
    ...layout.blocks
      .filter((b) => b.items.length > 0)
      .map((b) => ({ title: b.title.trim() || undefined, items: b.items.map((id) => MODULE_BY_ID[id]) })),
    ...COMING_SOON,
  ];
}

const cacheKey = (uid: string) => `ronee:sidebar:${uid}`;

function readCache(uid: string): SidebarLayout | null {
  try {
    const raw = localStorage.getItem(cacheKey(uid));
    return raw ? normalizeSidebar(JSON.parse(raw)) : null;
  } catch {
    return null;
  }
}

export function useSidebarLayout() {
  const { user } = useAuth();
  const uid = user?.uid;
  // Cópia local: o menu já abre organizado, sem esperar o Firestore.
  const [saved, setSaved] = useState<SidebarLayout | null>(() => (uid && typeof window !== "undefined" ? readCache(uid) : null));
  const [loaded, setLoaded] = useState(false);
  /** Rascunho enquanto um item é arrastado (só grava ao soltar). */
  const [draft, setDraft] = useState<SidebarLayout | null>(null);

  const ref = useMemo(() => (uid ? doc(getDb(), "users", uid, "modules", "settings") : null), [uid]);

  useEffect(() => {
    if (!ref || !uid) return;
    return onSnapshot(
      ref,
      (snap) => {
        const next = normalizeSidebar(snap.data()?.sidebar as Partial<SidebarLayout> | undefined);
        setSaved(next);
        setLoaded(true);
        try {
          localStorage.setItem(cacheKey(uid), JSON.stringify(next));
        } catch {
          // armazenamento indisponível: só perde o cache
        }
      },
      () => setLoaded(true),
    );
  }, [ref, uid]);

  const save = useCallback(
    async (next: SidebarLayout) => {
      setSaved(next); // otimista: o snapshot confirma em seguida
      setDraft(null);
      if (ref) await setDoc(ref, { sidebar: next }, { merge: true });
    },
    [ref],
  );

  const layout = draft ?? saved ?? DEFAULT_SIDEBAR;

  return {
    layout,
    /** false até a primeira leitura do Firestore. */
    loaded,
    save,
    setDraft,
    reset: () => save(DEFAULT_SIDEBAR),
    sections: sidebarSections(layout),
    moduleById: (id: string) => MODULE_BY_ID[id] as NavItem | undefined,
  };
}
