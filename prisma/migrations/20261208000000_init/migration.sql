CREATE SCHEMA IF NOT EXISTS "public";

-- Reproduz a unicidade do e-mail sem distinção de caixa e com distinção de acentos.
CREATE COLLATION "public"."account_email_ci" (provider = icu, locale = 'und-u-ks-level2', deterministic = false);

CREATE TABLE "accounts" (
    "id" UUID NOT NULL,
    "email" VARCHAR(256) COLLATE "public"."account_email_ci" NOT NULL,
    "password_hash" VARCHAR(512) NOT NULL,
    "created_at_utc" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "pk_accounts" PRIMARY KEY ("id")
);

CREATE TABLE "auth_sessions" (
    "id" UUID NOT NULL,
    "account_id" UUID NOT NULL,
    "refresh_token_hash" VARCHAR(128) NOT NULL,
    "created_at_utc" TIMESTAMPTZ(6) NOT NULL,
    "refresh_token_expires_at_utc" TIMESTAMPTZ(6) NOT NULL,
    "absolute_expires_at_utc" TIMESTAMPTZ(6) NOT NULL,
    "revoked_at_utc" TIMESTAMPTZ(6),
    "country" VARCHAR(100),
    "country_code" VARCHAR(2),
    "state" VARCHAR(100),
    "state_code" VARCHAR(10),
    "city" VARCHAR(150),
    "browser" VARCHAR(100),
    "browser_version" VARCHAR(50),
    "operating_system" VARCHAR(100),
    "operating_system_version" VARCHAR(50),
    "device_type" VARCHAR(50),

    CONSTRAINT "pk_auth_sessions" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "ux_accounts_email" ON "accounts"("email");
CREATE UNIQUE INDEX "ux_auth_sessions_refresh_token_hash" ON "auth_sessions"("refresh_token_hash");
CREATE INDEX "ix_auth_sessions_account_id" ON "auth_sessions"("account_id");

ALTER TABLE "auth_sessions"
    ADD CONSTRAINT "fk_auth_sessions_accounts"
    FOREIGN KEY ("account_id") REFERENCES "accounts"("id")
    ON DELETE NO ACTION ON UPDATE NO ACTION;
