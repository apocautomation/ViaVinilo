import { describe, expect, it } from "vitest";
import { ownText } from "@viavinilo/contracts";
import { asksToCancel, asksUrgency, jobDescription, mentionsFile, mentionsUrgency } from "./intent";
import { isBounce } from "./parse";

const quoted = `Te lo vuelvo a enviar.

El jue, 19 nov 2026 a las 20:42, Calandra (<calandra@viavinilo.test>)
escribió:

> La tela tropical tiene hasta 1,45 m de ancho. Tu archivo excede esas medidas.
> ¿Podés enviarlo corregido?`;

describe("habla de un archivo que no vino (D-131)", () => {
  it("D-131: 'el archivo que mandé', 'te paso el diseño', 'va adjunto' o un .rar cuentan", () => {
    const yes = [
      "Hola buenas\nEs el archivo que mandé para una clienta\nEl archivo escudo que está en la carpeta .rar, va en tela tropical",
      "Te paso el diseño para imprimir",
      "Ya les envié los archivos ayer",
      "Va adjunto, gracias",
      "El logo que te mandé tiene que ir más grande",
    ];
    for (const text of yes) expect(mentionsFile({ subject: null, text })).toBe(true);
  });

  it("D-131: una consulta sin archivo no cuenta, tampoco lo citado de un mail anterior", () => {
    expect(mentionsFile({ subject: "hola", text: "Hola, ¿a qué hora cierran?" })).toBe(false);
    expect(mentionsFile({ subject: "Consulta", text: "¿Cuánto sale el metro de lona?" })).toBe(false);
    expect(mentionsFile({ subject: "Re: Te mando el archivo", text: "Gracias, ya lo retiré.\n\nEl lun, 30 nov escribió:\n> te mando el archivo" })).toBe(false);
  });
});

describe("intención del mail (D-111)", () => {
  it("D-111: separa lo que escribió el cliente de lo citado", () => {
    expect(ownText(quoted)).toBe("Te lo vuelvo a enviar.");
    expect(ownText("Va el archivo\n\nOn Thu, Nov 19, 2026 at 8:42 PM X <x@y.test> wrote:\n> hola")).toBe("Va el archivo");
    expect(ownText("Hola\n-----Mensaje original-----\nDe: ventas")).toBe("Hola");
    expect(ownText("Solo texto, sin cita")).toBe("Solo texto, sin cita");
  });

  it("D-111: pide cancelar si lo escribe el cliente, en el asunto o en el texto", () => {
    expect(asksToCancel({ subject: "CANCELAR PEDIDO DE LAS 15:43 POR ERROR", text: "Hay un error, cancelar ese pedido. Vuelvo a enviar el archivo." })).toBe(true);
    expect(asksToCancel({ subject: "pedido", text: "Por favor anulen el pedido de ayer" })).toBe(true);
    expect(asksToCancel({ subject: "pedido", text: "Cancelen el VV-000123, me equivoqué de tela" })).toBe(true);
    expect(asksToCancel({ subject: "Remeras", text: "Eliminen ese pedido, lo armo de nuevo" })).toBe(true);
    expect(asksToCancel({ subject: "dtf 0,58x1mt", text: "Va el archivo\nCANCELAR EL ANTERIOR" })).toBe(true);
  });

  it("D-111: no es cancelar el asunto de un mail anterior, 'cancelado' ni pagar el saldo", () => {
    // El caso real: contesta un mail del taller titulado "PEDIDO CANCELADO" con el archivo corregido.
    expect(asksToCancel({ subject: "Re: PEDIDO CANCELADO", text: quoted })).toBe(false);
    expect(asksToCancel({ subject: "Remeras", text: "El pedido anterior quedó cancelado, va este nuevo" })).toBe(false);
    expect(asksToCancel({ subject: "Lona 3x1", text: "Cancelo el saldo cuando lo retiro" })).toBe(false);
    expect(asksToCancel({ subject: "Lona 3x1", text: "Te paso el archivo para imprimir" })).toBe(false);
    expect(asksToCancel({ subject: "Re: hola", text: "Va de nuevo\n\n> cancelar el anterior" })).toBe(false);
  });

  it("D-195: el pie de un boletín («cancelá tu suscripción», «darte de baja») no es pedir cancelar", () => {
    const footer =
      "Patrones geométricos nuevos esta semana.\n\nSi no querés recibir más estos correos, cancelá tu suscripción acá.\nPara darte de baja de esta lista, hacé clic.";
    expect(asksToCancel({ subject: "Patrones Geométricos", text: footer })).toBe(false);
    expect(asksToCancel({ subject: "Newsletter", text: "Unsubscribe | Cancelar suscripción" })).toBe(false);
    // Si además pide cancelar un pedido en otra línea, cuenta.
    expect(
      asksToCancel({ subject: "pedido", text: "Cancelen el pedido de ayer.\nCancelar suscripción" }),
    ).toBe(true);
  });

  it("D-111: en una respuesta va primero lo que escribió el cliente; en un reenvío, el asunto sin el prefijo", () => {
    expect(jobDescription("Re: PEDIDO CANCELADO", quoted)).toBe("Te lo vuelvo a enviar. (en respuesta a «PEDIDO CANCELADO»)");
    expect(jobDescription("RE: Remeras 58 x 100", "> solo cita")).toBe("Remeras 58 x 100");
    // Saludos, emojis, líneas de guiones o links no sirven: queda el asunto.
    expect(jobDescription("Re: respuesta automática", "👍")).toBe("respuesta automática");
    expect(jobDescription("Re: Juana dtfuv", "Estimado\n\nVa de nuevo")).toBe("Va de nuevo (en respuesta a «Juana dtfuv»)");
    expect(jobDescription("RV: Juana", "________________\nDe: alguien")).toBe("Juana");
    expect(jobDescription("Fwd: DTF 58x100", "DTF UV\nva el archivo")).toBe("DTF 58x100");
    expect(jobDescription("Lona front 3 x 1", "Va el archivo")).toBe("Lona front 3 x 1");
    expect(jobDescription(null, "Va el archivo")).toBeNull();
  });

  it("D-112: reconoce los avisos de 'no entregado'; un cliente que escribe 'undeliverable' no es un rebote", () => {
    expect(isBounce("Sin entregar: RESPUESTA", null)).toBe(true);
    expect(isBounce("Undeliverable: DTF 58x100", "postmaster@servidor.test")).toBe(true);
    expect(isBounce("Mail delivery failed: returning message to sender", "mailer-daemon@hostinger.test")).toBe(true);
    expect(isBounce("RE: dtf textil", null)).toBe(false);
    expect(isBounce("Undeliverable pero va el archivo", "cliente@remeras.test")).toBe(false);
    expect(isBounce("cualquier asunto", "cliente@remeras.test", true)).toBe(true);
  });
});

describe("pedido urgente por mail (D-151, corrige D-150)", () => {
  const mail = (subject: string | null, text: string) => ({ subject, text });

  it("D-151: 'es urgente' o un 'urgente' suelto no activa el servicio de urgencia", () => {
    expect(asksUrgency(mail("URGENTE remeras", ""))).toBe(false);
    expect(asksUrgency(mail("Pedido", "es urgente, lo necesito hoy"))).toBe(false);
    expect(asksUrgency(mail(null, "Hola, lo necesito con urgencia, gracias"))).toBe(false);
    expect(asksUrgency(mail("Pedido", "Es urgénte"))).toBe(false);
  });

  it("D-151: pide explícitamente el servicio de urgencia o el 30%", () => {
    expect(asksUrgency(mail("Pedido", "quiero el servicio de urgencia"))).toBe(true);
    expect(asksUrgency(mail("Servicio urgente", "Va el archivo"))).toBe(true);
    expect(asksUrgency(mail("Pedido", "pago el 30% de urgencia"))).toBe(true);
    expect(asksUrgency(mail(null, "Lo necesito con el 30% por favor"))).toBe(true);
    expect(asksUrgency(mail("DTF +30%", "58 x 100 cm"))).toBe(true);
    expect(asksUrgency(mail("Pedido", "Con 30% más para hoy"))).toBe(true);
  });

  it("D-180: urgencia en el nombre del archivo o un 'urgente' suelto: no pide el servicio, pero lo menciona", () => {
    const withFile = (filename: string, text = "") => ({ subject: "dtf uv", text, files: [{ filename }] });
    expect(asksUrgency(withFile("cliente_ dtf uv_ urgencia.png"))).toBe(false);
    expect(mentionsUrgency(withFile("cliente_ dtf uv_ urgencia.png"))).toBe(true);
    expect(mentionsUrgency(withFile("URGENTE-remeras.pdf"))).toBe(true);
    expect(mentionsUrgency(withFile("logo.png", "Hola, es urgente, lo necesito hoy"))).toBe(true);
    expect(mentionsUrgency(withFile("logo_sin_urgencia.png"))).toBe(false);
    expect(mentionsUrgency(withFile("logo.png", "No es urgente, cuando puedan"))).toBe(false);
    expect(mentionsUrgency(withFile("remeras 58x100.png", "Va el archivo"))).toBe(false);
  });

  it("D-151: negaciones, asunto de respuesta y texto citado no cuentan", () => {
    expect(asksUrgency(mail("Pedido", "no quiero pagar el 30%"))).toBe(false);
    expect(asksUrgency(mail("Pedido", "sin servicio de urgencia"))).toBe(false);
    expect(asksUrgency(mail("Pedido", "no necesito el servicio urgente"))).toBe(false);
    expect(asksUrgency(mail("Re: servicio de urgencia", "Gracias!"))).toBe(false);
    expect(asksUrgency(mail("Pedido", "Va el archivo\n\nEl mar, 2 dic escribió:\n> quiero el servicio de urgencia"))).toBe(false);
  });
});
