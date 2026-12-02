-- D-137: clave temporal del mail de aprobación; al entrar a la app el cliente crea la suya.
ALTER TABLE "Customer" ADD COLUMN "appPasswordTemporary" BOOLEAN NOT NULL DEFAULT false;
