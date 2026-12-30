-- Bases com contas exigem o preenchimento prévio dos nomes na coluna anulável.
ALTER TABLE "accounts" ADD COLUMN IF NOT EXISTS "name" VARCHAR(100);
ALTER TABLE "accounts" ALTER COLUMN "name" SET NOT NULL;
