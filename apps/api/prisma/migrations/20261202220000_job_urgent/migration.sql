-- D-148: servicio de urgencia (+30%).
ALTER TABLE "JobOrder" ADD COLUMN "urgent" BOOLEAN NOT NULL DEFAULT false;
