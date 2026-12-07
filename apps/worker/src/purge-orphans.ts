import { PrismaClient } from "@prisma/client";
import { loadConfig } from "./config";
import { purgeOrphanFiles } from "./orphans";
import { LocalDiskStorage } from "./storage";

/**
 * D-163, a mano: borra los archivos huérfanos sin esperar la corrida de las 03:30.
 * Uso en el servidor: docker compose exec worker node dist/purge-orphans.js [--dry-run] [--force]
 * Con --dry-run solo lista lo que borraría, una clave por línea. Con --force pasa el freno del 20 %.
 */
async function main() {
  const dryRun = process.argv.includes("--dry-run");
  const force = process.argv.includes("--force");
  const prisma = new PrismaClient();
  try {
    const r = await purgeOrphanFiles(prisma, new LocalDiskStorage(loadConfig().storageDir), { dryRun, force });
    for (const key of r.keys) console.log(key);
    console.error(`${dryRun ? "Se borrarían" : "Borrados"}: ${r.files} archivos, ${(r.bytes / 1e9).toFixed(1)} GB${r.failed ? `, ${r.failed} con error` : ""}.`);
  } finally {
    await prisma.$disconnect();
  }
}

void main();
