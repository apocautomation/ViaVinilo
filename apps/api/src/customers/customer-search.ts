import type { Prisma } from "@prisma/client";
import { normalizeSearch } from "@viavinilo/contracts";

/**
 * Cliente por nombre, apellido o empresa (D-181, D-182): cada palabra tiene que aparecer en alguno,
 * sin importar tildes, mayúsculas ni el orden. La usan todos los buscadores que buscan clientes.
 */
export function customerNameOrCompany(search: string): Prisma.CustomerWhereInput {
  const terms = normalizeSearch(search).split(" ").filter(Boolean);
  return { AND: terms.map((t) => ({ OR: [{ searchText: { contains: t } }, { companySearchText: { contains: t } }] })) };
}
