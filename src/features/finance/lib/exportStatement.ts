import type { ExportContext } from './exportSheet';
import { occTotals, shareOf } from './finance';
import { brl, dateBR, monthLabel } from './format';
import type { Occurrence } from './types';

/** Fatura de lançamentos exportada em PNG ou PDF (mesmo conteúdo da tela: linhas e, no fim, os totais). */
export interface StatementOptions {
  /** Nome do arquivo, sem extensão. */
  fileName: string;
  /** Mês "YYYY-MM". */
  ym: string;
  items: Occurrence[];
  /** Responsável filtrado: valores e totais só com a parte dele. */
  resp?: string;
  /** Filtros aplicados (vazio = mês completo). */
  filters: string[];
  /** Ex.: "Totais considerando só a parte de Ana." */
  note?: string;
}

interface Row {
  date: string;
  title: string;
  meta: string;
  installment: string;
  amount: number;
  isInc: boolean;
}

interface Statement {
  title: string;
  subtitle: string;
  note?: string;
  rows: Row[];
  inc: number;
  exp: number;
  result: number;
  generated: string;
}

const INK = '#1B2236';
const MUTED = '#5B6B86';
const LINE = '#D9DEE8';
const ZEBRA = '#F6F7FB';
const SOFT = '#E8E9FD';
const IN = '#0E9F83';
const OUT = '#E23D4B';

function build(ctx: ExportContext, o: StatementOptions): Statement {
  // Mesma regra dos totais da tela: liquidado sai das saídas e entra nas entradas; cobranças não somam.
  const { inc, exp, result } = occTotals(o.items, o.resp);
  const rows = o.items.map((occ): Row => {
    const amount = shareOf(occ, o.resp);
    return {
      date: dateBR(occ.date),
      title: occ.tx.title,
      meta: [ctx.catById(occ.tx.categoryId)?.name, ctx.methodOf(occ.tx).name].filter(Boolean).join(' · '),
      installment: occ.installment ? `${occ.installment.current}/${occ.installment.total}` : occ.tx.frequency === 'FIXED' ? 'Fixa' : '—',
      amount,
      isInc: occ.tx.type !== 'EXPENSE',
    };
  });
  return {
    title: `Lançamentos de ${monthLabel(o.ym).toLowerCase()}`,
    subtitle: o.filters.length ? o.filters.join(' · ') : 'Mês completo, sem filtros',
    note: o.note,
    rows,
    inc,
    exp,
    result,
    generated: `Gerado em ${new Date().toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' })}`,
  };
}

/** Valor com sinal: "- R$ 10,00" para saídas e resultados negativos. */
const money = (v: number) => (v < 0 ? `- ${brl(-v)}` : brl(v));
const signed = (r: Row) => money(r.isInc ? r.amount : -r.amount);
const totals = (s: Statement): [string, string, string][] => [
  ['Entradas', money(s.inc), IN],
  ['Saídas', money(-s.exp), OUT],
  ['Resultado', money(s.result), s.result >= 0 ? IN : OUT],
];

function download(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = name.replace(/[\\/:*?"<>|]+/g, '-');
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/* ------------------------------------------------------------------ */
/* PNG: desenhado num canvas (uma imagem longa com todos os lançamentos). */

const FONT = '"Segoe UI", system-ui, -apple-system, Roboto, Arial, sans-serif';

export async function exportStatementPng(ctx: ExportContext, opts: StatementOptions) {
  const s = build(ctx, opts);
  const W = 1000;
  const PAD = 40;
  const ROW = 58;
  const HEAD = 40;
  const TOTAL = 44;
  const cols = { date: PAD + 16, title: PAD + 130, inst: W - PAD - 250, value: W - PAD - 16 };

  const headerH = 110 + (s.note ? 24 : 0);
  const bodyH = HEAD + Math.max(s.rows.length, 1) * ROW;
  const H = headerH + bodyH + 20 + totals(s).length * TOTAL + 70;

  const scale = 2;
  const canvas = document.createElement('canvas');
  canvas.width = W * scale;
  canvas.height = H * scale;
  const g = canvas.getContext('2d')!;
  g.scale(scale, scale);
  g.fillStyle = '#FFFFFF';
  g.fillRect(0, 0, W, H);
  g.textBaseline = 'middle';

  const text = (t: string, x: number, y: number, font: string, color: string, align: CanvasTextAlign = 'left', max?: number) => {
    g.font = `${font} ${FONT}`;
    g.fillStyle = color;
    g.textAlign = align;
    let v = t;
    if (max && g.measureText(v).width > max) {
      while (v.length > 1 && g.measureText(`${v}…`).width > max) v = v.slice(0, -1);
      v = `${v.trimEnd()}…`;
    }
    g.fillText(v, x, y);
  };

  // Cabeçalho
  text(s.title, PAD, PAD + 16, '700 26px', INK);
  text(s.subtitle, PAD, PAD + 50, '400 15px', MUTED, 'left', W - PAD * 2);
  if (s.note) text(s.note, PAD, PAD + 74, 'italic 400 14px', MUTED, 'left', W - PAD * 2);

  // Tabela
  let y = headerH;
  g.fillStyle = INK;
  g.fillRect(PAD, y, W - PAD * 2, HEAD);
  const hy = y + HEAD / 2;
  text('Data', cols.date, hy, '700 14px', '#FFFFFF');
  text('Lançamento', cols.title, hy, '700 14px', '#FFFFFF');
  text('Parcela', cols.inst, hy, '700 14px', '#FFFFFF', 'center');
  text('Valor', cols.value, hy, '700 14px', '#FFFFFF', 'right');
  y += HEAD;

  if (!s.rows.length) {
    text('Nenhum lançamento para exportar.', W / 2, y + ROW / 2, 'italic 400 15px', MUTED, 'center');
    y += ROW;
  }
  s.rows.forEach((r, i) => {
    g.fillStyle = i % 2 ? ZEBRA : '#FFFFFF';
    g.fillRect(PAD, y, W - PAD * 2, ROW);
    g.fillStyle = LINE;
    g.fillRect(PAD, y + ROW - 1, W - PAD * 2, 1);
    const titleMax = cols.inst - 50 - cols.title;
    text(r.date, cols.date, y + ROW / 2, '400 14px', INK);
    text(r.title, cols.title, y + (r.meta ? 21 : ROW / 2), '600 15px', INK, 'left', titleMax);
    if (r.meta) text(r.meta, cols.title, y + 40, '400 12.5px', MUTED, 'left', titleMax);
    text(r.installment, cols.inst, y + ROW / 2, '400 14px', MUTED, 'center');
    text(signed(r), cols.value, y + ROW / 2, '700 15px', r.isInc ? IN : OUT, 'right');
    y += ROW;
  });

  // Totais: última parte da fatura
  y += 20;
  const boxX = W - PAD - 380;
  totals(s).forEach(([label, value, color], i) => {
    g.fillStyle = SOFT;
    g.fillRect(boxX, y, 380, TOTAL);
    if (i < 2) {
      g.fillStyle = '#FFFFFF';
      g.fillRect(boxX, y + TOTAL - 1, 380, 1);
    }
    text(label, boxX + 16, y + TOTAL / 2, '700 15px', INK);
    text(value, cols.value, y + TOTAL / 2, i === 2 ? '800 18px' : '700 16px', color, 'right');
    y += TOTAL;
  });

  text(s.generated, PAD, H - 30, '400 12.5px', MUTED);
  text('Ronee', W - PAD, H - 30, '700 13px', MUTED, 'right');

  const blob = await new Promise<Blob | null>((res) => canvas.toBlob(res, 'image/png'));
  if (!blob) throw new Error('Não foi possível gerar a imagem.');
  download(blob, `${opts.fileName}.png`);
}

/* ------------------------------------------------------------------ */
/* PDF: A4 com texto real (selecionável) e tabela que quebra em páginas. */

export async function exportStatementPdf(ctx: ExportContext, opts: StatementOptions) {
  const s = build(ctx, opts);
  const [{ jsPDF }, { default: autoTable }] = await Promise.all([import('jspdf'), import('jspdf-autotable')]);
  const pdf = new jsPDF({ unit: 'pt', format: 'a4', compress: true });
  const M = 40;
  const pageW = pdf.internal.pageSize.getWidth();

  pdf.setFont('helvetica', 'bold');
  pdf.setFontSize(18);
  pdf.setTextColor(INK);
  pdf.text(s.title, M, M + 8);
  pdf.setFont('helvetica', 'normal');
  pdf.setFontSize(10);
  pdf.setTextColor(MUTED);
  const sub = pdf.splitTextToSize(s.subtitle, pageW - M * 2) as string[];
  pdf.text(sub, M, M + 28);
  let startY = M + 28 + sub.length * 12;
  if (s.note) {
    pdf.setFont('helvetica', 'italic');
    pdf.text(s.note, M, startY + 2);
    startY += 14;
  }

  const right = { halign: 'right' as const };
  const custom = new Map<number, string[]>();
  autoTable(pdf, {
    startY: startY + 8,
    margin: { left: M, right: M, bottom: 50 },
    head: [['Data', 'Lançamento', 'Parcela', 'Valor']],
    body: s.rows.length
      ? s.rows.map((r) => [r.date, r.meta ? `${r.title}\n${r.meta}` : r.title, r.installment, signed(r)])
      : [[{ content: 'Nenhum lançamento para exportar.', colSpan: 4, styles: { halign: 'center', fontStyle: 'italic', textColor: MUTED } }]],
    foot: totals(s).map(([label, value, color], i) => [
      { content: label, colSpan: 3, styles: { halign: 'right' } },
      { content: value, styles: { ...right, textColor: color, fontSize: i === 2 ? 12 : 10.5 } },
    ]),
    showHead: 'everyPage',
    showFoot: 'lastPage',
    theme: 'plain',
    styles: { font: 'helvetica', fontSize: 9.5, textColor: INK, cellPadding: { top: 6, bottom: 6, left: 8, right: 8 }, valign: 'middle', lineColor: LINE },
    headStyles: { fillColor: INK, textColor: '#FFFFFF', fontStyle: 'bold' },
    footStyles: { fillColor: SOFT, textColor: INK, fontStyle: 'bold', lineWidth: { top: 0.75 }, lineColor: '#FFFFFF' },
    alternateRowStyles: { fillColor: ZEBRA },
    bodyStyles: { lineWidth: { bottom: 0.5 } },
    columnStyles: {
      0: { cellWidth: 70 },
      2: { cellWidth: 60, halign: 'center', textColor: MUTED },
      3: { cellWidth: 100, halign: 'right', fontStyle: 'bold' },
    },
    didParseCell: (data) => {
      // Cabeçalho alinhado como as colunas (columnStyles só vale para o corpo).
      if (data.section === 'head') data.cell.styles.halign = (['left', 'left', 'center', 'right'] as const)[data.column.index];
      if (data.section !== 'body' || !s.rows.length) return;
      const r = s.rows[data.row.index];
      if (data.column.index === 3) data.cell.styles.textColor = r.isInc ? IN : OUT;
      if (data.column.index === 1) data.cell.styles.fontStyle = 'bold';
    },
    // Categoria e método (segunda linha do lançamento) em cinza e sem negrito: o texto da célula é
    // guardado antes do desenho padrão e redesenhado por cima do fundo.
    willDrawCell: (data) => {
      if (data.section !== "body" || data.column.index !== 1 || !s.rows[data.row.index]?.meta) return;
      custom.set(data.row.index, data.cell.text);
      data.cell.text = [];
    },
    didDrawCell: (data) => {
      const lines = data.section === "body" && data.column.index === 1 ? custom.get(data.row.index) : undefined;
      if (!lines) return;
      const r = s.rows[data.row.index];
      const metaLines = (pdf.splitTextToSize(r.meta, data.cell.width - data.cell.padding("horizontal")) as string[]).length;
      const lineH = 9.5 * 1.15;
      const x = data.cell.x + data.cell.padding("left");
      let y = data.cell.y + (data.cell.height - lines.length * lineH) / 2 + lineH * 0.8;
      lines.forEach((ln, i) => {
        const isMeta = i >= lines.length - metaLines;
        pdf.setFont("helvetica", isMeta ? "normal" : "bold");
        pdf.setFontSize(isMeta ? 8.5 : 9.5);
        pdf.setTextColor(isMeta ? MUTED : INK);
        pdf.text(ln, x, y);
        y += lineH;
      });
    },
  });

  const pages = pdf.getNumberOfPages();
  const pageH = pdf.internal.pageSize.getHeight();
  for (let p = 1; p <= pages; p++) {
    pdf.setPage(p);
    pdf.setFont('helvetica', 'normal');
    pdf.setFontSize(8.5);
    pdf.setTextColor(MUTED);
    pdf.text(s.generated, M, pageH - 24);
    pdf.text(`Ronee · página ${p} de ${pages}`, pageW - M, pageH - 24, { align: 'right' });
  }

  download(pdf.output('blob'), `${opts.fileName}.pdf`);
}
