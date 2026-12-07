-- D-162: pedidos marcados por el taller para enviar.
ALTER TABLE "JobOrder" ADD COLUMN "shipping" BOOLEAN NOT NULL DEFAULT false;
