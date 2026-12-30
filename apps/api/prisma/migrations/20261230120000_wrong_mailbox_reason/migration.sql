-- D-204: motivo del paso automático a "Archivo con error" cuando un mail a DTF Textil dice UV.
INSERT INTO "FileErrorReason" ("id", "code", "label", "onHold", "active", "sortOrder")
SELECT 'reason_wrong_mailbox', 'WRONG_MAILBOX', 'Casilla equivocada', false, true, COALESCE(MAX("sortOrder"), 0) + 1
FROM "FileErrorReason"
ON CONFLICT ("code") DO NOTHING;
