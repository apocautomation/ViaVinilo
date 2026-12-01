-- D-133: usuario de sucursal, solo consulta los pedidos de su sucursal.
ALTER TYPE "UserRole" ADD VALUE 'BRANCH';

ALTER TABLE "User" ADD COLUMN "branch" TEXT;
