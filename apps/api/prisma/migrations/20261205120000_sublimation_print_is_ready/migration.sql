-- D-152: Sublimación no pasa por calandra ni por "Terminado". Lo impreso queda listo para retirar
-- (estado READY, que en ese tablero se llama "Impreso, listo para retirar").

-- Pedidos que estaban en los pasos que se sacan: pasan a listo para retirar.
UPDATE "JobOrder"
SET "status" = 'READY'
WHERE "status" IN ('PRINTED', 'CALENDERING')
  AND "sectorId" IN (SELECT "id" FROM "Sector" WHERE "code" = 'SUBLIMACION');

DELETE FROM "SectorStage"
WHERE "status" IN ('PRINTED', 'CALENDERING')
  AND "sectorId" IN (SELECT "id" FROM "Sector" WHERE "code" = 'SUBLIMACION');

-- Renumerar 1..n sin chocar con el índice único (sectorId, position).
UPDATE "SectorStage" AS st
SET "position" = -r.rn
FROM (
  SELECT "id", row_number() OVER (PARTITION BY "sectorId" ORDER BY "position") AS rn
  FROM "SectorStage"
  WHERE "sectorId" IN (SELECT "id" FROM "Sector" WHERE "code" = 'SUBLIMACION')
) AS r
WHERE st."id" = r."id";

UPDATE "SectorStage"
SET "position" = -"position"
WHERE "position" < 0;
