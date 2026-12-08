import type { ShareItem } from "./types";
import { brl, dateBR, monthLabel } from "./format";

export interface ChargeEmailInput {
  /** Nome do responsável (destinatário). */
  name: string;
  /** Quem está cobrando. */
  ownerName: string | null;
  /** Pendências agrupadas por mês ("YYYY-MM"). */
  months: Record<string, ShareItem[]>;
  /** Link da fatura online, quando o responsável consegue abri-lo. */
  link: string | null;
  /** Mensagem opcional escrita pelo dono. */
  message?: string;
}

const esc = (s: string) =>
  s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

const cents = (items: ShareItem[]) => items.reduce((s, i) => s + Math.round(i.amount * 100), 0) / 100;

/** Assunto, HTML e texto puro do e-mail de cobrança. */
export function buildChargeEmail({ name, ownerName, months, link, message }: ChargeEmailInput) {
  const yms = Object.keys(months).sort();
  const total = cents(yms.flatMap((ym) => months[ym]));
  const who = ownerName?.trim() || "Ronee";
  const period = yms.length === 1 ? monthLabel(yms[0]) : `${yms.length} meses`;
  const subject = `Cobrança ${yms.length === 1 ? `de ${period}` : "pendente"}: ${brl(total)}`;
  const first = name.trim().split(/\s+/)[0] || name;

  const intro = `Olá, ${first}! ${who} está enviando o resumo do que ficou pendente${
    yms.length === 1 ? ` em ${period.toLowerCase()}` : ""
  }: ${brl(total)}.`;

  // ---------- Texto puro ----------
  const text = [
    intro,
    message?.trim() ? `\n${message.trim()}` : "",
    "",
    ...yms.flatMap((ym) => [
      `${monthLabel(ym)} — ${brl(cents(months[ym]))}`,
      ...months[ym].map(
        (i) => `  • ${dateBR(i.date).slice(0, 5)}  ${i.title}${i.installment ? ` (${i.installment})` : ""}  ${brl(i.amount)}`,
      ),
      "",
    ]),
    `Total: ${brl(total)}`,
    link ? `\nVeja a fatura completa: ${link}` : "",
  ]
    .filter((l) => l !== undefined)
    .join("\n");

  // ---------- HTML (tabelas e estilos inline, para clientes de e-mail) ----------
  const row = (i: ShareItem) => `
      <tr>
        <td style="padding:8px 0;border-bottom:1px solid #EEF0F5;color:#5B6B86;font-size:13px;white-space:nowrap;vertical-align:top">${esc(
          dateBR(i.date).slice(0, 5),
        )}</td>
        <td style="padding:8px 12px;border-bottom:1px solid #EEF0F5;font-size:14px;color:#1B2333">
          ${esc(i.title)}${i.installment ? ` <span style="color:#8795AD">(${esc(i.installment)})</span>` : ""}
          <div style="font-size:12px;color:#8795AD">${esc(i.category)}</div>
        </td>
        <td style="padding:8px 0;border-bottom:1px solid #EEF0F5;font-size:14px;color:#1B2333;text-align:right;white-space:nowrap;vertical-align:top">${esc(
          brl(i.amount),
        )}</td>
      </tr>`;

  const sections = yms
    .map(
      (ym) => `
    <h3 style="margin:24px 0 4px;font-size:15px;color:#1B2333">${esc(monthLabel(ym))}
      <span style="float:right;color:#3A3DE8">${esc(brl(cents(months[ym])))}</span></h3>
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="border-collapse:collapse">${months[ym]
      .map(row)
      .join("")}
    </table>`,
    )
    .join("");

  const html = `<!DOCTYPE html>
<html lang="pt-BR">
<body style="margin:0;padding:0;background:#F4F6FB;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background:#F4F6FB;padding:24px 12px">
    <tr><td align="center">
      <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:560px;background:#FFFFFF;border-radius:14px;padding:28px">
        <tr><td>
          <p style="margin:0 0 4px;font-size:13px;color:#8795AD;text-transform:uppercase;letter-spacing:.04em">Cobrança</p>
          <h1 style="margin:0 0 16px;font-size:28px;color:#1B2333">${esc(brl(total))}</h1>
          <p style="margin:0 0 12px;font-size:15px;line-height:1.5;color:#1B2333">${esc(intro)}</p>
          ${
            message?.trim()
              ? `<p style="margin:0 0 12px;padding:12px 14px;background:#F4F6FB;border-radius:10px;font-size:14px;line-height:1.5;color:#1B2333;white-space:pre-line">${esc(
                  message.trim(),
                )}</p>`
              : ""
          }
          ${sections}
          <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="margin-top:16px">
            <tr>
              <td style="font-size:15px;font-weight:700;color:#1B2333">Total pendente</td>
              <td style="font-size:15px;font-weight:700;color:#1B2333;text-align:right">${esc(brl(total))}</td>
            </tr>
          </table>
          ${
            link
              ? `<p style="margin:28px 0 0;text-align:center">
            <a href="${esc(link)}" style="display:inline-block;background:#3A3DE8;color:#FFFFFF;text-decoration:none;font-weight:600;font-size:15px;padding:12px 22px;border-radius:10px">Ver fatura completa</a>
          </p>`
              : ""
          }
        </td></tr>
      </table>
      <p style="margin:16px 0 0;font-size:12px;color:#8795AD">Enviado por ${esc(who)} pelo Ronee.</p>
    </td></tr>
  </table>
</body>
</html>`;

  return { subject, html, text, total };
}
