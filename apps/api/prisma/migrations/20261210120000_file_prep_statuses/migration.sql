-- D-168: "Archivo descargado" y "Archivo preparado", entre recibido y cotizado (DTF Textil, DTF UV, TPU).
-- Van en su propia migración: Postgres no deja usar un valor nuevo del enum en la misma transacción.
ALTER TYPE "JobStatus" ADD VALUE 'DOWNLOADED' AFTER 'RECEIVED';
ALTER TYPE "JobStatus" ADD VALUE 'PREPARED' AFTER 'DOWNLOADED';
