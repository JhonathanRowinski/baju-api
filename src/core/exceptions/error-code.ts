/** Códigos que distinguem as rejeições de autenticação e CSRF das falhas HTTP genéricas. */
export enum ErrorCode {
  /** A rota protegida não encontrou acesso válido pelo JWT e pela sessão. */
  ACCESS_TOKEN_INVALID = 'ACCESS_TOKEN_INVALID',
  /** A credencial de renovação não permite recuperar ou rotacionar a sessão. */
  REFRESH_TOKEN_INVALID = 'REFRESH_TOKEN_INVALID',
  /** A origem, o contexto ou o token de uma escrita foi rejeitado. */
  CSRF_TOKEN_INVALID = 'CSRF_TOKEN_INVALID',
  /** O login não identificou a conta ou a senha não confere. */
  INVALID_CREDENTIALS = 'INVALID_CREDENTIALS',
}

/** Código específico ou identificador HTTP derivado do status pelo filtro global. */
export type ApiErrorCode = ErrorCode | `HTTP_${number}`;
