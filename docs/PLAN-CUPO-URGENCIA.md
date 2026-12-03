# Plan: cupo del servicio de urgencia (D-151, pendiente de la E1)

Estado: **en implementación**. Plan cerrado el 03/12/2026 con Ezequiel (resuelve I-35, I-36 e I-37). Antes de arrancar, leé `CLAUDE.md` y `docs/DESARROLLO.md` (D-148 a D-151 y §3).

## 1. Qué pidió el cliente y qué se definió (03/12/2026, Verónica y Ezequiel)

- El servicio de urgencia cuesta un 30% más y **sale en el día**; intentan que sea en un par de horas. Un trabajo normal sale dentro de las 24 h, según los metros que entren ese día.
- **Para todos los clientes "es urgente", pero casi nadie quiere pagar el 30%.** Un mail que dice "urgente" no pide el servicio. Solo cuenta si pide el **servicio de urgencia** o menciona el **30%**, o si eligió el botón de la app.
- El trabajo con servicio de urgencia tiene que quedar **arriba de la lista** con una etiqueta, para que el equipo lo vea antes de bajar los otros 90 mails. Esto ya está hecho (D-148 a D-150).
- Hay un **cupo global en metros en curso** para todo el taller (resuelve I-37), por ejemplo 20 metros. No se reinicia por día calendario: mide los pedidos urgentes activos en producción y **se libera cuando el pedido pasa a "Terminado, listo para retirar" (`READY`)**, "Entregado" (`DELIVERED`) o "Cancelado" (`CANCELLED`).
- **Cómo se miden los metros (resuelve I-35)**: **metros lineales = alto/largo × copias**, convirtiendo centímetros a metros (`÷ 100`). Los trabajos chicos **sí cuentan**: todos los centímetros se suman según cantidad hasta pasarse a metros.
- **Siempre tienen que mandar la medida**: si un mail pide servicio de urgencia sin medidas legibles, no se asume un valor fijo — entra normal y se deriva automáticamente a un asesor.
- **Ventana horaria configurable para clientes (resuelve I-36)**: para evitar que al liberarse el cupo al final del día o de noche entren urgencias fuera de horario, Configuración tiene un horario habilitado para pedir urgencia (lunes a viernes `desde–hasta`, sábado opcional `desde–hasta`, domingo cerrado; si queda vacío, sin límite horario). En el ERP el switch manual del equipo **solo respeta el cupo de metros**, no el horario.
- **Cupo en `0`, agotado o fuera de horario**: en la app se **bloquea/deshabilita el botón** y el cliente no puede pedir urgencia. Tampoco el equipo puede marcar un pedido como urgente si supera el cupo de metros: si quieren habilitarlo, cambian los metros del cupo en Configuración.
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

## 3. Pasos (en este orden)

### Paso 1 · Mail: solo "servicio de urgencia" o "30%" (corrige D-150)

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
- Actualizar el texto de la pregunta frecuente: por mail se escribe "servicio de urgencia" junto con medidas y cantidad.

### Paso 2 · Configuración del cupo y horario (contracts + api + ERP)

- `packages/contracts/src/urgency.ts`:
  - `urgencyQuotaSchema`:
    - `maxMeters: number` (`>= 0`, default `20`; `0` bloquea el servicio de urgencia);
    - `weekdayFrom` / `weekdayTo` (`HH:MM` opcional, ej. `"08:00"` / `"15:00"`, vacío = sin límite horario);
    - `saturdayEnabled: boolean` (default `false`), `saturdayFrom` / `saturdayTo` (`HH:MM` opcional);
  - funciones puras:
    - `jobMeters(job)`: **metros lineales** del pedido = `alto/largo (en cm) × copias / 100` (o `lengthCm × copias / 100` si viene un largo suelto por mail, o parseo de `measure` editado en el ERP). Todos los trabajos chicos suman sus centímetros. Si el pedido no tiene medida legible, devuelve `null`;
    - `quotaLeft(setting, usedMeters)`: metros disponibles en curso (`Math.max(0, maxMeters - usedMeters)`);
    - `isWithinUrgencyHours(setting, now)`: evalúa la ventana horaria en `America/Argentina/Salta`;
    - `urgencyAvailability(setting, usedMeters, now)`: estado completo (`available`, `reason`: `"ok" | "disabled" | "full" | "closed"`, `leftMeters`, `message`).
- Guardarlo en `AppSetting`, clave `urgency-quota`, como `file-check-notices`.
- Endpoints, con audit log como en `catalog.controller.ts`:
  - `GET /settings/urgency-quota` (cualquier usuario del ERP; devuelve la configuración y `usedMeters` en curso);
  - `PUT /settings/urgency-quota` (dueño).
- ERP, **Configuración → Tableros y máquinas** (sin crear un panel ni pestaña aparte de urgencias):
  - bloque chico con **"Cupo de urgencia en curso (metros)"** (`0` = desactivado), el contador de cuánto está en curso (`En curso: X de Y m`), y la **ventana horaria** opcional para clientes (lunes a viernes `desde–hasta`, sábado opcional `desde–hasta`).
- Tests:
  - `D-151: el dueño cambia el cupo y el horario`;
  - `D-151: lo guardado se lee sin romperse`;
  - `D-151: jobMeters suma centímetros × copias y pasa a metros lineales (incluidos trabajos chicos)`;
  - `D-151: la ventana horaria valida lunes a viernes, sábados y domingos en hora de Salta`.

### Paso 3 · Metros en curso (api)

- Cupo **global** para todo el taller (todos los tableros juntos).
- Metros en curso: suma de `jobMeters` de los pedidos que cumplan todo esto:
  - `urgent = true`;
  - `deletedAt = null`;
  - estado distinto de `READY`, `DELIVERED` y `CANCELLED` (se libera al pasar a "Terminado, listo para retirar", entregado o cancelado).
- Endpoint para la app: `GET /app/urgency`, que devuelve `{ available, reason, leftMeters, message }`. Cuando el cupo está en `0`, `leftMeters <= 0` o está fuera de horario, `available = false`.
- Tests:
  - `D-151: descuenta los metros de los urgentes en curso sin importar cuándo entraron`;
  - `D-151: los listos para retirar (READY), entregados y cancelados liberan el cupo`;
  - `D-151: con cupo en 0 o fuera de horario, devuelve available = false`.

### Paso 4 · App: Enviar trabajo, Clip 📎 del Chat, Editar y Volver a pedir

- **Enviar trabajo** (`apps/pwa/app/(app)/enviar/page.tsx`):
  - pedir `GET /app/urgency` al abrir;
  - si no está disponible (`available = false`) o si los metros lineales del pedido (`alto/largo × copias`) superan `leftMeters`:
    - el botón "Urgente" queda deshabilitado/bloqueado;
    - abajo muestra el motivo (fuera de horario o sin lugar, invitando a escribir por el Chat).
- **Clip 📎 del Chat** (`apps/pwa/app/(app)/chat/page.tsx`):
  - para trabajo nuevo (`jobId === null`), agregar los campos numéricos de **Ancho, Alto/largo, Unidad (cm/metros) y Copias** (más aclaraciones opcionales) y el paso **"¿Para cuándo?" (Normal / Urgente)** con la misma validación de cupo y horario que Enviar trabajo.
- **Volver a pedir un cancelado** (`apps/pwa/app/(app)/pedidos/[id]/page.tsx` y `AppJobsService.reorder`):
  - el cliente vuelve a elegir **Normal o Urgente** (con validación de cupo y horario); el servidor revalida en la transacción y actualiza `urgent`.
- **Servidor — creación (`customerUpload`)**:
  - revalida horario y cupo dentro de la transacción (con lock/serialización para concurrencia). Si el cupo está en `0`, fuera de horario o no alcanza para los metros del pedido, responde `409` con el mensaje. La app lo muestra y deja enviarlo como "Normal".
- **Servidor — edición (`AppJobEditService.edit`)**:
  - si un cliente modifica medidas o copias de un pedido urgente en curso y los metros nuevos exceden el cupo restante (descontando lo que ya ocupaba ese mismo pedido), lo frena con `409`.
- Tests:
  - `D-151: sin cupo, con cupo en 0 o fuera de horario, la app no puede crear un urgente`;
  - `D-151: con cupo justo, el segundo que llega recibe 409`;
  - `D-151: editar un urgente en curso superando el cupo devuelve 409`;
  - `D-151: volver a pedir un cancelado permite elegir normal o urgente respetando el cupo`.

### Paso 5 · Mail: pide urgencia sin cupo, fuera de horario o sin medidas

- Sumar extracción de **cantidad/copias** en `apps/worker/src/mail/measures.ts` (ej.: `"x 3"`, `"3 copias"`, `"3 u."`; si no indica cantidad, se toma `1`) para calcular `jobMeters` del mail.
- Un mail que pide el servicio de urgencia (paso 1):
  - **sin medidas legibles**: entra como pedido normal (`urgent = false`) y el chat queda **"Pide asesor"** con motivo `"Pidió servicio de urgencia sin medidas"`;
  - **fuera de horario habilitado**: entra normal y el chat queda **"Pide asesor"** con motivo `"Pidió urgencia fuera de horario"`;
  - **con cupo en `0` o insuficiente**: entra normal y el chat queda **"Pide asesor"** con motivo `"Pidió urgencia y no hay cupo"`;
  - **en horario, con medidas y cupo suficiente**: entra urgente (`urgent = true`) y ocupa sus metros lineales en curso.
- Nunca se manda un WhatsApp automático (`R-NOT-1`).
- Tests:
  - `D-151: mail con servicio de urgencia sin cupo → pedido normal y pide asesor`;
  - `D-151: mail con servicio de urgencia fuera de horario → pedido normal y pide asesor`;
  - `D-151: mail con servicio de urgencia sin medidas → pedido normal y pide asesor`;
  - `D-151: mail con servicio de urgencia, medidas y cupo → entra urgente y descuenta`.

### Paso 6 · Bot y ERP

- **Bot del chat**:
  - en `apps/worker/src/bot/handoff.ts`, sacar el disparador de urgencia de la derivación fija (manteniendo las reglas de cambio de sucursal) para que el bot responda con la nueva información en lugar de derivar automáticamente;
  - en `apps/worker/src/bot/tools.ts`, agregar herramienta `cupo_urgencia` (y soporte en flujo fijo si hace falta) para contestar si ahora hay lugar y cuál es el horario habilitado;
  - el bot nunca confirma una urgencia: le dice al cliente que la elija en la app (Enviar trabajo o clip del chat) o que la pida por mail con medidas y cantidad.
- **ERP**:
  - en el detalle del pedido (`order-panel.tsx`), switch/botón para marcar o desmarcar **"Urgente +30%"** a mano, con audit log (`PATCH /jobs/:id/urgent`), habilitado para cualquiera que opere el tablero (Dueño, Atención y Producción; no Sucursal);
  - **respeta el cupo de metros (pero no la ventana horaria)**: si alguien del equipo intenta marcarlo como urgente y el cupo está en `0` o no alcanza para los metros del pedido, el servidor lo rechaza (`409`) indicando que amplíen los metros del cupo en Configuración si quieren habilitarlo (y si el pedido no tiene medida cargada, pide cargar la medida primero);
  - en **Inicio** (`inicio/page.tsx`), mostrar el indicador `"Urgencia en curso: 7 de 20 m"`.
- **Pregunta frecuente** (`packages/contracts/src/help-content.ts`):
  - "Hay un cupo en metros en curso; si se llenó o es fuera de horario, el botón aparece apagado";
  - "sale en el día";
  - por mail se escribe "servicio de urgencia" junto con medidas y cantidad.

## 4. Puntos resueltos el 03/12/2026

Todos los puntos abiertos quedaron definidos con Ezequiel:

- **I-35 (Metros)**: **Resuelto.** Metros lineales (`alto/largo × copias`, en cm convertidos a metros). Trabajos chicos sí cuentan (suman sus centímetros). Sin medida legible en mail → pedido normal y deriva automáticamente a asesor.
- **I-36 (Horario de urgencias)**: **Resuelto.** Cupo medido por producción en curso (se libera al pasar a `READY`, `DELIVERED` o `CANCELLED`), combinado con una ventana horaria configurable en Configuración para clientes (lunes a viernes `desde–hasta`, sábado opcional `desde–hasta`). En el ERP el equipo solo respeta los metros, no el horario.
- **I-37 (Global o por tablero)**: **Resuelto.** Cupo global para todo el taller.
- **Configuración**: sin panel ni pestaña aparte; solo cupo en metros (`0` bloquea) + horario opcional + contador de metros en curso dentro de Configuración → Tableros y máquinas.
- **Clip del chat, edición y volver a pedir**: el clip de trabajo nuevo lleva campos numéricos de medida/copias + Normal/Urgente; editar un urgente en curso se frena si supera el cupo; volver a pedir un cancelado deja elegir de nuevo Normal o Urgente respetando cupo y horario.
- **Marca manual en el ERP**: habilitada para cualquiera que opera el tablero, respetando el cupo de metros (no el horario).

## 5. Definición de hecho

- Tests, lint y typecheck en verde.
- Sin migración de esquema necesaria (el cupo y el horario van en `AppSetting`, sin tabla ni columna nueva).
- La decisión registrada en `docs/DESARROLLO.md` en el mismo cambio.
- Medición de fase 3 (`crapper`, `dryer`, `mutator`) y revisión fase 4 (`thermos`) completadas.
