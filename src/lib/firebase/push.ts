// Usado só no servidor (rotas de API). Não exporte este arquivo pelo index de src/lib/firebase.
import { adminDb, adminMessaging } from "./admin";

/**
 * Envio de push pelo Firebase Cloud Messaging.
 *
 * As mensagens vão só com `data` (sem `notification`): quem monta a notificação é o `public/sw.js`,
 * no evento "push", com ícone, `tag` (substitui avisos com a mesma tag) e `url` (aberta ao tocar).
 */
export type PushMessage = {
  title: string;
  body: string;
  /** Página aberta ao tocar na notificação (caminho do app, ex.: "/tarefas/lista"). */
  url?: string;
  /** Notificações com a mesma tag substituem a anterior em vez de empilhar. */
  tag?: string;
  /** Por quanto tempo o FCM tenta entregar se o aparelho estiver offline. Padrão: 1 dia. */
  ttlSeconds?: number;
};

export type PushResult = "sent" | "stale" | "failed";
export type PushSummary = { sent: number; removed: number; failed: number };

/** Módulos que guardam aparelhos em `users/{uid}/modules/<módulo>/devices/{token}`. */
const PUSH_MODULES = ["tasks", "calendar"];

// Tokens que o FCM não aceita mais: o aparelho desinstalou o app ou revogou a permissão.
const STALE_TOKEN_ERRORS = [
  "messaging/registration-token-not-registered",
  "messaging/invalid-registration-token",
  "messaging/invalid-argument",
];

/** Envia para um token. Erros de rede/FCM viram "failed"; token inválido vira "stale". */
export async function sendPush(token: string, message: PushMessage): Promise<PushResult> {
  const data: Record<string, string> = { title: message.title, body: message.body };
  if (message.url) data.url = message.url;
  if (message.tag) data.tag = message.tag;

  try {
    await adminMessaging().send({
      token,
      data,
      webpush: { headers: { Urgency: "high", TTL: String(message.ttlSeconds ?? 24 * 60 * 60) } },
    });
    return "sent";
  } catch (error) {
    const code = (error as { code?: string }).code ?? "";
    if (STALE_TOKEN_ERRORS.includes(code)) return "stale";
    console.error("Falha ao enviar push:", code || error);
    return "failed";
  }
}

/** Apaga um token inválido de todos os lugares: registro central e módulos. */
export async function removeDeviceToken(uid: string, token: string) {
  const db = adminDb();
  const batch = db.batch();
  batch.delete(db.doc(`users/${uid}/devices/${token}`));
  for (const mod of PUSH_MODULES) batch.delete(db.doc(`users/${uid}/modules/${mod}/devices/${token}`));
  await batch.commit();
}

/** Envia para um token do usuário e limpa o token se o FCM disser que ele não vale mais. */
export async function sendPushToDevice(uid: string, token: string, message: PushMessage): Promise<PushResult> {
  const result = await sendPush(token, message);
  if (result === "stale") await removeDeviceToken(uid, token).catch(() => {});
  return result;
}

/**
 * Envia para todos os aparelhos com push ativo do usuário (`users/{uid}/devices`).
 * Use para avisos gerais; módulos com preferência própria (horário, lembretes) leem os próprios
 * aparelhos e chamam `sendPushToDevice`.
 */
export async function sendPushToUser(uid: string, message: PushMessage): Promise<PushSummary> {
  const snap = await adminDb().collection(`users/${uid}/devices`).get();
  const tokens = snap.docs.map((d) => (d.data().token as string | undefined) ?? d.id);
  return summarize(await Promise.all(tokens.map((token) => sendPushToDevice(uid, token, message))));
}

export function summarize(results: PushResult[]): PushSummary {
  return {
    sent: results.filter((r) => r === "sent").length,
    removed: results.filter((r) => r === "stale").length,
    failed: results.filter((r) => r === "failed").length,
  };
}
