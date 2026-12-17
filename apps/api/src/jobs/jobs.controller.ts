import { Controller, Delete, Get, HttpCode, MessageEvent, Param, Patch, Post, Sse } from "@nestjs/common";
import { listJobsSchema, pickupBranchSchema, priceSchema, sectorCodeSchema, transitionSchema, type PickupBranch } from "@viavinilo/contracts";
import { Observable, distinctUntilChanged, from, interval, map, merge, startWith, switchMap } from "rxjs";
import { z } from "zod";
import { BranchCanDeliver, BranchCanRead, CurrentUser, Roles, type AuthUser } from "../auth/decorators";
import { ZodBody, ZodQuery } from "../common/zod";
import { JobAdjustmentsService } from "./job-adjustments.service";
import { MAX_GROUP_TARGETS } from "./job-group";
import { JobGroupService } from "./job-group.service";
import { AskFileService } from "./ask-file.service";
import { JobSectorMoveService } from "./job-sector-move.service";
import { JobsService, type BoardQuery, type TransitionBody } from "./jobs.service";

const boardQuerySchema = z.object({
  sector: sectorCodeSchema,
  /** Sub-servicio del tablero (D-082): solo los pedidos de ese sub-servicio. */
  service: sectorCodeSchema.optional(),
  /** Material u opción de impresión (D-095). */
  variant: z.string().min(1).optional(),
  machineId: z.string().min(1).optional(),
  materialId: z.string().min(1).optional(),
  q: z.string().trim().min(1).max(100).optional(),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  groupByMaterial: z
    .enum(["true", "false"])
    .transform((v) => v === "true")
    .optional(),
  /** D-187: «Ver las dos sucursales» de la barra del tablero. */
  bothBranches: z
    .enum(["true", "false"])
    .transform((v) => v === "true")
    .optional(),
});

const streamQuerySchema = z.object({ sector: sectorCodeSchema });
const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Fecha inválida");
const summarySchema = z.object({
  /** Período (días de Salta, inclusive). Sin fechas: hoy. */
  from: day.optional(),
  to: day.optional(),
  /** Un tablero (incluye sus sub-servicios). */
  sector: sectorCodeSchema.optional(),
  /** D-134: solo los pedidos de una sucursal. */
  branch: pickupBranchSchema.optional(),
});
const byCustomerSchema = z.object({
  search: z.string().trim().max(100).optional(),
  /** Solo los clientes con algún trabajo que se retira en esa sucursal (D-083). */
  pickup: pickupBranchSchema.optional(),
  /** Solo los clientes con trabajos en más de un tablero: los que hay que juntar. */
  several: z
    .enum(["true", "false"])
    .transform((v) => v === "true")
    .optional(),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(30),
});
const machineSchema = z.object({ machineId: z.string().min(1).nullable() });
const sectorBodySchema = z.object({ sector: sectorCodeSchema });
const variantSchema = z.object({ variantId: z.string().min(1).nullable() });
const pickupSchema = z.object({ branch: pickupBranchSchema.nullable() });
const removeSchema = z.object({ reason: z.string().trim().min(3, "Indicá por qué se elimina").max(300) });
const measureSchema = z.object({ measure: z.string().trim().max(80).transform((v) => v || null) });
const urgentSchema = z.object({ urgent: z.boolean() });
const shippingSchema = z.object({ shipping: z.boolean() });
/** D-198: los pedidos que se juntan en el abierto; tantos como los que puede ofrecer la lista. */
const groupSchema = z.object({ from: z.array(z.string().min(1)).min(1).max(MAX_GROUP_TARGETS) });

/** Cada cuánto se revisa si cambió el tablero. Cubre también las órdenes que crea el worker de mails. */
const POLL_MS = Number(process.env.BOARD_POLL_MS ?? 2000);

@Controller("jobs")
export class JobsController {
  constructor(
    private readonly jobs: JobsService,
    private readonly adjustments: JobAdjustmentsService,
    private readonly sectorMove: JobSectorMoveService,
    private readonly askFile: AskFileService,
    private readonly grouping: JobGroupService,
  ) {}

  @Get()
  list(@ZodQuery(listJobsSchema) query: Parameters<JobsService["list"]>[1], @CurrentUser() user: AuthUser) {
    return this.jobs.list(user, query);
  }

  /** Resumen de Inicio (D-089): números del período y foto del taller, con totales en pesos si el usuario puede verlos. */
  @Get("summary")
  summary(@ZodQuery(summarySchema) query: z.output<typeof summarySchema>, @CurrentUser() user: AuthUser) {
    return this.jobs.summary(user, query);
  }

  /** Trabajos por cliente (D-084): los pedidos en curso de cada cliente, de todos los sectores juntos. */
  @Get("by-customer")
  @BranchCanRead()
  byCustomer(@ZodQuery(byCustomerSchema) query: Parameters<JobsService["byCustomer"]>[1], @CurrentUser() user: AuthUser) {
    return this.jobs.byCustomer(user, query);
  }

  @Get("board")
  @BranchCanRead()
  board(@ZodQuery(boardQuerySchema) query: BoardQuery, @CurrentUser() user: AuthUser) {
    return this.jobs.board(user, query);
  }

  /**
   * Tiempo real (SSE): manda "changed" cuando entra o se mueve una orden del sector, y el tablero
   * se vuelve a pedir. Se usa con fetch y el token en el header (no con EventSource).
   */
  @Sse("board/stream")
  @BranchCanRead()
  stream(@ZodQuery(streamQuerySchema) query: { sector: z.infer<typeof sectorCodeSchema> }, @CurrentUser() user: AuthUser): Observable<MessageEvent> {
    return from(this.jobs.sectorIdForStream(user, query.sector)).pipe(
      switchMap((sectorId) =>
        merge(
          interval(POLL_MS).pipe(
            startWith(0),
            switchMap(() => from(this.jobs.version(sectorId))),
            distinctUntilChanged(),
            map((version) => ({ type: "changed", data: { version } }) as MessageEvent),
          ),
          // Mantiene viva la conexión a través de proxies.
          interval(25_000).pipe(map(() => ({ type: "ping", data: {} }) as MessageEvent)),
        ),
      ),
    );
  }

  @Get(":id")
  @BranchCanRead()
  detail(@Param("id") id: string, @CurrentUser() user: AuthUser) {
    return this.jobs.detail(user, id);
  }

  /** Archivo para imprimir (D-062): se libera según el estado del pedido. */
  @Get(":id/files/:fileId")
  download(@Param("id") id: string, @Param("fileId") fileId: string, @CurrentUser() user: AuthUser) {
    return this.jobs.downloadFile(user, id, fileId);
  }

  @Post(":id/transition")
  @BranchCanDeliver()
  @HttpCode(200)
  transition(@Param("id") id: string, @ZodBody(transitionSchema) body: TransitionBody, @CurrentUser() user: AuthUser) {
    return this.jobs.transition(user, id, body);
  }

  /** D-176: le vuelve a pedir al cliente el archivo corregido, con el motivo del error. */
  @Post(":id/ask-file")
  @HttpCode(200)
  askForFile(@Param("id") id: string, @CurrentUser() user: AuthUser) {
    return this.askFile.ask(user, id);
  }

  /** D-160: vuelve el pedido al paso anterior, para cuando se avanzó por error. */
  @Post(":id/step-back")
  @BranchCanDeliver()
  @HttpCode(200)
  stepBack(@Param("id") id: string, @CurrentUser() user: AuthUser) {
    return this.jobs.stepBack(user, id);
  }

  /** Cambia el sub-servicio de un pedido dentro de su tablero (D-082). */
  @Patch(":id/service")
  moveService(@Param("id") id: string, @ZodBody(sectorBodySchema) body: { sector: string }, @CurrentUser() user: AuthUser) {
    return this.sectorMove.moveService(user, id, body.sector);
  }

  /** D-165: el pedido llegó al mail de otro tablero y se pasa al que va. */
  @Patch(":id/board")
  moveBoard(@Param("id") id: string, @ZodBody(sectorBodySchema) body: { sector: string }, @CurrentUser() user: AuthUser) {
    return this.sectorMove.moveBoard(user, id, body.sector);
  }

  /** D-194: junta en este pedido otros del mismo cliente (D-198: uno o varios); este es el que queda. La sucursal también (D-197). */
  @Post(":id/group")
  @BranchCanDeliver()
  @HttpCode(200)
  group(@Param("id") id: string, @ZodBody(groupSchema) body: { from: string[] }, @CurrentUser() user: AuthUser) {
    return this.grouping.group(user, id, body.from);
  }

  /** Elimina un pedido (D-088). Solo el dueño; no se borra de la base y queda auditado. */
  @Delete(":id")
  @Roles("OWNER")
  remove(@Param("id") id: string, @ZodBody(removeSchema) body: { reason: string }, @CurrentUser() user: AuthUser) {
    return this.jobs.remove(user, id, body.reason);
  }

  /** Medida pedida, corregida por el taller (D-086). */
  @Patch(":id/measure")
  setMeasure(@Param("id") id: string, @ZodBody(measureSchema) body: { measure: string | null }, @CurrentUser() user: AuthUser) {
    return this.jobs.setMeasure(user, id, body.measure);
  }

  /** Material u opción de impresión del pedido (D-095). */
  @Patch(":id/variant")
  setVariant(@Param("id") id: string, @ZodBody(variantSchema) body: { variantId: string | null }, @CurrentUser() user: AuthUser) {
    return this.jobs.setVariant(user, id, body.variantId);
  }

  /** Sucursal donde retira el cliente (D-083). */
  @Patch(":id/pickup")
  setPickup(@Param("id") id: string, @ZodBody(pickupSchema) body: { branch: PickupBranch | null }, @CurrentUser() user: AuthUser) {
    return this.jobs.setPickup(user, id, body.branch);
  }

  @Patch(":id/machine")
  assignMachine(@Param("id") id: string, @ZodBody(machineSchema) body: { machineId: string | null }, @CurrentUser() user: AuthUser) {
    return this.jobs.assignMachine(user, id, body.machineId);
  }

  /** Marca o desmarca el servicio de urgencia a mano (D-151). Respeta el cupo en metros; queda auditado. */
  @Patch(":id/urgent")
  setUrgent(@Param("id") id: string, @ZodBody(urgentSchema) body: { urgent: boolean }, @CurrentUser() user: AuthUser) {
    return this.jobs.setUrgent(user, id, body.urgent);
  }

  /** D-161: corrige el precio después de cotizar. Queda en el historial y auditado. */
  @Patch(":id/price")
  setPrice(@Param("id") id: string, @ZodBody(priceSchema) body: { amount: string }, @CurrentUser() user: AuthUser) {
    return this.adjustments.setPrice(user, id, body.amount);
  }

  /** D-162: marca el pedido para enviar; en el tablero va con el color de Envío. */
  @Patch(":id/shipping")
  setShipping(@Param("id") id: string, @ZodBody(shippingSchema) body: { shipping: boolean }, @CurrentUser() user: AuthUser) {
    return this.adjustments.setShipping(user, id, body.shipping);
  }
}
