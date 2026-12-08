/* Service worker do Ronee — habilita instalação (PWA/TWA), modo offline básico e as notificações push (Firebase Cloud Messaging). */

// Altere a versão para invalidar os caches antigos em um novo deploy.
const VERSION = "v1";
const STATIC_CACHE = `ronee-static-${VERSION}`;
const PAGES_CACHE = `ronee-pages-${VERSION}`;
const OFFLINE_URL = "/offline.html";

const PRECACHE = [
  OFFLINE_URL,
  "/icons/icon-192.png",
  "/icons/icon-512.png",
  "/icon.svg",
  "/favicon.ico",
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(STATIC_CACHE)
      .then((cache) => cache.addAll(PRECACHE))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys.filter((key) => key !== STATIC_CACHE && key !== PAGES_CACHE).map((key) => caches.delete(key)),
        ),
      )
      .then(() => self.clients.claim()),
  );
});

function isStaticAsset(url) {
  return (
    url.pathname.startsWith("/_next/static/") ||
    url.pathname.startsWith("/icons/") ||
    /\.(?:png|svg|ico|webp|jpg|jpeg|woff2?)$/.test(url.pathname)
  );
}

// Registrado como /sw.js?dev no ambiente de desenvolvimento: só cuida das notificações.
const DEV = new URL(self.location.href).searchParams.has("dev");

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (DEV || request.method !== "GET") return;

  const url = new URL(request.url);
  // Firebase, Google e outros domínios passam direto pela rede.
  if (url.origin !== self.location.origin) return;
  // Requisições de dados do App Router (RSC) não são cacheadas.
  if (request.headers.get("RSC") || url.searchParams.has("_rsc")) return;

  // Navegação: rede primeiro; sem conexão usa a última versão salva ou a página offline.
  if (request.mode === "navigate") {
    event.respondWith(
      fetch(request)
        .then((response) => {
          if (response.ok) {
            const copy = response.clone();
            caches.open(PAGES_CACHE).then((cache) => cache.put(request, copy));
          }
          return response;
        })
        .catch(async () => (await caches.match(request)) || caches.match(OFFLINE_URL)),
    );
    return;
  }

  // Arquivos estáticos com hash: cache primeiro.
  if (isStaticAsset(url)) {
    event.respondWith(
      caches.match(request).then(
        (cached) =>
          cached ||
          fetch(request).then((response) => {
            if (response.ok) {
              const copy = response.clone();
              caches.open(STATIC_CACHE).then((cache) => cache.put(request, copy));
            }
            return response;
          }),
      ),
    );
  }
});

// Push do Firebase Cloud Messaging (mensagens só com "data": title, body, url, tag), enviado pelo servidor
// via src/lib/firebase/push.ts — resumo de Tarefas, lembretes da Agenda, teste de Configurações etc.
self.addEventListener("push", (event) => {
  let payload = {};
  try {
    payload = event.data?.json() ?? {};
  } catch {}
  const data = { ...payload.notification, ...payload.data };

  event.waitUntil(
    self.registration.showNotification(data.title || "Ronee", {
      body: data.body || "",
      icon: "/icons/icon-192.png",
      badge: "/icons/icon-192.png",
      tag: data.tag || "ronee",
      data: { url: data.url || "/dashboard" },
    }),
  );
});

// Ao tocar na notificação, leva o app aberto até a página (ou abre uma nova janela).
self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const url = new URL(event.notification.data?.url || "/", self.location.origin).href;

  event.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((windows) => {
      const open = windows.find((w) => new URL(w.url).origin === self.location.origin);
      if (open) return open.focus().then((w) => (w && "navigate" in w ? w.navigate(url) : w));
      return self.clients.openWindow(url);
    }),
  );
});
