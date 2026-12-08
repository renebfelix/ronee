import { collection, doc, getDoc, onSnapshot, setDoc, writeBatch, type Unsubscribe } from "firebase/firestore";
import { deleteToken, getMessaging, getToken, isSupported } from "firebase/messaging";
import { getDb, getFirebaseApp } from "@/lib/firebase";

/**
 * Push pelo Firebase Cloud Messaging — parte do navegador.
 *
 * Cada aparelho com push ativo vira um documento em `users/{uid}/devices/{token}` (registro central,
 * usado por Configurações → Notificações e por `sendPushToUser` no servidor). Os módulos guardam as
 * próprias preferências em `users/{uid}/modules/<módulo>/devices/{token}` com o mesmo token
 * (ex.: horário do resumo de Tarefas) e chamam `registerDevice` ao ativar.
 *
 * As notificações são exibidas pelo `public/sw.js` (evento "push"), com o app aberto ou fechado.
 */

export type PushDevice = {
  token: string;
  label: string;
  timeZone: string;
  createdAt: number;
  updatedAt: number;
};

/** Módulos que guardam aparelhos com o mesmo token (apagados junto ao desativar o aparelho). */
export const PUSH_MODULES = ["tasks", "calendar"] as const;
/** Chaves do localStorage que os módulos usam para lembrar que o push está ativo neste aparelho. */
const MODULE_STORAGE_KEYS = ["ronee:tasks:push", "ronee:calendar:push"];
const STORAGE_KEY = "ronee:push";

const vapidKey = process.env.RONEE_NEXT_PUBLIC_FIREBASE_VAPID_KEY;

export async function isPushSupported() {
  if (typeof window === "undefined" || !("Notification" in window) || !("serviceWorker" in navigator)) {
    return false;
  }
  return Boolean(vapidKey) && (await isSupported().catch(() => false));
}

export function pushPermission(): NotificationPermission {
  return typeof window !== "undefined" && "Notification" in window ? Notification.permission : "default";
}

/** Token registrado neste aparelho (null se o push não foi ativado aqui). */
export function loadDeviceToken(): string | null {
  try {
    return localStorage.getItem(STORAGE_KEY);
  } catch {
    return null;
  }
}

function saveDeviceToken(token: string | null) {
  try {
    if (token) localStorage.setItem(STORAGE_KEY, token);
    else localStorage.removeItem(STORAGE_KEY);
  } catch {}
}

/**
 * Em produção o ServiceWorkerRegister já registrou o worker; em dev ele é registrado aqui,
 * com "?dev" para só cuidar das notificações (sem cache).
 */
export async function swRegistration() {
  const url = process.env.NODE_ENV === "production" ? "/sw.js" : "/sw.js?dev";
  if (!(await navigator.serviceWorker.getRegistration("/"))) {
    await navigator.serviceWorker.register(url, { scope: "/" });
  }
  return navigator.serviceWorker.ready;
}

/** Pede permissão e devolve o token FCM deste aparelho (o mesmo para todos os módulos). */
export async function requestPushToken() {
  const permission = await Notification.requestPermission();
  if (permission !== "granted") throw new Error("permission-denied");

  return getToken(getMessaging(getFirebaseApp()), {
    vapidKey,
    serviceWorkerRegistration: await swRegistration(),
  });
}

/** Nome amigável do aparelho a partir do user agent (ex.: "Chrome no Android (app)"). */
function deviceLabel() {
  const ua = navigator.userAgent;
  const os = /Android/i.test(ua)
    ? "Android"
    : /iPhone|iPad|iPod/i.test(ua)
      ? "iOS"
      : /Windows/i.test(ua)
        ? "Windows"
        : /Mac OS X/i.test(ua)
          ? "macOS"
          : /Linux/i.test(ua)
            ? "Linux"
            : "aparelho";
  const browser = /Edg\//.test(ua)
    ? "Edge"
    : /OPR\//.test(ua)
      ? "Opera"
      : /SamsungBrowser/.test(ua)
        ? "Samsung Internet"
        : /Firefox\//.test(ua)
          ? "Firefox"
          : /Chrome\//.test(ua)
            ? "Chrome"
            : /Safari\//.test(ua)
              ? "Safari"
              : "Navegador";
  const standalone = window.matchMedia?.("(display-mode: standalone)").matches;
  return `${browser} no ${os}${standalone ? " (app)" : ""}`;
}

function deviceDoc(uid: string, token: string) {
  return doc(getDb(), "users", uid, "devices", token);
}

/**
 * Ativa o push neste aparelho: pede permissão, obtém o token e grava o registro central.
 * Se o FCM renovou o token, move para o novo token os documentos dos módulos e apaga os antigos.
 */
export async function registerDevice(uid: string): Promise<string> {
  const token = await requestPushToken();
  const previous = loadDeviceToken();
  const ref = deviceDoc(uid, token);
  const existing = await getDoc(ref).catch(() => null);
  const now = Date.now();

  await setDoc(
    ref,
    {
      token,
      label: deviceLabel(),
      timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone,
      createdAt: (existing?.data()?.createdAt as number | undefined) ?? now,
      updatedAt: now,
    } satisfies PushDevice,
    { merge: true },
  );

  if (previous && previous !== token) await moveDevice(uid, previous, token).catch(() => {});
  saveDeviceToken(token);
  return token;
}

/** Copia os documentos de aparelho do token antigo para o novo e apaga os antigos. */
async function moveDevice(uid: string, from: string, to: string) {
  const db = getDb();
  const batch = writeBatch(db);
  for (const mod of PUSH_MODULES) {
    const old = doc(db, "users", uid, "modules", mod, "devices", from);
    const snap = await getDoc(old);
    if (snap.exists()) {
      batch.set(doc(db, "users", uid, "modules", mod, "devices", to), { ...snap.data(), token: to }, { merge: true });
      batch.delete(old);
    }
  }
  batch.delete(deviceDoc(uid, from));
  await batch.commit();
}

/**
 * Remove um aparelho de todos os lugares (registro central e módulos). Se for este aparelho,
 * também revoga o token no FCM e esquece as preferências locais dos módulos.
 */
export async function removeDevice(uid: string, token: string) {
  const db = getDb();
  const batch = writeBatch(db);
  batch.delete(deviceDoc(uid, token));
  for (const mod of PUSH_MODULES) batch.delete(doc(db, "users", uid, "modules", mod, "devices", token));
  await batch.commit();

  if (token === loadDeviceToken()) {
    saveDeviceToken(null);
    try {
      for (const key of MODULE_STORAGE_KEYS) localStorage.removeItem(key);
    } catch {}
    await deleteToken(getMessaging(getFirebaseApp())).catch(() => {});
  }
}

/** Aparelhos do usuário com push ativo, em tempo real (mais recentes primeiro). */
export function watchDevices(uid: string, onChange: (devices: PushDevice[]) => void, onError?: (e: Error) => void): Unsubscribe {
  return onSnapshot(
    collection(getDb(), "users", uid, "devices"),
    (snap) => onChange(snap.docs.map((d) => d.data() as PushDevice).sort((a, b) => b.updatedAt - a.updatedAt)),
    onError,
  );
}

/** Mostra uma notificação local (sem passar pelo FCM) para conferir se o aparelho exibe os avisos. */
export async function showLocalNotification(title: string, body: string) {
  const reg = await swRegistration();
  await reg.showNotification(title, { body, icon: "/icons/icon-192.png", badge: "/icons/icon-192.png" });
}

/**
 * Pede ao servidor um push real pelo FCM (POST /api/push/teste). Sem `token`, envia para todos os
 * aparelhos do usuário. Devolve quantos receberam.
 */
export async function sendTestPush(idToken: string, token?: string) {
  const res = await fetch("/api/push/teste", {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${idToken}` },
    body: JSON.stringify(token ? { token } : {}),
  });
  const data = (await res.json().catch(() => ({}))) as { error?: string; sent?: number; removed?: number; failed?: number };
  if (!res.ok) throw new Error(data.error || "Não foi possível enviar o push de teste.");
  return { sent: data.sent ?? 0, removed: data.removed ?? 0, failed: data.failed ?? 0 };
}
