# Ronee

Plataforma de gerenciamento de vida completo: finanças, tarefas, tarefas de casa, agenda, estoque,
listas de compras, alertas, treinos, alimentação, sono e saúde.

**Stack:** Next.js 16 (App Router) · React 19 · TypeScript · SCSS Modules · Firebase · Lucide Icons

## Começando

```bash
npm install
cp .env.example .env.local   # preencha com as chaves do seu projeto Firebase
npm run dev                  # http://localhost:3006
```

### Configurando o Firebase

1. Crie um projeto em <https://console.firebase.google.com>.
2. Adicione um **App da Web** e copie a configuração do SDK para o `.env.local`.
3. Em **Authentication → Método de login**, habilite **E-mail/senha** e **Google**.
4. Em **Firestore Database**, crie o banco (já inicializado em `src/lib/firebase/client.ts`).

## Estrutura

```
src/
├── app/                    # Rotas (App Router)
│   ├── (auth)/login/       # Rotas públicas (só para visitantes)
│   └── (app)/dashboard/    # Rotas autenticadas (AppShell + AuthGuard)
├── components/
│   ├── ui/                 # Componentes base reutilizáveis (Button, Input, Card, Badge, ...)
│   ├── layout/             # AppShell, Sidebar, Topbar, PageHeader, FullScreenLoader
│   ├── auth/               # AuthGuard
│   └── providers/          # AuthProvider (useAuth) e ThemeProvider (useTheme)
├── features/               # Telas/lógica de cada módulo (auth, dashboard, ...)
├── config/navigation.ts    # Fonte única do menu e dos módulos
├── hooks/                  # Hooks reutilizáveis
├── lib/
│   ├── firebase/           # Inicialização, Auth e helpers
│   └── utils/
└── styles/
    ├── abstracts/          # Tokens, breakpoints e mixins (@use "abstracts" as *;)
    ├── base/               # Reset e temas claro/escuro (CSS custom properties)
    └── globals.scss
```

## Convenções

- **Componentes**: uma pasta por componente (`Button/Button.tsx`, `Button.module.scss`, `index.ts`),
  exportados em `components/ui/index.ts`. Importe sempre de `@/components/ui`.
- **Ícones**: [Lucide](https://lucide.dev/icons). Componentes aceitam `icon={NomeDoIcone}`.
- **Estilos**: SCSS Modules. Em todo módulo use `@use "abstracts" as *;` para tokens (`$space-4`,
  `$radius-md`...) e breakpoints mobile-first (`@include up(md) { ... }`).
- **Cores**: sempre via variáveis CSS (`var(--color-primary)`), para funcionar nos temas claro e escuro.
- **Novo módulo**: crie `src/app/(app)/<rota>/page.tsx`, a view em `src/features/<modulo>/` e remova
  `comingSoon` do item em `src/config/navigation.ts`. Toda página em `(app)` deve exportar
  `export const instant = false;` — o conteúdo protegido só renderiza no cliente após o Firebase
  confirmar a sessão, e sem isso o Next acusa "could not validate instant navigation" em dev.

## Tarefas

Módulo em `src/features/tasks/` (rotas em `/tarefas`), com dados em `users/{uid}/modules/tasks/...`:
tarefas com descrição em texto rico, categorias editáveis (nome, ícone e cor — as padrão são criadas
no primeiro acesso), prioridade, prazo, busca, filtros e ordenação.

- **Recorrência**: com prazo definido, a tarefa pode se repetir (todo dia, dias úteis, toda semana,
  todo mês ou todo ano). Concluir não a encerra: o prazo avança para a próxima ocorrência
  (`src/features/tasks/lib/recurrence.ts`).
- **Resumo diário por push**: no botão "Resumo diário", cada aparelho ativa um aviso com as tarefas
  de hoje e atrasadas, no horário escolhido. O token fica em `.../tasks/devices/{token}` e a rota
  `GET /api/cron/tarefas` (chamada de hora em hora) envia o resumo uma vez por dia. Para configurar:
  1. Configure o push do Firebase (veja [Notificações push](#notificações-push-firebase-cloud-messaging)).
  2. Defina `RONEE_NEXT_PUBLIC_CRON_SECRET` com um valor aleatório.
  3. Agende a chamada: o workflow `.github/workflows/tasks-reminders.yml` usa a variável
     `RONEE_TASKS_REMINDERS_URL` e o segredo `RONEE_NEXT_PUBLIC_CRON_SECRET` do GitHub Actions. Qualquer
     agendador serve: `curl -H "Authorization: Bearer $RONEE_NEXT_PUBLIC_CRON_SECRET" https://SEU-DOMINIO/api/cron/tarefas`.

### Agenda — lembretes de eventos

- Cada evento tem **Lembretes** (ex.: na hora, 10 min antes, na véspera; em eventos de dia inteiro, às 9h).
  O botão "Notificações" da Agenda liga os avisos no aparelho (`.../calendar/devices/{token}`, separado
  do resumo de Tarefas, mas com o mesmo token FCM).
- `GET /api/cron/agenda` expande os eventos (inclusive recorrentes) e envia os lembretes vencidos nos
  últimos 30 min. Cada envio é registrado em `.../calendar/sent/` para nunca repetir.
- Usa a mesma configuração do push de Tarefas (VAPID, conta de serviço e `RONEE_NEXT_PUBLIC_CRON_SECRET`), mas precisa
  rodar **a cada 5 minutos**: o workflow `.github/workflows/calendar-reminders.yml` usa a variável
  `RONEE_CALENDAR_REMINDERS_URL` (ex.: `https://SEU-DOMINIO/api/cron/agenda`).

## Finanças — e-mails de cobrança (Resend)

Em **Finanças → Responsáveis → Acerto de contas**, escolha uma pessoa e clique em **Enviar cobrança**:
ela recebe por e-mail as pendências do mês selecionado (ou de todos os meses, no modo "Geral"), com
uma mensagem opcional (ex.: chave Pix) e, se o link não for privado, o botão para a fatura online.

- `POST /api/cobranca` exige o ID token do Firebase (`Authorization: Bearer …`). Destinatário e valores
  vêm do servidor (cadastro do responsável e espelho `shares/`), nunca do navegador. As respostas vão
  para o e-mail do dono (`replyTo`). O último envio fica em `responsibles/{id}.lastChargeEmail`, e há
  um intervalo mínimo de 1 minuto entre cobranças para a mesma pessoa.
- Configuração (só no servidor):
  1. Crie a chave em [resend.com/api-keys](https://resend.com/api-keys) → `RONEE_RESEND_API_KEY`.
  2. Verifique seu domínio em [resend.com/domains](https://resend.com/domains) e defina o remetente em
     `RONEE_RESEND_FROM` (ex.: `Ronee <cobranca@seudominio.com.br>`). Para testar sem domínio, use
     `Ronee <onboarding@resend.dev>` — o Resend só entrega no e-mail da sua própria conta.
  3. Usa a mesma conta de serviço do push (`RONEE_NEXT_PUBLIC_FIREBASE_SERVICE_ACCOUNT`).

## Scripts

| Comando         | Descrição                 |
| --------------- | ------------------------- |
| `npm run dev`   | Servidor de desenvolvimento |
| `npm run build` | Build de produção          |
| `npm run start` | Servidor de produção       |
| `npm run lint`  | ESLint                     |
| `npm run icons` | Regenera favicon e ícones do PWA a partir de `assets/brand/*.svg` |

## PWA e app Android (TWA)

Domínio de produção: **https://ronee.com.br** (`APP.url` em `src/config/app.ts`, usado como
`metadataBase`). Pacote Android: **`com.ronee.app`** (`APP.androidPackage`).

- **Manifest**: `src/app/manifest.ts` → `/manifest.webmanifest` (nome, cores, ícones, atalhos e
  `related_applications` apontando para o app na Play Store). `id`, `scope` e `start_url` são relativos
  e resolvem para `https://ronee.com.br/` em produção.
- **Identidade** (domínio, pacote, nome, cores): `src/config/app.ts`.
- **Ícones e favicon**: edite `assets/brand/icon.svg` (padrão) e `assets/brand/icon-maskable.svg`
  (Android, com margem de segurança) e rode `npm run icons`. São gerados `src/app/favicon.ico`,
  `src/app/icon.svg`, `src/app/apple-icon.png` e `public/icons/*.png`.
- **Service worker**: `public/sw.js`, registrado só em produção (`npm run build && npm run start`).
  Guarda os arquivos estáticos e as páginas visitadas; sem internet mostra `public/offline.html`.
  Mude `VERSION` no arquivo para descartar caches antigos.
  Escopo `/` (cabeçalho `Service-Worker-Allowed` em `next.config.ts`) e só trata requisições da própria origem.
- **TWA (Play Store)**: configuração do Bubblewrap em `twa/twa-manifest.json` (`host` `ronee.com.br`,
  `startUrl` `/dashboard?source=twa`); passo a passo em [twa/README.md](twa/README.md).
- **Digital Asset Links**: `public/.well-known/assetlinks.json` → `https://ronee.com.br/.well-known/assetlinks.json`.
  **Pendente**: trocar o valor `PENDENTE:…` pela impressão digital SHA-256 da chave de assinatura
  (`keytool -list -v -keystore twa/android.keystore -alias android` ou Play Console → Integridade do app →
  Assinatura de apps). Sem ela o app abre com barra de endereço.

## Notificações push (Firebase Cloud Messaging)

- **Configuração no Firebase** (uma vez):
  1. Console → Configurações do projeto → **Cloud Messaging → Certificados push da Web** → gere o par de
     chaves e coloque a chave pública em `RONEE_NEXT_PUBLIC_FIREBASE_VAPID_KEY`.
  2. **Contas de serviço → Gerar nova chave privada** → JSON (em uma linha ou base64) em
     `RONEE_NEXT_PUBLIC_FIREBASE_SERVICE_ACCOUNT`, só no servidor (Vercel → Environment Variables).
  3. A API "Firebase Cloud Messaging API (V1)" precisa estar ativa no Google Cloud do projeto (já vem ativa
     em projetos novos).
- **Aparelhos**: ativar o push em **Configurações → Notificações** (ou em Tarefas/Agenda) grava o token em
  `users/{uid}/devices/{token}` (nome do aparelho, fuso, datas). Os módulos guardam as próprias preferências
  com o mesmo token em `users/{uid}/modules/<módulo>/devices/{token}`. Se o FCM renovar o token, os documentos
  são movidos para o novo (`src/lib/push/client.ts`).
- **Teste de ponta a ponta**: "Enviar teste" em Configurações → Notificações chama `POST /api/push/teste`
  (ID token do Firebase no `Authorization`), que envia um push real pelo FCM para os aparelhos do usuário.
- **Enviar de uma rota/servidor**: `src/lib/firebase/push.ts`
  - `sendPushToUser(uid, { title, body, url?, tag?, ttlSeconds? })` — todos os aparelhos do usuário;
  - `sendPushToDevice(uid, token, mensagem)` — um aparelho (usado pelos crons de Tarefas e Agenda).

  Tokens que o FCM recusa são apagados automaticamente de todos os lugares. As mensagens vão só com
  `data`; quem exibe a notificação é o `public/sw.js` (com o app aberto ou fechado), e tocar nela abre `url`.
- **Android (TWA)**: `enableNotifications` em `twa/twa-manifest.json` delega as notificações do site ao app,
  que pede a permissão do Android 13+ na primeira vez.
- **iPhone**: push na web só funciona com o Ronee adicionado à tela de início (iOS 16.4+).

## Alimentação

Módulo em `src/features/nutrition/` (rotas em `/alimentacao`), com dados em `users/{uid}/modules/nutrition/...`:

- **Diário**: refeições do dia (café da manhã, almoço, jantar e lanches) com horário, alimentos e porção
  em texto livre. Alimentos já usados viram sugestões, e a última porção de cada um é preenchida sozinha.
- **Água**: contador do dia por copos ou ml, com meta diária e tamanho do copo configuráveis
  (no próprio documento do módulo, em `settings`), e botão de desfazer o último registro.
- **Cardápio semanal**: arraste receitas do painel para cada dia/refeição (ou toque no + no celular) e
  arraste os pratos entre dias. O que está no cardápio de hoje aparece no Diário para registrar em 1 toque.
- **Receitas**: os pratos usados no cardápio. Excluir uma receita a remove do cardápio, mas não do diário.
- **Análise**: refeições ou alimentos por hora do dia, distribuição por refeição com horário médio e
  água por dia em relação à meta (7, 30 ou 90 dias).

## Sono e saúde

Módulo em `src/features/sleep/` (rotas em `/saude`), com dados em `users/{uid}/modules/sleep/...`:

- **Registro em 1 toque**: "Vou dormir" guarda a hora de deitar (`bedSince` no documento do módulo) e
  "Acordei" abre o registro da noite já preenchido.
- **Noites** (`nights/{dia em que acordou}`): deitou, acordou, minutos até dormir, despertares e tempo
  acordado, qualidade (1–5), como acordou, hábitos do dia anterior e observações. Tempo dormindo e
  eficiência são calculados.
- **Meta**: horas por noite e horários-alvo para deitar e acordar (em `settings` no documento do módulo).
- **Sono**: última noite, média e débito de sono em 7 dias, regularidade e gráfico dos últimos 14 dias.
- **Análise**: 7, 30 ou 90 dias com duração, eficiência, qualidade, horários médios, regularidade, jet lag
  social e a diferença de sono nas noites com e sem cada hábito.
