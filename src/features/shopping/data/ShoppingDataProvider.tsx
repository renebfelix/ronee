"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  onSnapshot,
  query,
  setDoc,
  updateDoc,
  where,
  writeBatch,
  type DocumentData,
  type DocumentReference,
} from "firebase/firestore";
import { useAuth } from "@/components/providers";
import { Alert, Spinner } from "@/components/ui";
import { getDb } from "@/lib/firebase";
import { monthKey, monthShortLabel, shiftMonth, sortByName } from "../lib/shopping";
import type { ListItem, ListTab, PricePoint, PriceRecord, Product, Purchase, PurchaseItem, ShoppingCategory } from "../lib/types";

/**
 * Dados em `users/{uid}/modules/shopping/...`:
 * - `categories/{id}` → { name }
 * - `products/{id}` → { name, unit, categoryId, imageUrl, variants[] }
 * - `tabs/{id}` → { name, order, isDefault } (abas da lista: Alimentação, Casa...)
 * - `list/{productId}` → { checked, price, priceType, quantity, variantId, tabId } (ou item avulso): a lista
 *   de compras é uma só, sem mês. O mês só existe na compra finalizada (tirado da data da compra).
 * - `purchases/{id}` → { store, date, month, total, items[] } (compra finalizada)
 * - `lists/{YYYY-MM}/items/{id}` → formato antigo (uma lista por mês). Só é lido para migrar os itens
 *   para `list` (uma vez, marcado por `listMigrated` no documento do módulo) e para o histórico de preços.
 * - `priceRecords/{id}` → { productId, purchaseId, store, date, price, ... } (preço por mercado/data)
 */
type Col = "categories" | "products" | "purchases" | "priceRecords" | "list" | "tabs";
const COLS: Col[] = ["categories", "products", "purchases", "priceRecords", "list", "tabs"];

export type SaveProductInput = Omit<Product, "id"> & { id?: string };

export interface FinishPurchaseInput {
  store: string;
  date: string;
  bought: PurchaseItem[];
  /** Itens da lista que não foram para o carrinho. */
  pendingIds: string[];
  keepPending: boolean;
}

export interface ShoppingData {
  categories: ShoppingCategory[];
  products: Product[];
  /** Mais recentes primeiro. */
  purchases: Purchase[];
  /** Ordenados por data (mais antigos primeiro). */
  priceRecords: PriceRecord[];
  /** Último preço pago por produto. */
  lastPrice: Map<string, number>;
  /** Itens da lista de compras (lista única). */
  listItems: ListItem[];
  /** Abas da lista, na ordem de exibição (vazio = lista sem abas). */
  tabs: ListTab[];
  /** Aba padrão (undefined se não há abas). */
  defaultTabId?: string;
  /** Aba em que o item aparece (a padrão quando não tem ou a aba foi excluída). */
  tabOf: (item: ListItem) => string | undefined;
  addTab: (name: string) => Promise<void>;
  renameTab: (id: string, name: string) => Promise<void>;
  setDefaultTab: (id: string) => Promise<void>;
  /** Exclui a aba e move os itens dela para a aba padrão restante. */
  removeTab: (id: string) => Promise<void>;
  /** Mercados já usados (para sugerir ao finalizar). */
  stores: string[];
  categoryName: (id?: string) => string;

  addCategory: (name: string) => Promise<void>;
  renameCategory: (id: string, name: string) => Promise<void>;
  removeCategory: (id: string) => Promise<void>;

  saveProduct: (input: SaveProductInput) => Promise<string>;
  removeProduct: (id: string) => Promise<void>;

  setListItem: (id: string, data: Partial<Omit<ListItem, "id">>) => Promise<void>;
  removeListItem: (id: string) => Promise<void>;
  addTempItem: (data: { name: string; unit: string; quantity: number; tabId?: string }) => Promise<void>;
  /** Preços registrados nas listas dos últimos meses (antes de existir o histórico por mercado). */
  getPriceHistory: (productId: string, months?: number) => Promise<PricePoint[]>;

  finishPurchase: (input: FinishPurchaseInput) => Promise<string>;
  removePurchase: (id: string) => Promise<void>;

}

const ShoppingContext = createContext<ShoppingData | null>(null);

interface Raw {
  categories: ShoppingCategory[];
  products: Product[];
  purchases: Purchase[];
  priceRecords: PriceRecord[];
  list: ListItem[];
  tabs: ListTab[];
}
const EMPTY: Raw = { categories: [], products: [], purchases: [], priceRecords: [], list: [], tabs: [] };

/** Dados da Lista de compras em tempo real. Envolve todas as rotas em /compras. */
export function ShoppingDataProvider({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  const uid = user!.uid;
  const [raw, setRaw] = useState<Raw>(EMPTY);
  const [ready, setReady] = useState<Record<string, boolean>>({});
  const [error, setError] = useState(false);

  const moduleDoc = useCallback(() => doc(getDb(), "users", uid, "modules", "shopping"), [uid]);
  const col = useCallback((...path: string[]) => collection(moduleDoc(), path.join("/")), [moduleDoc]);
  const ref = useCallback((...path: string[]) => doc(moduleDoc(), path.join("/")) as DocumentReference, [moduleDoc]);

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
    return () => unsubs.forEach((u) => u());
  }, [col]);

  // Migração única do formato antigo (uma lista por mês) para a lista única: junta os itens não
  // comprados do mês anterior, do atual e do seguinte (o mais recente vence) e marca o módulo.
  const [migrated, setMigrated] = useState(false);
  const migrating = useRef(false);
  useEffect(() => {
    if (migrating.current) return;
    migrating.current = true;
    (async () => {
      const mod = await getDoc(moduleDoc());
      if (mod.data()?.listMigrated) return;
      const now = monthKey();
      const months = [shiftMonth(now, -1), now, shiftMonth(now, 1)];
      const snaps = await Promise.all(months.map((m) => getDocs(col("lists", m, "items"))));
      const merged = new Map<string, DocumentData>();
      snaps.forEach((snap) => snap.docs.forEach((d) => merged.set(d.id, d.data())));
      const batch = writeBatch(getDb());
      merged.forEach((data, id) => batch.set(ref("list", id), data, { merge: true }));
      batch.set(moduleDoc(), { listMigrated: true }, { merge: true });
      await batch.commit();
    })()
      .catch(() => undefined) // sem a migração, a lista só começa vazia; tenta de novo na próxima visita
      .finally(() => setMigrated(true));
  }, [moduleDoc, col, ref]);

  const categories = useMemo(() => sortByName(raw.categories), [raw.categories]);
  const products = useMemo(() => sortByName(raw.products), [raw.products]);
  const purchases = useMemo(() => [...raw.purchases].sort((a, b) => b.date.localeCompare(a.date)), [raw.purchases]);
  const priceRecords = useMemo(() => [...raw.priceRecords].sort((a, b) => a.date.localeCompare(b.date)), [raw.priceRecords]);
  // Registros ordenados por data: o último preço sobrescreve.
  const lastPrice = useMemo(() => new Map(priceRecords.map((r) => [r.productId, r.price])), [priceRecords]);
  const listItems = raw.list;
  const tabs = useMemo(
    () => [...raw.tabs].sort((a, b) => (a.order ?? 0) - (b.order ?? 0) || a.name.localeCompare(b.name, "pt-BR")),
    [raw.tabs],
  );
  const defaultTabId = (tabs.find((t) => t.isDefault) ?? tabs[0])?.id;
  const tabOf = useCallback(
    (item: ListItem) => (item.tabId && tabs.some((t) => t.id === item.tabId) ? item.tabId : defaultTabId),
    [tabs, defaultTabId],
  );
  const stores = useMemo(
    () => [...new Set(purchases.map((p) => p.store))].sort((a, b) => a.localeCompare(b, "pt-BR")),
    [purchases],
  );

  const getPriceHistory = useCallback<ShoppingData["getPriceHistory"]>(
    async (productId, months = 4) => {
      const now = monthKey();
      const keys = Array.from({ length: months }, (_, i) => shiftMonth(now, i - (months - 1)));
      const snaps = await Promise.all(keys.map((k) => getDoc(ref("lists", k, "items", productId))));
      return keys.map((k, i) => ({
        month: monthShortLabel(k),
        price: snaps[i].exists() ? ((snaps[i].data().price as number | null | undefined) ?? null) : null,
      }));
    },
    [ref],
  );

  const value = useMemo<ShoppingData>(
    () => ({
      categories,
      products,
      purchases,
      priceRecords,
      lastPrice,
      listItems,
      stores,
      tabs,
      defaultTabId,
      tabOf,
      addTab: async (name) => {
        const order = tabs.reduce((m, t) => Math.max(m, t.order ?? 0), 0) + 1;
        // A primeira aba já nasce padrão: os itens atuais (sem aba) passam a aparecer nela.
        await addDoc(col("tabs"), { name, order, isDefault: tabs.length === 0 });
      },
      renameTab: (id, name) => updateDoc(ref("tabs", id), { name }),
      setDefaultTab: async (id) => {
        const batch = writeBatch(getDb());
        tabs.forEach((t) => batch.update(ref("tabs", t.id), { isDefault: t.id === id }));
        await batch.commit();
      },
      removeTab: async (id) => {
        const rest = tabs.filter((t) => t.id !== id);
        const target = (rest.find((t) => t.isDefault) ?? rest[0])?.id ?? null;
        const batch = writeBatch(getDb());
        listItems.filter((i) => tabOf(i) === id).forEach((i) => batch.update(ref("list", i.id), { tabId: target }));
        if (target && !rest.some((t) => t.isDefault)) batch.update(ref("tabs", target), { isDefault: true });
        batch.delete(ref("tabs", id));
        await batch.commit();
      },
      categoryName: (id) => categories.find((c) => c.id === id)?.name ?? "Sem categoria",

      addCategory: async (name) => {
        await addDoc(col("categories"), { name });
      },
      renameCategory: (id, name) => updateDoc(ref("categories", id), { name }),
      removeCategory: (id) => deleteDoc(ref("categories", id)),

      saveProduct: async ({ id, ...data }) => {
        const docRef = id ? ref("products", id) : doc(col("products"));
        await setDoc(docRef, data, { merge: true });
        return docRef.id;
      },
      removeProduct: (id) => deleteDoc(ref("products", id)),

      setListItem: (id, data) => setDoc(ref("list", id), data, { merge: true }),
      removeListItem: (id) => deleteDoc(ref("list", id)),
      addTempItem: async (data) => {
        await addDoc(col("list"), { ...data, temp: true, checked: false });
      },
      getPriceHistory,

      // Salva a compra no histórico (o mês vem da data da compra) e tira da lista o que foi comprado.
      finishPurchase: async ({ store, date, bought, pendingIds, keepPending }) => {
        const batch = writeBatch(getDb());
        const purchaseRef = doc(col("purchases"));
        batch.set(purchaseRef, {
          month: date.slice(0, 7),
          store,
          date,
          total: bought.reduce((s, i) => s + (i.price ?? 0) * i.quantity, 0),
          items: bought,
        });
        bought.forEach((i) => {
          // Sem preço informado ou item avulso não entra no histórico de preços.
          if (i.price != null && !i.temp) {
            batch.set(doc(col("priceRecords")), {
              productId: i.productId,
              purchaseId: purchaseRef.id,
              store,
              date,
              price: i.price,
              priceType: i.priceType ?? "unit",
              quantity: i.quantity,
              ...(i.variant && { variant: i.variant }),
            });
          }
          batch.delete(ref("list", i.productId));
        });
        if (!keepPending) pendingIds.forEach((id) => batch.delete(ref("list", id)));
        await batch.commit();
        return purchaseRef.id;
      },
      removePurchase: async (id) => {
        const recs = await getDocs(query(col("priceRecords"), where("purchaseId", "==", id)));
        const batch = writeBatch(getDb());
        recs.docs.forEach((r) => batch.delete(r.ref));
        batch.delete(ref("purchases", id));
        await batch.commit();
      },
    }),
    [categories, products, purchases, priceRecords, lastPrice, listItems, stores, tabs, defaultTabId, tabOf, col, ref, getPriceHistory],
  );

  if (error) {
    return (
      <Alert tone="danger" title="Não foi possível carregar a lista de compras">
        Verifique sua conexão e se as regras do Firestore permitem acesso a <code>{"users/{uid}/**"}</code>.
      </Alert>
    );
  }
  if (!migrated || COLS.some((c) => !ready[c])) {
    return (
      <div style={{ display: "flex", justifyContent: "center", padding: "4rem 0", color: "var(--color-primary)" }}>
        <Spinner label="Carregando lista de compras" />
      </div>
    );
  }

  return <ShoppingContext.Provider value={value}>{children}</ShoppingContext.Provider>;
}

export function useShopping(): ShoppingData {
  const ctx = useContext(ShoppingContext);
  if (!ctx) throw new Error("useShopping precisa ser usado dentro de <ShoppingDataProvider>.");
  return ctx;
}
