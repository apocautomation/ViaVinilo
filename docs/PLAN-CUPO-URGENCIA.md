# Plan: cupo diario del servicio de urgencia (D-151, pendiente de la E1)

Estado: **pendiente**. Plan para quien lo implemente. Antes de arrancar, leé `CLAUDE.md` y `docs/DESARROLLO.md` (D-148 a D-151 y los puntos I-35 a I-37 del §3).

## 1. Qué pidió el cliente (03/12/2026, audio de Verónica y chat con Ezequiel)

- El servicio de urgencia cuesta un 30% más y **sale en el día**; intentan que sea en un par de horas. Un trabajo normal sale dentro de las 24 h, según los metros que entren ese día.
- **Para todos los clientes "es urgente", pero casi nadie quiere pagar el 30%.** Un mail que dice "urgente" no pide el servicio. Solo cuenta si pide el **servicio de urgencia** o menciona el **30%**, o si eligió el botón de la app.
- El trabajo con servicio de urgencia tiene que quedar **arriba de la lista** con una etiqueta, para que el equipo lo vea antes de bajar los otros 90 mails. Esto ya está hecho (D-148 a D-150).
- Hay un **cupo diario**. Suelen ser 3 o 4 trabajos de urgencia por día. La cliente lo quiere **en metros**: "el cupo de urgencia son 20 metros por día". Cada trabajo urgente descuenta sus metros; cuando no queda cupo, se **desactiva el botón** y el cliente no puede pedir urgencia ese día.
- El cliente tiene que saber **antes** de elegir el 30% si hay cupo. No se acepta una urgencia que no se puede cumplir.

## 2. Lo que ya existe

| Qué | Dónde |
| --- | --- |
| Campo `JobOrder.urgent` (Boolean) | `apps/api/prisma/schema.prisma`, migración `20261202220000_job_urgent` |
| Botón "Normal / Urgente" en Enviar trabajo; manda `urgent=true` | `apps/pwa/app/(app)/enviar/page.tsx`, `appUploadSchema` en `packages/contracts/src/files.ts` |
| Se guarda al crear el pedido desde la app | `customerUpload` en `apps/api/src/conversations/conversation-files.service.ts` |
| Etiqueta "Urgente +30%" en la tarjeta y urgentes primero | `board-card.tsx`, `column-order.ts` (web) y `orderBy` en `JobsService.board` (api) |
| Mail que dice "urgente" → pedido urgente | `asksUrgency` en `apps/worker/src/mail/intent.ts`, usado en `ingest.ts` |
| Textos y 30% | `packages/contracts/src/urgency.ts` (`URGENT_SURCHARGE_PERCENT`, `URGENT_TAG`, `URGENT_SERVICE_LABEL`) |
| Pregunta frecuente (también la usa el bot) | `FAQ` en `packages/contracts/src/help-content.ts` |

## 3. Pasos (un PR por paso, en este orden)

### Paso 1 · Mail: solo "servicio de urgencia" o "30%" (corrige D-150) — hacerlo primero

Hoy cualquier "urgente" marca el pedido, y eso es justo lo que la cliente dice que no sirve.

- Cambiar `asksUrgency` para que cuente solo:
  - "servicio de urgencia", "servicio urgente", "con el 30%", "pago el 30%", "+30%", "30% más";
  - no cuenta un "urgente" suelto ni "es urgente".
- Mantener las exclusiones de hoy: negaciones, texto citado y asunto de un "Re:".
- Tests con el nombre `D-151: …`:
  - "es urgente, lo necesito hoy" → no;
  - "quiero el servicio de urgencia" → sí;
  - "pago el 30% de urgencia" → sí;
  - "no quiero pagar el 30%" → no.
- Actualizar el texto de la pregunta frecuente: por mail se escribe "servicio de urgencia".

### Paso 2 · Configuración del cupo (contracts + api + ERP)

- `packages/contracts/src/urgency.ts`:
  - `urgencyQuotaSchema = { enabled: boolean, dailyMeters: number }`, con default `{ enabled: true, dailyMeters: 20 }`;
  - opcional, `todayMeters` para cambiar el cupo solo por hoy (`{ date: "2026-12-03", meters: 10 }`);
  - funciones puras:
    - `jobMeters(job)`: los metros que descuenta un pedido (ver I-35);
    - `quotaLeft(setting, usedMeters, today)`.
- Guardarlo en `AppSetting`, clave `urgency-quota`, como `file-check-notices`.
- Endpoints, con audit log como en `catalog.controller.ts`:
  - `GET /settings/urgency-quota` (cualquier usuario del ERP);
  - `PUT /settings/urgency-quota` (dueño).
- ERP, Configuración → nuevo panel "Servicio de urgencia":
  - prender o apagar;
  - metros por día;
  - "solo por hoy";
  - cuánto se usó hoy.
- Tests:
  - `D-151: el dueño cambia el cupo`;
  - `D-151: lo guardado se lee sin romperse`.

### Paso 3 · Cuánto se usó hoy (api)

- Días en `America/Argentina/Salta`.
- Metros usados hoy: suma de `jobMeters` de los pedidos que cumplan todo esto:
  - `urgent = true`;
  - creados hoy;
  - `deletedAt = null`;
  - estado distinto de `CANCELLED`.
- Un pedido cancelado devuelve su lugar.
- Endpoint para la app: `GET /app/urgency`, que devuelve `{ available, leftMeters, message }`. No hace falta mostrarle los metros al cliente: alcanza con disponible o no.
- Tests:
  - `D-151: descuenta los metros de los urgentes de hoy`;
  - `D-151: los de ayer y los cancelados no cuentan`.

### Paso 4 · App: el botón se apaga sin cupo

- En `enviar/page.tsx`, pedir `GET /app/urgency` al abrir.
- Sin cupo, o si los metros del pedido (ancho, alto y copias que ya carga el formulario) superan lo que queda:
  - el botón "Urgente" queda deshabilitado;
  - abajo dice "Hoy ya no hay lugar para urgencias. Escribinos por el Chat y vemos qué se puede hacer".
- `customerUpload` vuelve a validar el cupo en el servidor, dentro de la transacción, porque dos clientes pueden apretar a la vez. Si ya no hay cupo, responde 409 con el mensaje. La app lo muestra y deja enviarlo como "Normal".
- Tests:
  - `D-151: sin cupo, la app no puede crear un urgente`;
  - `D-151: con cupo justo, el segundo que llega recibe 409`.

### Paso 5 · Mail: pide urgencia sin cupo

- Un mail que pide el servicio de urgencia (paso 1) con el cupo lleno no se marca urgente.
- El pedido entra normal y el chat queda "Pide asesor", con motivo "Pidió urgencia y no hay cupo". Así una persona le contesta.
- Nunca se manda un WhatsApp automático (R-NOT-1).
- Con cupo, entra urgente y descuenta como desde la app.
- Tests:
  - `D-151: mail con servicio de urgencia sin cupo → pedido normal y pide asesor`.

### Paso 6 · Bot y ERP

- Bot del chat (`apps/worker/src/bot/tools.ts`):
  - una herramienta `cupo_urgencia` para contestar si hoy hay lugar;
  - el bot nunca confirma una urgencia: le dice al cliente que la elija en la app o que la pida por mail.
- ERP:
  - poder marcar o desmarcar "Urgente" a mano en el detalle del pedido (para pedidos por teléfono o correcciones), con audit log;
  - en Inicio, "Urgencia hoy: 7 de 20 m".
- Pregunta frecuente:
  - "Hay un cupo por día; si se llenó, el botón aparece apagado";
  - "sale en el día".

## 4. Puntos abiertos (no inventar: `TODO(spec): I-xx`)

- **I-35. Cómo se cuentan los metros.** No está definido cómo medir cada servicio:
  - DTF y Calandra: ¿metros lineales del rollo (largo × copias)?
  - UV rígido o Corte: ¿m²?
  - Arranque propuesto: largo × copias en metros lineales, y si no hay medida, 1 m.
- **I-36. Hora de corte.** ¿Hasta qué hora se acepta una urgencia para que salga en el día? (por ejemplo, 16 h). ¿Los sábados cuenta?
- **I-37. Cupo global o por tablero.** La cliente habló de 20 m por día en general, pero las 2 h de impresión son de una máquina. ¿Un cupo para todo o uno por tablero (DTF, Calandra…)?
- **Idea de Ezequiel, pendiente de confirmar:** que los trabajos chicos (menos de X cm) no descuenten cupo. Con el cupo en metros casi no pesan; confirmar si igual se quiere.

## 5. Definición de hecho

- Tests, lint y typecheck en verde.
- Migración si hace falta (el cupo va en `AppSetting`, sin tabla nueva).
- La decisión registrada en `docs/DESARROLLO.md` en el mismo PR.
- Probado de punta a punta:
  1. se prende un cupo de 2 m;
  2. se manda un urgente de 1,5 m por la app;
  3. el botón se apaga para un pedido de 1 m;
  4. un mail con "servicio de urgencia" queda "Pide asesor";
  5. la etiqueta aparece en el tablero.
