-- D-124: pasos del tablero que ve un usuario de producción (calandrado en dos). Vacío = todos.
ALTER TABLE "User" ADD COLUMN "stages" "JobStatus"[] NOT NULL DEFAULT ARRAY[]::"JobStatus"[];
