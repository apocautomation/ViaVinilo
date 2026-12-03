import { describe, expect, it } from "vitest";
import type { BotJob } from "./prompt";
import { buildToolKit, depositRuleFor } from "./tools";

const job = (over: Partial<BotJob>): BotJob => ({
  label: "VV-000050",
  sector: "DTF Textil",
  status: "Archivo recibido",
  description: null,
  quotedAmount: null,
  depositRequired: false,
  depositPaid: false,
  estimatedReadyAt: null,
  createdAt: new Date(),
  ...over,
});

describe("herramientas del bot (D-097)", () => {
  it("D-097: ver_mis_pedidos devuelve los pedidos reales con archivos, problema, precio y seña", () => {
    const kit = buildToolKit({
      noticesOn: false,
      jobs: [
        job({ files: ["logo.png"], fileCheck: "ok" }),
        job({ label: "VV-000051", status: "Archivo con error", files: [], fileIssue: "Resolución baja" }),
        job({ label: "VV-000052", status: "Cotizado", quotedAmount: "45000", depositRequired: true, depositAmount: "20000", files: ["lona.pdf"] }),
      ],
    });
    const all = JSON.parse(kit.run("ver_mis_pedidos", {})) as { pedidos_en_curso: Record<string, unknown>[]; total_en_curso: number };
    expect(all.total_en_curso).toBe(3);
    expect(all.pedidos_en_curso[0]).toMatchObject({ pedido: "VV-000050", archivos: ["logo.png"], control_del_archivo: "dio bien" });
    expect(all.pedidos_en_curso[1]).toMatchObject({ pedido: "VV-000051", archivos: "ninguno", problema_del_archivo: "Resolución baja" });
    expect(all.pedidos_en_curso[2]).toMatchObject({ precio: "45000", sena: "pendiente (20000)" });
    const one = JSON.parse(kit.run("ver_mis_pedidos", { numero: 51 })) as { pedido: { resumen: string } };
    expect(one.pedido.resumen).toContain("el archivo tiene un problema: Resolución baja");
    const nope = JSON.parse(kit.run("ver_mis_pedidos", { numero: "99" })) as { error: string };
    expect(nope.error).toContain("No hay un pedido número 99");
    expect(kit.used).toEqual(["ver_mis_pedidos", "ver_mis_pedidos", "ver_mis_pedidos"]);
  });

  it("D-097: info_servicio, sucursales, pagos y preguntas frecuentes salen de la Ayuda; derivar marca la derivación", () => {
    const kit = buildToolKit({ noticesOn: false, jobs: [] });
    expect(JSON.parse(kit.run("info_servicio", { servicio: "remeras" }))).toMatchObject({ servicio: "DTF Textil", casilla: "dtf@viavinilo.com" });
    expect(JSON.parse(kit.run("info_servicio", { servicio: "algo raro" }))).toHaveProperty("error");
    expect(kit.run("sucursales_y_horarios", {})).toContain("San Juan 714");
    expect(kit.run("datos_de_pago", { servicio: "lona" })).toContain("VIAPRINT.MACRO");
    expect(kit.run("preguntas_frecuentes", {})).toContain("espejo");
    expect(kit.handoff).toBeNull();
    kit.run("derivar_a_asesor", { motivo: "Pide factura A" });
    expect(kit.handoff).toEqual({ reason: "Pide factura A" });
  });

  it("D-104: la seña de cada servicio es la suya (DTF UV no toma la de DTF Textil)", () => {
    expect(depositRuleFor("DTF UV")).toBe("50% desde 3 m");
    expect(depositRuleFor("DTF Textil")).toBe("50% desde 10 m");
    expect(depositRuleFor("Calandra (telas)")).toBe("50% desde 10 m");
    expect(depositRuleFor("Sublimación")).toBe("50% desde 10 m");
    expect(depositRuleFor("Ecosolvente")).toBeNull();
    const kit = buildToolKit({ jobs: [], noticesOn: false, now: new Date() });
    const uv = JSON.parse(kit.run("info_servicio", { servicio: "tazas" }));
    expect(uv).toMatchObject({ servicio: "DTF UV", sena: "50% desde 3 m" });
    expect(uv.como_mandarlo).toContain("elegí el servicio");
    // D-105: sin regla de seña no se manda el campo (la IA copiaba la aclaración).
    expect(JSON.parse(kit.run("info_servicio", { servicio: "lona" }))).not.toHaveProperty("sena");
  });

  it("D-151: cupo_urgencia informa si hay lugar y horario sin confirmar urgencias", () => {
    const open = buildToolKit({
      jobs: [],
      noticesOn: false,
      urgency: {
        available: true,
        reason: "ok",
        maxMeters: 20,
        usedMeters: 5,
        leftMeters: 15,
        hoursLabel: "de lunes a viernes de 08:00 a 15:00",
        message: null,
      },
    });
    expect(JSON.parse(open.run("cupo_urgencia", {}))).toMatchObject({
      disponible: true,
      motivo: "ok",
      horario: "de lunes a viernes de 08:00 a 15:00",
    });

    const full = buildToolKit({
      jobs: [],
      noticesOn: false,
      urgency: {
        available: false,
        reason: "full",
        maxMeters: 20,
        usedMeters: 20,
        leftMeters: 0,
        hoursLabel: null,
        message: "Ahora no hay lugar para urgencias.",
      },
    });
    expect(JSON.parse(full.run("cupo_urgencia", {}))).toMatchObject({
      disponible: false,
      motivo: "full",
      mensaje: "Ahora no hay lugar para urgencias.",
    });
  });
});
