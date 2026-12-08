/** Identidade do app — usada em metadata, manifest do PWA e TWA. */
export const APP = {
  /** Origem de produção (metadataBase, PWA e TWA). Mantenha igual ao `host` de twa/twa-manifest.json. */
  url: "https://ronee.com.br",
  /** Pacote do app Android (TWA) — igual a twa/twa-manifest.json e public/.well-known/assetlinks.json. */
  androidPackage: "com.ronee.app",
  name: "Ronee — Gerenciamento de vida",
  shortName: "Ronee",
  description: "Gerenciamento de vida completo: finanças, casa, agenda, saúde e muito mais.",
  themeColor: "#5b5bf0",
  backgroundColor: "#f5f6fb",
  backgroundColorDark: "#0e1020",
} as const;
