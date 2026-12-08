"use client";

import { useState } from "react";
import { Send } from "lucide-react";
import { Alert, Button, Modal } from "@/components/ui";
import { useAuth } from "@/components/providers";
import type { Responsible } from "../lib/types";
import { brl, monthLabel } from "../lib/format";
import { ErrorText, Field, ui } from "./kit";

interface Props {
  open: boolean;
  onClose: () => void;
  responsible: Responsible;
  /** Meses cobrados; null = todos os meses com pendência. */
  months: string[] | null;
  /** Valor pendente mostrado na tela (o e-mail usa o que está salvo no servidor). */
  pending: number;
}

const sentAt = (ms: number) =>
  new Date(ms).toLocaleString("pt-BR", { day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit" });

/** Confirma e envia (via `/api/cobranca`) o e-mail de cobrança para um responsável. */
export function ChargeEmailModal({ open, onClose, responsible: r, months, pending }: Props) {
  const { user } = useAuth();
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [sent, setSent] = useState<string | null>(null);

  const close = () => {
    if (busy) return;
    setError("");
    setSent(null);
    onClose();
  };

  const send = async () => {
    if (!user || busy) return;
    setBusy(true);
    setError("");
    try {
      const res = await fetch("/api/cobranca", {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${await user.getIdToken()}` },
        body: JSON.stringify({ responsibleId: r.id, months, message: message.trim() || undefined }),
      });
      const data = (await res.json().catch(() => ({}))) as { error?: string; to?: string; total?: number };
      if (!res.ok) throw new Error(data.error ?? "Não foi possível enviar o e-mail.");
      setSent(`Cobrança de ${brl(data.total ?? pending)} enviada para ${data.to ?? r.email}.`);
      setMessage("");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Não foi possível enviar o e-mail.");
    } finally {
      setBusy(false);
    }
  };

  const period = months?.length === 1 ? monthLabel(months[0]) : "todos os meses com pendência";

  return (
    <Modal
      open={open}
      onClose={close}
      title={`Enviar cobrança para ${r.name}`}
      footer={
        sent ? (
          <Button onClick={close}>Fechar</Button>
        ) : (
          <>
            <Button variant="ghost" onClick={close} disabled={busy}>
              Cancelar
            </Button>
            <Button icon={Send} onClick={send} disabled={busy || !r.email || pending <= 0}>
              {busy ? "Enviando…" : "Enviar e-mail"}
            </Button>
          </>
        )
      }
    >
      <div className={ui.stack}>
        {sent ? (
          <Alert tone="success">{sent}</Alert>
        ) : (
          <>
            <p>
              Um e-mail com as pendências de <strong>{period}</strong> ({brl(pending)}) será enviado para{" "}
              <strong>{r.email || "—"}</strong>.
              {(r.shareMode ?? "PRIVATE") !== "PRIVATE" && " Ele inclui o link da fatura online."}
            </p>
            {!r.email && <Alert tone="warning">Cadastre o e-mail de {r.name} na aba Pessoas para enviar a cobrança.</Alert>}
            <Field label="Mensagem (opcional)" hint="Aparece no início do e-mail, ex.: chave Pix para pagamento.">
              <textarea
                className={ui.textarea}
                rows={3}
                maxLength={1000}
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                placeholder="Pix: …"
              />
            </Field>
            {r.lastChargeEmail && (
              <p className={ui.hint}>
                Última cobrança: {brl(r.lastChargeEmail.total)} em {sentAt(r.lastChargeEmail.at)}.
              </p>
            )}
            {error && <ErrorText>{error}</ErrorText>}
          </>
        )}
      </div>
    </Modal>
  );
}
