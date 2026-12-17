-- D-199: motivo del paso automático a "Archivo con error" cuando el archivo no es PNG en DTF Textil o DTF UV.
INSERT INTO "FileErrorReason" ("id", "code", "label", "onHold", "active", "sortOrder")
SELECT 'reason_wrong_format', 'WRONG_FORMAT', 'Formato equivocado', false, true, COALESCE(MAX("sortOrder"), 0) + 1
FROM "FileErrorReason"
ON CONFLICT ("code") DO NOTHING;
