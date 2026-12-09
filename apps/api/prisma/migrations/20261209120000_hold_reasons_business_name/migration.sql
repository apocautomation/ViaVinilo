-- D-166: motivos de "Archivo con error" que no son del archivo (el pedido queda en espera).
ALTER TABLE "FileErrorReason" ADD COLUMN "onHold" BOOLEAN NOT NULL DEFAULT false;
INSERT INTO "FileErrorReason" ("id", "code", "label", "onHold", "active", "sortOrder")
SELECT 'reason_waiting_fabric', 'WAITING_FABRIC', 'Esperando tela del cliente', true, true, COALESCE(MAX("sortOrder"), 0) + 1
FROM "FileErrorReason"
ON CONFLICT ("code") DO NOTHING;

-- D-166: el pedido entró a "Archivo con error" con un motivo en espera.
ALTER TABLE "JobOrder" ADD COLUMN "onHold" BOOLEAN NOT NULL DEFAULT false;

-- D-167: el cliente dijo al enviar un trabajo que no tiene empresa ni marca.
ALTER TABLE "Customer" ADD COLUMN "noBusinessName" BOOLEAN NOT NULL DEFAULT false;
