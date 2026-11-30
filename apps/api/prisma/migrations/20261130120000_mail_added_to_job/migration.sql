-- D-121: un mail con archivo que nombra un pedido abierto (VV-000123) suma el archivo a ese pedido.
ALTER TYPE "MailIngestResult" ADD VALUE 'ADDED_TO_JOB';
