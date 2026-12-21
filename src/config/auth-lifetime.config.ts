/** Converte as durações de autenticação e pré-sessão de minutos para milissegundos. */
export const MINUTE_MS = 60_000;

/**
 * Limite UTC do ano 9999 usado para validar as durações configuradas e limitar as datas de
 * expiração de sessões e cookies.
 */
export const MAX_EXPIRATION_MS = Date.UTC(9999, 11, 31, 23, 59, 59, 999);
