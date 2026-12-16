import { Injectable, NotFoundException } from "@nestjs/common";
import { Prisma } from "@prisma/client";
import type { CustomerMatch, PendingMatch } from "@viavinilo/contracts";
import { mailText } from "../common/mail-specs";
import { PrismaService } from "../prisma/prisma.service";
import { rankMatches, type MatchCandidate, type MatchEvidence, type RankedMatch } from "./customer-match";

/** Pedidos por alta que se leen para buscar sus datos: los mails más nuevos traen la "ficha". */
const JOBS_PER_PENDING = 10;

const candidateSelect = {
  id: true,
  customerNumber: true,
  firstName: true,
  lastName: true,
  businessName: true,
  legalName: true,
  status: true,
  searchText: true,
  dni: true,
  cuit: true,
  emails: { select: { email: true } },
  phones: { select: { phone: true } },
} satisfies Prisma.CustomerSelect;

const pendingSelect = {
  id: true,
  customerNumber: true,
  firstName: true,
  lastName: true,
  searchText: true,
  dni: true,
  cuit: true,
  internalNotes: true,
  emails: { select: { email: true }, orderBy: [{ isPrimary: "desc" }, { createdAt: "asc" }] },
  phones: { select: { phone: true } },
  jobs: { select: { requestedSpecs: true }, orderBy: { createdAt: "desc" }, take: JOBS_PER_PENDING },
  _count: { select: { jobs: { where: { deletedAt: null, status: { notIn: ["DELIVERED", "CANCELLED"] } } } } },
} satisfies Prisma.CustomerSelect;

type Candidate = Prisma.CustomerGetPayload<{ select: typeof candidateSelect }>;
type Pending = Prisma.CustomerGetPayload<{ select: typeof pendingSelect }>;

/** El cliente para comparar, con lo que después se muestra. */
type MatchRow = MatchCandidate & Pick<Candidate, "firstName" | "lastName" | "status">;

const toCandidate = (c: Candidate): MatchRow => ({
  ...c,
  emails: c.emails.map((e) => e.email),
  phones: c.phones.map((p) => p.phone),
});

const toEvidence = (p: Pending): MatchEvidence => ({
  name: p.searchText,
  dni: p.dni,
  cuit: p.cuit,
  phones: p.phones.map((x) => x.phone),
  emails: p.emails.map((x) => x.email),
  notes: p.internalNotes ?? "",
  texts: p.jobs.map((j) => mailText(j.requestedSpecs)),
});

const toMatch = ({ candidate: c, reasons, sure }: RankedMatch<MatchRow>): CustomerMatch => ({
  id: c.id,
  customerNumber: c.customerNumber,
  firstName: c.firstName,
  lastName: c.lastName,
  businessName: c.businessName,
  status: c.status,
  reasons,
  sure,
});

/**
 * D-195: el cliente real de un alta pendiente, buscado por DNI, teléfono, N.º de cliente, nombre, empresa o
 * dominio del mail (en la ficha y en lo que escribió). Se compara contra los clientes activos: con unos
 * 2.000, alcanza con traerlos y comparar en memoria.
 */
@Injectable()
export class CustomerMatchService {
  constructor(private readonly prisma: PrismaService) {}

  private async candidates(exceptId?: string) {
    const rows = await this.prisma.customer.findMany({
      where: { status: "ACTIVE", deletedAt: null, ...(exceptId ? { id: { not: exceptId } } : {}) },
      select: candidateSelect,
    });
    return rows.map(toCandidate);
  }

  async matches(id: string): Promise<CustomerMatch[]> {
    const pending = await this.prisma.customer.findFirst({
      where: { id, deletedAt: null },
      select: pendingSelect,
    });
    if (!pending) throw new NotFoundException("Cliente no encontrado");
    return rankMatches(toEvidence(pending), await this.candidates(id)).map(toMatch);
  }

  /**
   * Las altas pendientes que pueden ser un cliente que ya existe, para unirlas sin abrir cada ficha: primero las
   * casi seguras (DNI, teléfono…), después las que hay que revisar (solo el nombre).
   */
  async pendingMatches(): Promise<PendingMatch[]> {
    const [pendings, candidates] = await Promise.all([
      this.prisma.customer.findMany({
        where: { status: "PENDING", deletedAt: null },
        select: pendingSelect,
        orderBy: { createdAt: "desc" },
      }),
      this.candidates(),
    ]);
    const found = pendings.flatMap((p) => {
      const [best] = rankMatches(toEvidence(p), candidates, 1);
      if (!best) return [];
      return [
        {
          pending: {
            id: p.id,
            customerNumber: p.customerNumber,
            firstName: p.firstName,
            lastName: p.lastName,
            email: p.emails[0]?.email ?? null,
            openJobs: p._count.jobs,
          },
          match: toMatch(best),
        },
      ];
    });
    return [...found.filter((f) => f.match.sure), ...found.filter((f) => !f.match.sure)];
  }
}
