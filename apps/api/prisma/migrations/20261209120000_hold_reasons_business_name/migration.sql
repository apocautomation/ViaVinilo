-- D-166: motivos de "Archivo con error" que no son del archivo (el pedido queda en espera).
ALTER TABLE "FileErrorReason" ADD COLUMN "fileProblem" BOOLEAN NOT NULL DEFAULT true;
INSERT INTO "FileErrorReason" ("id", "code", "label", "fileProblem", "active", "sortOrder")
SELECT 'reason_waiting_fabric', 'WAITING_FABRIC', 'Esperando tela del cliente', false, true, COALESCE(MAX("sortOrder"), 0) + 1
FROM "FileErrorReason"
ON CONFLICT ("code") DO NOTHING;

-- D-167: el cliente dijo al enviar un trabajo que no tiene empresa ni marca.
ALTER TABLE "Customer" ADD COLUMN "noBusinessName" BOOLEAN NOT NULL DEFAULT false;
