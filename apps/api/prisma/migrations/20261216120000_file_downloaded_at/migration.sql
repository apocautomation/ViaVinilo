-- D-193: fecha de la primera descarga del archivo desde el ERP.
ALTER TABLE "JobFile" ADD COLUMN "downloadedAt" TIMESTAMP(3);
