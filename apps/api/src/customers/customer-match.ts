import {
  claimedNumbers,
  MATCH_REASONS,
  normalizeDni,
  normalizePhone,
  normalizeSearch,
  type MatchReason,
} from "@viavinilo/contracts";

/**
 * D-195: busca qué cliente existente es un alta pendiente. El 79% de los clientes importados no tiene mail
 * cargado: cuando escriben desde uno, el mail arma un alta nueva y sus pedidos quedan en esa ficha.
 * Se compara con lo que dice el alta y lo que escribió en sus mails (la "ficha" que suelen mandar).
 */
export interface MatchEvidence {
  /** Nombre y apellido normalizados (`searchText`). */
  name: string;
  dni: string | null;
  cuit: string | null;
  /** Teléfonos E.164 de la ficha. */
  phones: string[];
  emails: string[];
  /** Notas internas: ahí queda "Dice ser el cliente N.º …" (D-054). */
  notes: string;
  /** Asuntos y textos de sus mails. */
  texts: string[];
}

export interface MatchCandidate {
  id: string;
  customerNumber: number;
  searchText: string;
  businessName: string | null;
  legalName: string | null;
  dni: string | null;
  cuit: string | null;
  phones: string[];
  emails: string[];
}

export interface RankedMatch<C extends MatchCandidate = MatchCandidate> {
  candidate: C;
  reasons: MatchReason[];
  sure: boolean;
}

/**
 * Cuánto pesa cada dato. Con 7 o más es casi seguro: un DNI o un teléfono solos alcanzan, y si no, dos datos
 * distintos que coincidan (nombra su empresa y firma con el nombre del cliente). Uno solo de los otros no alcanza.
 */
const WEIGHT: Record<MatchReason, number> = {
  DNI: 10,
  PHONE: 8,
  DOMAIN: 6,
  NAME: 5,
  COMPANY: 4,
  NUMBER: 4,
  SIMILAR_NAME: 3,
  NAME_IN_MAIL: 3,
};
const SURE = 7;
const MAX_MATCHES = 5;

/** Dominios de mail de cualquiera: que dos personas usen Gmail no dice nada. */
const FREE_DOMAINS =
  /^(gmail|googlemail|hotmail|outlook|live|msn|yahoo|ymail|icloud|me|mac|aol|proton(mail)?|gmx|mail|yandex|fibertel|arnet|speedy)\./;

const DNI_IN_TEXT =
  /\b(?:d\.?\s?n\.?\s?i|documento)\.?\s*(?:n(?:ro|°|º|o)?\.?\s*)?[:#-]?\s*(\d{1,2}[.\s]?\d{3}[.\s]?\d{3})\b/gi;
const CUIT_IN_TEXT = /\b(2[0347]|3[034])[-\s]?(\d{8})[-\s]?(\d)\b/g;
const NUMBER_IN_TEXT =
  /(?:n[uú]mero|nro\.?|n[°º])\s*(?:de\s*)?cliente\s*:?\s*0*(\d{1,6})\b|cliente\s*(?:n[uú]mero|nro\.?|n[°º.]+|#)\s*:?\s*0*(\d{1,6})\b/gi;
const PHONE_IN_TEXT = /\+?\d[\d\s().-]{8,18}\d/g;

/**
 * Palabras que aparecen en casi todos los mails ("retiro en San Juan", "DTF textil"): una ficha con un nombre
 * hecho solo de estas ("Sucursal San Juan") no se busca en el texto.
 */
const SHOP_WORDS = new Set([
  "via",
  "vinilo",
  "san",
  "juan",
  "chile",
  "sucursal",
  "retiro",
  "dtf",
  "textil",
  "sublimacion",
  "calandra",
  "lona",
  "impresion",
  "cliente",
  "pedido",
]);

const words = (text: string) =>
  normalizeSearch(text)
    .replace(/[^a-z0-9ñ]+/g, " ")
    .trim();
const tokens = (text: string) =>
  words(text)
    .split(" ")
    .filter((t) => t.length >= 3);
const domainOf = (email: string) => email.split("@")[1]?.toLowerCase() ?? "";

/** A una letra de distancia ("nory" y "nora"), en palabras de 4 letras o más. */
function nearlyEqual(a: string, b: string): boolean {
  if (a === b) return true;
  if (a.length < 4 || b.length < 4 || Math.abs(a.length - b.length) > 1) return false;
  let i = 0;
  while (i < a.length && a[i] === b[i]) i++;
  const tail = (x: string, skip: number) => x.slice(i + skip);
  return tail(a, 1) === tail(b, 1) || tail(a, 1) === tail(b, 0) || tail(a, 0) === tail(b, 1);
}

/** Palabras de más que puede haber entre las partes del nombre ("Pamela Reyes Obregón Alejandra"). */
const NAME_GAP = 2;

/** Dónde aparece cada palabra del texto: para ver si las partes de un nombre están juntas. */
function positionsOf(flat: string): Map<string, number[]> {
  const positions = new Map<string, number[]>();
  flat
    .trim()
    .split(" ")
    .forEach((word, i) => {
      const list = positions.get(word);
      if (list) list.push(i);
      else positions.set(word, [i]);
    });
  return positions;
}

/** Todas las partes del nombre, en cualquier orden, dentro de una ventana corta del texto. */
function closeTogether(name: string[], positions: Map<string, number[]>): boolean {
  const lists = name.map((t) => positions.get(t) ?? []);
  if (lists.some((l) => !l.length)) return false;
  const span = name.length + NAME_GAP;
  return (lists[0] ?? []).some((start) => lists.every((l) => l.some((p) => Math.abs(p - start) < span)));
}

/** Un DNI como se guarda en la ficha: solo dígitos, sin ceros adelante ("07.123.456" → "7123456"). */
const dniKey = (dni: string) => normalizeDni(dni).replace(/^0+/, "");

/** Lo que se saca una sola vez del alta, para comparar rápido contra todos los clientes. */
interface Digest {
  dnis: Set<string>;
  cuits: Set<string>;
  numbers: Set<number>;
  /** Como se guardan en la ficha (+549…). */
  phones: Set<string>;
  /** Dominios de empresa (sin Gmail y parecidos). */
  domains: Set<string>;
  /** Palabras del nombre del alta. */
  name: string[];
  /** El texto en palabras sueltas, con un espacio antes y después: así " frase " solo encuentra palabras enteras. */
  flat: string;
  positions: Map<string, number[]>;
}

/** Lo que se lee de cada mail: la ficha que mandan está arriba; lo de abajo suele ser la cita del mail anterior. */
const TEXT_LIMIT = 3000;

function digest(e: MatchEvidence): Digest {
  const text = [...e.texts.map((t) => t.slice(0, TEXT_LIMIT)), e.notes].join("\n");
  const dnis = new Set<string>(e.dni ? [dniKey(e.dni)] : []);
  const cuits = new Set<string>(e.cuit ? [e.cuit] : []);
  for (const [, dni = ""] of text.matchAll(DNI_IN_TEXT)) dnis.add(dniKey(dni));
  for (const [, kind = "", body = "", check = ""] of text.matchAll(CUIT_IN_TEXT)) {
    cuits.add(kind + body + check);
    dnis.add(dniKey(body));
  }
  const numbers = new Set<number>();
  for (const n of claimedNumbers(e.notes)) numbers.add(n);
  for (const [, a, b] of text.matchAll(NUMBER_IN_TEXT)) numbers.add(Number(a ?? b));
  const phones = new Set(e.phones);
  for (const m of text.matchAll(PHONE_IN_TEXT)) {
    // Con el mismo criterio que la ficha: "0387 15 466-9944" y "+54 9 387 466-9944" son el mismo.
    const phone = m[0].replace(/\D/g, "").length >= 10 ? normalizePhone(m[0]) : null;
    if (phone) phones.add(phone);
  }
  const domains = new Set(e.emails.map(domainOf).filter((d) => d && !FREE_DOMAINS.test(d)));
  const flat = ` ${words(text)} `;
  return { dnis, cuits, numbers, phones, domains, name: tokens(e.name), flat, positions: positionsOf(flat) };
}

/** Lo del cliente que se compara, calculado una vez aunque se lo compare con cientos de altas. */
interface CandidateKeys {
  dni: string | null;
  name: string[];
  domains: string[];
  companies: string[];
}
const keysCache = new WeakMap<MatchCandidate, CandidateKeys>();

function keysOf(c: MatchCandidate): CandidateKeys {
  const cached = keysCache.get(c);
  if (cached) return cached;
  const keys = {
    dni: c.dni ? dniKey(c.dni) : null,
    name: tokens(c.searchText),
    domains: c.emails.map(domainOf),
    companies: [c.businessName, c.legalName].map((x) => words(x ?? "")).filter((x) => x.length >= 4),
  };
  keysCache.set(c, keys);
  return keys;
}

/**
 * Una sola de las tres por nombre, de la más fuerte a la más débil. Hacen falta nombre y apellido: un nombre de
 * pila solo no cuenta.
 */
function nameReason(own: string[], d: Digest): MatchReason | null {
  if (own.length < 2) return null;
  if (own.join(" ") === d.name.join(" ")) return "NAME";
  if (d.name.length === own.length && own.every((t) => d.name.some((x) => nearlyEqual(t, x)))) return "SIMILAR_NAME";
  if (!own.every((t) => SHOP_WORDS.has(t)) && closeTogether(own, d.positions)) return "NAME_IN_MAIL";
  return null;
}

function reasonsFor(c: MatchCandidate, d: Digest): MatchReason[] {
  const k = keysOf(c);
  const found = new Set<MatchReason>();
  if ((k.dni && d.dnis.has(k.dni)) || (c.cuit && d.cuits.has(c.cuit))) found.add("DNI");
  if (c.phones.some((p) => d.phones.has(p))) found.add("PHONE");
  if (k.domains.some((x) => d.domains.has(x))) found.add("DOMAIN");
  if (d.numbers.has(c.customerNumber)) found.add("NUMBER");

  const byName = nameReason(k.name, d);
  if (byName) found.add(byName);

  if (k.companies.some((x) => d.flat.includes(` ${x} `))) found.add("COMPANY");

  return MATCH_REASONS.filter((r) => found.has(r));
}

/** Los clientes que tienen algo en común con el alta, del más seguro al menos. */
export function rankMatches<C extends MatchCandidate>(
  evidence: MatchEvidence,
  candidates: C[],
  limit = MAX_MATCHES,
): RankedMatch<C>[] {
  const d = digest(evidence);
  return candidates
    .map((candidate) => {
      const reasons = reasonsFor(candidate, d);
      return { candidate, reasons, score: reasons.reduce((sum, r) => sum + WEIGHT[r], 0) };
    })
    .filter((m) => m.reasons.length)
    .sort((a, b) => b.score - a.score)
    .slice(0, limit)
    .map(({ candidate, reasons, score }) => ({ candidate, reasons, sure: score >= SURE }));
}
