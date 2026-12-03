"use client";

import { useId, useState, type ReactNode } from "react";
import {
  CheckCheck,
  CircleDollarSign,
  ClipboardPlus,
  FolderTree,
  ListPlus,
  PackageSearch,
  Plus,
  ShoppingBasket,
  ShoppingCart,
  Star,
  Store,
  Tag,
  Trash2,
  TrendingUp,
  X,
} from "lucide-react";
import { PageHeader } from "@/components/layout";
import { Badge, Button, Card, EmptyState, IconButton, Modal } from "@/components/ui";
import { getNavSubItem } from "@/config/navigation";
import { cn } from "@/lib/utils/cn";
import { ConfirmModal, ErrorText, Field, FieldGroup, Segmented, ui } from "@/features/finance/components/kit";
import { brl } from "@/features/finance/lib/format";
import { useShopping } from "./data/ShoppingDataProvider";
import { findVariant, matches, PRICE_TYPES, TEMP_GROUP, todayKey, UNITS, variantLabel } from "./lib/shopping";
import type { ListItem, ListTab, PriceType, Product, PurchaseItem } from "./lib/types";
import { ProductThumb, SearchInput, VariantSelect } from "./components/parts";
import styles from "./components/Shopping.module.scss";

export function ShoppingListView() {
  const s = useShopping();
  const { label, icon } = getNavSubItem("shopping-list");
  // Aba aberta: a escolhida (se ainda existir) ou a padrão.
  const [selectedTab, setSelectedTab] = useState<string>();
  const activeTab = s.tabs.some((t) => t.id === selectedTab) ? selectedTab : s.defaultTabId;
  const items = activeTab ? s.listItems.filter((i) => s.tabOf(i) === activeTab) : s.listItems;
  const tabCount = (id: string) => s.listItems.filter((i) => s.tabOf(i) === id).length;
  const [managingTabs, setManagingTabs] = useState(false);
  const [adding, setAdding] = useState(false);
  const [addingTemp, setAddingTemp] = useState(false);
  // `inCart` = valor inicial do "foi para o carrinho?".
  const [pricing, setPricing] = useState<{ product: Product; inCart: boolean } | null>(null);
  const [finishing, setFinishing] = useState(false);

  const itemOf = (id: string) => items.find((i) => i.id === id);
  // Itens avulsos viram "produtos" só para exibição (sem cadastro nem foto).
  const tempProducts: Product[] = items
    .filter((i) => i.temp)
    .map((i) => ({ id: i.id, name: i.name ?? "Item", unit: i.unit ?? UNITS[0], categoryId: TEMP_GROUP }));
  const inList = [...s.products.filter((p) => itemOf(p.id)), ...tempProducts];
  // Tudo o que não está na aba ativa; um produto que está em outra aba é movido para a ativa ao adicionar.
  const available = s.products.filter((p) => !itemOf(p.id));
  const otherTabName = (productId: string) => {
    const it = s.listItems.find((i) => i.id === productId);
    return it ? s.tabs.find((t) => t.id === s.tabOf(it))?.name : undefined;
  };

  const groupMap = new Map<string, Product[]>();
  inList.forEach((p) => {
    const k = p.categoryId ?? "none";
    groupMap.set(k, [...(groupMap.get(k) ?? []), p]);
  });
  const groups = [...groupMap.entries()].map(([k, list]) => ({
    key: k,
    name: k === TEMP_GROUP ? "Itens avulsos" : s.categoryName(k),
    list,
  }));

  const total = items.filter((i) => i.checked).reduce((sum, i) => sum + (i.price ?? 0) * (i.quantity ?? 1), 0);
  const expected = items.reduce((sum, i) => {
    // Item avulso não tem histórico: usa o preço informado nele.
    const price = i.temp ? (i.price ?? 0) : (s.lastPrice.get(i.id) ?? i.price ?? 0);
    return sum + price * (i.quantity ?? 1);
  }, 0);
  const inCart = inList.filter((p) => itemOf(p.id)?.checked);

  const add = (p: Product, quantity: number, variantId: string | null) =>
    s.setListItem(p.id, { checked: false, quantity, variantId, ...(activeTab && { tabId: activeTab }) });

  const toggle = async (p: Product) => {
    const it = itemOf(p.id)!;
    if (!it.checked && it.price == null) return setPricing({ product: p, inCart: true }); // pede o preço ao marcar
    await s.setListItem(p.id, { checked: !it.checked });
  };

  return (
    <>
      <PageHeader
        icon={icon}
        title={label}
        description="Monte sua lista, marque o que foi para o carrinho e finalize: a compra vai para o histórico no mês da data informada."
      />

      <div className={styles.toolbar}>
        <Button icon={ListPlus} onClick={() => setAdding(true)}>
          Adicionar dos produtos
        </Button>
        <Button variant="outline" icon={ClipboardPlus} onClick={() => setAddingTemp(true)} title="Item comprado pontualmente, sem cadastro nos produtos">
          Item avulso
        </Button>
        <Button variant="ghost" icon={FolderTree} onClick={() => setManagingTabs(true)} title="Separe a lista em abas (ex.: Alimentação, Casa, Pessoais)">
          {s.tabs.length ? "Abas" : "Criar abas"}
        </Button>
      </div>

      {s.tabs.length > 0 && (
        <div className={styles.listTabs} role="tablist" aria-label="Abas da lista">
          {s.tabs.map((t) => (
            <button
              key={t.id}
              type="button"
              role="tab"
              aria-selected={activeTab === t.id}
              className={cn(styles.listTab, activeTab === t.id && styles.listTabOn)}
              onClick={() => setSelectedTab(t.id)}
            >
              {t.id === s.defaultTabId && <Star size={13} aria-label="Aba padrão" />}
              {t.name}
              <span className={styles.listTabCount}>{tabCount(t.id)}</span>
            </button>
          ))}
        </div>
      )}

      {inList.length === 0 ? (
        <EmptyState
          icon={ShoppingBasket}
          title={activeTab ? "Aba vazia" : "Lista vazia"}
          description={`Nenhum item ${activeTab ? "nesta aba" : "na lista"}. Adicione produtos cadastrados ou um item avulso.`}
        />
      ) : (
        <>
          <Card className={styles.progressCard}>
            <span className={styles.progressText}>
              <CheckCheck size={18} aria-hidden />
              <span>
                <strong>{inCart.length}</strong> de <strong>{inList.length}</strong> no carrinho
              </span>
            </span>
            <div className={styles.progress}>
              <span style={{ width: `${(inCart.length / inList.length) * 100}%` }} />
            </div>
          </Card>

          {groups.map((g) => (
            <section className={styles.group} key={g.key}>
              <h3 className={styles.groupTitle}>
                <Tag size={14} aria-hidden /> {g.name}
                <span className={styles.count}>{g.list.length}</span>
              </h3>
              <Card padding="none">
                <ul className={styles.list}>
                  {g.list.map((p) => {
                    const it = itemOf(p.id)!;
                    const variant = findVariant(p, it.variantId);
                    return (
                      <li className={cn(styles.row, it.checked && styles.rowDone)} key={p.id}>
                        <input
                          type="checkbox"
                          className={styles.checkbox}
                          checked={!!it.checked}
                          onChange={() => toggle(p)}
                          aria-label={`Marcar ${p.name} no carrinho`}
                        />
                        <ProductThumb src={p.imageUrl} alt={p.name} zoom />
                        <div className={styles.main}>
                          <span className={styles.name}>
                            <span>{p.name}</span>
                          </span>
                          {variant && <span className={styles.variantLabel}>{variantLabel(variant)}</span>}
                          <span className={styles.meta}>
                            {it.price != null ? (
                              <>
                                {`${it.quantity ?? 1} ${p.unit} × ${brl(it.price)}`}
                                {it.priceType === "wholesale" && <Badge tone="info">Atacado</Badge>}
                              </>
                            ) : (
                              <>
                                <Badge tone="warning">Preço pendente</Badge> {it.quantity ?? 1} {p.unit}
                              </>
                            )}
                          </span>
                        </div>
                        {it.checked && it.price != null && (
                          <strong className={styles.subtotal} title="Quanto este item somou no carrinho">
                            {brl(it.price * (it.quantity ?? 1))}
                          </strong>
                        )}
                        <div className={styles.actions}>
                          <IconButton
                            icon={CircleDollarSign}
                            size="sm"
                            label={`Preço e quantidade de ${p.name}`}
                            onClick={() => setPricing({ product: p, inCart: !!it.checked })}
                          />
                          <IconButton icon={X} size="sm" label={`Remover ${p.name} da lista`} onClick={() => s.removeListItem(p.id)} />
                        </div>
                      </li>
                    );
                  })}
                </ul>
              </Card>
            </section>
          ))}
        </>
      )}

      <footer className={styles.totals}>
        <div className={styles.stat}>
          <span className={styles.statIcon}>
            <ShoppingCart size={18} aria-hidden />
          </span>
          <div>
            <small>No carrinho</small>
            <strong>{brl(total)}</strong>
          </div>
        </div>
        <div className={styles.stat}>
          <span className={cn(styles.statIcon, styles.statIconAlt)}>
            <TrendingUp size={18} aria-hidden />
          </span>
          <div>
            <small>Previsão</small>
            <strong>{brl(expected)}</strong>
          </div>
        </div>
        <Button className={styles.totalsAction} icon={CheckCheck} disabled={inCart.length === 0} onClick={() => setFinishing(true)}>
          Finalizar compras
        </Button>
      </footer>

      {finishing && (
        <FinishModal
          bought={inCart.map((p): PurchaseItem => {
            const it = itemOf(p.id)!;
            const variant = findVariant(p, it.variantId);
            return {
              productId: p.id,
              name: p.name,
              unit: p.unit,
              price: it.price ?? null,
              priceType: it.priceType ?? "unit",
              quantity: it.quantity ?? 1,
              // O Firestore não aceita campos undefined.
              ...(variant && { variant: variantLabel(variant) }),
              ...(it.temp && { temp: true }),
            };
          })}
          pendingCount={inList.length - inCart.length}
          onClose={() => setFinishing(false)}
          onConfirm={async ({ store, date, bought, keepPending }) => {
            await s.finishPurchase({
              store,
              date,
              bought,
              keepPending,
              pendingIds: inList.filter((p) => !itemOf(p.id)?.checked).map((p) => p.id),
            });
            setFinishing(false);
          }}
        />
      )}

      {adding && <AddModal available={available} otherTabName={otherTabName} onAdd={add} onClose={() => setAdding(false)} />}

      {addingTemp && (
        <TempItemModal
          onClose={() => setAddingTemp(false)}
          onSave={async (data) => {
            await s.addTempItem({ ...data, ...(activeTab && { tabId: activeTab }) });
            setAddingTemp(false);
          }}
        />
      )}

      {pricing && (
        <PriceModal
          product={pricing.product}
          item={itemOf(pricing.product.id)}
          initialInCart={pricing.inCart}
          tabId={activeTab}
          onClose={() => setPricing(null)}
          onSave={async ({ price, priceType, quantity, variantId, inCart, tabId }) => {
            await s.setListItem(pricing.product.id, { price, priceType, quantity, variantId, checked: inCart, ...(tabId && { tabId }) });
            setPricing(null);
          }}
        />
      )}

      {managingTabs && <TabsModal onClose={() => setManagingTabs(false)} />}
    </>
  );
}

/* ------------------------------------------------------------------ */

const TAB_SUGGESTIONS = ["Alimentação", "Casa", "Pessoais", "Limpeza", "Farmácia", "Pet"];
const sameName = (a: string, b: string) => a.trim().toLocaleLowerCase("pt-BR") === b.trim().toLocaleLowerCase("pt-BR");

/** Cria, renomeia e exclui abas da lista e define a aba padrão. */
function TabsModal({ onClose }: { onClose: () => void }) {
  const s = useShopping();
  const [name, setName] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [removing, setRemoving] = useState<ListTab | null>(null);
  const suggestions = TAB_SUGGESTIONS.filter((n) => !s.tabs.some((t) => sameName(t.name, n)));

  const run = async (fn: () => Promise<void>) => {
    setError(null);
    try {
      await fn();
    } catch {
      setError("Não foi possível salvar. Verifique sua conexão e tente de novo.");
    }
  };
  const create = (n: string) =>
    run(async () => {
      const v = n.trim();
      if (!v) return;
      if (s.tabs.some((t) => sameName(t.name, v))) return setError("Já existe uma aba com esse nome.");
      await s.addTab(v);
      setName("");
    });
  const rename = (t: ListTab, n: string) =>
    run(async () => {
      const v = n.trim();
      if (!v || v === t.name) return;
      if (s.tabs.some((o) => o.id !== t.id && sameName(o.name, v))) return setError("Já existe uma aba com esse nome.");
      await s.renameTab(t.id, v);
    });

  return (
    <Modal
      open
      onClose={onClose}
      title="Abas da lista"
      footer={
        <Button variant="ghost" onClick={onClose}>
          Fechar
        </Button>
      }
    >
      <div className={ui.stack}>
        <p className={styles.muted}>
          Separe a lista em abas. A aba padrão (<Star size={12} aria-hidden />) abre primeiro e recebe os itens sem aba.
        </p>
        {s.tabs.length > 0 && (
          <ul className={styles.tabEditList}>
            {s.tabs.map((t) => {
              const isDefault = t.id === s.defaultTabId;
              return (
                <li key={t.id}>
                  <IconButton
                    icon={Star}
                    size="sm"
                    variant={isDefault ? "primary" : undefined}
                    label={isDefault ? `${t.name} é a aba padrão` : `Tornar ${t.name} a aba padrão`}
                    onClick={() => !isDefault && run(() => s.setDefaultTab(t.id))}
                  />
                  <input
                    className={ui.input}
                    defaultValue={t.name}
                    aria-label={`Nome da aba ${t.name}`}
                    onBlur={(e) => rename(t, e.target.value)}
                    onKeyDown={(e) => e.key === "Enter" && e.currentTarget.blur()}
                  />
                  <IconButton icon={Trash2} size="sm" label={`Excluir aba ${t.name}`} onClick={() => setRemoving(t)} />
                </li>
              );
            })}
          </ul>
        )}
        <form
          className={styles.tabCreate}
          onSubmit={(e) => {
            e.preventDefault();
            create(name);
          }}
        >
          <input className={ui.input} placeholder="Nova aba (ex.: Alimentação)" value={name} onChange={(e) => setName(e.target.value)} autoFocus />
          <Button type="submit" icon={Plus} disabled={!name.trim()}>
            Criar
          </Button>
        </form>
        {suggestions.length > 0 && (
          <div className={styles.tabSuggestions}>
            <small className={styles.muted}>Sugestões:</small>
            {suggestions.map((n) => (
              <button key={n} type="button" className={styles.tabChip} onClick={() => create(n)}>
                <Plus size={12} aria-hidden /> {n}
              </button>
            ))}
          </div>
        )}
        {error && <ErrorText>{error}</ErrorText>}
      </div>
      <ConfirmModal
        open={!!removing}
        title="Excluir aba"
        text={
          removing
            ? s.tabs.length > 1
              ? `Excluir “${removing.name}”? Os itens dela vão para a aba padrão.`
              : `Excluir “${removing.name}”? A lista volta a ficar sem abas (os itens continuam nela).`
            : ""
        }
        onClose={() => setRemoving(null)}
        onConfirm={() => {
          const t = removing!;
          setRemoving(null);
          run(() => s.removeTab(t.id));
        }}
      />
    </Modal>
  );
}

/** Modal com rodapé Cancelar/Salvar ligado a um <form> (Enter também envia). */
function FormModal({
  title,
  submitLabel,
  canSubmit,
  onClose,
  onSubmit,
  children,
}: {
  title: string;
  submitLabel: string;
  canSubmit: boolean;
  onClose: () => void;
  onSubmit: () => Promise<void>;
  children: ReactNode;
}) {
  const formId = useId();
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(false);
  const submit = async () => {
    if (!canSubmit || saving) return;
    setSaving(true);
    setError(false);
    try {
      await onSubmit();
    } catch {
      setError(true);
      setSaving(false);
    }
  };
  return (
    <Modal
      open
      onClose={onClose}
      title={title}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Cancelar
          </Button>
          <Button type="submit" form={formId} loading={saving} disabled={!canSubmit}>
            {submitLabel}
          </Button>
        </>
      }
    >
      <form
        id={formId}
        className={ui.stack}
        onSubmit={(e) => {
          e.preventDefault();
          submit();
        }}
      >
        {children}
        {error && <ErrorText>Não foi possível salvar. Verifique sua conexão e tente de novo.</ErrorText>}
      </form>
    </Modal>
  );
}

const positive = (v: string) => v !== "" && Number.isFinite(Number(v)) && Number(v) > 0;

function AddModal({
  available,
  otherTabName,
  onAdd,
  onClose,
}: {
  available: Product[];
  /** Aba em que o produto já está (quando está em outra aba). */
  otherTabName: (productId: string) => string | undefined;
  onAdd: (p: Product, quantity: number, variantId: string | null) => Promise<void>;
  onClose: () => void;
}) {
  const s = useShopping();
  const [search, setSearch] = useState("");
  const found = available.filter((p) => matches(search, p.name, s.categoryName(p.categoryId)));
  return (
    <Modal open onClose={onClose} title="Adicionar à lista" size="lg">
      {s.products.length === 0 ? (
        <p className={styles.muted}>Nenhum produto cadastrado ainda. Cadastre-os em Produtos.</p>
      ) : available.length === 0 ? (
        <p className={styles.muted}>Todos os produtos já estão {s.tabs.length ? "nesta aba" : "na lista"}.</p>
      ) : (
        <>
          <SearchInput value={search} onChange={setSearch} autoFocus />
          {found.length === 0 ? (
            <EmptyState icon={PackageSearch} title="Nada encontrado" description={`Nenhum produto encontrado para “${search}”.`} />
          ) : (
            <ul className={styles.list}>
              {found.map((p) => (
                <AddListRow key={p.id} product={p} inTab={otherTabName(p.id)} onAdd={onAdd} />
              ))}
            </ul>
          )}
        </>
      )}
    </Modal>
  );
}

function AddListRow({
  product,
  inTab,
  onAdd,
}: {
  product: Product;
  inTab?: string;
  onAdd: (p: Product, quantity: number, variantId: string | null) => Promise<void>;
}) {
  const [qty, setQty] = useState("1");
  const [variantId, setVariantId] = useState<string | null>(product.variants?.length === 1 ? product.variants[0].id : null);
  const [busy, setBusy] = useState(false);
  return (
    <li className={styles.row} style={{ paddingInline: 0 }}>
      <ProductThumb src={product.imageUrl} alt={product.name} />
      <div className={styles.main}>
        <span className={styles.name}>
          <span>{product.name}</span>
        </span>
        <span className={styles.meta}>
          {product.unit}
          {inTab && <Badge tone="info">{`Em ${inTab}`}</Badge>}
        </span>
        <VariantSelect className={styles.variantSelect} product={product} value={variantId} onChange={setVariantId} />
      </div>
      <input
        className={cn(ui.input, styles.qtyInline)}
        type="number"
        min="0"
        step="any"
        value={qty}
        onChange={(e) => setQty(e.target.value)}
        aria-label={`Quantidade de ${product.name}`}
      />
      <IconButton
        icon={Plus}
        variant="primary"
        label={`Adicionar ${product.name}`}
        disabled={!positive(qty) || busy}
        onClick={async () => {
          setBusy(true);
          try {
            await onAdd(product, Number(qty), variantId);
          } finally {
            setBusy(false);
          }
        }}
      />
    </li>
  );
}

/** Item comprado pontualmente: fica só na lista, sem ir para os produtos. */
function TempItemModal({
  onClose,
  onSave,
}: {
  onClose: () => void;
  onSave: (data: { name: string; unit: string; quantity: number }) => Promise<void>;
}) {
  const [name, setName] = useState("");
  const [unit, setUnit] = useState(UNITS[0]);
  const [qty, setQty] = useState("1");
  return (
    <FormModal
      title="Item avulso"
      submitLabel="Adicionar"
      canSubmit={!!name.trim() && positive(qty)}
      onClose={onClose}
      onSubmit={() => onSave({ name: name.trim(), unit, quantity: Number(qty) })}
    >
      <p className={styles.muted}>Fica só na lista: não é cadastrado nos produtos nem entra no histórico de preços.</p>
      <Field label="Nome">
        <input className={ui.input} autoFocus placeholder="Ex.: Vela de aniversário" value={name} onChange={(e) => setName(e.target.value)} />
      </Field>
      <div className={ui.grid2}>
        <Field label="Unidade">
          <select className={ui.select} value={unit} onChange={(e) => setUnit(e.target.value)}>
            {UNITS.map((u) => (
              <option key={u}>{u}</option>
            ))}
          </select>
        </Field>
        <Field label="Quantidade">
          <input className={ui.input} type="number" step="any" min="0" value={qty} onChange={(e) => setQty(e.target.value)} />
        </Field>
      </div>
    </FormModal>
  );
}

function PriceModal({
  product,
  item,
  initialInCart,
  tabId: initialTab,
  onClose,
  onSave,
}: {
  product: Product;
  item?: ListItem;
  initialInCart: boolean;
  tabId?: string;
  onClose: () => void;
  onSave: (data: {
    price: number | null;
    priceType: PriceType;
    quantity: number;
    variantId: string | null;
    inCart: boolean;
    tabId?: string;
  }) => Promise<void>;
}) {
  const s = useShopping();
  const [tabId, setTabId] = useState(initialTab);
  const [price, setPrice] = useState(item?.price != null ? String(item.price) : "");
  const [priceType, setPriceType] = useState<PriceType>(item?.priceType ?? "unit");
  const [qty, setQty] = useState(String(item?.quantity ?? 1));
  const [variantId, setVariantId] = useState<string | null>(findVariant(product, item?.variantId)?.id ?? null);
  const [inCart, setInCart] = useState(initialInCart);
  const priceOk = price === "" || (Number.isFinite(Number(price)) && Number(price) >= 0);
  return (
    <FormModal
      title={product.name}
      submitLabel="Salvar"
      canSubmit={positive(qty) && priceOk}
      onClose={onClose}
      onSubmit={() => onSave({ price: price === "" ? null : Number(price), priceType, quantity: Number(qty), variantId, inCart, tabId })}
    >
      {s.tabs.length > 1 && (
        <Field label="Aba">
          <select className={ui.select} value={tabId} onChange={(e) => setTabId(e.target.value)}>
            {s.tabs.map((t) => (
              <option key={t.id} value={t.id}>
                {t.name}
              </option>
            ))}
          </select>
        </Field>
      )}
      {!!product.variants?.length && (
        <Field label="Marca e tamanho">
          <VariantSelect product={product} value={variantId} onChange={setVariantId} />
        </Field>
      )}
      <FieldGroup label="Tipo de preço">
        <Segmented
          value={priceType}
          onChange={setPriceType}
          label="Tipo de preço"
          options={(Object.keys(PRICE_TYPES) as PriceType[]).map((t) => ({ value: t, label: PRICE_TYPES[t] }))}
        />
      </FieldGroup>
      <div className={ui.grid2}>
        <Field label={`Preço por ${product.unit} (R$) · opcional`}>
          <input
            className={ui.input}
            type="number"
            step="0.01"
            min="0"
            inputMode="decimal"
            placeholder="Não informado"
            value={price}
            onChange={(e) => setPrice(e.target.value)}
            autoFocus
          />
        </Field>
        <Field label="Quantidade">
          <input className={ui.input} type="number" step="any" min="0" value={qty} onChange={(e) => setQty(e.target.value)} />
        </Field>
      </div>
      <label className={ui.check}>
        <input type="checkbox" checked={inCart} onChange={(e) => setInCart(e.target.checked)} />
        Produto adicionado ao carrinho?
      </label>
    </FormModal>
  );
}

function FinishModal({
  bought,
  pendingCount,
  onClose,
  onConfirm,
}: {
  bought: PurchaseItem[];
  /** Itens da lista que não foram para o carrinho. */
  pendingCount: number;
  onClose: () => void;
  onConfirm: (data: { store: string; date: string; bought: PurchaseItem[]; keepPending: boolean }) => Promise<void>;
}) {
  const s = useShopping();
  const listId = useId();
  const [store, setStore] = useState("");
  const [date, setDate] = useState(todayKey());
  const [keepPending, setKeepPending] = useState(true);
  const total = bought.reduce((sum, i) => sum + (i.price ?? 0) * i.quantity, 0);

  return (
    <FormModal
      title="Finalizar compras"
      submitLabel="Concluir compras"
      canSubmit={!!store.trim() && !!date}
      onClose={onClose}
      onSubmit={() => onConfirm({ store: store.trim(), date, bought, keepPending })}
    >
      <p className={styles.summary}>
        <ShoppingCart size={16} aria-hidden /> {bought.length} {bought.length === 1 ? "item comprado" : "itens comprados"} ·{" "}
        <strong>{brl(total)}</strong>
      </p>
      <Field label="Mercado">
        <span style={{ position: "relative", display: "flex", alignItems: "center" }}>
          <Store size={16} style={{ position: "absolute", left: 12, color: "var(--color-text-subtle)" }} aria-hidden />
          <input
            className={ui.input}
            style={{ paddingLeft: 36 }}
            autoFocus
            list={listId}
            placeholder="Ex.: Atacadão"
            value={store}
            onChange={(e) => setStore(e.target.value)}
          />
        </span>
        <datalist id={listId}>
          {s.stores.map((st) => (
            <option key={st} value={st} />
          ))}
        </datalist>
      </Field>
      <Field label="Data da compra" hint="A compra entra no histórico no mês desta data.">
        <input className={ui.input} type="date" value={date} onChange={(e) => setDate(e.target.value)} />
      </Field>
      {pendingCount > 0 && (
        <fieldset className={styles.radioGroup}>
          <legend>
            {pendingCount === 1
              ? "1 item não foi para o carrinho. O que fazer com ele?"
              : `${pendingCount} itens não foram para o carrinho. O que fazer com eles?`}
          </legend>
          <label>
            <input type="radio" name="pending" checked={keepPending} onChange={() => setKeepPending(true)} />
            Manter na lista
          </label>
          <label>
            <input type="radio" name="pending" checked={!keepPending} onChange={() => setKeepPending(false)} />
            Remover da lista
          </label>
        </fieldset>
      )}
    </FormModal>
  );
}
