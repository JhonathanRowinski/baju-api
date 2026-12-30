/** Aceita letras e algarismos separados por um único espaço entre palavras. */
export const NAME_PATTERN = /^[\p{L}\p{Nd}]+(?: [\p{L}\p{Nd}]+)*$/u;

/**
 * Valida e-mails ASCII de até 254 caracteres. A parte local aceita até 64 caracteres
 * sem pontos nas extremidades ou consecutivos. Cada segmento do domínio aceita até
 * 63 caracteres e a extensão exige pelo menos duas letras.
 */
export const EMAIL_PATTERN = /^(?=.{1,254}$)(?=[^@]{1,64}@)(?!\.)(?!.*\.[.@])[a-z0-9.!#$%&'*+/=?^_`{|}~-]+@(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/i;

/** Exige pelo menos 8 caracteres, incluindo maiúscula, minúscula, dígito e caractere especial. */
export const REGISTER_PASSWORD_PATTERN = /^(?=.*\p{Lu})(?=.*\p{Ll})(?=.*\p{Nd})(?=.*[\p{P}\p{S}])[^\p{Cs}\r\n\u2028\u2029]{8,}$/u;

/** Exige ao menos um caractere no login, inclusive espaço. */
export const LOGIN_PASSWORD_PATTERN = /[\s\S]/u;
