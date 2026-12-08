// Usado só no servidor (rotas de API). A chave nunca vai para o navegador.
import { Resend } from "resend";

const KEY_VAR = "RONEE_RESEND_API_KEY";
const FROM_VAR = "RONEE_RESEND_FROM";

let client: Resend | null = null;

/** Cliente do Resend, criado sob demanda (a variável só é exigida quando um e-mail é enviado). */
export function resend() {
  const key = process.env[KEY_VAR];
  if (!key) throw new Error(`${KEY_VAR} não configurada.`);
  return (client ??= new Resend(key));
}

/** Remetente padrão (domínio verificado no Resend). */
export function emailFrom() {
  const from = process.env[FROM_VAR]?.trim();
  if (!from) throw new Error(`${FROM_VAR} não configurada.`);
  return from;
}

export const isEmailConfigured = () => Boolean(process.env[KEY_VAR] && process.env[FROM_VAR]?.trim());
