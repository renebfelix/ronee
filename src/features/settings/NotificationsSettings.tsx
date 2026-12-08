"use client";

import { useEffect, useState } from "react";
import { Bell, BellOff, MonitorSmartphone, Send, Smartphone, Trash2 } from "lucide-react";
import { useAuth } from "@/components/providers";
import { PageHeader } from "@/components/layout";
import { Alert, Badge, Button, Card, CardHeader, IconButton, Spinner } from "@/components/ui";
import { getNavSubItem } from "@/config/navigation";
import {
  isPushSupported,
  loadDeviceToken,
  pushPermission,
  registerDevice,
  removeDevice,
  sendTestPush,
  watchDevices,
  type PushDevice,
} from "@/lib/push/client";
import styles from "./SettingsView.module.scss";

type Notice = { tone: "success" | "danger" | "warning"; text: string };

/** Configurações → Notificações: push (Firebase Cloud Messaging) neste e nos outros aparelhos. */
export function NotificationsSettingsView() {
  const { user } = useAuth();
  const { label, icon } = getNavSubItem("settings-notifications");
  const [supported, setSupported] = useState<boolean | null>(null);
  const [permission, setPermission] = useState<NotificationPermission>(pushPermission);
  const [token, setToken] = useState<string | null>(loadDeviceToken);
  const [devices, setDevices] = useState<PushDevice[] | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [notice, setNotice] = useState<Notice | null>(null);

  useEffect(() => {
    isPushSupported().then(setSupported);
  }, []);

  const uid = user?.uid;
  useEffect(() => {
    if (!uid) return;
    return watchDevices(uid, setDevices, () => setDevices([]));
  }, [uid]);

  // O registro deste aparelho sumiu (removido em outro aparelho ou token inválido): esquece o token local.
  const registered = Boolean(token && devices?.some((d) => d.token === token));

  if (!user) return null;

  async function run(key: string, action: () => Promise<Notice | null>) {
    setBusy(key);
    setNotice(null);
    try {
      setNotice(await action());
    } catch (e) {
      const message = (e as Error).message;
      setNotice(
        message === "permission-denied"
          ? { tone: "warning", text: "Permissão negada. Libere as notificações do site nas configurações do navegador." }
          : { tone: "danger", text: message || "Algo deu errado." },
      );
    } finally {
      setPermission(pushPermission());
      setBusy(null);
    }
  }

  const enable = () =>
    run("enable", async () => {
      setToken(await registerDevice(user.uid));
      return { tone: "success", text: "Notificações ativadas neste aparelho." };
    });

  const disable = (target: string) =>
    run(`remove:${target}`, async () => {
      await removeDevice(user.uid, target);
      if (target === token) setToken(null);
      return null;
    });

  const test = (target?: string) =>
    run(target ? `test:${target}` : "test", async () => {
      const result = await sendTestPush(await user.getIdToken(), target);
      if (result.sent) return { tone: "success", text: `Push enviado pelo Firebase para ${result.sent} aparelho(s).` };
      if (result.removed) return { tone: "warning", text: "O aparelho não aceita mais notificações e foi removido. Ative de novo." };
      return { tone: "danger", text: "O Firebase não conseguiu entregar o push. Veja os logs do servidor." };
    });

  return (
    <>
      <PageHeader icon={icon} title={label} description="Receba avisos do Ronee no celular e no computador." />
      <div className={styles.grid}>
        <Card>
          <CardHeader icon={Bell} title="Este aparelho" subtitle="Notificações push pelo Firebase Cloud Messaging." />
          <div className={styles.form}>
            {supported === null ? (
              <Spinner />
            ) : !supported ? (
              <Alert tone="warning">
                Este navegador não suporta notificações push
                {process.env.RONEE_NEXT_PUBLIC_FIREBASE_VAPID_KEY ? "" : " (ou falta a chave VAPID do Firebase no servidor)"}. No
                iPhone, adicione o Ronee à tela de início e abra por lá.
              </Alert>
            ) : permission === "denied" ? (
              <Alert tone="warning">
                As notificações estão bloqueadas. Libere-as nas configurações do site no navegador e recarregue a página.
              </Alert>
            ) : (
              <div className={styles.method}>
                <span className={styles.methodIcon}>
                  <Smartphone size={18} aria-hidden />
                </span>
                <div className={styles.methodText}>
                  <strong>Push neste aparelho</strong>
                  <span>{registered ? "Ativo — tarefas, agenda e avisos gerais chegam aqui." : "Desativado."}</span>
                </div>
                <Badge tone={registered ? "success" : "neutral"}>{registered ? "Ativo" : "Inativo"}</Badge>
              </div>
            )}

            {notice && <Alert tone={notice.tone}>{notice.text}</Alert>}

            {supported && permission !== "denied" && (
              <div className={styles.actions}>
                {registered && token ? (
                  <>
                    <Button variant="ghost" icon={Send} onClick={() => test(token)} loading={busy === `test:${token}`} disabled={Boolean(busy)}>
                      Enviar teste
                    </Button>
                    <Button variant="outline" icon={BellOff} onClick={() => disable(token)} loading={busy === `remove:${token}`} disabled={Boolean(busy)}>
                      Desativar
                    </Button>
                  </>
                ) : (
                  <Button icon={Bell} onClick={enable} loading={busy === "enable"} disabled={Boolean(busy)}>
                    Ativar notificações
                  </Button>
                )}
              </div>
            )}
            <p className={styles.note}>
              Escolha o que receber em cada módulo: <strong>Tarefas → Resumo diário</strong> e{" "}
              <strong>Agenda → Notificações</strong>. Desativar aqui desliga todos os avisos neste aparelho.
            </p>
          </div>
        </Card>

        <Card>
          <CardHeader
            icon={MonitorSmartphone}
            title="Aparelhos conectados"
            subtitle="Onde as notificações da sua conta são entregues."
            actions={
              devices && devices.length > 1 ? (
                <Button size="sm" variant="ghost" icon={Send} onClick={() => test()} loading={busy === "test"} disabled={Boolean(busy)}>
                  Testar todos
                </Button>
              ) : undefined
            }
          />
          {devices === null ? (
            <Spinner />
          ) : devices.length === 0 ? (
            <p className={styles.note}>Nenhum aparelho com notificações ativas.</p>
          ) : (
            <ul className={styles.methods}>
              {devices.map((device) => (
                <li key={device.token} className={styles.method}>
                  <span className={styles.methodIcon}>
                    <Smartphone size={18} aria-hidden />
                  </span>
                  <div className={styles.methodText}>
                    <strong>{device.label || "Aparelho"}</strong>
                    <span>Atualizado em {new Date(device.updatedAt).toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" })}</span>
                  </div>
                  {device.token === token && <Badge tone="primary">Este</Badge>}
                  <IconButton
                    icon={Trash2}
                    label="Remover aparelho"
                    size="sm"
                    onClick={() => disable(device.token)}
                    disabled={Boolean(busy)}
                  />
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>
    </>
  );
}
