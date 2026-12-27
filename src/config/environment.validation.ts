import { MAX_EXPIRATION_MS, MINUTE_MS } from './auth-lifetime.config';

/** Ambientes reconhecidos na seleção dos padrões de CORS, cookies e Swagger. */
const ENVIRONMENTS = ['development', 'production', 'test'];
/** Políticas SameSite aceitas para os cookies de autenticação e CSRF. */
const SAME_SITE_OPTIONS = ['lax', 'strict', 'none'];

/**
 * Lê opções textuais como as chaves de assinatura e o domínio dos cookies.
 *
 * @param env Valores recebidos na inicialização.
 * @param key Nome da opção consultada.
 * @param fallback Texto usado quando a entrada não é uma string.
 * @returns Texto configurado ou o padrão informado, vazio por omissão.
 */
function readText(env: Record<string, unknown>, key: string, fallback = ''): string {
  const value = env[key];

  return typeof value === 'string' ? value : fallback;
}

/**
 * Valida o inteiro usado na configuração da porta da API e da origem local.
 *
 * @param env Valores recebidos na inicialização.
 * @param key Nome da opção numérica.
 * @param fallback Valor padrão quando não há entrada textual.
 * @param max Maior valor permitido, inclusive.
 * @returns Inteiro entre um e o limite informado.
 * @throws {Error} O texto não representa um inteiro no intervalo permitido.
 */
function readInteger(env: Record<string, unknown>, key: string, fallback: number, max: number): number {
  const raw = readText(env, key, String(fallback));
  const value = Number(raw);

  if (!/^\d+$/.test(raw) || !Number.isInteger(value) || value < 1 || value > max) {
    throw new Error(`${key} deve ser um inteiro entre 1 e ${max}.`);
  }
  return value;
}

/**
 * Valida a duração da pré-sessão, das credenciais ou da sessão antes de calcular os
 * vencimentos. O prazo resultante deve caber no limite de data da API.
 *
 * @param env Valores recebidos na inicialização.
 * @param key Nome da variável de duração.
 * @param fallback Duração em minutos usada apenas quando a opção está ausente.
 * @returns Número inteiro positivo de minutos.
 * @throws {Error} A duração não é um inteiro positivo seguro ou excede o limite de data.
 */
function readLifetimeMinutes(env: Record<string, unknown>, key: string, fallback: number): number {
  const raw = env[key] === undefined ? fallback : env[key];
  const minutes = typeof raw === 'string' ? Number(raw) : raw;

  if (typeof minutes !== 'number' || !Number.isSafeInteger(minutes) || minutes <= 0) {
    throw new Error(`${key} deve ser um número inteiro positivo e seguro.`);
  }

  const expiresAt = Date.now() + minutes * MINUTE_MS;

  if (expiresAt > MAX_EXPIRATION_MS) {
    throw new Error(`${key} gera uma data de expiração fora do intervalo suportado.`);
  }

  return minutes;
}

/**
 * Interpreta opções booleanas como a exigência de cookies Secure.
 *
 * @param env Valores recebidos na inicialização.
 * @param key Nome da opção consultada.
 * @param fallback Valor usado na ausência de uma entrada textual.
 * @returns Booleano correspondente ao texto configurado ou ao padrão.
 * @throws {Error} O texto é diferente de true e false.
 */
function readBoolean(env: Record<string, unknown>, key: string, fallback: boolean): boolean {
  const value = readText(env, key, String(fallback));

  if (value !== 'true' && value !== 'false') {
    throw new Error(`${key} deve ser true ou false.`);
  }

  return value === 'true';
}

/**
 * Prepara as listas de origens e proxies, removendo espaços nas extremidades e descartando
 * entradas vazias.
 *
 * @param env Valores recebidos na inicialização.
 * @param key Nome da lista configurada.
 * @param fallback Lista padrão separada por vírgulas.
 * @returns Itens na ordem configurada ou uma lista vazia quando não há entradas.
 */
function readList(env: Record<string, unknown>, key: string, fallback = ''): string[] {
  return readText(env, key, fallback)
    .split(',')
    .map((value) => value.trim())
    .filter(Boolean);
}

/**
 * Valida a configuração antes de a API aceitar requisições.
 *
 * Na autenticação, exige chaves distintas para JWT e CSRF, verifica os prazos de validade e
 * restringe as origens e as opções de cookies conforme o ambiente.
 *
 * @param env Variáveis fornecidas pelo ambiente e pelo arquivo local.
 * @returns Configuração validada e convertida para os tipos consumidos pelos módulos.
 * @throws {Error} Uma opção obrigatória está ausente ou há valores inválidos ou
 *   incompatíveis.
 */
export function validateEnvironment(env: Record<string, unknown>): Record<string, unknown> {
  const nodeEnv = readText(env, 'NODE_ENV', 'development');

  if (!ENVIRONMENTS.includes(nodeEnv)) {
    throw new Error('NODE_ENV deve ser development, production ou test.');
  }

  const databaseUrl = readText(env, 'DATABASE_URL');
  const parsedUrl = URL.parse(databaseUrl);

  if (
    !parsedUrl ||
    !['postgres:', 'postgresql:'].includes(parsedUrl.protocol) ||
    !parsedUrl.hostname ||
    parsedUrl.pathname !== '/baju'
  ) {
    throw new Error('DATABASE_URL deve apontar para o banco PostgreSQL baju.');
  }

  const jwtSigningKey = readText(env, 'JWT_SIGNING_KEY');

  if (!jwtSigningKey.trim() || Buffer.byteLength(jwtSigningKey) < 32) {
    throw new Error('JWT_SIGNING_KEY deve conter pelo menos 32 bytes.');
  }

  const csrfSigningKey = readText(env, 'CSRF_SIGNING_KEY').trim();

  if (Buffer.byteLength(csrfSigningKey) < 32 || csrfSigningKey === jwtSigningKey.trim()) {
    throw new Error('CSRF_SIGNING_KEY deve ter ao menos 32 bytes e ser diferente de JWT_SIGNING_KEY.');
  }

  const jwtIssuer = readText(env, 'JWT_ISSUER', 'Baju.Api');
  const jwtAudience = readText(env, 'JWT_AUDIENCE', 'Baju.Web');

  if (!jwtIssuer.trim() || !jwtAudience.trim()) {
    throw new Error('JWT_ISSUER e JWT_AUDIENCE devem estar preenchidos.');
  }

  const certPath = readText(env, 'HTTPS_CERT_PATH').trim();
  const keyPath = readText(env, 'HTTPS_KEY_PATH').trim();

  if (Boolean(certPath) !== Boolean(keyPath)) {
    throw new Error('Configure HTTPS_CERT_PATH e HTTPS_KEY_PATH em conjunto.');
  }

  const cookieSecure = readBoolean(env, 'COOKIE_SECURE', true);
  const sameSite = readText(env, 'COOKIE_SAME_SITE', 'lax');

  if (
    (nodeEnv === 'production' && !cookieSecure) ||
    !SAME_SITE_OPTIONS.includes(sameSite) ||
    (sameSite === 'none' && !cookieSecure)
  ) {
    throw new Error(
      'COOKIE_SAME_SITE deve ser lax, strict ou none. Produção e a opção none exige COOKIE_SECURE=true.',
    );
  }

  const corsOrigins = readList(env, 'CORS_ORIGINS', nodeEnv === 'development' ? 'https://localhost:4200' : '');

  const hasInvalidOrigin = corsOrigins.some((origin) => {
    const url = URL.parse(origin);

    return (
      !url ||
      (nodeEnv === 'production' && url.protocol !== 'https:') ||
      !['http:', 'https:'].includes(url.protocol) ||
      url.origin !== origin
    );
  });

  if (hasInvalidOrigin) {
    throw new Error('CORS_ORIGINS deve conter origens HTTP ou HTTPS explícitas.');
  }

  return {
    NODE_ENV: nodeEnv,
    PORT: readInteger(env, 'PORT', 3000, 65535),
    DATABASE_URL: databaseUrl,
    HTTPS_CERT_PATH: certPath,
    HTTPS_KEY_PATH: keyPath,
    SWAGGER_ENABLED: readBoolean(env, 'SWAGGER_ENABLED', nodeEnv === 'development'),
    CSRF_SIGNING_KEY: csrfSigningKey,
    CSRF_PRE_SESSION_LIFETIME_MINUTES: readLifetimeMinutes(env, 'CSRF_PRE_SESSION_LIFETIME_MINUTES', 10),
    JWT_SIGNING_KEY: jwtSigningKey,
    JWT_ISSUER: jwtIssuer,
    JWT_AUDIENCE: jwtAudience,
    ACCESS_TOKEN_LIFETIME_MINUTES: readLifetimeMinutes(env, 'ACCESS_TOKEN_LIFETIME_MINUTES', 60),
    REFRESH_TOKEN_LIFETIME_MINUTES: readLifetimeMinutes(env, 'REFRESH_TOKEN_LIFETIME_MINUTES', 4320),
    SESSION_LIFETIME_MINUTES: readLifetimeMinutes(env, 'SESSION_LIFETIME_MINUTES', 10080),
    COOKIE_DOMAIN: readText(env, 'COOKIE_DOMAIN').trim(),
    COOKIE_SECURE: cookieSecure,
    COOKIE_SAME_SITE: sameSite,
    CORS_ORIGINS: corsOrigins,
    TRUSTED_PROXIES: readList(env, 'TRUSTED_PROXIES'),
    GEOIP_DATABASE_PATH: readText(env, 'GEOIP_DATABASE_PATH').trim(),
  };
}
