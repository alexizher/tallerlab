ALTER TABLE "codigo_otp" ADD COLUMN "enlace_hash" TEXT;
CREATE UNIQUE INDEX "codigo_otp_enlace_hash_key" ON "codigo_otp"("enlace_hash");
