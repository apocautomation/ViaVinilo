import { Injectable } from "@nestjs/common";
import { Prisma } from "@prisma/client";
import { customerSearchText, type SignupRequest } from "@viavinilo/contracts";
import { PrismaService } from "../prisma/prisma.service";

/**
 * D-136, D-137: el cliente pide el alta desde la app con sus datos. Queda pendiente (en Clientes y en la
 * campanita) hasta que un asesor la aprueba. Responde lo mismo aunque el email ya sea de un cliente, así
 * no se puede averiguar quién es cliente. Un CUIT o un teléfono que ya son de otro cliente no se cargan:
 * la nota interna lo avisa para que el asesor revise si es la misma persona.
 */
@Injectable()
export class AppSignupService {
  constructor(private readonly prisma: PrismaService) {}

  async request(data: SignupRequest): Promise<{ sent: true }> {
    if (await this.prisma.customerEmail.findUnique({ where: { email: data.email }, select: { id: true } })) return { sent: true };
    const [cuitTaken, phoneTaken] = await Promise.all([
      this.prisma.customer.findUnique({ where: { cuit: data.cuit }, select: { customerNumber: true } }),
      this.prisma.customerPhone.findUnique({ where: { phone: data.phone }, select: { customer: { select: { customerNumber: true } } } }),
    ]);
    // D-139: dice de qué cliente es, para que el asesor los una o elimine esta alta.
    const taken = [
      ...(cuitTaken ? [`El CUIT ${data.cuit} ya es del cliente N.º ${cuitTaken.customerNumber}.`] : []),
      ...(phoneTaken ? [`El teléfono ${data.phone} ya es del cliente N.º ${phoneTaken.customer.customerNumber}.`] : []),
    ];
    const notes = ["Pidió el alta desde la app.", ...taken, ...(taken.length ? ["Si es la misma persona, agregale este email en su ficha y eliminá esta alta."] : [])];
    try {
      await this.prisma.$transaction(async (tx) => {
        const customer = await tx.customer.create({
          data: {
            status: "PENDING",
            firstName: data.firstName,
            lastName: data.lastName,
            searchText: customerSearchText(data),
            businessName: data.businessName,
            cuit: cuitTaken ? null : data.cuit,
            internalNotes: notes.join(" "),
            emails: { create: { email: data.email, isPrimary: true } },
            ...(phoneTaken ? {} : { phones: { create: { phone: data.phone, isPrimary: true } } }),
          },
          select: { id: true },
        });
        await tx.auditLog.create({ data: { entity: "Customer", entityId: customer.id, action: "signup_request", after: { email: data.email, source: "app" } } });
      });
    } catch (err) {
      // Solo el email repetido por dos pedidos al mismo tiempo: el otro ya la creó. Cualquier otro choque es un error.
      const target = err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2002" ? String(err.meta?.target ?? "") : "";
      if (!target.includes("email")) throw err;
    }
    return { sent: true };
  }
}
