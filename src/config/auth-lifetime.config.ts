/** Fator de conversão de minutos para milissegundos. */
export const MINUTE_MS = 60_000;

/**
 * Último instante com ano de quatro dígitos aceito pelo Prisma e pelo
 * atributo Expires dos cookies. O cálculo das datas usa esse limite técnico.
 */
export const MAX_EXPIRATION_MS = Date.UTC(9999, 11, 31, 23, 59, 59, 999);
