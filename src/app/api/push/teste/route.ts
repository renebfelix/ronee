import { NextResponse } from "next/server";
import { adminAuth, adminDb } from "@/lib/firebase/admin";
import { sendPushToDevice, sendPushToUser, summarize, type PushMessage } from "@/lib/firebase/push";

// Runtime Node (padrão): usa firebase-admin.

/** Intervalo mínimo entre dois testes do mesmo usuário. */
const COOLDOWN_MS = 10_000;
const lastTest = new Map<string, number>();

const fail = (error: string, status: number) => NextResponse.json({ error }, { status });

/**
 * Envia um push de teste pelo FCM para os aparelhos do próprio usuário — confere a chave VAPID,
 * a conta de serviço e o service worker de ponta a ponta.
 * Exige o ID token do Firebase em `Authorization: Bearer <token>`. Corpo opcional `{ token }` para
 * testar um aparelho só; o token precisa estar em `users/{uid}/devices`.
 */
export async function POST(req: Request) {
  const idToken = req.headers.get("authorization")?.match(/^Bearer (.+)$/)?.[1];
  if (!idToken) return fail("Não autenticado.", 401);

  let uid: string;
  try {
    uid = (await adminAuth().verifyIdToken(idToken)).uid;
  } catch (error) {
    const message = (error as Error).message ?? "";
    // Conta de serviço ausente/inválida: devolve a causa para aparecer na tela de configurações.
    if (message.includes("RONEE_NEXT_PUBLIC_FIREBASE_SERVICE_ACCOUNT")) return fail(message, 500);
    return fail("Sessão inválida. Entre novamente.", 401);
  }

  const now = Date.now();
  if (now - (lastTest.get(uid) ?? 0) < COOLDOWN_MS) return fail("Aguarde alguns segundos antes de testar de novo.", 429);
  lastTest.set(uid, now);

  const body = (await req.json().catch(() => ({}))) as { token?: unknown };
  const token = typeof body.token === "string" ? body.token : null;

  const message: PushMessage = {
    title: "Ronee — teste de notificação",
    body: "Tudo certo! As notificações push estão chegando neste aparelho.",
    url: "/configuracoes/notificacoes",
    tag: "ronee-push-test",
    ttlSeconds: 5 * 60,
  };

  try {
    if (token) {
      if (token.includes("/")) return fail("Aparelho inválido.", 400);
      const device = await adminDb().doc(`users/${uid}/devices/${token}`).get();
      if (!device.exists) return fail("Este aparelho não está registrado. Ative as notificações de novo.", 404);
      return NextResponse.json(summarize([await sendPushToDevice(uid, token, message)]));
    }
    return NextResponse.json(await sendPushToUser(uid, message));
  } catch (error) {
    console.error("Falha no push de teste:", error);
    return fail((error as Error).message || "Falha ao enviar o push.", 500);
  }
}
