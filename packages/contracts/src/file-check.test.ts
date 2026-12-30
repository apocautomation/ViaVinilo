import { measuresForFile } from "./measures";
import { describe, expect, it } from "vitest";
import { checkFile, readImageInfo, readPdfPageSize, wrongFormatCheck, wrongMailboxCheck } from "./file-check";

/** Cabecera mínima de un PNG con ese tamaño. */
function png(width: number, height: number, colorType = 6): Uint8Array {
  const b = new Uint8Array(33);
  b.set([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13, 0x49, 0x48, 0x44, 0x52]);
  new DataView(b.buffer).setUint32(16, width);
  new DataView(b.buffer).setUint32(20, height);
  b[24] = 8;
  b[25] = colorType;
  return b;
}
/** JPG mínimo: un bloque APP0 y el bloque de tamaño. */
function jpeg(width: number, height: number): Uint8Array {
  const b = new Uint8Array(40);
  b.set([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10]);
  b.set([0xff, 0xc0, 0x00, 0x11, 0x08, height >> 8, height & 255, width >> 8, width & 255], 20);
  return b;
}
const dtf = { sectorCode: "DTF", sectorName: "DTF", filename: "a.png" };

describe("control automático del archivo (D-047, D-065)", () => {
  it("D-047: lee el tamaño en píxeles de un PNG y de un JPG", () => {
    expect(readImageInfo(png(1500, 2000))).toEqual({ format: "png", width: 1500, height: 2000, hasAlpha: true });
    expect(readImageInfo(png(10, 10, 2))?.hasAlpha).toBe(false);
    expect(readImageInfo(jpeg(3000, 1200))).toEqual({ format: "jpeg", width: 3000, height: 1200 });
    expect(readImageInfo(new TextEncoder().encode("%PDF-1.4"))).toBeNull();
  });

  it("D-047: el ejemplo de Via Vinilo: 1500 px para 58 cm son 66 dpi aunque el archivo diga 300 → error", () => {
    const r = checkFile({ ...dtf, image: readImageInfo(png(1500, 2586)), measures: [{ widthCm: 58, heightCm: 100 }] });
    expect(r).toMatchObject({ verdict: "error", reasonCode: "LOW_RESOLUTION", effectiveDpi: 66 });
    expect(r.detail).toContain("da 66 dpi; el mínimo para DTF es 250");
  });

  it("D-065: apenas por debajo del mínimo solo se sugiere; con el mínimo está bien", () => {
    // 58 cm = 22,83"; 4000 px → 175 dpi (entre 125 y 250).
    expect(checkFile({ ...dtf, image: readImageInfo(png(4000, 6900)), measures: [{ widthCm: 58, heightCm: 100 }] }).verdict).toBe("review");
    expect(checkFile({ ...dtf, image: readImageInfo(png(6850, 11811)), measures: [{ widthCm: 58, heightCm: 100 }] }).verdict).toBe("ok");
    // Gran Formato pide 100 dpi: lo mismo que en DTF es error, acá alcanza.
    expect(checkFile({ sectorCode: "GRAN_FORMATO", sectorName: "Gran Formato", filename: "l.jpg", image: readImageInfo(jpeg(2400, 4000)), measures: [{ widthCm: 58, heightCm: 100 }] }).verdict).toBe("ok");
  });

  it("D-065: el archivo girado no cuenta como error", () => {
    expect(checkFile({ ...dtf, image: readImageInfo(png(11811, 6850)), measures: [{ widthCm: 58, heightCm: 100 }] }).verdict).toBe("ok");
  });

  it("D-065: sin medida clara o con un archivo que no es imagen, no opina", () => {
    expect(checkFile({ ...dtf, image: readImageInfo(png(100, 100)), measures: [] }).verdict).toBe("unknown");
    expect(checkFile({ ...dtf, image: readImageInfo(png(100, 100)), measures: [{ widthCm: 58, heightCm: 100 }, { widthCm: 30, heightCm: 40 }] }).verdict).toBe("unknown");
    expect(checkFile({ ...dtf, image: readImageInfo(png(100, 100)), measures: [{ widthCm: 58 }] }).verdict).toBe("unknown");
    expect(checkFile({ ...dtf, filename: "a.pdf", image: null, measures: [{ widthCm: 58, heightCm: 100 }] }).verdict).toBe("unknown");
  });
});

describe("control del archivo: PDF y medidas sin unidad (D-071)", () => {
  const pdfBytes = (box: string) => new TextEncoder().encode(`%PDF-1.4\n1 0 obj\n<< /Type /Page /MediaBox ${box} >>\nendobj\n`);

  it("D-071: lee el tamaño real de la página de un PDF", () => {
    // 58 cm = 1644,09 pt; 100 cm = 2834,65 pt.
    expect(readPdfPageSize(pdfBytes("[0 0 1644.09 2834.65]"))).toEqual({ widthCm: 58, heightCm: 100 });
    expect(readPdfPageSize(pdfBytes("[ 0 0 595 842 ]"))).toEqual({ widthCm: 21, heightCm: 29.7 });
    expect(readPdfPageSize(new TextEncoder().encode("%PDF-1.7 sin página legible"))).toBeNull();
    expect(readPdfPageSize(png(100, 100))).toBeNull();
  });

  it("D-071: un PDF que mide lo pedido se da por bueno, también si viene girado", () => {
    const pdf = { widthCm: 58, heightCm: 100 };
    expect(checkFile({ ...dtf, filename: "a.pdf", image: null, pdf, measures: [{ widthCm: 58, heightCm: 100 }] })).toMatchObject({ verdict: "ok", detail: "El PDF mide 58 × 100 cm, lo pedido." });
    expect(checkFile({ ...dtf, filename: "a.pdf", image: null, pdf, measures: [{ widthCm: 100, heightCm: 58.5 }] }).verdict).toBe("ok");
  });

  it("D-071: un PDF con otra medida se marca para revisar; sin medida, se informa cuánto mide", () => {
    const pdf = { widthCm: 21, heightCm: 29.7 };
    const other = checkFile({ ...dtf, filename: "a.pdf", image: null, pdf, measures: [{ widthCm: 58, heightCm: 100 }] });
    expect(other.verdict).toBe("review");
    expect(other.detail).toContain("El PDF mide 21 × 29,7 cm y el pedido dice 58 × 100 cm");
    const none = checkFile({ ...dtf, filename: "a.pdf", image: null, pdf, measures: [] });
    expect(none).toMatchObject({ verdict: "unknown", hint: "El PDF mide 21 × 29,7 cm." });
  });

  it("D-071: sin medida, igual dice hasta qué tamaño se puede imprimir bien", () => {
    // 5709 px a 250 dpi = 58 cm; 9843 px = 100 cm.
    const r = checkFile({ ...dtf, image: readImageInfo(png(5709, 9843)), measures: [] });
    expect(r.verdict).toBe("unknown");
    expect(r.hint).toBe("Tiene 5709 × 9843 píxeles: alcanza para imprimir hasta 58 × 100 cm a 250 dpi.");
  });

  it("D-071: con la medida supuesta nunca se da el archivo por malo: se pide revisarlo", () => {
    const bad = checkFile({ ...dtf, image: readImageInfo(png(1500, 2586)), measures: [{ widthCm: 58, heightCm: 100, assumed: true }] });
    expect(bad.verdict).toBe("review");
    expect(bad.detail).toContain("El cliente no puso la unidad");
    expect(checkFile({ ...dtf, image: readImageInfo(png(6850, 11811)), measures: [{ widthCm: 58, heightCm: 100, assumed: true }] }).verdict).toBe("ok");
    // Con la unidad escrita por el cliente, el mismo archivo sí es un error.
    expect(checkFile({ ...dtf, image: readImageInfo(png(1500, 2586)), measures: [{ widthCm: 58, heightCm: 100 }] }).verdict).toBe("error");
  });

  it("D-080: una medida imposible (unidad mal escrita) no da el archivo por malo: se pide revisarlo", () => {
    // "28x50 mts" se lee como 28 m × 50 m.
    const a = checkFile({ ...dtf, image: { format: "png", width: 3500, height: 6250 }, measures: [{ raw: "28x50 mts", widthCm: 2800, heightCm: 5000 }] });
    expect(a.verdict).toBe("review");
    expect(a.reasonCode).toBeUndefined();
    expect(a.detail).toContain("no parece una medida real");
    // "58 mts x 75.05 cm": 58 metros de largo.
    const b = checkFile({ ...dtf, image: { format: "png", width: 6850, height: 8867 }, measures: [{ raw: "58 mts x 75.05 cm", widthCm: 5800, heightCm: 75.05 }] });
    expect(b.verdict).toBe("review");
    // Una medida grande pero posible se sigue controlando normal.
    const c = checkFile({ ...dtf, image: { format: "png", width: 1500, height: 2000 }, measures: [{ raw: "58x700cm", widthCm: 58, heightCm: 700 }] });
    expect(c.verdict).toBe("error");
  });

  it("D-080: si el cliente escribió otras medidas sueltas, la baja resolución se revisa en vez de pasar a error", () => {
    const measures = [{ raw: "58x 79" }, { raw: "4mx2", widthCm: 400, heightCm: 200 }];
    const r = checkFile({ ...dtf, image: { format: "png", width: 6650, height: 9393 }, measures });
    expect(r.verdict).toBe("review");
    expect(r.detail).toContain("más de una medida");
    // Un largo suelto ("58 cm") no es otra medida: el error claro sigue siendo error.
    const solo = checkFile({ ...dtf, image: { format: "png", width: 1362, height: 718 }, measures: [{ raw: "58cm x 19cm", widthCm: 58, heightCm: 19 }, { raw: "58 cm" }] });
    expect(solo.verdict).toBe("error");
  });
});

describe("formato del archivo en DTF (D-199)", () => {
  const dtf = (filenames: string[]) => wrongFormatCheck({ sectorCode: "DTF", sectorName: "DTF Textil", filenames });
  it("D-199: en DTF Textil y DTF UV, sin ningún PNG es error de formato", () => {
    expect(dtf(["remeras.pdf"])).toMatchObject({ verdict: "error", reasonCode: "WRONG_FORMAT", detail: "El archivo es PDF. Para DTF Textil tiene que ser PNG con fondo transparente." });
    expect(wrongFormatCheck({ sectorCode: "DTF_UV", sectorName: "DTF UV", filenames: ["a.JPG", "b.cdr"] })?.detail).toBe("Los archivos son JPG y CDR. Para DTF UV tiene que ser PNG con fondo transparente.");
  });
  it("D-199: con un PNG, un comprimido o un archivo sin extensión conocida no opina; en otros tableros tampoco", () => {
    for (const files of [["remera.png", "muestra.pdf"], ["todo.zip"], ["todo.rar", "nota.pdf"], ["descarga"], []]) expect(dtf(files)).toBeNull();
    expect(wrongFormatCheck({ sectorCode: "SUBLIMACION", sectorName: "Sublimación", filenames: ["remeras.pdf"] })).toBeNull();
  });
});

describe("medida del nombre del archivo (D-199)", () => {
  it("D-199: sin medida clara en el mail, vale la del nombre del archivo; si el mail la dice, manda el mail", () => {
    expect(measuresForFile({ body: "" }, null, null, "ana - dtf - 58x52cm dorado.png")).toEqual([{ raw: "58x52cm", widthCm: 58, heightCm: 52 }]);
    expect(measuresForFile({ body: "Medida 58 x 100 cm" }, null, null, "ana 10x10cm.png")).toEqual([{ raw: "58 x 100 cm", widthCm: 58, heightCm: 100 }]);
  });
  it("D-199: si el taller corrigió la medida (D-086), no se usa la del nombre del archivo", () => {
    expect(measuresForFile({ measureEdited: true }, null, "a medida", "ana 58x52cm.png").some((m) => m.widthCm)).toBe(false);
  });
});

describe("mail a DTF Textil que dice UV (D-204)", () => {
  const textil = (mail: { subject?: string; body?: string; filenames?: string[]; sectorCode?: string; inboxSector?: string | null; uvInbox?: string | null }) =>
    wrongMailboxCheck({ sectorCode: "DTF", inboxSector: "DTF", uvInbox: "uv@viavinilo.test", subject: null, body: null, filenames: [], ...mail });

  it("D-204: «UV» en el asunto, el cuerpo o el nombre del archivo pasa a error y dice dónde", () => {
    expect(textil({ subject: "dtf uv 58x27cm" })).toEqual({
      verdict: "error",
      reasonCode: "WRONG_MAILBOX",
      detail: "Llegó a DTF Textil, pero el asunto dice UV. Si es para DTF UV, mandalo a uv@viavinilo.test.",
    });
    expect(textil({ subject: "dtf uv", uvInbox: null })?.detail).toContain("mandalo a la casilla de DTF UV.");
    expect(textil({ body: "Nombre: Ana\nMaterial: DTF uv\nTamaño: 58 x 1 m" })?.detail).toContain("el mail dice UV");
    expect(textil({ filenames: ["foto.png", "ana - DTF-UV - 0.58x1.png"] })?.detail).toContain("el nombre del archivo dice UV");
    expect(textil({ filenames: ["DTF_UV_Ana_1Un.png"] })?.verdict).toBe("error");
    expect(textil({ subject: "Para DTFUV" })?.verdict).toBe("error");
  });

  it("D-204: no es UV una palabra que la contiene, una dirección de mail ni otro tablero o un pedido de la app", () => {
    expect(textil({ subject: "Uvas y uvita", body: "Pasaje Suva 12", filenames: ["luv.png", "uv2.png"] })).toBeNull();
    expect(textil({ body: "Para: dtfuv@viavinilo.com, dtf@viavinilo.com\nVa la remera 58x40" })).toBeNull();
    expect(textil({ subject: "dtf uv", sectorCode: "DTF_UV" })).toBeNull();
    // Un pedido de la app no tiene casilla.
    expect(textil({ filenames: ["dtf uv.png"], inboxSector: null })).toBeNull();
  });

  it("D-204: no cuenta lo citado de otro mail, una firma con los servicios ni un pedido que alguien pasó a este tablero", () => {
    expect(textil({ body: "Va el archivo corregido\n\n> Llegó a DTF Textil, pero el asunto dice UV." })).toBeNull();
    expect(textil({ body: "Remera 58x40\n--\nGráfica Ana\nDTF Textil | DTF UV | Sublimación" })).toBeNull();
    expect(textil({ subject: "dtf uv", inboxSector: "DTF_UV" })).toBeNull();
  });
});
