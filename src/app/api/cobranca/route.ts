import { NextResponse } from "next/server";
import { adminAuth, adminDb } from "@/lib/firebase/admin";
import { emailFrom, isEmailConfigured, resend } from "@/lib/email/resend";
import { buildChargeEmail } from "@/features/finance/lib/chargeEmail";
import { MONTH_RE, sharePath } from "@/features/finance/lib/share";
import type { Responsible, ShareDoc, ShareItem, ShareMonthDoc } from "@/features/finance/lib/types";

// Runtime Node (padrão): usa firebase-admin e o SDK do Resend.

/** Intervalo mínimo entre dois e-mails de cobrança para o mesmo responsável. */
const COOLDOWN_MS = 60_000;
const MAX_MESSAGE = 1000;

const fail = (error: string, status: number) => NextResponse.json({ error }, { status });

interface Body {
  responsibleId?: unknown;
  /** Meses ("YYYY-MM") a cobrar; ausente = todos os meses com pendência. */
  months?: unknown;
  message?: unknown;
}

/**
 * Envia por e-mail (Resend) ao responsável o resumo do que ele deve.
 * Exige o ID token do Firebase do dono em `Authorization: Bearer <token>`.
 * O destinatário e os valores vêm do servidor (cadastro do responsável e espelho `shares/`),
 * nunca do corpo da requisição.
 */
export async function POST(req: Request) {
  if (!isEmailConfigured()) {
    return fail("Envio de e-mails não configurado (RONEE_RESEND_API_KEY e RONEE_RESEND_FROM).", 500);
  }

  const token = req.headers.get("authorization")?.match(/^Bearer (.+)$/)?.[1];
  if (!token) return fail("Não autenticado.", 401);
  let uid: string;
  let ownerEmail: string | undefined;
  let ownerName: string | null;
  try {
    const decoded = await adminAuth().verifyIdToken(token);
    uid = decoded.uid;
    ownerEmail = decoded.email_verified ? decoded.email : undefined;
    ownerName = (decoded.name as string | undefined) ?? null;
  } catch {
    return fail("Sessão inválida. Entre novamente.", 401);
  }

  const body = (await req.json().catch(() => ({}))) as Body;
  const responsibleId = typeof body.responsibleId === "string" ? body.responsibleId : "";
  if (!responsibleId || responsibleId.includes("/")) return fail("Responsável inválido.", 400);
  let months: string[] | null = null;
  if (body.months !== undefined && body.months !== null) {
    if (!Array.isArray(body.months) || !body.months.every((m) => typeof m === "string" && MONTH_RE.test(m))) {
      return fail("Meses inválidos.", 400);
    }
    months = [...new Set(body.months as string[])];
  }
  const message = typeof body.message === "string" ? body.message.slice(0, MAX_MESSAGE) : "";

  const db = adminDb();
  const respRef = db.doc(`users/${uid}/modules/finance/responsibles/${responsibleId}`);
  const respSnap = await respRef.get();
  if (!respSnap.exists) return fail("Responsável não encontrado.", 404);
  const r = respSnap.data() as Responsible & { lastChargeEmail?: { at: number } };

  const to = r.email?.trim().toLowerCase();
  if (!to) return fail(`Cadastre o e-mail de ${r.name} para enviar a cobrança.`, 400);
  if (!r.shareId) return fail("Os dados deste responsável ainda estão sendo preparados. Tente de novo em instantes.", 409);
  if (r.lastChargeEmail?.at && Date.now() - r.lastChargeEmail.at < COOLDOWN_MS) {
    return fail("Uma cobrança acabou de ser enviada. Aguarde um minuto para enviar outra.", 429);
  }

  const shareRef = db.doc(`shares/${r.shareId}`);
  const shareSnap = await shareRef.get();
  const share = shareSnap.data() as ShareDoc | undefined;
  if (!share || share.ownerUid !== uid || share.responsibleId !== responsibleId) {
    return fail("Os dados deste responsável ainda estão sendo preparados. Tente de novo em instantes.", 409);
  }

  // Só meses com algo pendente (pelo resumo do espelho), limitados aos pedidos.
  const wanted = Object.entries(share.months ?? {})
    .filter(([ym, s]) => s.pending > 0 && (!months || months.includes(ym)))
    .map(([ym]) => ym)
    .sort();
  const monthDocs = await Promise.all(wanted.map((ym) => shareRef.collection("months").doc(ym).get()));
  const pending: Record<string, ShareItem[]> = {};
  for (const snap of monthDocs) {
    const data = snap.data() as ShareMonthDoc | undefined;
    const items = (data?.items ?? []).filter((i) => !i.isPaid && i.amount !== 0);
    if (items.length) pending[snap.id] = items;
  }
  if (Object.keys(pending).length === 0) return fail(`${r.name} não tem pendências nesse período.`, 400);

  // O link só ajuda se o responsável consegue abri-lo.
  const origin = req.headers.get("origin") || new URL(req.url).origin;
  const mode = r.shareMode ?? "PRIVATE";
  const link = mode === "PRIVATE" ? null : `${origin}${sharePath(r.shareId, Object.keys(pending).length === 1 ? Object.keys(pending)[0] : undefined)}`;

  const email = buildChargeEmail({ name: r.name, ownerName: ownerName ?? share.ownerName, months: pending, link, message });

  const { data, error } = await resend().emails.send({
    from: emailFrom(),
    to,
    subject: email.subject,
    html: email.html,
    text: email.text,
    ...(ownerEmail ? { replyTo: ownerEmail } : {}),
  });
  if (error || !data) {
    console.error("Resend: falha ao enviar cobrança", error);
    return fail(error?.message ? `Não foi possível enviar o e-mail: ${error.message}` : "Não foi possível enviar o e-mail.", 502);
  }

  const lastChargeEmail = { at: Date.now(), to, total: email.total, months: Object.keys(pending), id: data.id };
  await respRef.set({ lastChargeEmail }, { merge: true });

  return NextResponse.json({ ok: true, ...lastChargeEmail });
}
