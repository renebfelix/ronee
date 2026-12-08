import { deleteDoc, doc, setDoc } from "firebase/firestore";
import { getDb } from "@/lib/firebase";
import { registerDevice, showLocalNotification } from "@/lib/push/client";

export { isPushSupported } from "@/lib/push/client";

/**
 * Cada aparelho com o resumo diário ativo vira um documento em `users/{uid}/modules/tasks/devices/{token}`
 * (o token é o mesmo do registro central em `users/{uid}/devices`, ver src/lib/push/client.ts);
 * a rota /api/cron/tarefas lê esses documentos e envia o resumo do dia no horário escolhido.
 */
export type PushSettings = { token: string; hour: number };

const STORAGE_KEY = "ronee:tasks:push";

export const DEFAULT_HOUR = 8;

export function loadPushSettings(): PushSettings | null {
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "null");
    return saved?.token && Number.isInteger(saved.hour) ? saved : null;
  } catch {
    return null;
  }
}

function savePushSettings(settings: PushSettings | null) {
  try {
    if (settings) localStorage.setItem(STORAGE_KEY, JSON.stringify(settings));
    else localStorage.removeItem(STORAGE_KEY);
  } catch {}
}

function deviceDoc(uid: string, token: string) {
  return doc(getDb(), "users", uid, "modules", "tasks", "devices", token);
}

export async function enablePush(uid: string, hour: number): Promise<PushSettings> {
  const token = await registerDevice(uid);
  await setDoc(
    deviceDoc(uid, token),
    {
      token,
      hour,
      timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone,
      updatedAt: Date.now(),
    },
    { merge: true },
  );
  const settings = { token, hour };
  savePushSettings(settings);
  return settings;
}

/**
 * Só apaga o aparelho deste módulo. O token FCM e o registro central continuam, porque a Agenda
 * e Configurações → Notificações usam o mesmo token.
 */
export async function disablePush(uid: string, settings: PushSettings) {
  savePushSettings(null);
  await deleteDoc(deviceDoc(uid, settings.token));
}

/** Mostra uma notificação local para conferir se o aparelho está exibindo os avisos. */
export function showTestNotification(
  title = "Ronee — Tarefas",
  body = "Tudo certo! Você vai receber o resumo das suas tarefas aqui.",
) {
  return showLocalNotification(title, body);
}
