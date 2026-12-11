-- D-186: el usuario de una sucursal puede ver también los pedidos de la otra.
ALTER TABLE "User" ADD COLUMN "seesBothBranches" BOOLEAN NOT NULL DEFAULT false;
