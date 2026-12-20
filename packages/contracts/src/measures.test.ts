import { describe, expect, it } from "vitest";
import { assumePair, extractMeasures, measuresOf } from "./measures";
import { jobMeters } from "./urgency";

describe("medida con ancho y alto escritos con palabras (D-200)", () => {
  it("D-200: lee «57cm de ancho x 61 cm de largo» como un par", () => {
    expect(extractMeasures("Tamaño de Archivo: 57cm de ancho x 61 cm de largo")).toEqual([{ raw: "57cm x 61 cm", widthCm: 57, heightCm: 61 }]);
  });

  it.each([
    ["58cm de ancho por 30cm de largo", 58, 30],
    ["58 cm de ancho por 30 de alto", 58, 30],
    ["80 cm de alto por 58 cm de ancho", 58, 80],
    ["Alto 100 cm x 58 cm", 58, 100],
    ["Tamaño: ancho: 50cm, alto: 100cm", 50, 100],
    ["Ancho: 58 cm\nAlto: 1 m", 58, 100],
    ["Ancho: 58 cm. Alto: 100 cm.", 58, 100],
    ["• Ancho: 58 cm\n• Alto: 100 cm", 58, 100],
    ["Detalle: ancho 58cm, largo 1 metro", 58, 100],
    ["Medidas: 58cm(ancho) x 32cm (alto)", 58, 32],
    ["preparado en 1 mt de largo por 0,58 de ancho", 58, 100],
    ["1541,25 mm ancho x 3473,04 mm largo", 154.13, 347.3],
    ["vidrio, 58 cm por 50 cm de largo", 58, 50],
    ["148 cm de ancho más 223 cm de alto", 148, 223],
    ["58 cm de ancho y alto 30 cm", 58, 30],
    // Con alto y largo, sin ancho, manda el orden escrito, como en «4 x 1 cm» (I-40). «d» es «de».
    ["4 cm d largo y 1 cm de alto", 4, 1],
  ])("D-200: «%s» es %s × %s cm", (text, widthCm, heightCm) => {
    expect(extractMeasures(text)).toEqual([expect.objectContaining({ widthCm, heightCm })]);
  });

  it("D-200: sin unidad en ningún lado guarda el par con el ancho primero y la unidad se supone al controlar (D-071)", () => {
    expect(extractMeasures("medidas 145 ancho x 80 largo")).toEqual([{ raw: "145 x 80" }]);
    expect(measuresOf({ body: "80 de alto por 58 de ancho" }, null)).toEqual([{ raw: "58 x 80", widthCm: 58, heightCm: 80, assumed: true }]);
  });

  it("D-200: si el lado sin unidad dice otra cosa solo, no arma el par", () => {
    // 40 de ancho no son 40 metros, ni 2 de largo 2 centímetros (D-071): con un par así el control daría error sin razón.
    expect(extractMeasures("Medida: 40 de ancho por 1 m de largo")).toEqual([{ raw: "1 m", lengthCm: 100 }]);
    expect(extractMeasures("Alto: 2 m\nAncho: 45")).toEqual([{ raw: "2 m", lengthCm: 200 }]);
    expect(extractMeasures("DTF 58 cm de ancho x 2 de largo")).toEqual([{ raw: "58 cm", lengthCm: 58 }]);
    expect(extractMeasures("ancho 40 x 1 m")).toEqual([{ raw: "1 m", lengthCm: 100 }]);
  });

  it("D-200: el número sin palabra va antes que el alto y después del ancho", () => {
    expect(extractMeasures("100 cm por 58 cm de ancho")).toEqual([{ raw: "58 cm x 100 cm", widthCm: 58, heightCm: 100 }]);
  });

  it("D-200: el par sin unidad que no se puede suponer se guarda igual, para que lo vea el equipo", () => {
    expect(extractMeasures("145 ancho x 5 largo")).toEqual([{ raw: "145 x 5" }]);
  });

  it("D-071: los bordes de la unidad supuesta, que D-200 también usa", () => {
    expect(assumePair("3 x 10")).toEqual({ widthCm: 300, heightCm: 10 });
    expect(assumePair("4 x 10")).toBeNull();
    expect(assumePair("10 x 2000")).toEqual({ widthCm: 10, heightCm: 2000 });
    expect(assumePair("10 x 2001")).toBeNull();
    expect(assumePair("9,5 x 10,0")).toEqual({ widthCm: 950, heightCm: 10 });
  });

  it("D-200: si el lado sin unidad no dice nada solo, tampoco arma el par", () => {
    // D-071 no sabe qué es un 8, un 2480 (píxeles) ni un 5,499: heredar la unidad daría 8 metros.
    expect(extractMeasures("Tira de 1 m de ancho x 8 de alto")).toEqual([{ raw: "1 m", lengthCm: 100 }]);
    expect(extractMeasures("Ancho: 58 cm\nAlto: 2480 px")).toEqual([{ raw: "58 cm", lengthCm: 58 }]);
    expect(extractMeasures("bordado ancho 5,499 alto 7 cm")).toEqual([{ raw: "7 cm", lengthCm: 7 }]);
  });

  it("D-200: un par unido por coma o salto de línea no vale si otro número con palabra se le pega", () => {
    // El número de la línea de arriba no es parte del par que el cliente escribió con «x» o «por».
    expect(extractMeasures("DTF UV: 2 m de largo\n10 cm de ancho por 10 cm de alto cada sticker")).toEqual([
      { raw: "2 m", lengthCm: 200 },
      { raw: "10 cm x 10 cm", widthCm: 10, heightCm: 10 },
    ]);
    expect(extractMeasures("Envío a calle Falsa altura 500\n58 cm de ancho x 1 m de largo")).toEqual([
      { raw: "58 cm x 1 m", widthCm: 58, heightCm: 100 },
    ]);
    // Tres medidas, o dos anchos y un largo: no se sabe cuáles van juntas.
    expect(extractMeasures("• Largo: 1 m\n• Ancho: 15 cm\n• Alto: 10 cm")).toEqual([
      { raw: "1 m", lengthCm: 100 },
      { raw: "15 cm", lengthCm: 15 },
      { raw: "10 cm", lengthCm: 10 },
    ]);
    expect(extractMeasures("Logos:\n- 10 cm de ancho\n- 12 cm de ancho\n- 1 m de largo")).toEqual([
      { raw: "10 cm", lengthCm: 10 },
      { raw: "12 cm", lengthCm: 12 },
      { raw: "1 m", lengthCm: 100 },
    ]);
    // Dos pares uno abajo del otro siguen siendo dos pares.
    expect(extractMeasures("Ancho 30 cm alto 40 cm\nAncho 58 cm x alto 100 cm")).toEqual([
      { raw: "30 cm x 40 cm", widthCm: 30, heightCm: 40 },
      { raw: "58 cm x 100 cm", widthCm: 58, heightCm: 100 },
    ]);
  });

  it("D-200: no arma un par con lo que no es la otra medida", () => {
    expect(extractMeasures("58 cm de ancho, 3 copias")).toEqual([{ raw: "58 cm", lengthCm: 58 }]);
    expect(extractMeasures("ancho 58 cm, retira el 15 de diciembre")).toEqual([{ raw: "58 cm", lengthCm: 58 }]);
    expect(extractMeasures("lona de 2.50 de ancho o de 3.20 de ancho")).toEqual([]);
    expect(extractMeasures("medida 1.53 de ancho x5.059")).toEqual([]);
    expect(extractMeasures("80 cm de alto y 90 cm de alto")).toEqual([
      { raw: "80 cm", lengthCm: 80 },
      { raw: "90 cm", lengthCm: 90 },
    ]);
    // Con la palabra en un solo lado hace falta una «x» o «por».
    expect(extractMeasures("58 cm de ancho más 5 cm de sangrado")).toEqual([
      { raw: "58 cm", lengthCm: 58 },
      { raw: "5 cm", lengthCm: 5 },
    ]);
    expect(extractMeasures("DTF 58cm - ancho 50cm alto 80cm")).toEqual([
      { raw: "58cm", lengthCm: 58 },
      { raw: "50cm x 80cm", widthCm: 50, heightCm: 80 },
    ]);
  });

  it("D-200: un número con una palabra antes y otra distinta después no tiene ninguna", () => {
    // ¿El ancho es del 58 o del 30? Mejor sin par que un par dado vuelta.
    expect(extractMeasures("58cm ancho 30cm alto")).toEqual([
      { raw: "58cm", lengthCm: 58 },
      { raw: "30cm", lengthCm: 30 },
    ]);
    expect(extractMeasures("58 cm x ancho 30 cm alto")).toEqual([
      { raw: "58 cm", lengthCm: 58 },
      { raw: "30 cm", lengthCm: 30 },
    ]);
  });

  it("D-200: después de un par sigue con el número que viene", () => {
    expect(extractMeasures("ancho 50 cm, alto 100 cm, ancho 30 cm")).toEqual([
      { raw: "50 cm x 100 cm", widthCm: 50, heightCm: 100 },
      { raw: "30 cm", lengthCm: 30 },
    ]);
  });

  it("D-200: lee cada número completo", () => {
    expect(extractMeasures("Largo: 1.747,211 mm")).toEqual([]);
    expect(extractMeasures("base gris 4.022.977x1.820 mm")).toEqual([{ raw: "1.820 mm", lengthCm: 0.18 }]);
    expect(extractMeasures("papel 1.555M X 4.091,67 M")).toEqual([{ raw: "1.555M X 4.091", widthCm: 155.5, heightCm: 409.1 }]);
    expect(extractMeasures("DTF 0,58 x 0,66.2 MTS x 1 u.")).toEqual([{ raw: "0,58 x 0,66" }]);
    expect(extractMeasures("1/2 metro de largo x 58 cm de ancho")).toEqual([{ raw: "58 cm", lengthCm: 58 }]);
    expect(extractMeasures("tela de 1 metro de alto por 1 metro y medio de ancho")).toEqual([
      { raw: "1 metro y medio x 1 metro", widthCm: 150, heightCm: 100 },
    ]);
    expect(extractMeasures("el tamaño es de 3 metros y medio")).toEqual([{ raw: "3 metros y medio", lengthCm: 350 }]);
    expect(extractMeasures("1 METRO Y MEDIO X 3 METROS")).toEqual([{ raw: "1 METRO Y MEDIO X 3 METROS", widthCm: 150, heightCm: 300 }]);
  });

  it("D-200: «Ancho x alto: 58 x 100 cm» es un rótulo, no la palabra de cada número", () => {
    expect(extractMeasures("Cantidad: 2\nAncho x alto: 58 x 100 cm")).toEqual([{ raw: "58 x 100 cm", widthCm: 58, heightCm: 100 }]);
    expect(extractMeasures("Tamaño final ancho × alto: 58 × 100 cm")).toEqual([{ raw: "58 × 100 cm", widthCm: 58, heightCm: 100 }]);
    expect(extractMeasures("Ancho y alto: 1,20 x 0,80 m")).toEqual([{ raw: "1,20 x 0,80 m", widthCm: 120, heightCm: 80 }]);
    expect(extractMeasures("Pedido DTF 3\nAncho x Alto: 58 x 100 cm")).toEqual([{ raw: "58 x 100 cm", widthCm: 58, heightCm: 100 }]);
    expect(extractMeasures("Remeras 15\nAncho por alto 30 x 40 cm")).toEqual([{ raw: "30 x 40 cm", widthCm: 30, heightCm: 40 }]);
  });

  it("D-200: la palabra de un número está en su misma línea", () => {
    expect(extractMeasures("Lona con brillo alto\n58 x 100 cm")).toEqual([{ raw: "58 x 100 cm", widthCm: 58, heightCm: 100 }]);
  });

  it("D-200: el largo suelto que repite un lado del par con palabras no se guarda otra vez", () => {
    expect(extractMeasures("Es de 58 cm de ancho por 731,5 cm de largo (7,315 metros), en PNG")).toEqual([
      { raw: "58 cm x 731,5 cm", widthCm: 58, heightCm: 731.5 },
    ]);
    expect(extractMeasures("pedido 58 por 50 cm.png\nenvío el pedido de 58 cm de ancho por 50 de alto")).toEqual([
      { raw: "58 cm x 50", widthCm: 58, heightCm: 50 },
    ]);
    // Con un par escrito con «x» queda como antes de D-200.
    expect(extractMeasures("58 x 100 cm, largo 100 cm")).toEqual([
      { raw: "58 x 100 cm", widthCm: 58, heightCm: 100 },
      { raw: "100 cm", lengthCm: 100 },
    ]);
  });

  it("D-200: el par con palabras y sin unidad no se guarda si el mail trae el mismo par con unidad", () => {
    expect(extractMeasures("58 x 100 cm (58 de ancho por 100 de alto)")).toEqual([{ raw: "58 x 100 cm", widthCm: 58, heightCm: 100 }]);
    expect(extractMeasures("90 de ancho por 200 de alto\narchivo 90x200cm.png")).toEqual([{ raw: "90x200cm", widthCm: 90, heightCm: 200 }]);
    // Si solo coincide el ancho, son dos medidas distintas.
    expect(extractMeasures("90 de ancho por 200 de alto\narchivo 90x300cm.png")).toEqual([
      { raw: "90 x 200" },
      { raw: "90x300cm", widthCm: 90, heightCm: 300 },
    ]);
    // La misma medida en el asunto y en el cuerpo se guarda una vez; contando repetidas (D-202), dos.
    expect(extractMeasures("Pedido 58 x 100 cm\nva en 58 x 100 cm")).toEqual([{ raw: "58 x 100 cm", widthCm: 58, heightCm: 100 }]);
    expect(extractMeasures("Pedido 58 x 100 cm\nva en 58 x 100 cm", { keepRepeats: true })).toHaveLength(2);
    // El par sin unidad escrito con «x» queda como antes de D-200.
    expect(extractMeasures("58x41\n58x41cm")).toEqual([{ raw: "58x41" }, { raw: "58x41cm", widthCm: 58, heightCm: 41 }]);
  });

  it("D-200: la unidad, «de ancho» y «Ancho:» pueden quedar en otra línea, como en un mail cortado", () => {
    expect(extractMeasures("que sea de 140 de ancho por 90\ncm de alto")).toEqual([{ raw: "140 x 90\ncm", widthCm: 140, heightCm: 90 }]);
    expect(extractMeasures("MEDIDAS DE 140cm\nDE ANCHO x 210cm DE ALTO")).toEqual([{ raw: "140cm x 210cm", widthCm: 140, heightCm: 210 }]);
    expect(extractMeasures("MEDIDAS DE 210CM DE\nALTO X 140CM DE ANCHO")).toEqual([{ raw: "140CM x 210CM", widthCm: 140, heightCm: 210 }]);
    expect(extractMeasures("Ancho:\n58 cm\nAlto:\n100 cm")).toEqual([{ raw: "58 cm x 100 cm", widthCm: 58, heightCm: 100 }]);
  });

  it("D-200: el cupo de urgencia cuenta el alto del par y no los dos lados (D-151)", () => {
    expect(jobMeters({ requestedSpecs: { measures: extractMeasures("57cm de ancho x 61 cm de largo") } })).toBe(0.61);
  });
});
