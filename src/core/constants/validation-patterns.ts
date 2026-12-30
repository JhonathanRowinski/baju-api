/** Exige pelo menos uma letra no nome e rejeita caracteres de controle e separadores de linha. */
export const NAME_PATTERN = /^(?=.*\p{L})[^\p{Cc}\p{Cs}\p{Zl}\p{Zp}]+$/u;

/** Complementa a validação do e-mail no login e no cadastro com a verificação do domínio e da extensão. */
export const EMAIL_PATTERN = /^[^"\s]+@[a-z0-9.-]+\.[a-z]{2,}$/i;

/** Exige maiúscula, minúscula, dígito e pontuação ou símbolo. O DTO valida o comprimento. */
export const REGISTER_PASSWORD_PATTERN =
  /^(?=.*\p{Lu})(?=.*\p{Ll})(?=.*\p{Nd})(?=.*[\p{P}\p{S}])[^\p{Cs}\r\n\u2028\u2029]+$/u;

/** Exige algum caractere além de espaços em branco, sem aplicar as regras de criação de senha. */
export const LOGIN_PASSWORD_PATTERN = /\S/;
