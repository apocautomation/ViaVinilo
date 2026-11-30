-- D-126: el cliente mandó un comprobante de pago; se limpia cuando responde alguien del equipo.
ALTER TABLE "Conversation" ADD COLUMN "receiptAt" TIMESTAMP(3);
