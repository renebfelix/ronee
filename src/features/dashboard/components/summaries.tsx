"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { collection, getCountFromServer } from "firebase/firestore";
import { Lock } from "lucide-react";
import { useAuth } from "@/components/providers";
import { getDb } from "@/lib/firebase";
import { useFinance } from "@/features/finance";
import { brl, dateBR } from "@/features/finance/lib/format";
import { hasSplits, isOccPaid, isPayable, monthOf, todayStr } from "@/features/finance/lib/finance";
import { ME_ID, SETTINGS_ID } from "@/features/finance/lib/types";
import { useCalendar } from "@/features/calendar";
import { categoryOf, compareOccurrences, timeLabel } from "@/features/calendar/lib/calendar";
import { addDays, shortDateLabel, today as calToday } from "@/features/calendar/lib/dates";
import { expandAll } from "@/features/calendar/lib/recurrence";
import { useTasks } from "@/features/tasks";
import { formatDue, sortTasks } from "@/features/tasks/lib/tasks";
import { useTravel } from "@/features/travel";
import { PHASE_LABEL, tripDays, tripPhase, tripRangeLabel } from "@/features/travel/lib/travel";
import { useNotes } from "@/features/notes";
import { formatUpdated } from "@/features/notes/lib/notes";
import { useShopping } from "@/features/shopping";
import { findVariant, variantLabel } from "@/features/shopping/lib/shopping";
import { slotKey, useNutrition } from "@/features/nutrition";
import { MEAL_LABEL, MEAL_TYPES, compareMeals, formatMl, itemsLabel } from "@/features/nutrition/lib/nutrition";
import { useSleep } from "@/features/sleep";
import { HABIT_LABEL, formatDuration, lastDays, mean, nightStats, nightsBetween, shortDay, sleepDebt, timeOf } from "@/features/sleep/lib/sleep";
import { CardLoading, Meter, MiniList, Stats } from "./ModuleCard";
import styles from "../Dashboard.module.scss";

const sum = (ns: number[]) => ns.reduce((a, b) => a + b, 0);
const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

/* ───────────── Finanças ───────────── */

export function FinanceSummary() {
  const d = useFinance();
  const ym = monthOf(todayStr());
  const month = d.occurrences.filter((o) => o.monthYear === ym);

  const balance = sum(d.accounts.filter((a) => a.isActive).map((a) => d.balances[a.id] ?? 0));
  const income = sum(month.filter((o) => o.tx.type === "INCOME").map((o) => o.amount));
  const mySpent = sum(
    month.filter((o) => o.tx.type === "EXPENSE").flatMap((o) => o.splits.filter((s) => s.responsibleId === ME_ID).map((s) => s.amount)),
  );
  const toReceive = sum(
    month.filter((o) => hasSplits(o.tx)).flatMap((o) => o.splits.filter((s) => s.responsibleId !== ME_ID && !s.isPaid).map((s) => s.amount)),
  );
  const budget = d.settings[SETTINGS_ID]?.monthlyBudget ?? 0;

  const bills = month.filter((o) => isPayable(o) && !isOccPaid(o)).sort((a, b) => a.date.localeCompare(b.date));
  const today = todayStr();

  return (
    <>
      <Stats
        items={[
          { label: "Saldo nas contas", value: brl(balance), tone: balance < 0 ? "danger" : undefined },
          { label: "Receitas do mês", value: brl(income), tone: "success" },
          { label: "Sua parte nas despesas", value: brl(mySpent), tone: "danger" },
          { label: "A receber", value: brl(toReceive), tone: toReceive > 0 ? "warning" : undefined },
        ]}
      />
      {budget > 0 && (
        <Meter
          label="Gasto mensal esperado"
          value={mySpent}
          max={budget}
          hint={budget - mySpent >= 0 ? `${brl(budget - mySpent)} disponível` : `${brl(mySpent - budget)} acima`}
        />
      )}
      <MiniList
        title={bills.length ? `Boletos a pagar · ${brl(sum(bills.map((b) => b.amount)))}` : "Boletos a pagar"}
        empty="Nenhum boleto pendente neste mês."
        items={bills.slice(0, 4).map((o) => ({
          key: o.key,
          title: o.tx.title,
          meta: `Vence ${dateBR(o.date)}`,
          aside: brl(o.amount),
          tone: o.date < today ? "danger" : undefined,
          color: d.catById(o.tx.categoryId)?.color,
          href: "/financas/lancamentos",
        }))}
      />
    </>
  );
}

/* ───────────── Viagens ───────────── */

export function TravelSummary() {
  const { trips, placesByTrip } = useTravel();
  const { occurrences } = useFinance();
  const today = todayStr();

  const withPhase = trips.map((t) => ({ trip: t, phase: tripPhase(t, today) }));
  const ongoing = withPhase.filter((t) => t.phase === "ongoing");
  const upcoming = withPhase.filter((t) => t.phase === "upcoming").sort((a, b) => a.trip.startDate.localeCompare(b.trip.startDate));
  const highlight = ongoing[0] ?? upcoming[0];

  const spentOn = (catId: string | null) =>
    catId ? sum(occurrences.filter((o) => o.tx.type === "EXPENSE" && o.tx.categoryId === catId).map((o) => o.amount)) : 0;

  return (
    <>
      <Stats
        items={[
          { label: "Em andamento", value: ongoing.length, tone: ongoing.length ? "info" : undefined },
          { label: "Planejadas", value: upcoming.length },
          { label: "Total de viagens", value: trips.length },
        ]}
      />
      {highlight ? (
        <Link href={`/viagens/lista/${highlight.trip.id}`} className={styles.highlight}>
          <span className={styles.highlightLabel}>
            {highlight.phase === "ongoing"
              ? `Dia ${tripDays(highlight.trip.startDate, today)} de ${tripDays(highlight.trip.startDate, highlight.trip.endDate)}`
              : (() => {
                  const n = tripDays(today, highlight.trip.startDate) - 1;
                  return n === 1 ? "Começa amanhã" : `Começa em ${n} dias`;
                })()}
          </span>
          <strong>{highlight.trip.name}</strong>
          <span className={styles.highlightMeta}>
            {[highlight.trip.destination, tripRangeLabel(highlight.trip.startDate, highlight.trip.endDate)].filter(Boolean).join(" · ")}
          </span>
          <span className={styles.highlightMeta}>
            {(() => {
              const places = placesByTrip[highlight.trip.id] ?? [];
              const visited = places.filter((p) => p.visited).length;
              return `${plural(places.length, "lugar", "lugares")}${places.length ? ` (${visited} visitados)` : ""} · ${brl(spentOn(highlight.trip.financeCategoryId))} em gastos`;
            })()}
          </span>
        </Link>
      ) : (
        <p className={styles.empty}>Nenhuma viagem em andamento ou planejada.</p>
      )}
      <MiniList
        title="Próximas viagens"
        empty="Sem outras viagens planejadas."
        items={upcoming
          .filter((t) => t !== highlight)
          .slice(0, 3)
          .map(({ trip, phase }) => ({
            key: trip.id,
            title: trip.name,
            meta: tripRangeLabel(trip.startDate, trip.endDate),
            aside: PHASE_LABEL[phase],
            href: `/viagens/lista/${trip.id}`,
          }))}
      />
    </>
  );
}

/* ───────────── Agenda ───────────── */

export function CalendarSummary() {
  const { events, categoriesById } = useCalendar();
  const today = calToday();

  const upcoming = useMemo(
    () => expandAll(events, today, addDays(today, 30)).sort(compareOccurrences),
    [events, today],
  );

  return (
    <MiniList
      title="Próximos compromissos"
      empty="Nada agendado para os próximos 30 dias."
      items={upcoming.slice(0, 5).map((o) => {
        const day = o.startDate < today ? today : o.startDate;
        return {
          key: o.key,
          title: o.event.title,
          meta: timeLabel(o, day),
          aside: day === today ? "Hoje" : day === addDays(today, 1) ? "Amanhã" : shortDateLabel(day),
          tone: day === today ? "info" : undefined,
          color: categoryOf(categoriesById, o.event.category).color,
          href: "/agenda/calendario",
        };
      })}
    />
  );
}

/* ───────────── Tarefas ───────────── */

export function TasksSummary() {
  const { tasks, categoriesById } = useTasks();
  const pending = tasks.filter((t) => !t.done);

  return (
    <MiniList
      title="Próximas tarefas"
      empty="Nenhuma tarefa pendente. 🎉"
      items={sortTasks(pending, "due")
        .slice(0, 5)
        .map((t) => {
          const due = t.dueDate ? formatDue(t.dueDate) : null;
          return {
            key: t.id,
            title: t.title,
            meta: categoriesById[t.category]?.name ?? "Sem categoria",
            aside: due ? (due.overdue ? `Atrasada · ${due.label}` : due.label) : "Sem prazo",
            tone: due?.overdue ? "danger" : due?.label === "Hoje" ? "warning" : undefined,
            color: categoriesById[t.category]?.color,
            href: "/tarefas/lista",
          };
        })}
    />
  );
}

/* ───────────── Notas ───────────── */

export function NotesSummary() {
  const { notes, folders } = useNotes();
  const recent = [...notes].sort((a, b) => b.updatedAt - a.updatedAt).slice(0, 4);
  const folderById = Object.fromEntries(folders.map((f) => [f.id, f]));

  return (
    <>
      <Stats
        items={[
          { label: "Notas", value: notes.length },
          { label: "Pastas", value: folders.length },
          { label: "Fixadas", value: notes.filter((n) => n.pinned).length },
        ]}
      />
      <MiniList
        title="Editadas recentemente"
        empty="Você ainda não criou nenhuma nota."
        items={recent.map((n) => ({
          key: n.id,
          title: n.title || "Sem título",
          meta: n.folderId ? (folderById[n.folderId]?.name ?? "Sem pasta") : "Sem pasta",
          aside: formatUpdated(n.updatedAt),
          color: n.folderId ? folderById[n.folderId]?.color : undefined,
          href: "/notas",
        }))}
      />
    </>
  );
}

/* ───────────── Lista de compras ───────────── */

export function ShoppingSummary() {
  const shop = useShopping();
  const items = shop.listItems;
  const checked = items.filter((i) => i.checked).length;
  const productById = new Map(shop.products.map((p) => [p.id, p]));

  // O que ainda falta comprar (fora do carrinho), agrupado por categoria e em ordem alfabética.
  const toBuy = items
    .filter((i) => !i.checked)
    .map((i) => {
      const product = i.temp ? undefined : productById.get(i.id);
      const variant = product ? findVariant(product, i.variantId) : undefined;
      const qty = i.quantity ?? 1;
      const unit = product?.unit ?? i.unit ?? "unidade";
      return {
        id: i.id,
        name: product?.name ?? i.name ?? "Item removido",
        group: i.temp ? "Avulso" : shop.categoryName(product?.categoryId),
        variant: variant ? variantLabel(variant) : "",
        qty: `${qty.toLocaleString("pt-BR")} ${unit}`,
      };
    })
    .sort((x, y) => x.group.localeCompare(y.group, "pt-BR") || x.name.localeCompare(y.name, "pt-BR"));
  const LIMIT = 8;

  return (
    <>
      {items.length > 0 && (
        <Meter label="Progresso da lista" value={checked} max={items.length} hint={`${checked} de ${items.length}`} />
      )}
      <MiniList
        title={toBuy.length > LIMIT ? `Produtos a comprar · mostrando ${LIMIT} de ${toBuy.length}` : "Produtos a comprar"}
        empty={items.length ? "Tudo comprado! Nada pendente na lista." : "A lista de compras está vazia."}
        items={[
          ...toBuy.slice(0, LIMIT).map((i) => ({
            key: i.id,
            title: i.name,
            meta: [i.group, i.variant].filter(Boolean).join(" · "),
            aside: i.qty,
            href: "/compras/lista",
          })),
          ...(toBuy.length > LIMIT
            ? [{ key: "__more", title: `+ ${plural(toBuy.length - LIMIT, "outro produto", "outros produtos")}`, meta: "Abrir a lista", href: "/compras/lista" }]
            : []),
        ]}
      />
    </>
  );
}

/* ───────────── Alimentação ───────────── */

export function NutritionSummary() {
  const n = useNutrition();
  const date = calToday();
  const meals = [...(n.mealsByDate[date] ?? [])].sort(compareMeals);
  const water = n.waterByDate[date]?.ml ?? 0;
  const goal = n.settings.waterGoalMl;
  const planned = MEAL_TYPES.flatMap((t) =>
    (n.menuBySlot[slotKey(date, t)] ?? [])
      .filter((e) => n.recipesById[e.recipeId] && !meals.some((m) => m.recipeId === e.recipeId && m.type === t))
      .map((e) => ({ e, t })),
  );

  return (
    <>
      <Stats
        items={[
          { label: "Água hoje", value: `${formatMl(water)} / ${formatMl(goal)}`, tone: water >= goal ? "success" : undefined },
          { label: "Refeições hoje", value: meals.length },
          { label: "Pratos planejados", value: planned.length },
        ]}
      />
      <MiniList
        title="Hoje"
        empty="Nenhuma refeição registrada nem planejada para hoje."
        items={[
          ...meals.slice(0, 4).map((m) => ({
            key: m.id,
            title: itemsLabel(m),
            meta: MEAL_LABEL[m.type],
            aside: m.time,
            href: "/alimentacao/diario",
          })),
          ...planned.slice(0, Math.max(0, 4 - meals.length)).map(({ e, t }) => ({
            key: e.id,
            title: n.recipesById[e.recipeId].name,
            meta: `${MEAL_LABEL[t]} · no cardápio`,
            aside: "planejado",
            href: "/alimentacao/cardapio",
          })),
        ]}
      />
    </>
  );
}

/* ───────────── Sono ───────────── */

export function SleepSummary() {
  const s = useSleep();
  const goal = s.settings.goalHours * 60;
  const [start, end] = lastDays(7);
  const week = nightsBetween(s.nights, start, end);
  const last = s.nights[0];
  const lastAsleep = last ? nightStats(last).asleep : null;
  const avg = week.length ? mean(week.map((n) => nightStats(n).asleep)) : null;

  return (
    <>
      <Stats
        items={[
          {
            label: s.bedSince ? `Dormindo desde ${timeOf(s.bedSince)}` : "Última noite",
            value: lastAsleep !== null ? formatDuration(lastAsleep) : "–",
            tone: lastAsleep === null ? undefined : lastAsleep >= goal ? "success" : "warning",
          },
          { label: "Média em 7 dias", value: avg !== null ? formatDuration(avg) : "–", tone: avg === null ? undefined : avg >= goal ? "success" : "warning" },
          { label: "Débito em 7 dias", value: week.length ? formatDuration(sleepDebt(week, s.settings.goalHours)) : "–" },
        ]}
      />
      <MiniList
        title="Últimas noites"
        empty="Nenhuma noite registrada ainda."
        items={s.nights.slice(0, 4).map((n) => {
          const st = nightStats(n);
          return {
            key: n.id,
            title: `${timeOf(n.bedTime)} → ${timeOf(n.wakeTime)} · ${"★".repeat(n.quality)}`,
            meta: [shortDay(n.id), ...n.tags.slice(0, 2).map((t) => HABIT_LABEL[t] ?? t)].join(" · "),
            aside: formatDuration(st.asleep),
            tone: st.asleep >= goal ? "success" : "warning",
            href: "/saude/sono",
          };
        })}
      />
    </>
  );
}

/* ───────────── Senhas ───────────── */

/** O cofre fica bloqueado: aqui só contamos os registros, sem ler nem decifrar nada. */
export function PasswordsSummary() {
  const { user } = useAuth();
  const uid = user!.uid;
  const [counts, setCounts] = useState<{ entries: number; tags: number } | null | "error">(null);

  useEffect(() => {
    const col = (name: string) => collection(getDb(), "users", uid, "modules", "passwords", name);
    Promise.all([getCountFromServer(col("entries")), getCountFromServer(col("tags"))])
      .then(([e, t]) => setCounts({ entries: e.data().count, tags: t.data().count }))
      .catch(() => setCounts("error"));
  }, [uid]);

  if (counts === null) return <CardLoading label="Contando senhas" />;

  return (
    <>
      {counts === "error" ? (
        <p className={styles.empty}>Não foi possível contar as senhas agora.</p>
      ) : (
        <Stats
          items={[
            { label: "Senhas salvas", value: counts.entries },
            { label: "Tags", value: counts.tags },
          ]}
        />
      )}
      <p className={styles.note}>
        <Lock size={14} aria-hidden /> Cofre protegido pela senha de segurança. Abra o módulo para ver os dados.
      </p>
    </>
  );
}
