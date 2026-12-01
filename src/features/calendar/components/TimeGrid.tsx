"use client";

import { useEffect, useRef, useState, type CSSProperties } from "react";
import { Repeat } from "lucide-react";
import { cn } from "@/lib/utils/cn";
import { useCalendar } from "../data/CalendarDataProvider";
import { categoryOf } from "../lib/calendar";
import { parseDate, today, WEEKDAYS_SHORT, weekday } from "../lib/dates";
import type { Occurrence } from "../lib/types";
import styles from "./Calendar.module.scss";

/** Altura de uma hora na grade (px). */
const HOUR_PX = 48;
/** Duração mínima exibida, para o título caber. */
const MIN_MINUTES = 30;
const HOURS = Array.from({ length: 24 }, (_, h) => h);
const pad = (n: number) => String(n).padStart(2, "0");

function toMinutes(time: string | null) {
  if (!time) return 0;
  const [h, m] = time.split(":").map(Number);
  return h * 60 + m;
}

/** Eventos que vão na faixa "dia inteiro" (sem posição na grade de horas). */
function isBlock(o: Occurrence) {
  return o.event.allDay || o.startDate !== o.endDate;
}

interface Placed {
  o: Occurrence;
  start: number;
  end: number;
  lane: number;
  lanes: number;
}

/** Distribui eventos sobrepostos lado a lado (cada grupo de sobreposição divide a largura). */
function layoutDay(list: Occurrence[]): Placed[] {
  const items = list
    .map((o) => {
      const start = toMinutes(o.event.startTime);
      const end = Math.min(Math.max(toMinutes(o.event.endTime), start + MIN_MINUTES), 24 * 60);
      return { o, start, end, lane: 0, lanes: 1 };
    })
    .sort((a, b) => a.start - b.start || b.end - a.end);

  const out: Placed[] = [];
  let group: Placed[] = [];
  let laneEnds: number[] = [];
  let groupEnd = -1;
  const flush = () => {
    for (const p of group) p.lanes = laneEnds.length;
    out.push(...group);
    group = [];
    laneEnds = [];
  };

  for (const it of items) {
    if (it.start >= groupEnd) flush();
    let lane = laneEnds.findIndex((end) => end <= it.start);
    if (lane === -1) lane = laneEnds.length;
    laneEnds[lane] = it.end;
    it.lane = lane;
    group.push(it);
    groupEnd = Math.max(groupEnd, it.end);
  }
  flush();
  return out;
}

/** Visão por horário: um dia ou uma semana (colunas = dias). */
export function TimeGrid({
  days,
  byDay,
  selected,
  onSelect,
  onCreate,
  onOpen,
}: {
  days: string[];
  byDay: Record<string, Occurrence[]>;
  selected: string;
  onSelect: (day: string) => void;
  onCreate: (day: string, time?: string) => void;
  onOpen: (o: Occurrence) => void;
}) {
  const s = useCalendar();
  const now = today();
  const scrollRef = useRef<HTMLDivElement>(null);
  const single = days.length === 1;

  // Linha do horário atual, atualizada a cada minuto.
  const [nowMin, setNowMin] = useState(() => {
    const d = new Date();
    return d.getHours() * 60 + d.getMinutes();
  });
  useEffect(() => {
    const id = setInterval(() => {
      const d = new Date();
      setNowMin(d.getHours() * 60 + d.getMinutes());
    }, 60_000);
    return () => clearInterval(id);
  }, []);

  // Ao abrir: rola até um pouco antes do horário atual (ou 7h).
  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    const hour = days.includes(now) ? Math.max(new Date().getHours() - 1, 0) : 7;
    el.scrollTop = hour * HOUR_PX;
    // Só na montagem: mudar de dia/semana não deve mexer na rolagem.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const cols = { "--cols": days.length } as CSSProperties;
  const hasBlocks = days.some((d) => byDay[d]?.some(isBlock));

  return (
    <div className={styles.tg} aria-label={single ? "Calendário do dia" : "Calendário da semana"}>
      <div className={styles.tgHead} style={cols}>
        <span className={styles.tgGutter} />
        {days.map((d) => (
          <button
            key={d}
            type="button"
            className={cn(styles.tgDay, d === selected && !single && styles.tgDaySelected)}
            onClick={() => onSelect(d)}
            aria-label={parseDate(d).toLocaleDateString("pt-BR", { weekday: "long", day: "numeric", month: "long" })}
          >
            <span className={styles.tgWeekday}>{WEEKDAYS_SHORT[weekday(d)]}</span>
            <span className={cn(styles.dayNum, d === now && styles.dayToday)}>{parseDate(d).getDate()}</span>
          </button>
        ))}
      </div>

      {hasBlocks && (
        <div className={styles.tgAllDay} style={cols}>
          <span className={styles.tgGutter}>Dia</span>
          {days.map((d) => (
            <div key={d} className={styles.tgAllDayCell}>
              {(byDay[d] ?? []).filter(isBlock).map((o) => {
                const cat = categoryOf(s.categoriesById, o.event.category);
                return (
                  <button
                    key={o.key}
                    type="button"
                    className={cn(styles.pill, styles.pillBlock)}
                    style={{ "--cat": cat.color } as CSSProperties}
                    onClick={() => onOpen(o)}
                    title={o.event.title}
                  >
                    <span className={styles.pillTitle}>{o.event.title}</span>
                    {o.event.recurrence && <Repeat size={10} className={styles.pillRepeat} aria-hidden />}
                  </button>
                );
              })}
            </div>
          ))}
        </div>
      )}

      <div ref={scrollRef} className={styles.tgScroll}>
        <div className={styles.tgBody} style={{ ...cols, height: 24 * HOUR_PX } as CSSProperties}>
          <div className={styles.tgHours} aria-hidden>
            {HOURS.map((h) => (
              <span key={h} style={{ top: h * HOUR_PX }}>
                {h ? `${pad(h)}:00` : ""}
              </span>
            ))}
          </div>

          {days.map((d) => (
            <div key={d} className={cn(styles.tgCol, d === now && styles.tgColToday)}>
              {HOURS.map((h) => (
                <button
                  key={h}
                  type="button"
                  className={styles.tgSlot}
                  style={{ top: h * HOUR_PX, height: HOUR_PX }}
                  onClick={() => onSelect(d)}
                  onDoubleClick={() => onCreate(d, `${pad(h)}:00`)}
                  aria-label={`Novo evento às ${pad(h)}:00`}
                  tabIndex={-1}
                />
              ))}

              {layoutDay((byDay[d] ?? []).filter((o) => !isBlock(o))).map(({ o, start, end, lane, lanes }) => {
                const cat = categoryOf(s.categoriesById, o.event.category);
                const short = end - start < 45;
                return (
                  <button
                    key={o.key}
                    type="button"
                    className={cn(styles.tgEvent, short && styles.tgEventShort)}
                    style={
                      {
                        "--cat": cat.color,
                        top: (start / 60) * HOUR_PX,
                        height: ((end - start) / 60) * HOUR_PX - 2,
                        left: `calc(${(lane / lanes) * 100}% + 2px)`,
                        width: `calc(${100 / lanes}% - 4px)`,
                      } as CSSProperties
                    }
                    onClick={() => onOpen(o)}
                    title={`${o.event.startTime}${o.event.endTime ? ` – ${o.event.endTime}` : ""} · ${o.event.title}`}
                  >
                    <span className={styles.tgEventTitle}>
                      {o.event.title}
                      {o.event.recurrence && <Repeat size={10} aria-hidden />}
                    </span>
                    <span className={styles.tgEventTime}>
                      {o.event.startTime}
                      {!short && o.event.endTime && o.event.endTime !== o.event.startTime && ` – ${o.event.endTime}`}
                    </span>
                    {!short && single && o.event.location && <span className={styles.tgEventTime}>{o.event.location}</span>}
                  </button>
                );
              })}

              {d === now && <i className={styles.tgNow} style={{ top: (nowMin / 60) * HOUR_PX }} aria-hidden />}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
