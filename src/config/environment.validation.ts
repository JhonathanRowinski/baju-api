import { MAX_EXPIRATION_MS, MINUTE_MS } from './auth-lifetime.config';

const ENVIRONMENTS = ['development', 'production', 'test'];
const SAME_SITE_OPTIONS = ['lax', 'strict', 'none'];

/** Usa o texto configurado ou o valor padrão para entradas de outro tipo. */
function readText(
  env: Record<string, unknown>,
  key: string,
  fallback = '',
): string {
  const value = env[key];
  return typeof value === 'string' ? value : fallback;
}

/** Lê um inteiro de configuração dentro do intervalo fornecido. */
function readInteger(
  env: Record<string, unknown>,
  key: string,
  fallback: number,
  max: number,
): number {
  const raw = readText(env, key, String(fallback));
  const value = Number(raw);

  if (
    !/^\d+$/.test(raw) ||
    !Number.isInteger(value) ||
    value < 1 ||
    value > max
  ) {
    throw new Error(`${key} deve ser um inteiro entre 1 e ${max}.`);
  }
  return value;
}

/**
 * Lê uma duração em minutos e valida a data que ela pode produzir.
 *
 * @param env Variáveis recebidas na inicialização.
 * @param key Nome da variável de duração.
 * @param fallback Duração padrão utilizada quando a variável está ausente.
 * @returns Duração configurada, em minutos.
 * @throws {Error} A duração é inválida ou produz uma data fora do intervalo.
 */
function readLifetimeMinutes(
  env: Record<string, unknown>,
  key: string,
  fallback: number,
): number {
  const raw = env[key] === undefined ? fallback : env[key];
  const minutes = typeof raw === 'string' ? Number(raw) : raw;

  if (
    typeof minutes !== 'number' ||
    !Number.isSafeInteger(minutes) ||
    minutes <= 0
  ) {
    throw new Error(`${key} deve ser um número inteiro positivo e seguro.`);
  }

  const expiresAt = Date.now() + minutes * MINUTE_MS;

  if (expiresAt > MAX_EXPIRATION_MS) {
    throw new Error(
      `${key} gera uma data de expiração fora do intervalo suportado.`,
    );
  }

  return minutes;
}

/** Converte os valores de ambiente true e false em booleanos. */
function readBoolean(
  env: Record<string, unknown>,
  key: string,
  fallback: boolean,
): boolean {
  const value = readText(env, key, String(fallback));
  if (value !== 'true' && value !== 'false') {
    throw new Error(`${key} deve ser true ou false.`);
  }

  return value === 'true';
}

/** Separa uma configuração por vírgulas e descarta itens vazios. */
function readList(
  env: Record<string, unknown>,
  key: string,
  fallback = '',
): string[] {
  return readText(env, key, fallback)
    .split(',')
    .map((value) => value.trim())
    .filter(Boolean);
}

/**
 * Valida as opções da API antes de abrir conexões ou receber requisições.
 *
 * @param env Variáveis fornecidas pelo ambiente e pelo arquivo local.
 * @returns Configuração validada com os tipos utilizados pelos módulos.
 */
export function validateEnvironment(
  env: Record<string, unknown>,
): Record<string, unknown> {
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
    !SAME_SITE_OPTIONS.includes(sameSite) ||
    (sameSite === 'none' && !cookieSecure)
  ) {
    throw new Error(
      'COOKIE_SAME_SITE deve ser lax, strict ou none. A opção none exige COOKIE_SECURE=true.',
    );
  }

  const corsOrigins = readList(
    env,
    'CORS_ORIGINS',
    nodeEnv === 'development' ? 'http://localhost:4200' : '',
  );

  if (
    corsOrigins.some((origin) => {
      const url = URL.parse(origin);
      return (
        !url ||
        !['http:', 'https:'].includes(url.protocol) ||
        url.origin !== origin
      );
    })
  ) {
    throw new Error(
      'CORS_ORIGINS deve conter origens HTTP ou HTTPS explícitas.',
    );
  }

  return {
    NODE_ENV: nodeEnv,
    PORT: readInteger(env, 'PORT', 3000, 65535),
    DATABASE_URL: databaseUrl,
    HTTPS_CERT_PATH: certPath,
    HTTPS_KEY_PATH: keyPath,
    SWAGGER_ENABLED: readBoolean(
      env,
      'SWAGGER_ENABLED',
      nodeEnv === 'development',
    ),
    JWT_SIGNING_KEY: jwtSigningKey,
    JWT_ISSUER: jwtIssuer,
    JWT_AUDIENCE: jwtAudience,
    ACCESS_TOKEN_LIFETIME_MINUTES: readLifetimeMinutes(
      env,
      'ACCESS_TOKEN_LIFETIME_MINUTES',
      60,
    ),
    REFRESH_TOKEN_LIFETIME_MINUTES: readLifetimeMinutes(
      env,
      'REFRESH_TOKEN_LIFETIME_MINUTES',
      4320,
    ),
    SESSION_LIFETIME_MINUTES: readLifetimeMinutes(
      env,
      'SESSION_LIFETIME_MINUTES',
      10080,
    ),
    COOKIE_DOMAIN: readText(env, 'COOKIE_DOMAIN').trim(),
    COOKIE_SECURE: cookieSecure,
    COOKIE_SAME_SITE: sameSite,
    CORS_ORIGINS: corsOrigins,
    TRUSTED_PROXIES: readList(env, 'TRUSTED_PROXIES'),
    GEOIP_DATABASE_PATH: readText(env, 'GEOIP_DATABASE_PATH').trim(),
  };
}
