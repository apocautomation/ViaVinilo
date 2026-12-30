-- D-207: de qué casilla es la marca de lectura. Lo ya leído es de la casilla que cada tablero tiene hoy.
ALTER TABLE "MailboxState" ADD COLUMN "inboxEmail" TEXT;
UPDATE "MailboxState" m SET "inboxEmail" = s."inboxEmail" FROM "Sector" s WHERE s."id" = m."sectorId";
