-- D-168: DTF Textil, DTF UV y TPU suman las columnas "Archivo descargado" y "Archivo preparado"
-- después de "Archivo recibido". Los pedidos que ya están en curso no cambian de paso.

-- Correr dos lugares lo que va después de "Archivo recibido", en negativo para no chocar con el
-- índice único (sectorId, position).
UPDATE "SectorStage" AS st
SET "position" = -(st."position" + CASE WHEN st."position" > rec."position" THEN 2 ELSE 0 END)
FROM "SectorStage" AS rec
JOIN "Sector" AS s ON s."id" = rec."sectorId"
WHERE rec."status" = 'RECEIVED'
  AND s."code" IN ('DTF', 'DTF_UV', 'TPU')
  AND st."sectorId" = rec."sectorId"
  AND NOT EXISTS (SELECT 1 FROM "SectorStage" x WHERE x."sectorId" = rec."sectorId" AND x."status" = 'DOWNLOADED');

INSERT INTO "SectorStage" ("id", "sectorId", "status", "position")
SELECT 'stage_' || rec."sectorId" || '_' || lower(v.status), rec."sectorId", v.status::"JobStatus", -(-rec."position" + v.offs)
FROM "SectorStage" AS rec
JOIN "Sector" AS s ON s."id" = rec."sectorId"
CROSS JOIN (VALUES ('DOWNLOADED', 1), ('PREPARED', 2)) AS v(status, offs)
WHERE rec."status" = 'RECEIVED'
  AND rec."position" < 0
  AND s."code" IN ('DTF', 'DTF_UV', 'TPU');

UPDATE "SectorStage" SET "position" = -"position" WHERE "position" < 0;

-- D-124: quien ve "Archivo recibido" en su tablero sigue el pedido cuando lo descarga y lo prepara.
UPDATE "User"
SET "stages" = array_cat("stages", ARRAY['DOWNLOADED', 'PREPARED']::"JobStatus"[])
WHERE 'RECEIVED' = ANY("stages") AND NOT ('DOWNLOADED' = ANY("stages"));
