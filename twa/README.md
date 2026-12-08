# Ronee para Android (Trusted Web Activity)

A TWA empacota o PWA em um app Android (Play Store) que abre https://ronee.com.br em tela cheia,
sem barra de endereço. O projeto Android é gerado com o
[Bubblewrap](https://github.com/GoogleChromeLabs/bubblewrap) a partir de `twa-manifest.json`
(versionado nesta pasta) e do manifest do site.

## Configuração

| Item | Valor | Onde |
| --- | --- | --- |
| Domínio (`host`) | `ronee.com.br` | `twa-manifest.json`, `APP.url` em `src/config/app.ts` |
| Pacote (`packageId`) | `com.ronee.app` | `twa-manifest.json`, `APP.androidPackage`, `public/.well-known/assetlinks.json` |
| URL inicial (`startUrl`) | `/dashboard?source=twa` | `twa-manifest.json` |
| Escopo (`fullScopeUrl`) | `https://ronee.com.br/` | `twa-manifest.json` (igual ao `scope` do manifest web) |
| Manifest web (`webManifestUrl`) | `https://ronee.com.br/manifest.webmanifest` | `src/app/manifest.ts` |
| Ícones (`iconUrl`, `maskableIconUrl`) | `https://ronee.com.br/icons/icon-512.png` e `icon-maskable-512.png` | `public/icons/` (gerados por `npm run icons`) |
| Service worker | `https://ronee.com.br/sw.js` (escopo `/`) | `public/sw.js` |
| Digital Asset Links | `https://ronee.com.br/.well-known/assetlinks.json` | `public/.well-known/assetlinks.json` |

Mudou o domínio ou o pacote? Altere todos os lugares da tabela juntos.

## Passo a passo

1. **Confira o site em produção**: `https://ronee.com.br/manifest.webmanifest` e
   `https://ronee.com.br/.well-known/assetlinks.json` precisam abrir (HTTPS, sem redirecionamento).

2. **Instale o Bubblewrap** (precisa de Node e, na primeira execução, ele baixa JDK e Android SDK):

   ```bash
   npm i -g @bubblewrap/cli
   ```

3. **Gere o projeto Android** a partir do `twa-manifest.json` desta pasta:

   ```bash
   cd twa
   bubblewrap update --skipVersionUpgrade
   ```

   (Alternativa do zero: `bubblewrap init --manifest https://ronee.com.br/manifest.webmanifest`,
   usando o pacote `com.ronee.app` e o `startUrl` `/dashboard?source=twa`.)

   Na primeira compilação o Bubblewrap cria a chave de assinatura `android.keystore` (alias `android`)
   — **guarde-a em local seguro e não a commite** (já está no `.gitignore`).

4. **Compile**:

   ```bash
   bubblewrap build
   ```

   Gera `app-release-signed.apk` (testes) e `app-release-bundle.aab` (Play Store).

5. **Configure o Digital Asset Links** — é o que remove a barra de endereço.
   Em `public/.well-known/assetlinks.json`, troque o valor `PENDENTE:…` pela(s) impressão(ões)
   digital(is) SHA-256 da(s) chave(s) que assinam o app instalado:

   - **Chave de upload/local** (APK instalado via `bubblewrap install`):

     ```bash
     bubblewrap fingerprint list
     # ou
     keytool -list -v -keystore android.keystore -alias android
     ```

     Use a linha `SHA256:` (formato `AA:BB:CC:…`).
   - **Assinatura de apps do Google Play** (app baixado da Play Store): Play Console → app →
     Testar e lançar → Configuração → **Integridade do app** → Assinatura de apps → "Certificado da chave
     de assinatura do app" → SHA-256. A própria página também oferece o `assetlinks.json` pronto.

   Se usar as duas, coloque as duas no array `sha256_cert_fingerprints`. Faça o deploy e valide em
   <https://developers.google.com/digital-asset-links/tools/generator> (site `https://ronee.com.br`,
   pacote `com.ronee.app`).

6. **Teste no celular**: `bubblewrap install` (com o aparelho conectado via USB e depuração ativada).

## Atualizações

- Mudanças no site chegam ao app automaticamente (é o mesmo site).
- Mudou ícone, nome ou cores? Atualize `twa-manifest.json` (ou rode `bubblewrap merge` para puxar do
  manifest web), depois `bubblewrap update` e `bubblewrap build` — o `update` aumenta a versão.
- Ao publicar uma versão nova do site, se quiser forçar a limpeza de cache dos usuários,
  altere `VERSION` em `public/sw.js`.
