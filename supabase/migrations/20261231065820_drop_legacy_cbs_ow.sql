-- Preserve historical Reservations.resType and price. Platform + CBS and CST use separate rates.
SET LOCAL lock_timeout = '3s';
ALTER TABLE public."PriceTemplates" DROP COLUMN "cbsOW" RESTRICT;
