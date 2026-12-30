# Registro de desarrollo — decisiones y cambios

Este es el documento de entrada del proyecto. Resume **lo que está vigente hoy** y registra **cada definición nueva con su porqué**, para que cualquier desarrollador entienda cómo se llegó al estado actual sin releer todo.

- Leelo **antes** que `SPEC.md` y `ACTUALIZACION-2026-11-17.md`. Si este registro y esos documentos se contradicen, **gana este registro**.
- Toda definición nueva (reunión, mensaje del cliente, contrato, decisión técnica) se anota acá: en la tabla de vigentes si cambia el alcance, y siempre como entrada en el §4.
- Lo que no está resuelto va al §3 y no se implementa por suposición: se deja un `TODO(spec):` que apunte al ID (por ejemplo `TODO(spec): I-02`).

## 1. Fuentes y precedencia

Regla general: **prevalece la fuente más reciente**. Si hay una inconsistencia que no está claro cómo resolver, se pregunta a Ezequiel y se registra en el §3.

| Orden | Fuente | Fecha | Estado |
| --- | --- | --- | --- |
| 1 | Este registro (`docs/DESARROLLO.md`) | vivo | Vigente; consolida todo lo de abajo |
| 2 | Contrato de desarrollo firmado con Viaprint S.R.L. (no está en el repo: tiene datos personales) | 18/11/2026 | Vigente para etapas, alcance, exclusiones y costos |
| 3 | `docs/ACTUALIZACION-2026-11-17.md` (llamada con Ricardo y Verónica) | 17/11/2026 | Vigente salvo donde lo pisa el contrato |
| 4 | `docs/SPEC.md` (especificación de cierre) | 16/11/2026 | Base técnica; parcialmente reemplazada |
| — | Propuesta comercial en PDF | 16/11/2026 | **Obsoleta**. Solo contexto histórico; no usar para alcance, etapas ni plazos |

## 2. Alcance vigente (resumen consolidado)

### 2.1 Etapas

Fuente: contrato del 18/11 (cláusula Segunda y Anexo I). Reemplaza la tabla del §2 del SPEC y la de la propuesta.

| Etapa | Módulo | Plazo aprox. | Valor | Por qué está en este orden |
| --- | --- | --- | --- | --- |
| 1 | Proceso productivo + Seguimiento de trabajos + App de clientes | ~2 semanas | USD 1.100 | Es lo más urgente y lo que más mensajes saca: el 70–90% de las consultas es "¿llegó mi archivo?", "¿cuánto cuesta?" y "¿a qué hora está?". Incluye el proceso productivo de cada sector porque **el seguimiento que ve el cliente se genera directamente de los estados de producción** (contrato, cláusula 2.3). Sin proceso productivo no hay nada que mostrar en la app. |
| 2 | Autoservicio y ayuda en la App + canal de reclamos | ~2 semanas | USD 1.200 | Se apoya en la app de la E1. Se rediseñó liviana (sin agente de IA en WhatsApp) para **llegar antes a la Etapa 3** y para no gastar en mensajes de WhatsApp. |
| 3 | Gestión integral: stock, POS, facturación ARCA, compras y finanzas | ~3 semanas | USD 2.000 | El stock es "lo más importante del negocio" y no lo controlan hace 10 años. Reemplaza Tango. |
| 4 | Tiendas online + Fidelización por puntos | ~3 semanas | USD 2.000 | Necesita el stock central y la facturación de la E3: las tiendas venden contra ese stock y los puntos se acreditan desde la facturación. |
| | **Total** | **~10 semanas** | **USD 6.300** | |

- **Inicio de la E1**: lunes 23/11/2026, sujeto a la acreditación del anticipo.
- **Pago**: 50% al iniciar cada etapa y 50% dentro de los 5 días hábiles de la entrega.
- **Continuidad**: cada etapa siguiente arranca cuando el cliente la confirma por escrito (vale mail o WhatsApp) y paga el anticipo.
- **Aceptación**: el cliente tiene 3 días hábiles para observar la entrega; si no observa, o si empieza a usarla, queda aceptada.
- **Garantía**: 30 días corridos de corrección de errores por etapa. Las mejoras no son errores (ver §2.4).

### 2.2 Qué entra en cada etapa (Anexo I del contrato)

El Anexo I es orientativo: el detalle se define con el cliente en las reuniones, y se pueden ajustar o reordenar funcionalidades dentro de cada módulo sin cambiar el alcance (cláusula 2.2).

**Etapa 1**

- Clientes del gremio con alta validada por un asesor, número de cliente único, DNI, notas internas y migración de los datos existentes.
- Ingreso de trabajos por IMAP desde las casillas de Hostinger de cada sector, con control de duplicados. Alta manual desde mostrador.
- Revisión del archivo con IA, que sugiere "Archivo recibido" o "Archivo con error" y el operador confirma.
- Proceso productivo por sector con estados propios, pasos obligatorios, cotización antes de imprimir, "Seña recibida" antes de imprimir para clientes con seña (D-013), tablero, asignación de máquina y agrupación por material.
- Mails de remitentes que no son clientes: la orden queda en "Alta pendiente" hasta que el asesor aprueba el alta (D-014).
- Acceso a la app con código por email (D-016) y login del personal con roles owner, production y attention (D-017).
- Seguimiento automático en la app a partir de los estados de producción.
- PWA con acceso sin contraseña, órdenes con estado, medida, precio y hora estimada, reenvío de archivos y push. Email como respaldo.
- Panel de tiempos.
- Borrado automático de archivos de impresión a los 30 días de entregada la orden (D-015). Hoy son 15, con la conformidad de Ricardo (D-206).

**Etapa 2**

- Ayuda en la app (FAQ, precios, instructivos, horarios), con contenido editable por el cliente.
- Asistente en la app que responde solo con lo cargado, nunca promete ni modifica, y deriva. Usa IA local, con OpenAI de respaldo.
- Un único número de WhatsApp **exclusivo para reclamos y casos que requieran un asesor**.

**Etapa 3**

- Stock con variantes, multidepósito y transferencias.
- Productos compuestos (BOM) y unidades anidadas (unidad → caja → caja de cajas).
- POS de hasta 3 cajas con pagos mixtos.
- Facturación ARCA con interfaz validada con el cliente.
- Proveedores con dólar propio y compras.
- Cuentas corrientes, caja diaria y bancos con carga manual o importación.
- Roles y permisos.
- Dashboard.
- Migración desde Tango.

**Etapa 4**

- Tiendas propias en reemplazo de Tienda Nube.
- Conexión de las tiendas externas al stock central, si su tecnología lo permite.
- Pedidos centralizados.
- Puntos acreditados automáticamente desde la facturación, como medio de pago total o parcial.

### 2.3 Exclusiones (contrato 2.5 y 2.6)

- Integración bancaria automática (Interbanking u otras).
- Última milla (GPS y ruteo).
- Otros negocios del cliente: golf y souvenirs.
- Inedit y otros sistemas de terceros que no estén en el Anexo I.
- Equipamiento.
- Carga de datos más allá de la migración inicial.

### 2.4 Cambios de alcance (contrato, cláusula Novena)

- Los ajustes menores dentro de la etapa en curso no tienen costo.
- Lo nuevo o lo que cambia sustancialmente el esfuerzo se informa antes, con tiempo y costo, y se aprueba por escrito.
- Las ideas van a un listado de pendientes que se prioriza en la reunión semanal. Ver también el §7 de la actualización.

### 2.5 Infraestructura y costos recurrentes (contrato, cláusula Sexta)

- **Hosting**: el VPS de Hostinger que ya tiene contratado el cliente. No se usa un VPS de APOC. Si la IA local necesita más hardware, la ampliación la paga el cliente.
- **IA**: la IA local es la opción principal y OpenAI queda de respaldo ante fallas o picos (estimado USD 50–100/mes). Usar OpenAI para la revisión de archivos queda a definir con el cliente, porque sube el costo.
- **WhatsApp**: solo para reclamos. Meta le factura directo al cliente.
- **Mantenimiento**: USD 250/mes, opcional, después de la garantía.

## 3. Inconsistencias y puntos abiertos

Mientras un punto esté **Abierto**, no se implementa por suposición: se deja `TODO(spec): I-xx`.

| ID | Tema | Qué choca | Etapa | Estado |
| --- | --- | --- | --- | --- |
| I-01 | Retención de archivos | SPEC: 60 días después de la entrega. Actualización: 1 mes. Contrato: 30 días. Ninguno dice **desde qué evento** se cuentan (recepción, entrega o último cambio de estado). | E1 | Resuelto → D-015 |
| I-02 | Seña antes de imprimir (R-JOB-3) | R-JOB-3 bloquea `PRINTING`, pero en los estados nuevos ya no hay "Imprimiendo": de "Cotizado" se pasa a "Impreso". Si el bloqueo se pone al marcar "Impreso", ya es tarde porque el trabajo está impreso. Hay que definir dónde se frena (por ejemplo, que no aparezca como imprimible en el tablero hasta tener la seña). | E1 | Resuelto → D-013 |
| I-03 | Mail de un remitente desconocido | SPEC E1.1: crear un cliente provisorio "a verificar" y la orden. Actualización 2.1: solo se imprime a clientes dados de alta, y el alta la valida un asesor. Falta definir qué pasa con la orden mientras el alta está pendiente: si se crea bloqueada, se rechaza o se le responde al remitente con el link de alta. | E1 | Resuelto → D-014 |
| I-04 | OTP por teléfono | SPEC E1.5: OTP al email **o al teléfono**. Mandarlo al teléfono por SMS o WhatsApp tiene costo, y R-NOT-1 prohíbe el WhatsApp iniciado por el negocio. El contrato solo dice "acceso sin contraseña". | E1 | Resuelto → D-016 |
| I-05 | Puntos como medio de pago en el POS | Contrato E3: el POS acepta pagos mixtos **con puntos**. Pero el programa de puntos (acreditación y migración de saldos de Fidely) es de la E4. Falta definir si en la E3 los puntos se cobran contra los saldos de Fidely, o si el medio de pago queda preparado y se habilita en la E4. | E3 | Resuelto → D-018 |
| I-06 | Roles y permisos | Contrato: "usuarios con roles y permisos" figura en la E3. Pero la E1 necesita login de operadores y asesores (tablero y validación de altas), y el SPEC §10 los pone en el paso 2 de la E1. | E1 | Resuelto → D-017 |
| I-07 | Notificaciones opcionales | El SPEC lista `PRINTING` como push opcional, pero ya no existe "Imprimiendo". | E1 | Abierto. Propuesta: opcionales Archivo recibido, Cotizado, Seña recibida e Impreso; obligatorias Archivo con error y Terminado. |
| I-08 | Cantidad de tiendas propias (D6) | El SPEC habla de 4 marcas. El contrato dice "tiendas online propias" sin número, más las externas de Ricardo. | E4 | Abierto. No bloquea hasta la E4. |
| I-09 | Proveedor de IA para revisar archivos | El contrato dice que se define con el cliente. Formato, apertura, resolución y medidas se pueden chequear sin IA; la IA solo hace falta para leer las medidas escritas en texto libre en el mail. | E1 | Abierto. Propuesta técnica: chequeos deterministas y un LLM solo para extraer las medidas del cuerpo del mail. |
| I-10 | Máquinas por sector | El SPEC da 16 máquinas agrupadas: 4 plotters de "Sublimación + Calandrado", 7 de Gran Formato y 5 de "DTF / DTF UV". Pero hay 6 sectores: no dice qué máquinas son de Látex, cuáles de DTF y cuáles de DTF UV, ni si las calandras se cuentan como máquinas. | E1 | Abierto. El seed asume que una máquina puede atender varios sectores (Gran Formato también atiende Látex; DTF también atiende DTF UV) y usa nombres genéricos ("DTF 1"…). Pedir a Ricardo y a Verónica los nombres reales. |
| I-11 | Secuencia de estados por sector | Las secuencias sembradas salen de la actualización §2.4 y de D-013. Faltan las capturas del CRM de Runamatic por sector para confirmarlas, por ejemplo si toda la Sublimación pasa por calandra. | E1 | Abierto. Son configurables en `SectorStage`; se ajustan con las capturas. Sublimación resuelta en D-152 (sin calandra). |
| I-12 | Teléfonos fijos vs. celulares | En Argentina, "387 466-9944" puede ser un fijo o un celular escrito sin el 15. Si se guarda tal cual, el mismo celular cargado con y sin 15 queda como dos números, y no se reconoce al cliente cuando escribe por WhatsApp. | E1 | Abierto. Por defecto todo número argentino se guarda como celular `+549…` (D-025). Confirmar con Verónica que no se cargan fijos; si se cargan, quedan con el 9 de más. |
| I-13 | Agente conversacional con Paperclip (D-026) | (1) El contrato pone el asistente en la **E2** y solo **dentro de la app**; que el agente **responda mails** no está en el Anexo I. (2) Arrancarlo apenas esté el VPS adelanta la E2 antes de cerrar la E1 ("una etapa por vez"). (3) El contrato dice "IA local + OpenAI de respaldo" (D-006): falta definir si Paperclip es esa IA local o una plataforma aparte, y qué costo tiene. (4) Responder mails solo, sin un humano, choca con "el asistente nunca promete ni modifica nada" (actualización 2.7): hay que acotar qué puede contestar. | E2 | **Resuelto en D-028 y D-029** (Trip como referencia: Ollama `qwen3:8b` con OpenAI de respaldo, Paperclip para gobernar a los agentes). Queda ver si el VPS del cliente tiene margen para el modelo local. |
| I-14 | Mail de un cliente bloqueado | No está definido qué pasa si escribe a una casilla un cliente con estado "bloqueado". | E1 | Abierto. Por defecto no se crea la orden: el mail queda registrado en el log de ingesta como rechazado, para que atención lo vea. |
| I-15 | Mails sin archivo y respuestas en el mismo hilo (parte (a) actualizada por D-045: el mail sin archivo va a Conversaciones) | (a) La actualización 2.3 dice que si falta el adjunto la orden pasa a "Archivo con error", pero la 2.5 dice que una orden nunca nace de un "hola". (b) Si el cliente responde en el mismo hilo (por ejemplo para reenviar un archivo con error), no está definido si se suma a la orden existente o crea otra. | E1 | Abierto. Por defecto: (a) un mail sin adjuntos ni links de WeTransfer o Drive no crea orden y queda en el log como "sin archivo"; (b) cada mail con archivo crea su propia orden. |
| I-16 | Volver un paso atrás | Los pasos son obligatorios y no se pueden saltear, pero un operador puede equivocarse de botón (por ejemplo, marcar "Impreso" una orden que no imprimió). Hoy nadie puede deshacerlo; solo cancelar. | E1 | Abierto. Propuesta: que el dueño pueda volver una orden un paso atrás, con motivo obligatorio y registro en la auditoría. Confirmar con Verónica. |
| I-17 | Cómo obligar a mover las tarjetas (D-032) — **Resuelto en D-086**: el archivo se descarga en cualquier paso | Ezequiel pidió que los operadores **tengan que** mover la tarjeta para poder hacer su trabajo. Hoy nada impide imprimir sin tocar el tablero: el archivo llega por mail y el operador lo abre desde la casilla. | E1 | Abierto. Propuesta (ya dibujada en el tablero): el archivo para imprimir **solo se descarga desde la tarjeta**, y se libera cuando la orden está lista para imprimir (cotizada y, si corresponde, con seña). Para que funcione, los operadores no deberían tener acceso a las casillas de mail. Ampliada en D-042 para que el estado que ve el cliente sea el real. Confirmar con Verónica y Ricardo. |
| I-18 | Mensajería de la app de clientes (D-032) | La bandeja de Conversaciones del ERP toma el modelo de Krokanticas (lista, chat, asistente IA o asesor, etiquetas), pero el canal es la **app propia**, no WhatsApp. El contrato pone el asistente en la E2 y la E1 solo tiene seguimiento de pedidos. Falta definir si el chat libre con un asesor entra en la E2 o si en la E1 alcanza con los avisos de estado. | E2 | Abierto. La pantalla es solo visual. Los endpoints (equivalentes a `/api/chats`, `/api/messages`, `/api/send-message` y `/api/toggle-bot` de Krokanticas) se definen al arrancar la E2. **Canales**: la app y también el **mail** (D-041). |
| I-19 | Envío de trabajos desde la app (D-034) | La actualización §2.9 dice que la recepción de trabajos va por la app, y la §2.5 pide límites de acciones por cliente y evitar duplicados (el caso de los 17 pedidos repetidos por Telegram). No está definido cuántos envíos por día se permiten ni cómo se detecta un archivo repetido. | E1 | Abierto. Propuesta: la orden solo se crea con archivo, sector y medida; si el mismo archivo (mismo hash) ya está en un pedido abierto del cliente, se avisa en lugar de crear otro; tope configurable de envíos por hora. Confirmar con Verónica. |
| I-20 | VPS para la IA local (D-035) | El VPS del cliente tiene 4 vCPU y 15 GB de RAM. Trip calcula 8 vCPU para correr `qwen3:8b` en local (D-029). | E2 | **Resuelto en D-057**: con 4 vCPU alcanza para `qwen2.5:3b` (3 a 4 s por respuesta); no para `qwen3:8b`. Alcanza para la E1. Al arrancar la E2, medir la latencia del modelo en este VPS. Si no alcanza, el cliente amplía el plan (contrato) o se usa más OpenAI de respaldo. |
| I-21 | Casillas `cortes@` y `tpu@` (D-043) — **Resuelto en D-046**: `cortes@` es el Corte de Gran Formato y `tpu@` es TPU | En Hostinger existen las casillas `cortes@viavinilo.com` y `tpu@viavinilo.com`, pero el sistema tiene 6 sectores y ninguno es Cortes ni TPU. | E1 | Abierto. Preguntar a Ricardo y a Verónica si son sectores que reciben trabajos (y hay que sumarlos con su secuencia de estados) o casillas de otro uso. |
| I-22 | `dtf@` bloqueada para enviar (D-043) | Hostinger bloqueó el envío de `dtf@viavinilo.com` por "sending_spam". El sistema responde desde la casilla del sector (Reply-To, actualización §2.2), así que las respuestas de DTF no salen. | E1 | Abierto. El cliente tiene que pedirle a Hostinger que la desbloquee y revisar SPF, DKIM y DMARC de `viavinilo.com` (actualización §2.2). Mientras tanto, DTF puede responder desde otra casilla. **No depende de APOC ni frena la entrega (D-078).** |
| I-23 | Migración de clientes sin DNI ni email (D-048) — **Resuelto en D-049** | El alta exige DNI, email y teléfono (actualización §2.1, D-025), y el ingreso a la app necesita email (D-039). En el CSV de Runamatic solo 9 de 1790 tienen DNI y 380 tienen email. | E1 | Abierto. Propuesta: importar como **activos** a los "Cliente Registrado", y también a los que tengan email; marcar "datos a completar" a los que no tienen DNI y pedírselo en el primer ingreso o en el próximo pedido. Los contactos que no tienen email ni son "Cliente Registrado" no se importan como clientes: quedan para Conversaciones cuando escriban. Confirmar con Ezequiel. |
| I-24 | ¿El error de archivo es automático o lo confirma el operador? (D-050) | El contrato (E1.3) dice que la IA sugiere "Archivo con error" y el operador confirma. Ezequiel le dijo a Verónica que se mueve solo. | E1 | Parcial (D-065): automático solo con resolución menor a la mitad del mínimo, apagado por defecto; el resto es sugerencia. Falta confirmar ese límite. Propuesta: automático solo cuando el control es seguro (formato equivocado, resolución efectiva muy por debajo del mínimo); en los casos dudosos (por ejemplo, sospecha de imagen agrandada) se marca para revisar y confirma el operador. Confirmar con Ezequiel. |
| I-25 | Cómo se reconoce la seña (D-050) | "Cuando el cliente pase el comprobante, pasa a Seña recibida": falta definir si alcanza con que mande una imagen o si alguien la verifica. | E1 | Abierto. Propuesta: el asesor ve el comprobante en Conversaciones y toca "Seña recibida" (un clic, queda auditado). La lectura automática del monto queda para después. |
| I-26 | Tableros que faltan (D-050) | Ezequiel listó 6 tableros (Calandra, DTF, DTF UV, Gran Formato, Látex y Sublimación). Verónica nombró además TPU y Embroidery, y el Corte con su casilla `cortes@`. | E1 | **Resuelto en D-082** (definido el 24/11): Gran Formato con Látex, Ecosolvente, UV rollo a rollo, UV rígidos y Cortes; DTF Textil, DTF UV y TPU; sin Embroidery. |
| I-27 | Seña por servicio en la Ayuda de la app (D-053) | Los agentes de Runamatic no coinciden: los de sector piden 50% siempre; el agente "SISTEMA NUEVO" la pide según metros (DTF Textil, Sublimación y Calandra desde 10 m; DTF UV desde 3 m; TPU siempre). La Ayuda muestra la del agente más nuevo. | E1 | Abierto. Confirmar con Verónica y corregir `apps/pwa/app/(app)/ayuda/content.ts`. |
| I-28 | Opciones de impresión de cada tablero (D-095, D-108) | El catálogo ya está cargado con los Excel de Ricardo del 25/11 (DTF Textil, DTF UV, Calandrado y Sublimación, con SKU de Tango y anchos). Los códigos cortos (`SET`, `COOL` los dio Ricardo; el resto, como `GLI` o `TROP`, los propuse yo) faltan confirmar. Lonas y vinilos de Látex, Ecosolvente y UV rollo a rollo cargados el 26/11 (D-117). UV rígidos cargado el 27/11 (D-118). Cortes vino sin materiales (I-31) y falta TPU. | E1 | Abierto. Confirmar los códigos con Ricardo y cargar los tableros que faltan. |
| I-30 | SKU de Tango y anchos útiles de Gran Formato (D-117) | El Excel de lonas y vinilos vino sin código de Tango ni ancho útil, y con varios anchos de rollo por material. Los códigos cortos (`JBB`, `L13B`…) los propuse yo. También asumí que "Ecosolvente gran formato" es la máquina ancha del tablero Ecosolvente. | E1 | Abierto. Pedirle a Ricardo los SKU y confirmar los códigos. |
| I-31 | UV rígidos y Cortes (D-118) | El Excel de UV rígido vino sin SKU de Tango; los códigos cortos (`CORR22`, `AI15`, `PVC10`…) los propuse yo y pasé las placas de mm a cm (610x1220 → 61x122). El Excel de Cortes vino sin materiales, solo con dos medidas de cobro ("0,6 lineal" y "metro 2"): no cargué opciones. | E1 | Abierto. Pedirle a Ricardo los SKU, confirmar los códigos y preguntarle si Cortes necesita opciones o si esas medidas son para el precio. |
| I-32 | WhatsApp y teléfono de cada sucursal (D-119) | Hacen falta para decirle al cliente a quién recurrir cuando ya no puede cancelar. Por ahora hay números inventados (387 000-0001 y 387 000-0002), por pedido de Ezequiel. | E1 | Abierto. El dueño carga los reales en Configuración → Avisos. Hasta entonces, el cliente ve números que no existen. |
| I-33 | Instructivos con foto en baja resolución (D-135) | Las fotos de la web de Via Vinilo se ven a 534 × 700 px. Las de condiciones y requisitos se rehicieron en alta resolución; quedan las que tienen dibujos o ejemplos (DTF Textil, DTF UV, área útil, Látex, troquelado, cortes y envío en general). | E1 | Abierto. Pedirle a Verónica los originales de esas, y que revise las fichas nuevas. |
| I-34 | Alta desde la app con un email ajeno (D-137) | La pantalla "Pedí tu alta" no confirma que el email sea de quien lo escribe. Si alguien pide el alta con el email de otra persona y el asesor la rechaza, ese email queda **bloqueado** (D-054): los pedidos por mail de su dueño real se rechazan. También puede ocupar un CUIT. | E1 | Abierto. Opciones: confirmar el email con un link antes de crear el alta, o que rechazar un alta pedida desde la app la borre en vez de bloquear el email. Decidir con Ezequiel. |
| I-35 | Metros del cupo de urgencia (D-151) | El cupo de urgencia es en metros por día, pero no está definido cómo se miden: metros lineales del rollo (largo × copias) en DTF o Calandra, o m² en UV rígido y Corte. Tampoco qué pasa si el pedido no trae medida. | E1 | Resuelto → D-151 (metros lineales: largo × copias, todos los cm suman; sin medida en mail deriva a asesor) |
| I-36 | Hora de corte de la urgencia (D-151) | "Sale en el día": no está dicho hasta qué hora se acepta una urgencia ni si los sábados cuentan. | E1 | Resuelto → D-151 (cupo medido en curso hasta pasar a Listo para retirar + ventana horaria configurable para clientes; el equipo solo respeta el cupo de metros) |
| I-37 | Cupo de urgencia global o por tablero (D-151) | Verónica habló de 20 m por día en general, pero las 2 h de impresión son de una máquina: no está claro si es un cupo para todo o uno por tablero. | E1 | Resuelto → D-151 (global para todo el taller) |
| I-29 | Numeración del código por tela (D-109, D-110) | En la imagen de Ricardo SET-0003 y COOL-0003 tienen el mismo número: parece una numeración aparte por tela, de 4 dígitos. Hoy el código usa el número del pedido (SET-000002 = VV-000002). | E1 | Abierto. Confirmar con Ricardo antes de cambiarlo. |
| I-38 | Aviso de "listo" en pedidos con envío (D-162) | Un pedido marcado para envío igual recibe el aviso "listo para retirar en {sucursal}" y la app le muestra dónde retirarlo. El cliente no elige envío en la app. Falta definir qué aviso corresponde y si el envío tiene costo o datos (dirección, transporte). | E1 | Abierto. Consultar con Ezequiel. |
| I-39 | Archivo o medida nueva sobre un pedido descargado o preparado (D-168) | Si el cliente manda otro archivo (clip del chat o mail) o una medida nueva cuando el taller ya descargó o preparó el pedido, se suma al pedido sin moverlo de paso. El taller podría cotizar con la hoja vieja. Falta decidir si vuelve solo a «Archivo recibido» para descargarlo de nuevo o si alcanza con marcarlo en la tarjeta. | E1 | **Resuelto el 09/12** (D-171): otro archivo es otro pedido. |
| I-40 | Alto y largo sin ancho (D-200) | En «80 cm de alto x 200 cm de largo» el cliente no dice cuál es el ancho. Hoy manda el orden escrito: 80 × 200, y en «4 cm de largo y 1 cm de alto» (stickers) es 4 × 1. Falta definir si el largo es siempre el largo del rollo. | E1 | Abierto. Consultar con Ezequiel. |
| I-41 | Días que se guardan los archivos (D-206) | El contrato dice 30 días desde la entrega. Ezequiel definió 15 el 30/12 porque el disco se llenó. | E1 | Resuelto → D-206 (Ricardo aceptó los 15 días; lo informó Ezequiel el 30/12) |

## 4. Bitácora de decisiones

Formato: ID · fecha · fuente · decisión · por qué · impacto en documentos o código.

### D-001 · 17/11/2026 · Ezequiel (chat de desarrollo)
- **Decisión**: la propuesta comercial en PDF del 16/11 queda obsoleta. Para etapas y plazos prevalece lo definido en desarrollo. La "Opción 3" de pago de la propuesta no importa.
- **Por qué**: después de la llamada del 17/11 cambió el alcance (E2 rediseñada, estados por sector, etc.).
- **Impacto**: la propuesta no se usa como fuente.

### D-002 · 17/11/2026 · Ezequiel
- **Decisión**: la socia y contraparte es **Verónica** Rabadan Martín. La propuesta decía "Eliana" por error.
- **Impacto**: en UI, demos y documentos se usa "Verónica".

### D-003 · 18/11/2026 · Contrato
- **Decisión**: las 4 etapas, los valores, los plazos y el orden del §2.1. La E1 arranca el 23/11/2026.
- **Por qué**: ver la columna "Por qué" del §2.1. La razón del contrato es la dependencia: el seguimiento del cliente sale de la producción (cláusula 2.3).
- **Impacto**: reemplaza el §2 del SPEC (2 + 2 + 3 + 3 semanas con otro contenido en la E2) y la propuesta (5 etapas en el texto, 4 en la tabla).

### D-004 · 18/11/2026 · Contrato
- **Decisión**: la Etapa 2 es autoservicio y ayuda en la app más un canal de reclamos. **No hay agente de IA en WhatsApp.** WhatsApp es un solo número, solo para reclamos y casos que requieran un asesor, y no se usa para notificaciones ni para atención general.
- **Por qué**: Verónica no acepta el costo de las plantillas pagas ("USD 200 en menos de 10 días"). El bot actual "se toma atribuciones". La app es el centro del sistema.
- **Impacto**: quedan obsoletos el §5 E2.3 del SPEC (agente con tools), los criterios de aceptación de la E2 (menos del 10% de derivaciones), R-BOT-1 y la fila "OpenAI · E2 · agente" del §8. El modelo `Conversation`/`Message` sigue sirviendo para el canal de reclamos. Ajusta la actualización 2.7: WhatsApp ya no cubre "soporte y postventa" general, solo reclamos y casos que necesitan asesor.

### D-005 · 18/11/2026 · Contrato
- **Decisión**: el asistente dentro de la app **está incluido** en la E2. Antes estaba como "opcional, a confirmar" en la actualización 2.7.
- **Impacto**: hay que planificarlo en la E2 con IA local y OpenAI de respaldo, con un alcance cerrado a la información cargada.

### D-006 · 18/11/2026 · Contrato
- **Decisión**: IA local como principal y OpenAI como respaldo.
- **Impacto**: reemplaza la decisión D2 del SPEC (OpenAI tool-calling como única opción). Hay que diseñar una capa de proveedor de IA intercambiable (local y OpenAI) con fallback y log de uso para controlar el costo.

### D-007 · 18/11/2026 · Contrato
- **Decisión**: el sistema se aloja en el VPS de Hostinger del cliente.
- **Por qué**: ya lo tienen pagado, y el contrato deja los costos de servidor a cargo del cliente.
- **Impacto**: cierra la evaluación de la actualización 2.11. El deploy y la infraestructura apuntan a ese VPS; el D1 del SPEC decía "VPS propio". El costo de hosting de $28.500/mes del SPEC §7 ya no aplica como costo de APOC.

### D-008 · 18/11/2026 · Contrato
- **Decisión**: la integración bancaria automática (Interbanking) queda excluida. Los bancos se manejan con carga manual o importación de movimientos.
- **Impacto**: cierra el "a evaluar" de la actualización 2.8. Si el cliente la quiere, se cotiza aparte.

### D-009 · 18/11/2026 · Contrato
- **Decisión**: el pedido de impresión por la web (SPEC E4.1) **no está en el alcance**. Los trabajos de impresión entran por mail o mostrador y se siguen en la app; la web es solo para comprar insumos.
- **Impacto**: confirma la actualización 2.9. `source=web` en `JobOrder` puede quedar en el enum, pero no hay flujo web en la E4.

### D-010 · 18/11/2026 · Contrato
- **Decisión**: el chat interno entre el cliente y el negocio dentro de la app **no está en el contrato**.
- **Impacto**: pasa al backlog como `cambio-grande` (actualización 2.7 y §7). No se implementa sin la priorización de Ezequiel.

### D-011 · 18/11/2026 · Contrato
- **Decisión**: la razón social es **Viaprint S.R.L.**; el nombre de fantasía es "Via Vinilo".
- **Impacto**: la facturación ARCA (E3) y los textos legales usan la razón social. La marca y la app usan "Via Vinilo".

### D-012 · 18/11/2026 · Actualización 17/11
- **Decisión**: el volumen de referencia es de ~2.100 mensajes por día, no los 1.600 del SPEC.
- **Impacto**: las pruebas de carga y los dimensionamientos usan 2.100.

### D-013 · 18/11/2026 · Ezequiel · resuelve I-02
- **Decisión**: se agrega el estado **"Seña recibida"** entre "Cotizado" e "Impreso". La secuencia queda: Archivo recibido → Cotizado → **Seña recibida** → Impreso → (En proceso de calandra) → Terminado → Entregado.
  - Es obligatorio para las órdenes con `depositRequired` (clientes nuevos). No se puede marcar "Impreso" sin pasar por él; el rol owner puede forzarlo, y queda en auditoría.
  - Para los clientes habituales, que pagan al retirar, no aplica y se pasa de "Cotizado" a "Impreso". *Interpretación de desarrollo: confirmar con Ezequiel si se quiere el paso para todos.*
- **Por qué**: lo que dijo Verónica. Cuando el cliente ve un estado de "en impresión", sale a buscar el trabajo aunque todavía no esté listo. Frenar en "Impreso" llega tarde, porque el trabajo ya está impreso. "Seña recibida" es un estado claro para el cliente, que no sugiere que el trabajo está listo, y deja el control del pago antes de imprimir.
- **Impacto**: R-JOB-3 se reinterpreta así: "una orden con `depositRequired` no puede pasar de Cotizado a Impreso sin pasar por Seña recibida". El test se llama `R-JOB-3: ...` y cubre ese caso. Ajusta el §2.4 de la actualización y el E1.2 del SPEC.

### D-014 · 18/11/2026 · Ezequiel · resuelve I-03
- **Decisión**: cuando entra un mail de un remitente que no es cliente activo, **se crea la orden bloqueada** en un estado "Alta pendiente". Al remitente se le responde por mail con el link para darse de alta en la app. Cuando el asesor aprueba el alta, la orden se libera a "Archivo recibido" y sigue el flujo normal.
- **Por qué**: solo se imprime a clientes del gremio dados de alta (actualización 2.1), pero no queremos perder el trabajo ni obligar a reenviar el mail, porque "los clientes vienen quemados".
- **Impacto**: reemplaza el "Customer provisorio a verificar" del SPEC E1.1. El Customer se crea con `status = pendiente`. La orden bloqueada no aparece en el tablero de producción, sino en una bandeja de altas pendientes para el asesor. Se mantiene la idempotencia por Message-ID.

### D-015 · 18/11/2026 · Ezequiel · resuelve I-01
- **Cambiado por D-206**: hoy son 15 días.
- **Decisión**: los archivos de impresión se borran **a los 30 días de entregada la orden**. Las órdenes que no se entregaron no se borran.
- **Por qué**: se guardan solo para reclamos, y los reclamos empiezan desde la entrega.
- **Impacto**: job programado diario sobre `JobFile` de órdenes con `DELIVERED` hace más de 30 días. Se borra el archivo del storage y queda el registro con marca de borrado. Reemplaza los 60 días del SPEC §7.

### D-016 · 18/11/2026 · Ezequiel · resuelve I-04
- **Decisión**: el código de acceso a la app se manda **solo por email**.
- **Por qué**: el email es gratis; el SMS y el WhatsApp tienen costo, y R-NOT-1 prohíbe el WhatsApp iniciado por el negocio.
- **Impacto**: reemplaza "OTP al email o al teléfono" del SPEC E1.5 y de `CustomerAppAccount`. El teléfono sigue en la ficha para identificar al cliente, no para el login.

### D-017 · 18/11/2026 · Ezequiel · resuelve I-06
- **Decisión**: en la E1 hay login del personal con **tres roles fijos**: owner, production y attention. La gestión completa de roles y permisos va en la E3, como dice el contrato.
- **Por qué**: en la E1 los operadores tienen que entrar al tablero y los asesores tienen que validar altas, y cada acción tiene que quedar a nombre de una persona (auditoría y `JobEvent.userId`).
- **Impacto**: el paso 2 del plan de la E1 (SPEC §10) usa estos roles. production se limita a su(s) sector(es).

### D-018 · 18/11/2026 · Ezequiel · resuelve I-05
- **Decisión**: en la E3 el medio de pago "puntos" queda **preparado pero apagado** en el POS. Se activa en la E4, junto con la migración de los saldos de Fidely y la acreditación automática.
- **Por qué**: el programa de puntos es de la E4, y habilitar el cobro sin saldos ni reglas abriría la puerta a errores.
- **Impacto**: en la E3, el modelo `Payment` admite el tipo `points`, con un flag de configuración desactivado.

### D-019 · 18/11/2026 · Cliente (grupo de WhatsApp) · branding
- **Decisión**: los colores del sistema salen **del logo de Via Vinilo**, que usa diferentes tonos de azul. Aplican al backoffice interno y a la app de clientes por igual. El cliente manda el logo en PDF vectorial (en curvas).
- **Por qué**: al cliente le gustan esos colores y "transmiten lo que queremos transmitir". El PDF mantiene la calidad y no se deforma.
- **Impacto**: cuando llegue el logo, se extraen los códigos de color y se arma una sola paleta (tokens en `packages/ui`) que comparten `apps/web` y `apps/pwa`. Los íconos y el manifest de la PWA salen del mismo PDF. Hasta entonces se usa una paleta provisoria de azules, marcada como `TODO(spec): branding`.

### D-020 · 18/11/2026 · Cliente (grupo de WhatsApp) · comunicación
- **Decisión**: con el cliente se habla en español, sin anglicismos: "marca" o "identidad visual" en lugar de "branding", "panel" en lugar de "dashboard", etc.
- **Por qué**: el contacto es español y lo pidió explícitamente ("los españoles no hablamos spanglish").
- **Impacto**: aplica a mensajes, demos y textos que vea el cliente. Los textos de la app para los clientes finales siguen en español rioplatense (vos), según CLAUDE.md.

### D-021 · 18/11/2026 · Cliente (logo) + desarrollo · paleta de colores
- **Decisión**: la paleta del sistema sale de los colores vectoriales del logo (`docs/marca/logos-via-vinilo.pdf`):
  - **brand**: cian del logotipo `#00AEEF`.
  - **navy**: azul marino del isotipo `#090F38`.
  - De soporte: **neutral** (gris frío desaturado), **accent** (magenta `#EC008C` de las gotas de tinta de la mascota), **success**, **warning** y **danger**.
  - Cada color tiene una escala 50–950 en OKLCH, generada por `packages/ui/scripts/generate-palette.mjs` en `packages/ui/src/palette.ts`. Los dos colores exactos del logo quedan como `logo.cyan` y `logo.navy`.
  - Usos principales: acciones con `brand-600` y texto blanco; links con `brand-700`; marco del ERP con el marino del logo; textos con `neutral-900` y `neutral-600`.
- **Por qué**:
  - El cian del logo contra blanco tiene un contraste de 2,5:1, así que no sirve para texto ni para botones con texto blanco. Por eso las acciones usan tonos más oscuros del mismo matiz.
  - La herramienta de paletas (ui-color-palette) daba tonos claros muy saturados (`#A4FFFF`) que no sirven de fondo, y su ajuste de saturación no se aplicaba en el extremo claro. Por eso se generó con un script propio, reproducible.
- **Impacto**: `tokens.test.ts` exige contraste WCAG AA (4,5:1) en todos los pares de texto sobre fondo que usa la UI. Para cambiar un color se edita el script y se regenera; no se edita `palette.ts` a mano.

### D-022 · 18/11/2026 · Cliente (grupo de WhatsApp) · qué logo va en cada app
- **Decisión**:
  - **App de clientes (PWA)**: el logo con la **mascota** (`apps/pwa/public/logo-mascota.svg`). El ícono para instalar la app es la mascota sola (`apps/pwa/public/icons/`).
  - **ERP / backoffice**: el logo con el **isotipo** (`apps/web/public/logo-isotipo.svg`).
  - El logo de solo texto (`docs/marca/logo-texto.svg`) queda sin uso asignado; candidato para los mails.
- **Por qué**: según el cliente, el de la mascota es "más humanizado" para los clientes, y el del isotipo es el adecuado para lo administrativo.
- **Impacto**: los SVG se extrajeron del PDF vectorial y se guardan también en `docs/marca/`.
- **Actualización 18/11, 11:40 (grupo de WhatsApp)**: el cliente va a mandar **otra versión de la mascota, con vinilos en los brazos**. Ezequiel respondió que "calcula" que va para la app de clientes. *Todavía no es definitivo.* Cuando llegue, se confirma con el cliente y, si va en la PWA, reemplaza a `logo-mascota.svg` y a los íconos de instalación. Ver pendientes en el §5. **Resuelto en D-031.**

### D-023 · 18/11/2026 · Desarrollo · base técnica del monorepo (paso 1 del SPEC §10)
- **Decisión**:
  - **Versiones**: pnpm 11 y Node ≥ 22.12; NestJS 11, Prisma 6, Next.js 15, React 19, BullMQ 5, zod 4, Vitest 3 y ESLint 9.
  - **Paquetes compartidos**: `contracts` y `ui` se compilan a `dist` (CommonJS) para que los usen NestJS y Next.js sin configuración extra.
  - **Estados**: viven en `@viavinilo/contracts` (`JOB_STATUSES`, textos para el cliente y secuencias por sector). Un test verifica que coincidan con el enum de Prisma.
  - **Máquinas**: una máquina puede atender más de un sector (tabla `MachineSector`), por I-10.
  - **Migración**: la inicial se generó con `prisma migrate diff` y se prueba aplicándola sobre un Postgres en memoria (PGlite) en `migrations.test.ts`, sin necesitar Docker.
- **Por qué**: en la PC de desarrollo no hay Docker. Así los tests de base de datos corren en cualquier lado y la migración se prueba sobre Postgres real.
- **Impacto**: para correr la API y el seed hace falta un Postgres (`docker compose up -d` o el Postgres 16 local) con el `DATABASE_URL` del `.env`. Pendiente de configurar: el `prisma.config.ts` antes de pasar a Prisma 7, y los puertos por entorno, porque en la PC de Ezequiel el 3001 y el 3002 ya los usan otros proyectos.

### D-024 · 18/11/2026 · Desarrollo · login del personal (paso 2 del SPEC §10)
- **Decisión**:
  - **Login**: el personal entra con email y contraseña (`POST /auth/login`) y recibe un token JWT que dura 12 horas, una jornada del taller. Se manda como `Authorization: Bearer`.
  - **Contraseñas**: se guardan con scrypt, que viene con Node y no necesita dependencias nativas, y tienen mínimo 10 caracteres.
  - **Usuario y roles al día**: en cada pedido se relee el usuario. Si lo desactivan o le cambian los roles, aplica al instante, sin esperar a que venza el token.
  - **Roles (D-017)**: todas las rutas exigen login salvo `/health` y el login. `@Roles(...)` limita por rol y OWNER siempre pasa.
  - **Intentos**: el login acepta 5 intentos por minuto por IP. Con email inexistente, contraseña mal o usuario inactivo responde lo mismo, para no revelar qué emails existen.
  - **Usuario inicial**: el dueño lo crea el seed desde `SEED_OWNER_EMAIL` y `SEED_OWNER_PASSWORD`. Si ya existe, no le pisa la contraseña.
- **Por qué**: el SPEC §7 pide contraseñas hasheadas, rate limit y auditoría. La E1 necesita login de operadores y asesores antes de la gestión completa de usuarios de la E3 (D-017).
- **Impacto**: hace falta `JWT_SECRET` en el entorno (ver `.env.example`). La pantalla de login del backoffice y el alta y edición de usuarios desde la UI quedan para un paso siguiente; por ahora los usuarios se crean con el seed o directo en la base.

### D-025 · 18/11/2026 · Desarrollo · reglas de clientes (paso 2 del SPEC §10)
- **Decisión**:
  - **Alta desde el backoffice**: la hace un asesor (ATTENTION u OWNER), así que el cliente queda **activo** y aprobado por ese asesor. Exige nombre, apellido, DNI, al menos un email y al menos un teléfono (actualización §2.1).
  - **Alta pendiente** (de un mail o de la app, D-014): el asesor la aprueba con `POST /customers/:id/approve`, que exige esos mismos datos mínimos y responde qué falta.
  - **Únicos**: DNI, cada email y cada teléfono son únicos entre clientes, y el error dice cuál choca.
  - **Normalización** (`@viavinilo/contracts`): emails en minúsculas; DNI solo con dígitos; teléfonos en E.164, con todo número argentino en la forma de celular `+549…` (I-12).
  - **Búsqueda**: nombre y apellido sin importar tildes, mayúsculas ni orden (columna `searchText`); número de cliente; DNI; email y teléfono.
  - **Permisos**: todo el personal consulta. Atención y el dueño cargan, editan, aprueban, bloquean (con motivo) y desbloquean. Solo el dueño da de baja.
  - **Baja**: es lógica (`deletedAt`). Se borran los emails y teléfonos para que se puedan volver a usar en otra alta, y quedan guardados en la auditoría.
  - **Mínimos de un cliente activo**: no puede quedarse sin email ni sin teléfono.
  - **Auditoría**: todo cambio (alta, edición, aprobación, bloqueo, baja, contactos) queda en `AuditLog` con quién lo hizo.
- **Por qué**: actualización §2.1 (alta obligatoria validada por asesor, DNI como clave, notas internas) y "los clientes vienen quemados de pasar sus datos": la búsqueda tiene que encontrarlos aunque escriban distinto.
- **Impacto**: migración `20261118120000_customer_search_text`. **Todo código que cree o edite clientes** (el worker de mails, la app y la migración desde Tango) tiene que completar `searchText` con `customerSearchText()`.

### D-026 · 18/11/2026 · Ezequiel (chat de desarrollo) · alcance de la fase y agente conversacional
- **Decisión**:
  - **Ritmo**: no se construye toda la Etapa 1 de una. Hay que acompañar el proceso de producción real de cada sector, así que por ahora se avanza con la **ingesta de mails (paso 3)** contra MailHog y después se adapta a Hostinger.
  - **Próximo paso**: cuando esté el VPS, se sube lo hecho y se empieza con el **agente conversacional en Paperclip, con OpenAI de respaldo**. El agente respondería a los clientes por la app (de forma conversacional) **y a los mails**.
- **Por qué**: el proceso evolutivo y de producción de cada sector todavía se está relevando; las capturas de Runamatic y las máquinas reales siguen pendientes (I-10, I-11).
- **Impacto**: lo del agente tiene **puntos abiertos (I-13)** contra el contrato y la actualización. No se programa nada del agente hasta resolverlos.

### D-027 · 18/11/2026 · Desarrollo · ingesta de mails (paso 3 del SPEC §10)
- **Decisión**:
  - **Núcleo único** (`apps/worker/src/mail/ingest.ts`) con dos fuentes intercambiables según `MAIL_SOURCE`:
    - **imap**: Hostinger, una casilla por sector. Lee en modo solo lectura: no marca los mails como leídos, así el personal los sigue viendo igual durante la transición.
    - **mailhog**: desarrollo. MailHog **no tiene IMAP**, así que se lee por su API web, se rutea por destinatario y se borra el mail leído.
  - **Lectura**: cada 60 s con un job programado de BullMQ.
  - **IMAP**: guarda el último UID por casilla (`MailboxState`). **La primera conexión arranca desde ahora** y no importa el historial (si no, entrarían años de mails como órdenes). Si el servidor renumera la casilla (cambia el UIDVALIDITY), se retoma desde ahora y queda anotado.
  - **Deduplicación** por Message-ID **y sector**: un mail con copia a dos casillas crea una orden en cada una. Si el mail no trae Message-ID, se usa un hash del contenido.
  - **Cliente**: se identifica por el email del remitente (cualquiera de sus emails).
    - Activo → orden en "Archivo recibido".
    - Sin alta → cliente pendiente + orden en "Alta pendiente" + mail con el link de alta, como máximo uno por día (D-014). Las respuestas a ese mail vuelven a la casilla del sector (Reply-To, actualización §2.2).
    - Bloqueado → no hay orden (I-14).
  - **Un mail con varios adjuntos = una orden con varios archivos.** Se descartan los logos incrustados de la firma. Los archivos van a disco (`STORAGE_DIR`) antes de crear la orden, con clave estable por mail.
  - **Del cuerpo** se guardan el asunto, el texto (hasta 4.000 caracteres), las medidas declaradas (por ejemplo "1,20 x 0,80 m" → 120 × 80 cm) y los links de WeTransfer, Drive o Dropbox, sin descargarlos.
  - **No crean orden**: los mails sin adjuntos ni links (I-15) y las respuestas automáticas o rebotes.
  - **Log**: cada mail procesado queda en `MailIngestLog` con su resultado, para auditar que no se pierda ninguno (actualización §2.2). `MailboxState.lastMessageAt` queda listo para la alerta de "casilla sin mails en X horas", que todavía no está programada.
- **Por qué**: SPEC E1.1 y su criterio de aceptación (400 órdenes por día sin duplicar ni perder mails), actualización §2.2 y D-014.
- **Impacto**: migración `20261118150000_mail_ingest`. El worker usa el cliente de Prisma generado desde `apps/api/prisma/schema.prisma`. **No probado contra un servidor IMAP real ni con Redis**: la lectura IMAP se probó con una casilla simulada. Hace falta el acceso a Hostinger para probarla de punta a punta.

### D-028 · 18/11/2026 · Ezequiel (chat de desarrollo) · agente conversacional · resuelve I-13
- **Decisión**:
  1. **Canales**: el agente responde a los clientes **en la app y también por mail**. Se toma como **ajuste menor sin costo** (contrato, cláusula 9.1); no se le plantea al cliente como algo adicional.
  2. **Orden de etapas**: **primero se cierra la Etapa 1 y después se arranca la 2.** La única excepción es si el agente hace falta para entregar la E1, para poder cobrarla o para que Ezequiel vea resultados antes.
  3. **Tecnología**:
     - **Paperclip** es la plataforma que coordina al agente. Es la que APOC ya usa en otros desarrollos (Ezequiel mencionó "Gemi" y el de Automatía, a verificar con las carpetas que va a pasar).
     - El modelo es una **IA local gratuita** (Llama u otra similar), con **OpenAI de respaldo**. Es coherente con el contrato (D-006).
  4. **Alcance**: el agente responde solo, **sin revisión humana**, únicamente con información que está en el sistema:
     - dónde está mi pedido y en qué estado;
     - cuánto falta para la entrega;
     - si ya se imprimió;
     - si recibieron el archivo;
     - las preguntas frecuentes cargadas (precios, horarios, cómo enviar archivos).
     Todo lo demás lo deriva a un asesor, y nunca promete ni modifica nada (actualización 2.7).
- **Por qué**: lo que más mensajes genera son justamente esas consultas de estado (el 70–90%, SPEC §1), y todas se responden con datos del sistema. Lo que no está en el sistema es donde el bot actual "se toma atribuciones".
- **Impacto**:
  - "Cuánto falta" necesita que la E1 complete `estimatedReadyAt` en las órdenes. Sin ese dato el agente tiene que decir que no lo sabe y derivar.
  - Los mails que hoy no crean orden porque no traen archivo (I-15, `SKIPPED_NO_FILES`) son justamente las consultas que el agente va a contestar en la E2. Ya quedan registrados en `MailIngestLog`.
  - Las respuestas por mail salen por SMTP con Reply-To a la casilla del sector, igual que el mail de alta (D-027).
  - Hay que definir al arrancar la E2: qué modelo local se usa y si entra en el VPS de Hostinger del cliente (si hace falta más servidor, lo paga el cliente, según el contrato). Ver D-029.

### D-029 · 19/11/2026 · Ezequiel + desarrollo · Trip como referencia del agente (verificación de D-028)
- **Decisión**: el agente de Via Vinilo se arma **como el de Trip** (`Apoc Automation Clientes/Trip`), que es el desarrollo de APOC con IA local. Elevatex y GEMI se revisaron y no aplican (ver más abajo).
- **Cómo está armado en Trip** (verificado en el código):
  - **El agente que atiende clientes es código propio dentro de la API** (`apps/api/src/mensajeria/agente.ts`), no corre dentro de Paperclip:
    - junta los mensajes que el cliente manda seguidos (unos 3,5 s);
    - arma el contexto con la ficha del cliente y el catálogo vigente, que sale del sistema;
    - llama al modelo con **herramientas que leen la base** (paquetes, salidas, guardar datos, pasar a un vendedor);
    - si no sabe algo, deriva y se apaga en esa conversación.
  - **Modelos**: Ollama local (`qwen3:8b` para responder y `qwen3:1.7b` para clasificar) y, si falla o tarda (90 s), **OpenAI por API** (`gpt-4.1-mini` por defecto). Se cambian desde el sistema sin tocar código (`apps/api/src/config/claves.ts`, clave `agente.modelo`).
  - **Paperclip va al lado, como "gobierno de los agentes"** (`docs/plan-implementacion.md` §9): presupuesto de gasto por agente (tope de OpenAI), aprobación humana para acciones sensibles, auditoría y un "Builder" con Claude Code. El plan prevé que, si Paperclip no sostiene la velocidad de un chat, el mensaje vaya directo al agente y Paperclip quede para presupuestos y auditoría.
  - **Infraestructura**: Ollama y Paperclip corren en un proyecto Docker aparte (`infra/agente/docker-compose.yml`), con Paperclip con su propia base Postgres. Ollama tiene tope de 6 vCPU y 12 GB y prioridad baja, para que una ráfaga de mensajes no ponga lento el sistema. El plan estima unos 6 GB para Ollama y 3 GB para Paperclip.
  - **Control desde el sistema**:
    - el agente arranca **apagado** y tiene interruptor general;
    - números de prueba;
    - editor del prompt con versiones y vuelta atrás;
    - conversación de prueba que no manda nada;
    - registro de cada respuesta (proveedor, modelo, tiempo, tokens).
- **Qué se reusa para Via Vinilo**:
  - El enrutador Ollama → OpenAI, el registro de respuestas, el editor de prompt y la conversación de prueba.
  - El patrón de herramientas que leen la base. Para Via Vinilo serían: estado de mis órdenes, cuánto falta, preguntas frecuentes, precios por sistema y pasar a un asesor (D-028).
  - **Lo nuevo**: el canal de mail (Trip solo tiene WhatsApp, Instagram y Facebook) y el canal de la app.
- **Elevatex y GEMI**:
  - En **Elevatex**, Paperclip es un orquestador **interno**: sus agentes corren con Claude Code (`adapterType: 'claude_local'`), trabajan por tareas asincrónicas y tienen la regla "No envías nada"; una persona aprueba todo lo que sale.
  - **GEMI** atiende clientes por WhatsApp con un núcleo conversacional propio (Kapso) y Claude por API, **sin Paperclip**.
  - Ninguno de los dos usa modelos locales.
- **Por qué**: Trip ya resolvió el mismo problema (IA local gratuita, OpenAI de respaldo, solo datos del sistema, Paperclip para gobernar), con el mismo stack que Via Vinilo (NestJS + Prisma). Reusarlo baja el riesgo y el tiempo de la E2.
- **Impacto**:
  - **Pendiente nuevo**: ver el plan del VPS de Hostinger del cliente. Trip calcula 8 vCPU, con unos 6 GB solo para el modelo local. Si no alcanza, la ampliación la paga el cliente, según el contrato.
  - Para atender clientes reales hace falta una **cuenta de API** de OpenAI, no una suscripción (en GEMI hubo que cambiarla por eso).
  - Nada de esto se programa antes de cerrar la E1 (D-028).

### D-030 · 19/11/2026 · Desarrollo · tablero de producción (paso 4 del SPEC §10)
- **Decisión**:
  - **Reglas de cambio de estado** (`packages/contracts/src/transitions.ts`): funciones puras que usan la API para validar y el tablero para mostrar solo los botones posibles.
    - Se avanza **de a un paso** según la secuencia del sector (`SectorStage`). Saltear da error: "los pasos no se pueden saltear" (actualización §2.4).
    - **"Seña recibida"** solo aplica si la orden la requiere; si no, de Cotizado se pasa a Impreso (D-013).
    - **R-JOB-3**: sin seña no se imprime. Solo el dueño puede forzarlo; queda en el historial ("Sin seña (forzado por el dueño)") y en la auditoría.
    - **R-JOB-2**: para pasar a Cotizado hay que cargar el precio. Se puede cargar también la hora estimada de entrega, que el agente va a necesitar para "cuánto falta" (D-028). Todo cambio de precio va a la auditoría.
    - **"Archivo con error"**: exige motivo del catálogo. Se puede marcar mientras el trabajo no esté impreso y vuelve a "Archivo recibido".
    - **Cancelar**: exige motivo.
    - **"Entregado"** registra `deliveredAt`, desde donde corre la retención de 30 días (D-015).
  - **Tablero** (`GET /jobs/board`): una columna por paso de la secuencia del sector, con "Archivo con error" después de "Archivo recibido".
    - Ordena por llegada, o agrupado por material, y marca cuántas órdenes pendientes comparten material (E1.4).
    - No muestra altas pendientes ni canceladas; de las entregadas, solo las del día.
    - Filtros por máquina, material, fecha y búsqueda por número de orden o cliente (sin tildes).
  - **Asignación de máquina**: solo máquinas que trabajan en el sector de la orden.
  - **Permisos (D-017)**: producción solo ve y mueve su(s) sector(es) (`UserSector`); el dueño y atención ven todos.
  - **Dos clics a la vez**: si dos operadores tocan la misma orden, avanza una sola vez; el segundo recibe "la orden cambió, actualizá el tablero".
  - **Tiempo real**: SSE (`GET /jobs/board/stream`). La API revisa cada 2 s si cambió el sector (cantidad de órdenes y última modificación) y avisa; el tablero se recarga solo.
    - Se eligió revisar la base y no un aviso entre procesos porque las órdenes nuevas las crea **otro proceso** (el worker de mails), y así no hace falta Redis ni LISTEN/NOTIFY.
    - El navegador usa `fetch` con el token en el encabezado, no `EventSource`, para no poner el token en la URL.
  - **Al aprobar un alta**, las órdenes en "Alta pendiente" pasan a "Archivo recibido" y entran al tablero (D-014).
  - **Backoffice** (`apps/web`):
    - login del personal;
    - tablero por sector con pestañas;
    - un **botón grande por tarjeta** con el próximo paso ("Cotizar", "Marcar impreso", "Pasar a calandra"…);
    - acciones secundarias de error de archivo, cancelar e "Imprimir sin seña" (solo el dueño);
    - selector de máquina;
    - indicador "En vivo";
    - horas siempre en horario de Salta y en 24 h, sin depender de la PC del taller.
- **Por qué**: SPEC E1.4 y actualización §2.4 ("los pasos son obligatorios", "botones grandes de un clic", "si cuesta trabajo, los empleados no lo van a usar").
- **Impacto**:
  - El token del personal se guarda en `localStorage` del navegador del taller. Antes de producción conviene evaluar pasarlo a una cookie `httpOnly`.
  - Queda **pendiente para el paso 5**: editar medida, precio y descripción desde la ficha de la orden (actualización §2.4), dividir órdenes y editar el catálogo de motivos de error. También volver un paso atrás (I-16).
  - Notificar al cliente en cada cambio es del paso 6 (push y mail).

### D-031 · 19/11/2026 · Ezequiel · logo definitivo de la app de clientes (actualiza D-022)
- **Decisión**: el logo de la app de clientes es **el último logo del PDF** (texto apilado "VIA / VINILO / MAYORISTA GRAFICO") con la **mascota de los vinilos** en lugar de la mascota original. Los íconos para instalar la app usan la mascota de los vinilos sola, sobre blanco.
- **Cómo se armó** (reproducible con `docs/marca/scripts/`):
  - **La mascota** llegó como JPG con fondo gris claro (`docs/marca/mascota-vinilos-original.jpg`). Se le sacó el fondo con un relleno desde los bordes, que frena en el contorno oscuro, así el cuerpo blanco queda intacto (`mascota-vinilos.png`).
  - **El texto** se copió del PDF como **trazos vectoriales**, solo los del último logo, para que se vea nítido en cualquier tamaño.
  - **El logo** es un SVG de unos 21 KB con la mascota incrustada (reducida y con paleta de colores para que pese poco) y el texto vectorial.
- **Por qué**: lo decidió el cliente; la mascota con los vinilos muestra el rubro. La versión anterior queda guardada como `docs/marca/logo-mascota-original.svg`.
- **Impacto**: cambian `apps/pwa/public/logo-mascota.svg` y los íconos de `apps/pwa/public/icons/` (192, 512 y 180 px). El backoffice sigue con el logo del isotipo (D-022).

### D-032 · 19/11/2026 · Ezequiel (chat de desarrollo) · el sistema son dos cosas: ERP y app de clientes
- **Definición**: el sistema son **dos productos**:
  1. **ERP de gestión integral** (`apps/web`) para el personal de Via Vinilo.
  2. **App de clientes** (`apps/pwa`) para lo comercial.
- **El ERP se organiza por apartados**, con un menú lateral:
  - **Ventas**: conversaciones y pedidos que llegan desde la app de clientes, y clientes. La bandeja de conversaciones sigue el modelo de **Krokanticas** (lista de chats, chat, asistente IA o asesor, etiquetas, respuestas rápidas), pero conectada a **nuestra app** en lugar de WhatsApp. Suma un panel con los datos del cliente y sus pedidos activos (I-18).
  - **Producción**: los tableros por sector que ya funcionan, más el panel de tiempos. Los operadores **tienen que** mover la tarjeta para poder trabajar (propuesta en I-17).
  - **Administración**: comprobantes ARCA, cobranzas, facturas de compra, proveedores, bancos y caja, stock, Libro IVA Ventas, Libro IVA Compras, posición de IVA y reportes. Toma como ejemplo el lado administrativo de **GHM**; las columnas y estados de cada listado se copiaron de GHM. El apartado "Proyectos" de GHM Contenidos es, en Via Vinilo, el proceso productivo de Producción.
- **Qué se hizo ahora**: solo lo **visual**, para mandarle capturas al cliente como seguimiento.
  - El **tablero de producción** es real y se rediseñó: columnas con color y número de paso, barra de avance, tiempo en el paso y archivo bloqueado hasta que la orden se puede imprimir.
  - **El resto de las pantallas** son vistas previas con datos de ejemplo inventados (CUIT, CAE, montos, precios y nombres ficticios). Cada una lleva la marca "Vista previa · Etapa N" (`apps/web/app/(erp)/screens.ts`).
  - El login también se rediseñó.
- **Por qué**:
  - El backoffice anterior era una sola pantalla de producción y se veía antiguo.
  - El cliente necesita ver el sistema completo para entender hacia dónde va cada etapa.
  - Hacerlo visual primero permite validar el menú y los listados antes de programarlos, sin adelantar las etapas 2 y 3 ("una etapa por vez").
- **Impacto técnico**:
  - Rutas nuevas en el grupo `(erp)`: `/inicio`, `/ventas/*`, `/produccion/[sector]`, `/produccion-tiempos`, `/administracion/[seccion]` y `/configuracion`.
  - `/tablero/*` redirige a `/produccion/*`.
  - Al entrar, producción va directo a su tablero; el dueño y atención van a Inicio.
  - Íconos con `lucide-react`, tipografía Inter y logo blanco para la barra lateral (`logo-isotipo-blanco.svg`). La API no cambia.
  - **Actualizado por D-033**: el menú pasó de la barra lateral a la barra superior.

### D-033 · 19/11/2026 · Ezequiel (chat de desarrollo) · menú arriba, desplegable y sin texto de más (ajusta D-032)
- **Definición**:
  - **El menú va arriba**, como en el primer tablero: barra blanca con el logo a color y la línea marino abajo, que a Ezequiel le gustaba.
  - **Cada apartado se despliega**: Ventas, Producción y Administración abren su menú con un clic. Producción muestra arriba los tableros de cada sector. Inicio es un link directo y Configuración es el engranaje de la derecha.
  - **Sin emojis**.
  - **Sin textos redundantes**: cada pantalla muestra solo el título. La explicación queda en un botón **"?"** al lado del título. El aviso de pasos obligatorios del tablero también pasó al "?".
- **Por qué**: la barra lateral y los textos explicativos ocupaban lugar y hacían la pantalla más pesada. El "?" deja la explicación a mano para quien la necesite sin repetirla en cada vista.
- **Impacto técnico**:
  - `app/(erp)/layout.tsx` arma la barra superior a partir de `nav.ts` (el menú sigue definido en un solo lugar).
  - Componente `Help` en `app/(erp)/help.tsx`. `PageHead` ya no tiene subtítulo: el texto va en `help`.
  - Con un menú abierto, pasar el mouse por otro apartado lo abre. El clic afuera o Escape lo cierran.
  - `logo-isotipo-blanco.svg` queda para el login.

### D-034 · 19/11/2026 · Ezequiel (chat de desarrollo) · front de la app de clientes
- **Definición**: se arma el front de la app de clientes (`apps/pwa`), pensada para el celular. Abajo tiene una barra con 4 secciones:
  - **Pedidos** (inicio de la app): saludo con nombre y número de cliente, contadores (en curso, para retirar, con error), y pedidos en curso y entregados.
    - Cada pedido muestra su barra de avance, su estado y su precio.
    - Si hay un error en el archivo, se ve el motivo.
    - Si está listo, se ve el aviso "Ya lo podés pasar a buscar".
  - **Detalle del pedido**: estado, precio, seña y saldo, medida y hora en que está listo. Incluye el seguimiento paso a paso con fecha y hora, y los archivos. Si el archivo tiene un error, aparece el botón **"Reenviar archivo"** (SPEC E1.5). También está **"Consultar por este pedido"**, que abre el asistente.
  - **Enviar trabajo**: sector, archivo y medida (ancho, largo, cantidad) son obligatorios; las aclaraciones son opcionales. La orden nunca nace sin archivo (actualización §2.5 y §2.9; límites en I-19).
  - **Ayuda**: acceso al asistente, listas de precios, instructivos, horarios, cómo llegar, preguntas frecuentes y "Hablar con un asesor" (Etapa 2, actualización §2.7).
  - **Asistente**: chat con respuestas sugeridas. Responde con datos del sistema, como la tarjeta del pedido, y deriva a un asesor (D-028, D-029). Es de la Etapa 2.
  - **Cuenta**: datos, número de cliente, switches de avisos (push y mail) y saldo de puntos. Los puntos son de la Etapa 4.
  - **Avisos** (campana): un aviso por cada cambio de estado.
  - **Ingreso sin contraseña**: email, código de 6 números (D-016) y link a **Alta de cliente**. El alta pide nombre, apellido, DNI, email, celular y empresa (opcional), y queda pendiente hasta que la valida un asesor (D-014).
- **Qué se hizo ahora**: es **solo visual**, con datos de ejemplo (`apps/pwa/app/data.ts`), igual que las vistas previas del ERP (D-032). Las pantallas de etapas posteriores llevan una etiqueta "Etapa N". El estilo es el mismo que el del ERP:
  - colores del logo;
  - logo con la mascota de los vinilos (D-031);
  - Inter e íconos `lucide-react`;
  - sin emojis y con poco texto (D-033).
- **Por qué**: la app es "el centro de todo" (actualización, §1). Ver el recorrido completo del cliente sirve para validarlo con Verónica antes de conectar la API (OTP, pedidos y push son del paso 6).
- **Impacto técnico**:
  - Rutas `(app)`: `/`, `/pedidos/[id]`, `/enviar`, `/ayuda`, `/ayuda/asistente`, `/cuenta` y `/avisos`.
  - Rutas `(auth)`: `/ingresar` y `/alta`. `/alta` es la dirección que va en el mail a remitentes nuevos (`SIGNUP_URL`).
  - La API no cambia.

### D-035 · 19/11/2026 · Ezequiel + desarrollo · preparación del VPS de Hostinger
- **Definición**: Ezequiel dio acceso por SSH al VPS del cliente (D-007) y pidió prepararlo. El acceso es con una clave SSH dedicada a este proyecto, que queda solo en la máquina de desarrollo. La IP y los accesos no se guardan en el repo.
- **Cómo quedó el servidor**:
  - **Base**: Ubuntu 26.04 LTS, 4 vCPU, 15 GB de RAM y 193 GB de disco. Se actualizaron todos los paquetes.
  - **Usuario `deploy`**: tiene sudo y está en el grupo `docker`. Desde ahora se trabaja con este usuario y no con root. El sistema va en `/srv/viavinilo`.
  - **Firewall (ufw)**: entra solo el 22 (SSH), el 80 y el 443.
  - **fail2ban**: banea por 1 hora a quien falle 5 veces el SSH en 10 minutos.
  - **Parches de seguridad automáticos**: unattended-upgrades.
  - **Docker 29 y Docker Compose 2.40**: instalados desde los repositorios de Ubuntu.
  - **Caddy 2.6**: instalado como servidor web, sin dominios configurados todavía.
- **Por qué**:
  - Docker Compose permite levantar en el servidor el mismo stack que en local (`docker compose`: Postgres, Redis, API, worker y las dos apps).
  - Caddy saca y renueva solo el certificado HTTPS.
  - Los paquetes son de Ubuntu, sin scripts de terceros, para que las actualizaciones automáticas los cubran.
- **Impacto**:
  - Docker publica puertos salteando ufw, así que los contenedores tienen que escuchar solo en `127.0.0.1`. Al exterior se sale únicamente por Caddy.
  - **Faltan los dominios**: por ejemplo, uno para el ERP y otro para la app de clientes, apuntando a la IP del VPS. Sin eso no hay HTTPS, y la PWA y el push lo necesitan.
  - **Choque con D-029**: Trip calcula 8 vCPU para el modelo local del agente y el VPS tiene 4. Alcanza de sobra para la E1. Para la IA local de la E2 hay que medir; si no alcanza, la ampliación la paga el cliente, según el contrato. Ver I-20.

### D-036 · 19/11/2026 · Ezequiel + desarrollo · DNS de viavinilo.tech apuntando al VPS
- **Definición**: Ezequiel pidió apuntar el dominio `viavinilo.tech` al VPS del cliente (D-035). El cambio se hizo desde la zona DNS de Hostinger, con su conector.
- **Cómo quedó la zona**:
  - **`@`, `www` y `erp`**: registros A al VPS, con TTL 300. Igual que en D-035, la IP no se guarda en el repo: es la del VPS.
  - **Parking borrado**: se borraron el A de `@`, que apuntaba al parking de Hostinger, y el CNAME de `www`, que apuntaba a `@`. Un CNAME no puede convivir con un A en el mismo nombre.
  - **Sin otros registros**: la zona no tiene MX, así que hoy el dominio no recibe mail.
- **Verificación (19/11)**:
  - Los tres nombres resuelven a la IP del VPS en el nameserver de Hostinger, en 8.8.8.8 y en 1.1.1.1.
  - Caddy, ya configurado en el VPS, sacó solo un certificado de Let's Encrypt para cada nombre, que vence el 17/02/2027 y lo renueva Caddy.
  - `https://viavinilo.tech`, `https://www.viavinilo.tech` y `https://erp.viavinilo.tech` responden HTTP 200 con la cadena válida.
  - En el puerto 80, Caddy redirige a HTTPS (308).
- **Por qué**:
  - D-035 dejó pendiente el dominio: sin él no hay HTTPS, y la PWA y el push lo necesitan.
  - El TTL de 300 permite corregir rápido mientras se arma el deploy. Cuando se estabilice se puede subir.
- **Impacto**:
  - Queda resuelto el pendiente "Dominios" del §5.
  - `erp.viavinilo.tech` es el ERP. **La raíz `viavinilo.tech` (y `www`) es la app de clientes**: lo definió Ezequiel el 19/11 en el chat de desarrollo.
  - `SIGNUP_URL` en producción va a ser `https://viavinilo.tech/alta`.
  - Falta definir por dónde se expone la API. La propuesta es la ruta `/api` dentro de cada dominio, por Caddy: así no hace falta un subdominio más y se evitan los problemas de CORS. Se define al subir el sistema. **Resuelto en D-037**: queda en `/api`.

### D-037 · 19/11/2026 · Ezequiel + desarrollo · primer deploy en el VPS
- **Definición**: Ezequiel pidió subir el sistema al VPS. Desde hoy:
  - `https://viavinilo.tech` sirve la app de clientes.
  - `https://erp.viavinilo.tech` sirve el ERP.
  - Las dos usan la API en `/api`.
  - `www` redirige a la raíz.
- **Cómo quedó**:
  - **Imagen única** (`Dockerfile`): compila todo el monorepo una vez (`pnpm -r build`), y cada servicio del compose la arranca con su propio comando. La imagen se construye en el mismo VPS: no hay registro de imágenes ni acceso del servidor a GitHub. El código se sube con `git archive` por SSH a `/srv/viavinilo`.
  - **`deploy/docker-compose.prod.yml`**: postgres 16, redis (con AOF), api, worker, web y pwa.
    - Ningún contenedor expone puertos al exterior; solo escuchan en `127.0.0.1` (D-035).
    - La API aplica `prisma migrate deploy` al arrancar.
    - Los archivos de las órdenes quedan en el volumen `storage`.
  - **`deploy/Caddyfile`**: HTTPS, `/api` hacia la API sin buffer (para el SSE del tablero), HSTS y compresión. Se copia a `/etc/caddy/Caddyfile`.
  - **Secretos**: `deploy/.env` existe solo en el VPS (permisos 600). La contraseña de Postgres y `JWT_SECRET` se generaron ahí mismo y no salieron del servidor. La plantilla es `deploy/.env.prod.example`.
  - **Seed**: se cargaron solo los catálogos (6 sectores, 16 máquinas y 6 motivos de error). No hay usuario dueño ni datos de demo.
  - **Worker**: está con `MAIL_SOURCE=off` y `SMTP_URL` vacío hasta tener las casillas por sector. Se arregló que no arrancaba con `SMTP_URL` vacío: ahora saltea el mail de alta y lo deja en el log (con test).
- **Verificado (19/11)**:
  - Los tres dominios responden con HTTPS.
  - `/api/health` responde `{"status":"ok","db":"ok"}`.
  - El login del ERP llega a la API por `/api` (credenciales malas → 401 con CORS correcto).
  - El puerto 3001 no responde desde afuera.
- **Por qué**: mostrar el avance en las direcciones reales antes del inicio de la E1 (23/11, §5, "Expectativa a cuidar"). Compilar en el VPS evita montar un registro y darle al servidor acceso al repo. Con 4 vCPU el build tarda unos 2 minutos.
- **Impacto y pendientes**:
  - La app de clientes todavía muestra los **datos de ejemplo** de D-034 (cliente y pedidos ficticios), en una dirección pública. Se reemplazan cuando se conecte la API (paso 6).
  - **Falta el usuario dueño**: el ERP muestra el login, pero nadie puede entrar todavía. Se crea con `SEED_OWNER_*` en el `.env` del VPS. La contraseña la define Ezequiel, no se inventa.
  - **Cómo actualizar**: subir el código con `git archive HEAD | ssh deploy@<vps> "cd /srv/viavinilo && tar -xf -"` y correr `docker compose -f deploy/docker-compose.prod.yml build api && docker compose -f deploy/docker-compose.prod.yml up -d`.
  - **Faltan backups de Postgres**. Hay que definir dónde se guardan, fuera del VPS.
  - Los contenedores corren como root dentro de la imagen. Conviene pasarlos a un usuario sin privilegios.
  - Las casillas de mail por sector (D-027) van a necesitar registros MX en esta zona. Hay que agregarlos sin tocar los A.

### D-038 · 19/11/2026 · Ezequiel (chat de desarrollo) · logins y alta de clientes solo desde el ERP (cambia D-014 y la actualización §2.1)
- **Definición**:
  - **Sin autoalta**: el cliente no puede darse de alta solo. Si no es cliente, se contacta con la empresa **por WhatsApp**, y un asesor le crea el usuario desde el ERP. Se saca la pantalla `/alta` de la app.
  - **Ingreso a la app con el email**: el cliente pone uno de los emails de su ficha y recibe un código de 6 números en ese email (D-016). Nadie tiene contraseña. Puede entrar con cualquier email de la ficha, mientras el cliente esté **activo**.
  - **Alta en el ERP con todos los datos que usan las automatizaciones**:
    - **Identidad**: nombre, apellido y DNI. Son obligatorios (actualización §2.1).
    - **Emails** (al menos uno): con cualquiera entra a la app; el principal recibe los avisos; todos sirven para reconocer al remitente de un mail (E1.1).
    - **Teléfonos** (al menos uno): el principal es su WhatsApp e identifica sus chats en la E2.
    - **Empresa o marca**: opcional.
    - **Datos fiscales para facturar con ARCA (E3)**: CUIT, razón social, condición frente al IVA, y domicilio fiscal (domicilio, localidad y provincia). Son opcionales hasta la E3.
    - **Condiciones comerciales**: gremio (sí por defecto) y cuenta corriente (no por defecto).
    - **Avisos**: push y email, los dos prendidos por defecto.
    - **Notas internas**.
  - **Mail de un remitente que no es cliente** (cambia D-014): la orden se sigue guardando bloqueada en "Alta pendiente", pero el mail que se le responde ya no lleva un link de alta. Le dice que **escriba por WhatsApp** para que un asesor le dé de alta. Cuando el asesor completa la ficha y la aprueba, la orden se libera como antes.
- **Por qué**: el alta la valida un asesor (actualización §2.1), y Ezequiel quiere que pase siempre por una persona, así se controlan los requisitos de ingreso (que sea del gremio). Los datos fiscales se piden desde el alta para no tener que volver a pedírselos en la E3, porque "los clientes vienen quemados de pasar sus datos". Que esos datos sean opcionales permite dar de alta rápido a un cliente que todavía no los tiene a mano.
- **Impacto técnico**:
  - Migración `customer_profile_and_login`:
    - en `Customer`: `businessName`, `cuit`, `legalName`, `taxCondition`, `fiscalAddress`, `city`, `province` y `creditEnabled`;
    - tabla nueva `CustomerLoginCode`.
  - **Códigos**:
    - Duran 10 minutos y admiten 5 intentos.
    - Se guarda solo un hash (HMAC con `JWT_SECRET`).
    - Pedir un código nuevo anula el anterior.
    - Como mucho 1 código por minuto y 5 por hora por email, y 5 pedidos por minuto por IP.
    - La respuesta es siempre la misma, para no revelar qué emails son de clientes.
  - **Sesión del cliente**: token de 30 días con `kind: "customer"`. Esos tokens no sirven en las rutas del personal, ni al revés.
  - **Rutas nuevas**: `POST /app/auth/request-code`, `POST /app/auth/verify` y `GET /app/me`.
  - **Envío**: la API manda el código por SMTP (`SMTP_URL`). Sin SMTP, en desarrollo el código se escribe en el log. En producción responde que no se pudo enviar.
  - **Worker**: `SIGNUP_URL` se reemplaza por `SUPPORT_WHATSAPP_URL` (link `wa.me` del WhatsApp de la empresa).
  - **Pendientes**:
    - **Falta el número de WhatsApp de la empresa**. Hasta tenerlo, el mail dice "escribinos por WhatsApp" sin el link.
    - **Producción no puede mandar los códigos hasta tener una casilla SMTP en Hostinger.** Ver el §5. *(Ya no aplica: ver D-039.)*
  - **Actualizado por D-039**: el ingreso a la app pasa a ser con email y contraseña. El código por mail se saca.

### D-039 · 19/11/2026 · Ezequiel (chat de desarrollo) · la app de clientes entra con email y contraseña (cambia D-016 y D-038)
- **Definición**:
  - El cliente entra a la app con **email y contraseña**. No hay código por mail.
  - La contraseña la carga el **asesor** cuando da de alta al cliente en el ERP; puede escribirla o generar una. Se la pasa al cliente a mano, por WhatsApp o en el mostrador.
  - Si el cliente se la olvida, escribe por WhatsApp y el asesor le pone una nueva desde la ficha. El cliente no tiene "olvidé mi contraseña" ni la puede cambiar solo.
  - Puede entrar con **cualquier email de su ficha**, mientras el cliente esté **activo** y tenga contraseña cargada.
  - El **WhatsApp de la empresa** queda pendiente. Ezequiel propuso poner cualquiera por ahora, pero un número inventado puede ser el de otra persona. Se deja el texto sin link hasta tener el número real.
  - El **usuario dueño del ERP** de producción lo crea desarrollo con una contraseña provisoria, que se cambia después.
- **Por qué**: Ezequiel no quiere depender de una casilla de envío en Hostinger para que los clientes entren. Con email y contraseña no hace falta mandar mails para el ingreso. Que la cargue el asesor mantiene la regla de D-038: no hay autoalta y todo pasa por una persona.
- **Impacto técnico**:
  - Migración `customer_app_password`:
    - en `Customer`: `appPasswordHash` y `appPasswordSetAt`;
    - se borra `CustomerLoginCode`, de D-038.
  - **Contraseñas de clientes**: mínimo 8 caracteres. Se guardan con scrypt, igual que las del personal (D-024), y nunca quedan en la auditoría: solo queda que se cambió y quién la cambió.
  - **Rutas**:
    - `POST /app/auth/login` (email y contraseña → token de 30 días): reemplaza a `request-code` y `verify`. Acepta 5 intentos por minuto por IP y da la misma respuesta si el email no existe, si la contraseña está mal, si el cliente no está activo o si no tiene contraseña.
    - `POST /customers/:id/app-password` (atención y dueño): pone o cambia la contraseña de la app.
  - Se saca el envío de mails desde la API (`MailerService`). El SMTP sigue haciendo falta para el worker: mail a remitentes nuevos y, más adelante, avisos.
  - Las sesiones de clientes siguen igual que en D-038: token con `kind: "customer"`, separado del personal, y se cortan al bloquear.
  - **Al cambiar la contraseña de un cliente se cortan las sesiones que tenía abiertas**: un token emitido antes de `appPasswordSetAt` ya no sirve. Así, si alguien conocía la contraseña vieja, queda afuera.

### D-040 · 19/11/2026 · Ezequiel (chat de desarrollo) · producción sin datos de prueba
- **Definición**: producción arranca limpia.
  - Se borró de la base el cliente de prueba de la verificación de D-039, con su auditoría, y la numeración de clientes volvió a empezar en el N.º 1.
  - La app de clientes deja de mostrar los pedidos de ejemplo de D-034. Ahora muestra "No tenés pedidos en curso" hasta conectar el seguimiento real (paso 6).
  - Primer cliente real: Ezequiel, para probar la app.
- **Por qué**: Ezequiel pidió borrar todos los datos de prueba. Mostrarles pedidos inventados a clientes reales confunde.
- **Impacto**:
  - Las pantallas del ERP marcadas "Vista previa" siguen con datos de ejemplo. Son maquetas de etapas posteriores (D-032) y no leen la base.
  - Si la API falla (sin conexión o el sistema caído), la app muestra "Probar de nuevo" en lugar de quedar en blanco.

### D-041 · 19/11/2026 · Ezequiel (chat de desarrollo) · Conversaciones también recibe el mail
- **Definición**: la bandeja **Ventas → Conversaciones** del ERP junta **la app y el mail**. Los clientes siguen mandando archivos y pedidos por mail a las casillas de cada sector, como hoy, y eso tiene que aparecer en la misma bandeja que los mensajes de la app, en el hilo del mismo cliente.
- **Por qué**: "no solo va por la app". Hoy la mayoría de los trabajos entra por mail (actualización §2.2), y el cliente no va a cambiar de canal de un día para el otro. Si el asesor tiene que mirar dos lugares, el sistema no le resuelve nada.
- **Impacto**:
  - **Ya está hecho**: la ingesta por IMAP (D-027) crea la orden desde el mail del sector y reconoce al cliente por cualquiera de sus emails (D-038).
  - **Falta (E2)**: mostrar cada mail como un mensaje en el hilo del cliente, con el adjunto y la orden que creó, y que el asesor pueda **responder desde la bandeja**. La respuesta sale por SMTP desde la casilla del sector y vuelve al mismo hilo (Reply-To del sector, actualización §2.2).
  - **Canal por mensaje**: cada mensaje lleva su canal ("App" o "Mail"), igual que la etiqueta "Canal" que ya muestra la app en cada pedido.
  - **Hacen falta los accesos de las casillas de Hostinger** (§5): sin ellos no se lee el mail real.

### D-042 · 19/11/2026 · Ezequiel + desarrollo · propuesta: que el estado que ve el cliente sea el real (amplía I-17)
- **Problema** (Ezequiel): el cliente ve el estado de su pedido en la app, pero ese estado solo es real si el trabajo pasa por el sistema. Si el operador abre el mail, imprime y no toca el tablero, la app muestra "Archivo recibido" con el trabajo ya impreso. Para cerrar la E1 esto tiene que estar resuelto.
- **Propuesta** (pendiente de confirmar con Verónica y Ricardo; no se implementa hasta su OK):
  1. **Los pasos automáticos los marca el sistema**:
     - "Archivo recibido": al entrar el mail o el envío por la app.
     - "Cotizado": cuando atención carga precio y medida, que igual tiene que hacer para pasárselo al cliente.
     - "Seña recibida": cuando se registra el pago.
  2. **El archivo para imprimir sale solo de la tarjeta** (I-17):
     - El operador no abre el programa de mail ni el webmail: el mail se lee dentro del ERP (Conversaciones, D-041) y el adjunto ya está en la tarjeta. *(Ajustado: no es "dejar de usar el mail", es usarlo desde el ERP.)*
     - El botón "Descargar para imprimir" aparece recién cuando la orden se puede imprimir.
     - Descargarlo la pasa a "En impresión" sola. El cliente no ve ese estado: para él sigue en "Cotizado" o "Seña recibida".
  3. ~~Una a la vez por máquina~~ **Descartado por Ezequiel (19/11): retrasa la producción.** En su lugar:
     - El operador puede bajar varios archivos para imprimir en tanda.
     - Marca "Impreso" de a varios: selecciona las tarjetas y da un solo toque.
     - Si una orden queda "En impresión" más de X horas, se marca en rojo y le aparece al dueño.
  4. **"Entregado" en el mostrador**: se marca al entregar, buscando por número de pedido o de cliente. En la E3 sale solo al cobrar en el POS.
  5. **Control**:
     - El tablero marca en rojo los trabajos que no se movieron en más de X horas (hoy 2 h, D-030).
     - El dueño ve qué trabajos quedaron trabados y en qué paso.
     - Además, si un cliente ve un estado viejo, escribe, y eso deja a la vista quién no movió la tarjeta.
  6. ~~Piloto solo con DTF~~ **Descartado por Ezequiel (19/11)**: Via Vinilo necesita todos los sectores, y la E1 se entrega y se cobra completa. Arrancan todos los sectores juntos.
- **Por qué**: si mover la tarjeta es un paso aparte, se olvida. Si es la única forma de conseguir el archivo y de pasar al trabajo siguiente, se hace solo. Así se cumple "los pasos de producción son obligatorios" (CLAUDE.md) sin agregar clics: el operador hace lo mismo que hoy (bajar el archivo, imprimir, avisar que terminó), pero desde el tablero.
- **Puntos a confirmar** (I-17):
  - ~~¿Los operadores pueden dejar de entrar a las casillas de mail?~~ Resuelto: el mail se usa desde el ERP (D-041).
  - ¿Hay una PC o tablet por sector?
  - ¿Cuántos trabajos por máquina se imprimen a la vez (tandas)? Define el X de las alertas.
  - ¿Quién marca "Entregado"?
  - Necesita el estado interno `PRINTING` ("En impresión"), que el cliente no ve. Cambia D-013 y la actualización §2.4, que sacaron "Imprimiendo" de lo que ve el cliente.

### D-043 · 19/11/2026 · Ezequiel + desarrollo · casillas reales de Hostinger y lectura por la API de mail
- **Qué se encontró** (con el MCP de Hostinger, solo lectura, 19/11):
  - El correo está en **`viavinilo.com`**, no en `viavinilo.tech`. Es un plan Premium Business Email de 15 casillas, vigente hasta el 07/08/2027.
  - **Casillas**: `dtf@`, `dtfuv@`, `granformato@`, `latex@`, `calandra@`, `sublimacion@`, `cortes@`, `tpu@`, `ventas@`, `soporte@`, `tienda@`, `publi@`, `admin@` y `rick@`.
  - **`dtf@viavinilo.com` tiene el envío bloqueado por Hostinger por "sending_spam"**: puede recibir pero no mandar. Es probablemente la causa de los mails que no llegan y de las respuestas que rebotan (actualización §2.2). Ver I-22.
  - Las casillas de sector tienen una respuesta automática configurada.
- **Correcciones**:
  - La casilla de Calandrado es `calandra@`, no `calandrado@` (`SECTOR_INBOX_LOCAL_PART`).
  - En producción, `SEED_MAIL_DOMAIN=viavinilo.com`.
- **Propuesta para leer y responder el mail**: Hostinger tiene una **API de mail con tokens**, que dan acceso a las casillas elegidas (leer, buscar y enviar) **sin las contraseñas de las casillas**.
  - Así no hay que pedirles las contraseñas ni cambiarlas, y los empleados siguen como hoy.
  - Se crea un token solo para las 6 casillas de sector y se guarda en el `.env` del VPS.
  - El worker suma una fuente `hostinger-api` además de `imap`.
  - ~~Crear el token necesita el OK explícito de Ezequiel~~ **Hecho el 19/11 con su OK**:
    - Token "Via Vinilo ERP - casillas de sector (APOC)", limitado a `dtf@`, `dtfuv@`, `granformato@`, `latex@`, `calandra@` y `sublimacion@`.
    - Está guardado solo en el `.env` del VPS (`HOSTINGER_MAIL_API_TOKEN`). Se revoca desde Hostinger.
    - **Probado** desde el VPS: ve las 6 casillas y lista la bandeja sin abrir ni marcar mails (unos 400 mails entre las 6).
  - **Cómo usarla** (documentación de la API de mail, `https://api.mail.hostinger.com/api/v1`, con Bearer token):
    - Se lee con `/source` (MIME completo), que no marca el mail como leído.
    - Para no repetir, se guarda el último `uid` de cada casilla. La deduplicación por Message-ID sigue igual.
    - Para responder se usa `POST /mailboxes/{id}/send` con `inReplyTo` = el `uid` del mail original, así queda en el mismo hilo.
    - Para recibir al instante hay webhooks `message.received`. Al principio alcanza con revisar cada minuto.
  - **Fuente `hostinger-api` implementada (20/11)**:
    - Se presenta como una casilla IMAP y reusa `pollImapSector`: arranca desde "ahora" sin importar el historial, avanza el último UID y deduplica por Message-ID.
    - La API no expone el UIDVALIDITY; se usa un valor fijo.
    - Se activa con `MAIL_SOURCE=hostinger-api`. El token es obligatorio.
  - **Prueba en seco contra las casillas reales (20/11)**, con una imagen aparte y sin tocar la base:
    - leyó los últimos mails de las 6 casillas y los mails siguieron sin leer;
    - aparecieron dos cosas para revisar antes de prenderla:
      - En `dtf@` llegan rebotes "Sin entregar: …": confirma I-22, DTF no puede enviar. La ingesta los descarta como respuesta automática.
      - **Varios pedidos reales vienen sin adjunto** (por ejemplo "IMPRESION Y CALANDRADO - …", "impresion …"). Si tampoco traen un link de WeTransfer o Drive, con la regla de I-15 no crean orden y quedan en el log como "sin archivo". Hay que confirmar con Verónica si esos pedidos mandan el archivo después, en otro mail, o por otra vía. **Resuelto en D-045**: el mail sin adjunto va a Conversaciones y no se pierde.
- **Por qué**: Ezequiel señaló que el MCP de Hostinger ya está conectado. Con la API no hace falta pedir contraseñas, que es lo que trababa la ingesta real desde D-027.

### D-044 · 19/11/2026 · Ezequiel · la E1 se entrega completa para cobrarla
- **Definición**: no hay piloto por sector. La E1 se entrega completa, en todos los sectores, para cobrarla (contrato, Anexo I).
- **Estado de la E1** (19/11), punto por punto del §2.2:
  - **Hecho**:
    - Clientes con alta en el ERP, número, DNI, notas y ficha completa (D-038).
    - Login del personal con roles.
    - Acceso a la app (D-039).
    - Altas pendientes desde el mail (D-014).
    - Tablero por sector con pasos obligatorios y cotización y seña antes de imprimir (D-030).
    - Ingesta de mail con control de duplicados, probada con una casilla simulada (D-027).
  - **Falta, en este orden**:
    1. **Mail real en el ERP**: fuente `hostinger-api` en el worker (el token ya está), casillas `@viavinilo.com`, y bandeja de mails en Conversaciones con respuestas (D-041, D-043). Sin esto no entra ningún trabajo real ni el equipo se puede mudar.
    2. **Ficha de la orden**: editar medida, precio y descripción (paso 5); motivos de error y reenvío de archivo.
    3. **Estado real** (D-042): el archivo solo sale de la tarjeta, "Impreso" de a varios y alertas.
    4. **App con pedidos reales** (paso 6): estado, medida, precio y hora estimada; push, y el email como respaldo.
    5. **Alta manual desde el mostrador.**
    6. **Revisión del archivo con IA** (I-09): chequeos sin IA más un LLM solo para leer las medidas del mail.
    7. **Panel de tiempos** con datos reales; hoy es una vista previa.
    8. **Borrado automático de archivos** a los 30 días de entregada la orden (D-015).
    9. **Migración de clientes** de Runamatic y Tango: depende de que el cliente pase los datos (§5).
  - **La bandeja de mails entra en la E1** (Ezequiel, 19/11): "no podemos hacerlos mudar sin tener algo primero". Si los pedidos entran por mail y el mail no está en el ERP, el equipo seguiría trabajando desde la casilla y el sistema quedaría como una carga manual de más. Por eso el paso 1 incluye:
    - ver en Ventas → Conversaciones los mails de cada casilla, en el hilo de cada cliente, con su adjunto y la orden que creó;
    - responder desde ahí.

    El chat de la app con el asistente y la derivación a un asesor siguen en la E2 (contrato).
    Esto se encuadra en la E1 como parte de "Ingreso de trabajos por IMAP desde las casillas de Hostinger" (Anexo I); el Anexo I permite ajustar funcionalidades dentro de cada módulo sin cambiar el alcance (cláusula 2.2).
- **Por qué**: Ezequiel necesita cobrar la E1 completa. Ordenar lo que falta deja claro qué se entrega y qué depende del cliente.

### D-045 · 20/11/2026 · Ezequiel (chat de desarrollo) · todos los canales llegan igual; ERP sin datos de prueba; app instalable
- **Definición**:
  - **Tres canales de entrada, un solo camino** (amplía D-041). Todo cae en **Ventas → Conversaciones**, en el hilo del cliente, o directo en **Pedidos**:
    - **Chat de la app**: una pestaña **"Chat"** directa en la barra de la app, no adentro de Ayuda (Ezequiel: "que sea Chatear o algo así directamente"). Ahí el cliente pregunta o pide un trabajo.
    - **"+" Enviar de la app**: crea el pedido con archivo, sector y medida, y queda registrado en el hilo.
    - **Mail a la casilla del sector**: si trae archivo o link, crea el pedido; **si no trae, igual queda en Conversaciones**, y el asesor responde o arma el pedido desde ahí.
  - **ERP sin datos de prueba**:
    - **Inicio** muestra los datos reales de los tableros: pedidos de hoy, en producción, listos, demorados y producción por sector.
    - **Conversaciones** y **Panel de tiempos** quedan vacíos hasta tener datos reales.
    - Se sacan las marcas "Vista previa" de las pantallas que ya son reales: Inicio, Clientes, Conversaciones y Panel de tiempos.
  - **Instalar la app**: el cartel aparece solo, y "Ahora no" lo esconde por 7 días. Además hay un botón "Instalar la app" en Mi cuenta. En iPhone se explica cómo hacerlo con Compartir → "Agregar a inicio".
- **Por qué**:
  - Lo que manda el cliente no se tiene que perder por el canal que eligió.
  - Resuelve lo que quedó abierto en D-043: un pedido por mail sin adjunto ya no se descarta, va a Conversaciones. Esto deja sin efecto la parte de I-15 que lo dejaba solo en el log.
  - Un chat directo es lo que el cliente busca primero; escondido en Ayuda no lo encuentra.
- **Impacto técnico**:
  - Un service worker mínimo (`apps/pwa/public/sw.js`) que no guarda nada en caché, así los estados siempre son los reales. Lo pide el navegador para ofrecer la instalación. El push se suma ahí en el paso 6.
  - El manifest suma `id`, `scope` e ícono `maskable`.
  - **No prender la lectura de mails en producción** (`MAIL_SOURCE=hostinger-api`) hasta tener la bandeja de Conversaciones. Hoy la ingesta deja el mail sin adjunto solo en el log (`SKIPPED_NO_FILES`, I-15), así que esos pedidos no se verían en ningún lado del ERP. Al construir Conversaciones, la ingesta tiene que guardar todo mail de un cliente como mensaje de su hilo, cree o no la orden.
  - **Pendiente**:
    - el modelo de conversaciones y mensajes (I-18);
    - la lectura de mails en la bandeja (D-043, PR de la fuente `hostinger-api`);
    - el chat de la app.

    El chat de la app adelanta parte de la E2: según el contrato, el asistente IA sigue siendo de la E2. En la E1 el chat lo contesta un asesor.

### D-046 · 20/11/2026 · Ezequiel (mensaje del cliente) + Runamatic · sectores reales y sus sub-servicios (resuelve I-21, actualiza I-10)
- **Definición** (mensaje del cliente, confirmado por los agentes de Runamatic, `docs/referencias/runamatic-agentes.md`):
  - **Calandra** y **Sublimación**: son sectores distintos aunque parecidos. Calandra calandra las telas; Sublimación imprime solo el papel para los que estampan.
  - **Gran Formato**, con sub-servicios: Ecosolvente, Látex, UV (rígidos y rollo a rollo) y **Corte**. Ricardo va a ir sumando.
  - **DTF**, con varias máquinas: **DTF Textil** y **DTF UV**.
  - **TPU** y **Embroidery** (bordado). Embroidery vale lo mismo que TPU.
- **Casillas**: `cortes@` es el Corte de Gran Formato y `tpu@` es TPU. **Resuelve I-21.**
- **Proceso normal**: el cliente manda un mail con el archivo, y el asesor le explica los requisitos (por ejemplo DTF: PNG con fondo transparente a 300 dpi).
- **Impacto**:
  - Hoy el sistema tiene 6 sectores (DTF, DTF UV, Gran Formato, Látex, Calandrado y Sublimación). Hay que agregar los **sub-servicios** de Gran Formato y los sectores **TPU** y **Embroidery** al modelo, y decidir si Látex sigue siendo un sector o pasa a ser un sub-servicio de Gran Formato (en Runamatic es un sub-servicio pero tiene su propia casilla).
  - Se hace en la parte productiva (D-044, puntos 2 y 3). `TODO(spec): I-10`: nombres reales de las máquinas.
  - **Hay diferencias en la seña entre los agentes de Runamatic**: 50% siempre, o según los metros (desde 10 m en DTF Textil, Sublimación y Calandra; desde 3 m en DTF UV; siempre en TPU). Confirmar con Verónica antes de tocar D-013.
  - **WhatsApp de la empresa**: hay uno por sector (Calandra y Sublimación, Gran Formato y Corte, DTF y TPU) más uno de insumos. Resuelve el pendiente de D-038 y D-039: el link de "Escribinos por WhatsApp" puede ir al sector que corresponda.

### D-047 · 20/11/2026 · Ezequiel + desarrollo · control automático de la resolución del archivo (avanza I-09)
- **Problema** (mensaje del cliente): "a veces lo mandan con 300 dpi pero la imagen está más chica de lo normal y se ve pixelada". El dato de dpi del archivo no alcanza: una imagen chica a la que le cambiaron el dpi sigue teniendo pocos píxeles.
- **Definición** (Ezequiel: "si lo podemos detectar con código, genial"):
  - **Resolución efectiva**, sin IA: es la cantidad de píxeles dividida por la medida pedida en pulgadas. Ejemplo: un PNG de 1500 px de ancho para 58 cm (22,8") da 66 dpi efectivos, aunque el archivo diga 300. Si da menos que el mínimo del servicio (250 en DTF, 100 en Sublimación, Calandra y Gran Formato), se sugiere "Archivo con error" con el motivo y el operador confirma (E1.3). Necesita la medida pedida (paso 2, ficha de la orden).
  - **Imagen agrandada** (heurística): si la imagen se ve borrosa o en bloques (poca nitidez, o bordes repetidos de a 2 o 4 píxeles), se avisa como sospecha. Nunca se rechaza sola.
  - **Otros chequeos de los requisitos**:
    - PNG con fondo transparente para DTF (canal alfa con transparencia real);
    - modo RGB;
    - escala 1:1 (las proporciones coinciden con la medida pedida);
    - Corte no acepta PNG;
    - Sublimación y Calandra no van en espejo. Esto último no se puede saber del archivo: se avisa.
- **Por qué**: es la queja concreta del cliente y se resuelve con cálculo, sin costo de IA. La IA queda solo para leer las medidas del texto del mail (I-09).

### D-048 · 20/11/2026 · Desarrollo · migración de clientes desde Runamatic (CSV) y lo que se pudo ver
- **CSV de clientes** (`clientes-2026-11-20.csv`, exportado de Runamatic, **no se sube al repo**; `.gitignore` ignora `/*.csv` y `/*.xlsx`):
  - 1790 contactos.
  - **Teléfono en 1772** (formato WhatsApp `549…`), **email en solo 380**, **DNI en solo 9**, CUIT, condición frente al IVA y domicilio en unos 127.
  - Solo **176 tienen la etiqueta "Cliente Registrado"**. El resto son chats de WhatsApp (1553), carga manual (211) y Telegram (24); muchos son consultas, no clientes.
  - La condición frente al IVA está escrita a mano ("Consumidor final", "consumidor final", "Monotributista"…) y hay que normalizarla.
- **Choca con las reglas de alta** (D-025: DNI, email y teléfono obligatorios) y con el ingreso a la app, que necesita email (D-039). Ver I-23.
- **Runamatic** (Tienda Runa, sobre Supabase):
  - se leyeron los 6 agentes de IA (`docs/referencias/runamatic-agentes.md`);
  - **no se exportaron las conversaciones**: Tienda Runa no muestra una exportación de chats; abrir cada chat lo marca como leído para el equipo; y leer la base directo con la sesión de Ezequiel quedó bloqueado por seguridad (es usar su credencial).
  - Alternativas: pedirle a Tienda Runa una exportación de los chats, o que Ezequiel autorice explícitamente la lectura directa.

### D-049 · 20/11/2026 · Ezequiel · activación de cuentas por link, invitaciones desde el ERP, ingreso con teléfono e importación de todos los contactos (resuelve I-23, cambia D-039)
- **Definición**:
  - **Activación por link**: Via Vinilo difunde un solo link (`viavinilo.tech/activar`). El cliente pone su email, le llega un mail con un link, y con ese link **crea su propia contraseña**. El asesor ya no tiene que mandar una clave a cada uno.
  - **Botón en el ERP** (Ventas → Clientes) para **invitar a la app** a un cliente o a muchos de una vez, como tarea automatizable. A cada uno le llega el mail con su link para crear la contraseña.
  - **Ingreso con email o teléfono**: el cliente entra con cualquiera de sus emails **o con su celular**, más su contraseña.
  - **Importación de los 1790 contactos** del CSV de Runamatic, todos como clientes activos. A los que no tienen email se los marca **"falta email"**: cuando el asesor se lo carga, entran en la automatización de invitaciones. Los que no tienen DNI quedan con "datos a completar".
- **Por qué**: "agilizarles el trabajo de no tener que mandar la clave a cada uno" (Ezequiel). El teléfono es el dato que tienen casi todos (1772 de 1790); el email solo 380.
- **Cambia**:
  - D-039, que solo tenía la contraseña cargada por el asesor. Se mantiene como alternativa desde la ficha.
  - D-025, que pedía DNI y email obligatorios para estar activo. Para los importados no se exigen: se completan después.
  - **Resuelve I-23.**
- **Impacto técnico**:
  - **Envío de mails en cola** (`OutboundEmail`):
    - la API anota el mail y el worker lo manda **despacio**, para no quedar bloqueados por spam como `dtf@` (I-22);
    - después de enviarlo se borra el link del texto guardado.
    - El envío usa la API de mail de Hostinger desde una casilla que pueda enviar (`MAIL_SENDER_ADDRESS`). **Hecho el 20/11**:
      - sale desde **`soporte@viavinilo.com`** (lo eligió Ezequiel);
      - se creó un token nuevo con las 6 casillas de sector más `soporte@`, y se revocó el anterior;
      - envío real probado: invitación al cliente N.º 1, enviada, con el link borrado de lo guardado.
  - **Importación hecha en producción (20/11)**: 1789 clientes de Runamatic (más el N.º 1 que ya estaba), 374 con email y 1769 con celular. Primero se hizo una prueba en seco. El CSV se borró del servidor al terminar.
  - **Links de activación** (`AppActivation`):
    - duran 48 h y se usan una sola vez;
    - se guarda solo el hash;
    - pedir uno nuevo anula el anterior;
    - el pedido público siempre responde lo mismo, exista o no el email.
  - **Rutas**:
    - `POST /app/auth/activation/request`, `POST /app/auth/activation/complete`;
    - `POST /customers/invite` (uno, varios o todos los que tienen email y no tienen contraseña);
    - `POST /app/auth/login` acepta email o teléfono.
  - **Importación**: script `apps/api/prisma/import-runamatic.ts`, con prueba en seco. El CSV nunca va al repo. Se normalizan:
    - nombre (se separa en nombre y apellido);
    - teléfono;
    - email;
    - CUIT (con dígito verificador);
    - condición frente al IVA (los textos escritos a mano);
    - domicilio.

    El origen y las etiquetas van a las notas internas. Los emails y teléfonos repetidos se informan y no se duplican.

### D-050 · 20/11/2026 · Verónica + Ezequiel (WhatsApp) · proceso de pedidos: el sistema se adapta a Via Vinilo, no al revés
- **Lo que contó Verónica**:
  - En casi todos los sectores el proceso es el mismo: el cliente manda el archivo por mail y recibe un aviso automático de "recibimos tu mail". Ese aviso no dice que el archivo esté bien para imprimir.
  - Como Hostinger falla y a veces no llega el mail o el aviso, tuvieron que pedirles a los clientes que además manden un WhatsApp ("envié mis archivos", nombre, apellido y mail) como acuse de recibo.
  - Verónica quiere un manual de procesos **más simple** y que el sistema se adapte a su forma de trabajar.
- **Lo que definió Ezequiel** (respuesta a Verónica):
  - **Tres formas de pedir**: mail, envío desde la app y pedido o chat en la app (D-045). Todo llega igual.
  - **Verificación automática del archivo** (píxeles y formato, D-047). Si no cumple, la orden pasa sola a **"Archivo con error"** y se le pide al cliente que lo vuelva a cargar con las especificaciones.
  - **Tableros por sector**, como los de Runamatic hoy, pero **automatizados**.
  - **Cotización desde Conversaciones**: cuando el asesor le pasa el precio al cliente en la bandeja, la orden pasa sola a **"Cotizado"** con ese monto.
  - **Seña**: cuando el cliente manda el comprobante, la orden pasa a **"Seña recibida"**.
  - **Los empleados solo hacen 3 movimientos**: "Impreso", "Listo para retirar" y "Entregado". El resto es automático.
  - **Tableros**: Calandra, DTF, DTF UV, Gran Formato, Látex y Sublimación (cada uno ve solo lo suyo). Se pueden cambiar a gusto; se ve en detalle el lunes 23/11.
- **Por qué**: hoy la gente trabaja alrededor de las fallas del sistema (el WhatsApp extra como acuse). El sistema tiene que dar el acuse solo y mover lo que se puede mover solo.
- **Impacto y puntos a confirmar**:
  - **Acuse de recibo automático**: cuando entra un trabajo, sea por mail o por app, el cliente recibe en la app (push) y por mail "Recibimos tu archivo · pedido VV-…". El estado se ve en la app, así que **no hace falta el WhatsApp de aviso**. Necesita la casilla de envío (D-049) y el push (paso 6).
  - **Choca con el contrato y D-047**: el contrato dice que la IA *sugiere* "Archivo con error" y **el operador confirma** (E1.3). Ahora Ezequiel define que pase **sola**. Ver I-24.
  - **Seña "automática"**: hay que definir cómo se reconoce el comprobante. Opciones: el asesor toca "Seña recibida" al ver el comprobante en la conversación (un clic), o lectura automática del comprobante (monto y CBU o alias). Ver I-25.
  - **Tableros**: la lista de Ezequiel no incluye **TPU** ni **Embroidery** (D-046), ni dice dónde va **Corte** (sub-servicio de Gran Formato con casilla propia). Ver I-26.
  - **"Impreso" de a varios y archivo desde la tarjeta** (D-042) siguen igual.

### D-051 · 20/11/2026 · Desarrollo · Conversaciones: mails y chat de la app en un hilo por cliente (implementa D-041 y D-045)
- **Qué se hizo**:
  - **Un hilo por cliente** (`Conversation`, `Message`). Si el remitente de un mail todavía no es cliente, el hilo queda por su email; cuando se lo da de alta (o manda un trabajo y queda con alta pendiente), ese hilo pasa a ser el del cliente.
  - **Todo mail a una casilla de sector queda en el hilo**, con o sin adjunto, cree o no una orden, y aunque el cliente esté bloqueado. Se guardan el asunto, el texto, los adjuntos, el pedido que creó y el UID para responder. Un mail leído dos veces no se repite.
  - **El asesor responde desde Ventas → Conversaciones**:
    - **por la app**: el cliente lo ve en la pestaña Chat;
    - **por mail**: sale **desde la casilla del sector** del último mail del cliente, a la dirección desde la que escribió, como "Re: …" y **en el mismo hilo** de su mail. Si nunca escribió por mail, sale desde `soporte@`.
    - Los mails salen por la cola del worker (D-049).
  - **Pestaña "Chat" en la app** (reemplaza "Ayuda" en la barra; Ayuda queda en el "?" del chat):
    - el cliente escribe y ve sus mails y las respuestas en el mismo hilo;
    - las respuestas aparecen firmadas "Via Vinilo", nunca con el nombre del empleado;
    - un punto rojo avisa si hay respuestas sin leer;
    - "Consultar por este pedido" abre el chat con el número de pedido.
  - **Bandeja del ERP**:
    - filtros Todas / Sin leer / App / Mail, y búsqueda por nombre, N.º o email;
    - etiqueta del canal del último mensaje, y avisos "No es cliente" y "Alta pendiente";
    - panel con la ficha del cliente y sus últimos pedidos;
    - se refresca cada 10 s.
  - **Permisos**: la bandeja la ven atención y el dueño; producción no.
  - **Se borró la pantalla de muestra del asistente** (`/ayuda/asistente`), que tenía datos inventados.
- **Por qué**: D-041 y D-045 (el equipo no se muda si el mail no está en el ERP, y ningún pedido se pierde por el canal que eligió el cliente) y D-050 (el sistema se adapta a cómo trabaja Via Vinilo).
- **Pendientes**:
  - **Prender la lectura de mails en producción** (`MAIL_SOURCE=hostinger-api`). Desde ese momento los mails nuevos de las 6 casillas entran a Conversaciones y crean pedidos. Lo decide Ezequiel.
  - Avisos push y "Recibimos tu archivo" automático (D-050), paso 6.
  - Cotizar desde la conversación y que pase solo a "Cotizado" (D-050).
  - El asistente IA sigue siendo de la E2 (contrato).
  - Hoy las respuestas de DTF salen desde `dtf@`, que tiene el envío bloqueado (I-22): hasta que Hostinger la desbloquee, esas respuestas van a fallar y quedan en la cola con el error.

### D-052 · 20/11/2026 · Ezequiel · lectura de mails prendida y Pedidos con datos reales
- **Definición**:
  - **Lectura de mails prendida en producción** (`MAIL_SOURCE=hostinger-api`) desde el 20/11, "para que entren datos". Lee las 6 casillas de sector cada minuto; arrancó desde ese momento, sin importar el historial.
    - **No sale ningún mail automático**: `SMTP_URL` está vacío, así que el mail a remitentes nuevos (D-038) se saltea.
    - **El bot sigue apagado**: todavía no existe, y cuando se haga arranca apagado en todos los chats.
    - Los mails no se marcan como leídos en Hostinger.
  - **Ventas → Pedidos con datos reales**: `GET /jobs`, con pestañas (En curso / Listos / Entregados / Todos), sector, canal y búsqueda por N.º, cliente o detalle. Producción ve solo sus sectores. Se borró la vista previa con pedidos inventados.
- **Por qué**: Ezequiel: "lo que es pedido limpialo, que no quede nada de esta información falsa en el sistema".
- **Pendiente**: las pantallas de Administración (comprobantes, cobranzas, compras, IVA, etc.) y Configuración siguen siendo vistas previas de la E3 con datos de ejemplo, marcadas "Vista previa · Etapa 3".

### D-053 · 20/11/2026 · Ezequiel · Ayuda de la app con contenido real y alta de cliente centrada
- **Definición**:
  - **App → Ayuda** deja de ser una vista previa ("Etapa 2" y links muertos). Muestra:
    - cómo preparar y mandar archivos, por servicio: casilla, formato, requisitos, avisos (espejo, formatos bajo responsabilidad) y los instructivos en imagen que ya usa Via Vinilo;
    - qué tiene que decir el mail y cómo nombrar el archivo;
    - precios, señas y pagos: no se publican precios (se piden por el chat o se cotizan con el archivo), las señas por servicio y los datos de Macro y Mercado Pago;
    - horarios de las dos sucursales, con el link al mapa;
    - 10 preguntas frecuentes reales, el link a la tienda de insumos y "Hablar con un asesor" (va al Chat).
  - El contenido está en un solo archivo (`apps/pwa/app/(app)/ayuda/content.ts`) para pasarlo a la base cuando el cliente lo edite desde el ERP (E2).
  - **ERP → Nuevo cliente**: la página angosta se centra en pantallas anchas (antes quedaba pegada a la izquierda con un hueco a la derecha) y los emails y teléfonos van lado a lado.
- **Fuente**: los prompts de los agentes de Runamatic (`docs/referencias/runamatic-agentes.md`), que es lo que hoy se les dice a los clientes. De la web solo se tomó la explicación de dpi y píxeles (por qué sale pixelado aunque diga 300 dpi). No se inventaron precios.
- **Por qué**: Ezequiel pidió armar la Ayuda "con la info de Runamatic y lo que sabés del negocio" antes del bot, que va a usar el mismo contenido.
- **Abierto**: la seña por servicio (I-27).

### D-054 · 20/11/2026 · Ezequiel · el alta pendiente no frena el pedido y se completa con los datos del mail
- **Definición**:
  - Cuando escribe alguien que no es cliente, el sistema crea el **alta pendiente de aprobación** con lo que escribió en el mail. Lee la ficha que suelen mandar ("Nombre o Número de Cliente", "Teléfono", "Lugar a retirar"):
    - nombre y apellido; si no hay ficha, usa el nombre del remitente cuando parece de una persona;
    - teléfono (si no lo tiene otro cliente);
    - el N.º de cliente que dice tener y la sucursal de retiro quedan en las notas internas.
    - Un alta pendiente sin nombre lo toma del próximo mail que lo traiga. Nunca se pisa lo que cargó un asesor.
  - **El alta pendiente es solo una formalidad**: el cliente hace todo el proceso. Sus pedidos entran a "Archivo recibido" y van al tablero, igual que los de un cliente aprobado. Cambia D-014, donde quedaban frenados en "Alta pendiente".
    - Al subir esto, una migración pasa al tablero los pedidos que ya estaban frenados.
    - Hay un script de una sola vez (`node dist/backfill-pending.js` en el worker) que completa las altas viejas con los mails ya guardados.
  - **ERP → ficha del cliente pendiente**:
    - un aviso explica qué verificar;
    - muestra los **clientes parecidos** (mismo teléfono, mismo nombre o el N.º que dijo tener), para no duplicar a los importados de Runamatic que escriben desde un email nuevo;
    - botones **Aprobar alta** (exige nombre, apellido, DNI, email y teléfono, como antes) y **Rechazar** (pide motivo, queda bloqueado y en auditoría; los pedidos ya mandados siguen en el tablero).
  - **Por ahora la lectura es por reglas, no con IA.** Cuando esté el bot, él completa lo que esta lectura no entienda.
- **Por qué**: Ezequiel: "un cliente pendiente de alta puede hacer todo el proceso, solo es una formalidad para que tengan que verificar los datos". Entró el primer pedido real de alguien sin alta (un cliente nuevo, DTF) y quedó como "Cliente N.º 1792" sin datos.

### D-055 · 20/11/2026 · Ezequiel · CUIT con guiones y montos con puntos, al escribir y al mostrar
- **Definición**: los campos se formatean mientras se escribe, y se ven igual en pantalla:
  - **CUIT**: `20-12345678-9`.
  - **DNI**: `30.111.222`.
  - **Montos en pesos**: puntos de miles y coma decimal (`18.500,50`). Un punto tipeado al final (teclado numérico) se toma como la coma. En pantalla siempre `$ 18.500,50`.
  - En la base no cambia nada: CUIT y DNI solo dígitos, montos `Decimal` con punto.
  - Las máscaras están en `@viavinilo/contracts` (`maskCuit`, `maskDni`, `maskAmount`, `parseAmount`).
  - La API acepta el precio escrito con puntos de miles. Antes "18.500,50" se rechazaba.
- **Por qué**: Ezequiel: "CUIT siempre va con los guiones, y los valores monetarios siempre con los puntos, tanto cuando se escriben como cuando se ven en pantalla".

### D-056 · 20/11/2026 · Ezequiel · bot del chat de la app, apagado por defecto
- **Definición**:
  - **Dónde responde**: solo en el **chat de la app**. Los mails los responde siempre una persona. Nunca escribe por WhatsApp (R-NOT-1).
  - **Arranca apagado.** Responde solo si se cumplen las tres cosas:
    - el **interruptor general** está prendido (Conversaciones, arriba; lo prende o apaga solo el dueño y queda en auditoría);
    - el bot está **prendido en ese chat** (botón en el encabezado del hilo; todos arrancan apagados);
    - hay **clave de IA** en el servidor (`OPENAI_API_KEY`). Si falta, el ERP lo avisa.
  - **Qué sabe**:
    - las reglas de los 6 agentes de Runamatic (tono, qué no puede prometer, cuándo derivar);
    - el mismo contenido de la Ayuda de la app, que ahora vive en `@viavinilo/contracts` (`help`) para que los dos digan lo mismo;
    - **los pedidos reales del cliente** (estado, precio si está cotizado, seña, fecha estimada). Esto es lo nuevo respecto de Runamatic, que no veía el sistema.
  - **Qué no hace**: dar precios, cancelar o cambiar pedidos, confirmar pagos, tomar reclamos, diseñar.
  - **Derivación**: en esos casos (o si el cliente pide una persona) responde que un asesor sigue por el mismo chat. El chat queda marcado **"Pide asesor"** (filtro nuevo en Conversaciones) y el bot se apaga en ese chat. Cuando responde una persona, la marca se va.
  - **Nunca pisa a una persona**: si alguien del equipo respondió después del mensaje, no responde. Si el cliente mandó varios mensajes seguidos, responde solo el último, leyendo el hilo completo.
  - Si la IA falla, no responde nada y el mensaje queda para el equipo.
  - Los mensajes del cliente siguen apareciendo sin leer para el equipo aunque el bot responda: mientras el bot es nuevo, nadie deja de verlos.
  - En el ERP las respuestas del bot dicen "Bot". En la app, "Asistente virtual de Via Vinilo".
  - **Técnica**:
    - el worker revisa cada 5 s los mensajes que esperan al bot;
    - el modelo es el de `BOT_MODEL` (por defecto `gpt-4.1-mini`);
    - con `BOT_API_URL` se puede usar otro proveedor compatible con OpenAI, por ejemplo un modelo local con Ollama cuando el VPS alcance (contrato: IA local con OpenAI de respaldo; ver I-20).
- **Por qué**: Ezequiel: "el bot obviamente apagado… dejalo apagado en todos los chats y sacá el prompt de Runamatic", y que pueda responder "según la info del sistema".
- **Pendiente**: que el bot complete datos del alta pendiente (D-054) y que responda mails; las dos cosas, solo si Ezequiel lo prioriza.

### D-057 · 20/11/2026 · Ezequiel · mails legibles, reenvíos del equipo y bot individual con IA local
- **Mails legibles en Conversaciones**: el texto se muestra tal cual, pero ordenado.
  - Los links (Drive, WeTransfer) van aparte, como botones con el nombre del archivo que escribió el cliente ("Carpinteria_A.jpg").
  - Lo citado de un mail anterior queda plegado, por ejemplo la respuesta automática de la casilla ("Ver la respuesta automática de Via Vinilo").
  - Se sacan los renglones vacíos de más. En la base el mail queda igual que llegó.
- **Reenvíos desde una casilla nuestra**:
  - Un "RV:" que el equipo reenvía desde `dtfuv@`, `calandra@`, etc. es del cliente del mail original ("De: Lucía Pérez <…>"): el pedido y el hilo van a ese cliente.
  - En el hilo se ve del lado del equipo como "Reenvío del equipo".
  - Si no se encuentra el remitente original, el mail queda en Conversaciones sin crear cliente ni pedido.
  - Antes se creaba un alta con el email de Via Vinilo (N.º 1806 con `dtfuv@`). El script `node dist/fix-forwards.js` lo corrige una vez.
- **El bot es individual**:
  - Se prende chat por chat con el botón del encabezado; no hay interruptor general.
  - Arriba se ve en cuántos chats está prendido, con un botón "Apagar en todos" (queda en auditoría).
  - Cambia D-056.
- **IA local con Ollama** (cambia D-056: OpenAI queda solo de respaldo):
  - corre en el mismo VPS, en un contenedor `ollama` sin puertos públicos, con 3 de los 4 núcleos y 8 GB como máximo;
  - modelo `qwen2.5:3b`, elegido midiendo en el VPS con el prompt real contra `gemma3:4b` y `llama3.2:3b`: respondió en 3 a 4 s y fue el único que derivó bien "quiero cancelar";
  - el worker precarga el modelo al arrancar.
- **Derivación fija, sin IA**: cancelar o cambiar un pedido, reclamos, precios, comprobantes y pedir una persona van siempre a un asesor (reglas de Runamatic). El modelo chico a veces no derivaba.
- **Paperclip**: no se usa en el camino del chat. En el proyecto de Trip se vio que no sostiene la latencia de un chat; ahí quedó para gobierno y auditoría de agentes. Si se quiere sumar para eso, es un paso aparte.
- **Por qué**: Ezequiel: "que los mensajes queden legibles… cargalo tal cual viene pero ordenado", "que sea individual", "el bot va en local… con Ollama".

### D-058 · 20/11/2026 · Ezequiel · ficha del cliente en Conversaciones, acciones masivas del bot e íconos
- **Ficha en Conversaciones**:
  - Se toca el nombre del cliente en el hilo (o "Ver y editar ficha") y se abre la ficha completa en un panel, sin salir del chat.
  - Es la misma ficha de Clientes (componente compartido `customer-record.tsx`). Al guardar, el chat y la lista se actualizan.
- **Alta pendiente editable sin DNI**: en un alta pendiente se puede corregir el nombre o los contactos sin tener todavía DNI ni apellido. Se exigen al aprobar (D-054). Antes el formulario no dejaba guardar.
- **Acciones masivas del bot**:
  - menú ☰ al lado del botón del bot del chat: "Prender el bot en todos los chats" y "Apagar el bot en todos los chats", con confirmación y auditoría;
  - "Prender en todos" se aplica solo a chats de clientes. Los que piden asesor siguen esperando a una persona.
- **Íconos de la pestaña**: la app de clientes usa el dibujito (la mascota con los rollos). El ERP usa la "V" del logo de Via Vinilo sobre un fondo claro, para que se vea en cualquier barra de pestañas.
- **Por qué**: Ezequiel: "que se pueda tocar el cliente y se abra acá la ficha para editar", "3 barritas… acciones masivas", y los logos.

### D-059 · 20/11/2026 · Ezequiel · lista de Conversaciones con la distribución de Runamatic
- **Definición**: la lista de Conversaciones toma la distribución de la bandeja que Via Vinilo usa hoy en Runamatic, con los colores de Via Vinilo.
  - Arriba: título con el total, los íconos de acción (filtro por canal y ayuda) y un buscador a lo ancho.
  - Tres pestañas iguales: Todas, Sin leer y Pide asesor. El canal (solo chat de la app o solo mails) va en el botón de filtros.
  - Filas más aireadas:
    - avatar grande con el canal del último mensaje en la esquina;
    - nombre y hora relativa ("hace 5 min") arriba;
    - vista previa abajo, con íconos de "bot prendido" y "pide asesor" y el contador de sin leer;
    - etiquetas (alta pendiente, no es cliente) solo cuando corresponden.
  - Se sacó el cartel "Bot apagado en todos los chats". Si el bot está prendido en algún chat, arriba aparece un ícono con la cantidad.
  - Al no tener un chat abierto, el aviso queda centrado.
- **Por qué**: Ezequiel: "me gusta mucho más como se ve en el soft que ya tienen, sin los colores; creo que está mejor distribuido el espacio", y "sacá este cartel".

### D-060 · 20/11/2026 · Ezequiel · el bot sigue el proceso del pedido; avisos de estado al cliente
- **Problema**: en la primera prueba real el bot:
  - saludaba en cada mensaje;
  - hablaba de "tú";
  - convirtió "5.10 × 1.10" en "51 × 110 cm";
  - prometió "te avisamos cuando esté listo" sin que hubiera pedido ni archivo.

  En otra prueba inventó "el archivo se ha recibido". El modelo local de 3B no alcanza para los pasos clave. El de 7B tampoco: en el VPS tardó de 8 a 16 s y también se equivocó en datos.
- **Definición**: el bot responde sin IA los pasos que no pueden fallar, y la IA queda para el resto.
  - **Flujos fijos**:
    - el saludo, una vez por conversación;
    - el trabajo nuevo: pide el archivo por mail a la casilla correcta según el material, sin decir que llegó ni cuándo está;
    - "¿está listo?": responde con los pedidos reales; sin pedidos, lo dice;
    - formato por servicio, sucursal y horario por servicio (DTF y DTF UV en San Juan; el resto en Av. Chile) y tiempos de entrega.
  - **El prompt de la IA**:
    - sabe el orden del pedido: archivo por mail → revisión → Cotizado → Seña recibida → Impreso → Terminado, listo para retirar;
    - repite las medidas tal cual;
    - sabe qué casilla corresponde a cada material;
    - no saluda si ya hubo respuesta en el hilo (memoria por conversación: lee los últimos 12 mensajes).
  - **Controles fijos sobre la respuesta de la IA**: pasa a "vos" las formas de "tú", corrige las casillas mal escritas ("látex@" → "latex@") y, con los avisos apagados, saca cualquier "te avisamos".
- **Avisos de estado al cliente** (arrancan apagados):
  - van por el chat de la app y por mail (desde soporte@, por la cola de mails), nunca por WhatsApp (R-NOT-1);
  - se mandan cuando el pedido pasa a **Archivo recibido**, **Archivo con error** (con el motivo), **Cotizado** (precio, la seña si corresponde y cómo pagarla según el sector) y **Terminado, listo para retirar** (sucursal y horario);
  - los prende solo el dueño, desde el menú ☰ de Conversaciones (queda en auditoría), y solo avisan los cambios desde ese momento;
  - si el cliente no quiere mails, solo le llega por el chat.
- **Pestaña "Enviar" de la app**: simulaba un envío ("¡Recibimos tu trabajo!") sin mandar nada. Ahora explica a qué casilla mandar el archivo según el servicio y abre el correo con la casilla y los datos del cliente ya cargados. Subir archivos desde la app sigue pendiente (I-19).
- **Por qué**: Ezequiel: "antes de avisarle si está listo hay que pedirle el archivo, verificarlo, la cotización, la seña si es necesaria y recién ahí se le avisa", "¿podemos automatizar eso por la app o por mail cuando pase a listo para retirar?".

### D-061 · 20/11/2026 · Ezequiel · comando /reset, avisos en el menú ☰ y prueba del bot con mensajes reales
- **Avisos en el menú ☰ de acciones masivas**: sección "Avisos automáticos a clientes", con el estado (prendidos o apagados) y "Prender" y "Apagar", igual que el bot. Todos ven el estado; los cambia solo el dueño, porque salen mails reales.
- **Comando `/reset`**: si un cliente manda `/reset` por el chat de la app o por mail (en la primera línea), se responde "Memoria borrada correctamente." y el bot deja de recordar todo lo anterior con ese cliente.
  - No se borra ningún mensaje: se guarda desde cuándo lee el bot (`Conversation.botResetAt`), y el equipo sigue viendo el hilo completo.
  - También saca la marca "Pide asesor". El bot sigue prendido o apagado en ese chat como estaba.
  - Por mail, la respuesta sale en el mismo hilo y no crea pedido (resultado `COMMAND` en el log de mails).
  - Sirve para probar el bot desde cero.
- **Prueba de punta a punta con mensajes reales**:
  - Se pasaron por el bot 24 mails reales de clientes y la conversación de prueba de Ezequiel, con el modelo del VPS. Se usó una imagen aparte, sin tocar producción ni la base, y los datos se borraron al terminar.
  - Se agregó `node dist/bot-dry-run.js` para repetir la prueba. Usa la misma decisión que el bot (`decideAnswer`).
  - **Primera pasada: 7 de 27 mal**:
    - "vinilo DTF textil" fue a Ecosolvente;
    - "lo retiro en la sucursal San Juan" respondió horarios;
    - "ahí va en png" respondió formatos;
    - "ENVIAR A LA SAN JUAN" y "urgente, para hoy" recibieron promesas de la IA;
    - con mensajes sin material, la IA mandaba todo a `dtf@`.
  - **Arreglos**:
    - primero cuenta el servicio que nombra el cliente y después el material;
    - horarios, formatos y tiempos se responden solo si es una pregunta;
    - "adjunto", "ahí va" o un nombre de archivo cuentan como trabajo nuevo;
    - urgencia o envío a otra sucursal van a un asesor (regla de Runamatic);
    - la IA no puede nombrar una casilla si el cliente no dijo el material.
  - **Segunda pasada: 27 de 27 con respuesta correcta**: 22 por flujos fijos, 2 derivadas a un asesor y el resto preguntando el material.
- **Por qué**: Ezequiel: "que los avisos se puedan prender y apagar del menú de acciones masivas", "/reset para testear más fácil" y "una prueba end to end con los mensajes de ejemplo de los clientes".

### D-062 · 21/11/2026 · Ezequiel · archivos en Conversaciones (cliente y asesor) y descarga para imprimir
- **Cliente (app → Chat)**:
  - con el clip 📎 elige el servicio, escribe medidas, cantidad y sucursal, y sube el archivo (hasta 150 MB, con barra de progreso);
  - se crea el pedido solo en el tablero de ese servicio, en **Archivo recibido**, igual que si lo hubiera mandado por mail (Ezequiel: "crear el pedido solo");
  - en el chat ve su archivo y lo puede descargar;
  - la pestaña "Enviar" ahora lleva a este camino. El mail sigue sirviendo.
- **Asesor (ERP → Conversaciones)**:
  - adjunta hasta 5 archivos al responder;
  - por la app, el cliente los descarga desde el chat;
  - por mail, salen como adjuntos (hasta 20 MB en total), desde la casilla del sector y en el mismo hilo. La API de Hostinger acepta adjuntos en base64;
  - descarga desde el hilo los archivos subidos por la app y los que mandó él.
- **Tablero → "Descargar archivo para imprimir"**:
  - antes era una vista previa que no descargaba nada; ahora baja los archivos del pedido;
  - la API lo libera con la misma regla que el tablero: cuando el pedido puede pasar a Impreso (cotizado y, si corresponde, con la seña: R-JOB-3) o si ya se imprimió.
- **Técnica**:
  - los archivos se guardan en el mismo volumen que los de los mails (`STORAGE_DIR`, `/app/storage`): los de la app en `app/<cliente>/…` y los del asesor en `conversations/<hilo>/…`;
  - solo formatos de impresión (PDF, PNG, JPG, TIF, AI, EPS, PSD, CDR, SVG, ZIP, RAR);
  - en los mensajes los adjuntos se guardan como `{ name, key, size, mime }`. Los mails viejos siguen con solo el nombre: su archivo está en el pedido;
  - la cola de mails (`OutboundEmail.attachments`) lee los archivos recién al enviar.
- **Pendiente**:
  - los adjuntos de los mails entrantes todavía no se descargan desde el hilo; se bajan desde el pedido, en el tablero;
  - I-19: límite de envíos por cliente y detección de archivos repetidos.
- **Por qué**: Ezequiel: "en ambos se tiene que poder cargar un archivo, tanto del lado del cliente en la app como en el ERP para responder".

### D-063 · 21/11/2026 · Ezequiel · borrado de archivos a 30 días (implementa D-015) y backup diario de la base
- **Borrado de archivos (D-015, ahora implementado)**:
  - todos los días a las 03:30 de Salta, el worker borra del disco los archivos de órdenes **entregadas hace más de 30 días**;
  - las órdenes sin entregar no se tocan;
  - el registro del archivo queda con la fecha de borrado (`JobFile.purgedAt`) y en la auditoría queda cuántos archivos se borraron por orden (`files_purged`);
  - si un archivo no se puede borrar, se reintenta al día siguiente;
  - no alcanza a los adjuntos que manda el asesor al responder (`conversations/…`): no pertenecen a una orden. Si hace falta, se define aparte.
- **Backup diario de la base**:
  - servicio `backup` en `docker-compose.prod.yml` con `deploy/backup.sh`: un `pg_dump` por día en el volumen `backups`, verificado antes de darlo por bueno, y se guardan los últimos 14 días;
  - para restaurar: `pg_restore --clean --if-exists -d viavinilo /backups/db-AAAA-MM-DD.dump`;
  - probado el 21/11: un dump de producción restaurado en una base descartable dio los mismos totales (1.899 clientes, 222 pedidos, 240 mensajes, 139 archivos).
- **Pendiente (importante)**: el backup queda **en el mismo disco del VPS**. Si se rompe el disco o se pierde el VPS, se pierde también el backup. Falta la copia fuera del VPS (base y archivos); hay que definir el destino. **Descartado el 24/11 (D-078): se acepta el riesgo.**
- **Por qué**: al revisar dónde se guardan los archivos, se vio que D-015 estaba decidido pero no programado (el disco crecería unos 120 GB por año) y que no había ningún backup.

### D-064 · 21/11/2026 · Ezequiel · tableros en un desplegable y creación de tableros desde el ERP
- **Menú Producción**: "Tableros por sector" es un desplegable (arranca cerrado, salvo que estés en un tablero). Se sacó el ítem "Tableros" que estaba repetido; en su lugar está "Administrar tableros".
- **Crear tableros** (Producción → Administrar tableros, solo el dueño):
  - nombre, casilla de mail opcional y si lleva el paso "En proceso de calandra";
  - nace con los pasos comunes: Archivo recibido → Cotizado → Seña recibida → Impreso → Terminado → Entregado;
  - se puede desactivar: sale del menú, pero sus pedidos quedan. No se borra;
  - queda en auditoría quién lo creó o lo cambió.
- **Lo que pasa solo con un tablero nuevo**:
  - aparece en el menú sin recargar;
  - si tiene casilla, los mails que lleguen ahí crean pedidos en ese tablero (la lectura ya recorría los tableros activos). El token de la API de mail de Hostinger tiene que tener acceso a esa casilla;
  - el bot lo conoce: si el cliente lo nombra ("necesito TPU"), lo manda a esa casilla o al clip del chat;
  - la app lo ofrece al mandar un archivo desde el chat.
- **Técnica**: el código del tablero pasó de enum a texto (`Sector.code`). La migración convierte la columna en el lugar. El diff automático proponía borrarla y crearla de nuevo, lo que perdía los códigos; se reescribió a mano, tiene un test de conservación y se probó sobre una copia de la base de producción (los 6 tableros conservaron código y pedidos).
- **Pendiente**: editar los pasos de un tablero desde la pantalla (hoy se elige entre la secuencia común y la de calandra), asignar usuarios de producción al tablero nuevo, y sumar los tableros nuevos a la página Ayuda de la app. Sigue abierto I-26 (qué tableros faltan: TPU, Embroidery, Corte): ahora se resuelve creándolos.
- **Por qué**: Ezequiel: "el tablero por sector tiene que ser un desplegable y está 2 veces", "que se puedan crear nuevos tableros y eso se agregue a la información del bot y a la automatización".

### D-065 · 21/11/2026 · Ezequiel · el pedido se mueve solo según el archivo: control automático y reenvío
- **Alcance** (Ezequiel: "que se mueva automáticamente según lo que se vaya conversando con el cliente; después sí o sí se toma manual para la cotización y toda la otra parte del proceso"): lo automático llega hasta que el archivo está bien. Cotizar, seña, Impreso, Listo y Entregado siguen manuales.
- **Control automático del archivo** (implementa D-047, sin IA):
  - el worker revisa cada pedido en "Archivo recibido" que todavía no se controló, llegue por mail o por la app;
  - lee los píxeles del PNG o JPG y los compara con la medida que escribió el cliente: resolución efectiva = píxeles ÷ medida en pulgadas;
  - mínimos de D-047: 250 dpi en DTF y DTF UV, 100 en el resto;
  - el resultado queda en el pedido (`JobOrder.fileCheck`) y se ve en la tarjeta del tablero: "Archivo con problema" (rojo), "Revisar el archivo" (amarillo) o "Archivo controlado" (verde), con el cálculo;
  - **no opina** si el archivo no es PNG o JPG, si el cliente no escribió la medida con unidad o si escribió varias.
- **Paso automático a "Archivo con error"** (avanza I-24):
  - solo cuando la resolución es **menos de la mitad** de la mínima; entre la mitad y el mínimo es una sugerencia y confirma el operador;
  - queda el motivo "Resolución baja" con el cálculo, sin usuario (lo hizo el sistema);
  - **arranca apagado**: lo prende el dueño en Producción → Administrar tableros, y vale para los archivos que lleguen desde ese momento. Queda en auditoría;
  - si los avisos al cliente están prendidos (D-060), el cliente recibe el motivo con el cálculo.
- **Reenvío**: si el cliente tiene **un solo** pedido en "Archivo con error" en ese tablero y manda un archivo nuevo (por mail o por el clip del chat), el archivo se suma a ese pedido, que vuelve solo a "Archivo recibido" y se controla de nuevo. No se crea otro pedido. Con dos o más pedidos en error no se adivina: entra como pedido nuevo.
- **Idempotencia**: un mail de reenvío leído dos veces no duplica el archivo (queda como `DUPLICATE`; el reenvío se registra como `RESENT`).
- **A confirmar** (`TODO(spec): I-24`): el límite de "la mitad del mínimo" para el paso automático lo propuso desarrollo.
- **Fix**: "Administrar tableros" leía el rol del usuario durante el primer dibujo y React tenía que redibujar la página (error de hidratación). Ahora lo lee después de montar.

### D-066 · 21/11/2026 · Ezequiel · respuestas del bot ordenadas y tablero compacto
- **Prueba de punta a punta del chat** (28 preguntas típicas contra el bot del servidor). Primera pasada, lo que estaba mal:
  - la dirección y los horarios salían como un bloque de texto con un link larguísimo;
  - a "gracias" y a "ok" respondía preguntando el material;
  - a "¿hacen envíos?" la IA inventó "Sí, hacemos envíos";
  - pedir el alias para transferir derivaba a un asesor en vez de dar los datos;
  - "¿tienen WhatsApp?", "¿hacen diseños?" y "¿dónde retiro lo de DTF?" los contestaba la IA, mal o de forma rara.
- **Definición**: todo lo que se puede contestar con datos del sistema se contesta sin IA. Flujos nuevos:
  - dirección y horarios por sucursal, en bloques cortos; con el servicio, solo su sucursal; "¿abren los sábados?" y "¿hasta qué hora hoy?" responden eso;
  - datos de pago por servicio (Macro o Mercado Pago) y cuándo se pide seña;
  - cierre ("gracias", "ok"), servicios que se hacen (con los tableros nuevos), espejo, diseño, insumos, retiro por cadete, envíos (se retira en sucursal; si necesita envío, asesor) y contacto (se atiende por el chat).
  - Segunda pasada: las 28 bien; ninguna pasa por la IA salvo las derivaciones fijas.
- **Otros arreglos**:
  - pedir el alias ya no cuenta como "mandó un comprobante";
  - al cortar una respuesta en oraciones, el punto de un mail ("dtf@viavinilo.com") ya no corta la oración;
  - en la app, los links de los mensajes se pueden tocar; el mapa de la Sucursal Centro usa un link corto.
- **Tablero compacto**: cada tarjeta ocupa 3 renglones (número y tiempo, cliente con importe y seña, detalle) y el botón del paso siguiente; se abre con un clic para ver todo. Cada columna tiene su propio scroll. El tilde "Vista compacta" se recuerda en el navegador.
- **Por qué**: Ezequiel: "cuando salen muchos pedidos no se agrupa… que no sea tan largo el scroll para abajo" y "hacé una prueba end to end del bot porque mirá estas conversaciones".

### D-067 · 21/11/2026 · Ezequiel · campanita con avisos reales y Configuración (usuarios, roles, tableros)
- **Campanita**: deja de ser un adorno. Muestra lo que hay pendiente, calculado al momento (no hay una bandeja guardada): chats que piden un asesor, chats sin atención hace mucho, chats con mensajes nuevos, pedidos con archivo con problema, pedidos sin cotizar y altas pendientes sin aprobar. Lo urgente va primero; cada aviso lleva a su pantalla. El punto rojo aparece solo si hay algo. Se actualiza cada 30 segundos.
  - Atención y el dueño ven todo; Producción ve solo los avisos de pedidos de sus tableros.
  - **Tiempos configurables** (Configuración → Avisos, solo el dueño): chat sin atención después de 30 minutos, pedido sin cotizar después de 4 horas, alta pendiente después de 24 horas. Son valores iniciales nuestros: TODO(spec) confirmarlos con Verónica.
  - No manda nada al cliente ni al equipo por fuera del ERP (R-NOT-1 no se toca).
- **Configuración** (rueda, solo el dueño) reemplaza la vista previa con datos de ejemplo:
  - **Usuarios y roles**: crear, editar, desactivar y cambiar la contraseña. A cada usuario se le asigna el rol (Dueño, Atención, Producción) y, si es de Producción, los tableros que ve. Lo que puede hacer cada rol se muestra en la misma pantalla.
  - **Permisos**: se asignan por rol y por tablero. La matriz de permisos a medida (tildar permiso por permiso) sigue siendo de la E3 (D-017); no se adelanta.
  - **Tableros y máquinas**: alta y baja de máquinas por tablero; los tableros se siguen administrando en su pantalla (D-064).
  - **Motivos de error**: alta y baja de los motivos de "Archivo con error" que lee el cliente.
  - **Datos fiscales y Certificados ARCA**: quedan vacíos con el cartel "Etapa 3"; sin datos inventados.
- **Seguridad**: contraseña del personal de 10 caracteres como mínimo; la define el dueño y se la pasa en persona (no se manda por mail ni se vuelve a mostrar). Nunca queda en la auditoría ni en las respuestas de la API. Siempre tiene que quedar un dueño activo y nadie se saca a sí mismo el acceso. Un usuario desactivado deja de entrar al toque. Todo cambio queda en auditoría con quién lo hizo.
- **Por qué**: Ezequiel: "la campanita arreglala que muestre las notificaciones de los mensajes cuando pasa mucho tiempo sin atención un lead… que se pueda configurar en la rueda de configuración que está al lado, y hacé todo el apartado de configuración, roles… que se pueda asignar permisos".

### D-068 · 21/11/2026 · Ezequiel · notificaciones push en la app de clientes
- **Qué**: todo mensaje que le queda al cliente en el chat de la app (respuesta del equipo, respuesta del bot o aviso automático de un pedido, D-060) le llega también como notificación al celular. Al tocarla se abre la app en el chat.
  - No es WhatsApp (R-NOT-1 no se toca): es la notificación de la propia app instalada. El mail sigue como respaldo.
  - Los avisos automáticos de estado siguen apagados hasta que se prendan en el ERP; hoy lo que notifica es la respuesta del equipo.
- **Cómo lo prende el cliente**: en la pantalla principal aparece una tarjeta "Enterate al toque" (una sola vez), o desde Cuenta → Notificaciones en el celular. El interruptor es de cada dispositivo; "Avisos por mail" es de la cuenta. Las dos preferencias ahora las guarda el cliente desde la app (antes solo un asesor).
  - **iPhone**: Apple solo permite notificaciones con la app instalada ("Agregar a inicio"). La app lo explica.
  - Si el cliente las bloqueó en el navegador, la app le dice dónde habilitarlas.
- **Envío**: el worker revisa cada 5 segundos los mensajes nuevos para el cliente y manda la notificación una sola vez. Si falla no se repite (queda el chat y el mail). Un mensaje de más de 30 minutos no se notifica. Si el celular ya no acepta avisos, la suscripción se borra sola. Cliente bloqueado o con las notificaciones apagadas: no se manda.
- **Seguridad**: las claves (VAPID) van por entorno (`VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`); sin claves la app no ofrece notificaciones y el worker no manda nada. Solo se aceptan suscripciones de los servicios de push de los navegadores (Google, Apple, Mozilla, Microsoft), porque el sistema le escribe a esa dirección. Máximo 10 dispositivos por cliente.
- **Pantalla Avisos de la app**: mostraba avisos de ejemplo; ahora muestra los avisos automáticos reales del cliente, o "Todavía no tenés avisos". El punto rojo fijo de la campanita de la app se sacó.
- **Pendiente detectado**: "Mis pedidos" de la app sigue vacío (los pedidos reales del cliente no están conectados, "paso 6"). Es parte de la E1 y va en el PR siguiente.
- **No probado**: la entrega real en un celular. El navegador de desarrollo bloquea notificaciones; hay que probarlo en producción con un Android y un iPhone.
- **Por qué**: el contrato (E1) pide "PWA con… push. Email como respaldo"; era lo que faltaba para cerrar la etapa.

### D-069 · 21/11/2026 · Desarrollo · "Mis pedidos" de la app muestra los pedidos reales
- **Qué**: la app de clientes deja de mostrar la lista vacía. "Mis pedidos" y el detalle salen directo del tablero de producción: estado, descripción, medida, precio, seña, hora estimada, archivos e historial de pasos. Se actualiza solo cada 30 segundos mientras la app está abierta.
- **Qué ve el cliente**:
  - Solo sus pedidos. Pedir el número de otro cliente responde lo mismo que un número que no existe.
  - El recorrido del tablero de su servicio, sin "Archivo con error" como paso y sin "Seña recibida" si el pedido no lleva seña.
  - Con el archivo con error: el motivo que eligió el operador y un botón para reenviarlo por el chat.
  - Con el alta pendiente (D-014): su pedido figura como "Archivo recibido".
  - Hasta 50 pedidos entregados (los más nuevos).
- **Qué no ve**: notas internas, quién movió el pedido, el resultado del control automático ni datos del sistema.
- **Pedidos cancelados**: no se muestran. TODO(spec): confirmar con Verónica si el cliente tiene que verlos como "Cancelado".
- **Por qué**: el contrato (E1) pide "seguimiento automático en la app a partir de los estados de producción" y "órdenes con estado, medida, precio y hora estimada". Estaba pendiente desde D-045 ("paso 6") y la app mostraba "No tenés pedidos en curso" a todos.

### D-070 · 21/11/2026 · Ezequiel · Panel de tiempos con datos reales
- **Qué** (SPEC E1.6): la pantalla deja de estar vacía. Muestra, para los últimos 7, 14, 30 o 90 días y por tablero:
  - **Trabajos por día**, por tablero y por máquina (los que entraron en el período).
  - **Tiempo promedio en cada paso**, por tablero. Se mide de un cambio de estado al siguiente; el paso en el que un pedido está parado ahora no cuenta hasta que salga de ahí.
  - **Pedidos demorados**: los que llevan más de X horas en el mismo paso, del más viejo al más nuevo (hasta 100).
- **Definiciones nuestras** (TODO(spec): confirmarlas con Verónica):
  - Las horas son corridas, no hábiles: un pedido que entra el sábado a la tarde suma el domingo.
  - "Listo para retirar" no cuenta como demorado: espera al cliente, no al taller.
  - El tiempo en el paso se cuenta desde el último cambio de estado, no desde la última edición del pedido.
- **Límite configurable**: "Pedido demorado: más de (horas) en el mismo paso", en Configuración → Avisos. Arranca en 24 horas. **Inicio usa el mismo límite** (antes tenía 2 horas fijas, que con horas corridas marcaba como demorado todo lo que quedaba de un día para el otro).
- **Permisos**: dueño y atención ven todos los tableros; producción, solo los suyos.
- **Por qué**: Ezequiel: "seguí con el panel de tiempos". Era el último punto de la E1 sin datos reales.

### D-071 · 21/11/2026 · Ezequiel · el control de archivos decide en más casos: PDF y medidas sin unidad
- **Problema**: en producción, de 227 pedidos en "Archivo recibido" el control no decidía nada en 195: 92 llegaron por un link y no tienen el archivo guardado, 79 no tenían la medida "con unidad" y 32 no eran PNG ni JPG (30 PDF, 2 CorelDraw).
- **Medidas sin unidad**: muchos clientes escriben "58x30", "0.58x0.40" o "1.50 X 40". Ahora se supone la unidad por el número: con decimales y menor a 10 son metros; un entero de 10 a 2000 son centímetros.
  - Si el número es dudoso no se supone nada: "2481×3508" (son píxeles) o "568 X 1.598" (¿1,598 m o 1598?).
  - **Con la medida supuesta nunca se da el archivo por malo**: como mucho queda "Revisar el archivo", y el pedido no se mueve solo aunque el paso automático esté prendido. El detalle aclara que la unidad se supuso.
  - También se lee la unidad pegada a la x ("153CMX185CM"), que antes no se reconocía.
- **PDF**: se lee el tamaño real de la página. Si coincide con la medida pedida (3% de tolerancia, también girado) queda controlado; si no, "Revisar el archivo" con las dos medidas. La resolución de lo que hay dentro del PDF no se controla.
- **Sin ninguna medida**: el control igual deja un dato útil en la tarjeta para cotizar: "alcanza para imprimir hasta 58 × 100 cm a 250 dpi" o "El PDF mide 58 × 100 cm".
- **CorelDraw (.cdr)**: sigue sin controlarse; son muy pocos.
- **Sin IA**: se evaluó usar el modelo local para leer medidas de texto libre (I-09) y se descartó por ahora: el modelo chico inventa números, y con estas reglas se cubren los casos reales.
- **Pedidos que ya estaban**: después de subirlo se vuelve a controlar todo lo que había quedado sin decidir.
- **Pendiente** (PR siguiente): bajar el archivo de los links de Google Drive (son casi todos los links). TODO(spec): I-24 sigue abierto por el límite del error automático.
- **Por qué**: Ezequiel: "bien, mejorá en todos esos casos".

### D-072 · 23/11/2026 · Ezequiel · los archivos mandados por link de Drive y OneDrive se bajan solos
- **Qué**: cuando un pedido llega con un link de Google Drive o de OneDrive, el servidor baja el archivo y lo guarda en el pedido, como si hubiera venido adjunto. El operador lo descarga desde la tarjeta (con el mismo bloqueo hasta que esté liberado para imprimir) y pasa por el control automático. Cambia lo que decía el SPEC E1.1 ("los links no se descargan en la E1").
- **Por qué ahora**: en producción, 92 de los 195 pedidos que el control no podía decidir no tenían archivo guardado: de los links, 121 son de Drive, 25 de OneDrive y 2 de WeTransfer.
- **Cómo**: el worker revisa cada minuto hasta 3 pedidos abiertos con links sin procesar (los más nuevos primero), así también se van bajando los que ya estaban cargados. Cada pedido se intenta una sola vez. Hasta 5 links por pedido y 150 MB por archivo (el mismo tope que la app).
- **Si no se puede bajar**, la tarjeta lo explica: el link no es público ("pedile al cliente que lo comparta con cualquier persona que tenga el enlace"), ya no existe, pesa más de 150 MB, o es de un servicio que no se baja solo.
- **Qué links**: archivos de Drive (`/file/d/…`, `open?id=`, `uc?id=`) y links compartidos de OneDrive personal (`1drv.ms/<tipo>/c/<cuenta>/<clave>`). No se bajan carpetas ni documentos de Google, WeTransfer (son 2 pedidos y su descarga cambia seguido) ni otros servicios.
- **Seguridad**: el servidor solo se conecta a direcciones de Google Drive y de OneDrive. Cada redirección de la descarga se revisa contra esa lista antes de seguirla; solo https. El nombre del archivo se limpia (sin rutas). El archivo se guarda, nunca se abre ni se ejecuta.
- **OneDrive**: la API pública de OneDrive hoy pide iniciar sesión; se usa la descarga directa del link compartido, probada con links reales el 23/11. Si Microsoft la cambia, esos pedidos van a mostrar "no se pudo bajar" y el operador abre el link del mail como hasta ahora.
- **Retención**: estos archivos se borran igual que los demás, a los 30 días de entregado el pedido (D-015).

### D-073 · 23/11/2026 · Ezequiel · lo que estaba "a confirmar" queda configurable; links sin tope
- **Criterio**: en vez de dejar fijo lo que había que confirmar con Verónica, el dueño lo elige en Configuración → Avisos. Ya eran configurables los tiempos de los avisos y el límite de "demorado" (D-067, D-070). Se suman:
  - **Horas hábiles o corridas**: "Contar los tiempos del taller solo en horario de atención". Apagado (como arranca) se cuentan horas corridas. Prendido, el Panel de tiempos e Inicio cuentan solo lunes a viernes de 8 a 19 y sábados de 8 a 13, hora de Salta. El horario en sí está fijo en el código y es el mismo que usa el bot para decir "fuera de horario"; TODO(spec): confirmar ese horario con Verónica.
  - **Pedidos cancelados en la app**: "Mostrarle al cliente sus pedidos cancelados". Apagado (como arranca) no los ve. Prendido, aparecen en la pestaña de entregados con el estado "Cancelado" y un cartel en el detalle.
- **Inicio** deja de calcular los demorados por su cuenta: usa el mismo cálculo que el Panel de tiempos (mismo límite, misma forma de contar y desde el último cambio de estado, no desde la última edición).
- **Links sin tope por pedido** (cambia D-072): se bajan todos los links de Drive y OneDrive del pedido, no solo los primeros 5. Sigue el tope de 150 MB por archivo. Después de subirlo se vuelven a procesar los pedidos que tenían más de 5 links.
- **Por qué**: Ezequiel: "no pongas tope" y "dejalo configurable".

### D-074 · 23/11/2026 · Ezequiel · el cliente puede cancelar su pedido desde la app hasta "Cotizado"
- **Qué**: en el detalle del pedido de la app aparece "Cancelar este pedido", con una confirmación. Solo mientras el pedido está en "Archivo recibido", "Archivo con error" o "Cotizado" (o con el alta pendiente).
- **Cuándo ya no**: con la seña recibida, impreso, en calandra, listo o entregado. Ahí la app no muestra el botón y, si lo intenta igual, le dice que escriba por el chat. La seña quedó del lado de "ya no" porque hay plata de por medio; TODO(spec): confirmarlo con Verónica.
- **Rastro**: queda en el historial del pedido ("Cancelado por el cliente desde la app") y en la auditoría. El equipo se entera por Conversaciones, con un mensaje del cliente ligado al pedido. Cancelar dos veces no hace nada ni avisa de nuevo.
- **Si justo lo movieron**: la cancelación solo se aplica si el pedido sigue en un estado cancelable en ese instante; si un operador lo pasó a impreso un segundo antes, gana el operador.
- **Relación con D-073**: que el cliente vea después sus pedidos cancelados sigue dependiendo del tilde de Configuración (arranca apagado: al cancelar, el pedido desaparece de su lista).
- **Por qué**: Ezequiel: "lo pueden cancelar si no está en la etapa de impresión o impreso, solo si está en cotización o anteriores".

### D-075 · 23/11/2026 · Ezequiel · el cliente ve sus pedidos cancelados y puede volver a pedirlos, tal cual o con cambios
- **Se ven por defecto** (cambia D-073): el tilde "Mostrarle al cliente sus pedidos cancelados" ahora arranca prendido. Aparecen en la pestaña de entregados con el estado "Cancelado".
- **Volver a pedirlo**: en el detalle de un pedido cancelado hay un botón "Volver a pedirlo". Abre un formulario corto con la medida (ya cargada, se puede cambiar) y "¿Qué cambiás?" (opcional).
  - Es **el mismo pedido**: conserva el número, los archivos y el historial. Vuelve a "Archivo recibido" para que el equipo lo revise y lo cotice de nuevo; no se saltea ningún paso.
  - El precio anterior queda cargado como referencia, pero el pedido no está cotizado hasta que alguien del equipo lo confirme.
  - Si cambia la medida, el control automático del archivo se hace de nuevo con la medida nueva.
  - Para cambiar el archivo, el cliente manda el nuevo por el chat (flujo que ya existe).
- **Rastro**: queda en el historial ("Vuelto a pedir por el cliente desde la app", con los cambios), en la auditoría y como mensaje del cliente en Conversaciones.
- **Límites**: solo se vuelve a pedir un pedido cancelado y propio; un cliente bloqueado no puede. Si después de cancelar el dueño apagó el tilde, el cliente no ve el pedido y tampoco el botón.
- **Fuera de alcance**: "repetir" un pedido ya entregado. Queda en el backlog si lo piden.
- **Por qué**: Ezequiel: "mostralo y que pueda volver a pedirlo o modificarlo y volver a pedirlo".

### D-076 · 23/11/2026 · Ezequiel · links: sin tope de tamaño y más servicios (WeTransfer, carpetas de Drive, Dropbox)
- **Sin tope de tamaño** (cambia D-072): se saca el límite de 150 MB para los archivos que llegan por link. El archivo se escribe directo al disco de a pedazos, sin cargarlo en memoria, y la descarga no tiene límite de tiempo (solo 60 segundos para que el otro servidor empiece a responder).
  - **Único freno, el disco**: siempre quedan 10 GB libres en el servidor. La base de datos y sus copias viven en ese mismo disco; si se llena, se cae todo el sistema. Si un archivo no entra, no se baja (o se corta y se borra lo escrito) y la tarjeta dice "el servidor se está quedando sin lugar en el disco; avisale a soporte".
  - El límite de 150 MB de los archivos que el cliente sube **desde la app** no cambia (D-062).
- **Servicios nuevos**:
  - **WeTransfer** (`we.tl/…`): se le pide la descarga directa a la API de WeTransfer. Si la transferencia tiene varios archivos, llega un .zip. Las transferencias vencen a los pocos días: una vencida figura como "ya no existe o venció".
  - **Carpetas de Drive**: se bajan todos los archivos del primer nivel de la carpeta (no las subcarpetas).
  - **Dropbox**: links compartidos (`/s/…`, `/scl/fi/…`), con descarga directa. No hay casos reales todavía.
- **Links que no son archivos**: los del pie de los mails de Google ("denunciar abuso", "bloquear usuario") se ignoran en silencio; antes dejaban un aviso en la tarjeta.
- **Siguen sin bajarse solos**: Mega, TransferNow, Smash y cualquier otro servicio. La tarjeta avisa que hay que abrir el link desde el mail. No se puede hacer genérico: cada servicio entrega el archivo de una forma distinta, y dejar que el servidor se conecte a cualquier dirección que venga en un mail es un riesgo de seguridad.
- **Seguridad**: igual que en D-072. Cada servicio tiene su lista de direcciones permitidas y cada redirección se revisa; la dirección que devuelve la API de WeTransfer también.
- **Después de subirlo** se vuelven a procesar los pedidos que tenían un link sin bajar (los de más de 150 MB, WeTransfer y la carpeta).
- **Por qué**: Ezequiel: "sacá la limitación de MB y los links de otros servicios que se descarguen también".
- **Ajustes del 24/11/2026** (fuente: lo que se vio en producción al reprocesar):
  - Un link copiado del HTML del mail puede venir con `&amp;` en lugar de `&`: se corrige antes de usarlo.
  - **Drive que contesta "no existe"**: los links que arma Gmail cuando el cliente inserta un archivo de Drive (`docs.google.com/uc?…&revid=…`) solo los abre el destinatario con su sesión; a nosotros Google nos contesta "no encontrado", igual que con un archivo borrado. La tarjeta ahora dice las dos posibilidades y qué pedirle al cliente (compartirlo con "cualquier persona que tenga el enlace" o mandarlo adjunto). Para WeTransfer el texto sigue siendo "ya no existe o venció".
  - **Escritura a disco**: por cada espera al disco quedaba un aviso de error sin soltar (Node avisaba `MaxListenersExceededWarning`). Se corrigió, y un error del disco en medio de la escritura ya no puede tirar el worker.

### D-077 · 24/11/2026 · Ezequiel · el aviso de "link sin bajar" se ve aunque el pedido tenga otro archivo
- **Qué pasaba**: la nota de un link que no se pudo bajar (D-072) se mostraba en la tarjeta solo si el pedido no tenía ningún archivo guardado. Muchos mails traen un adjunto y además un link de Drive (Gmail convierte en link los archivos grandes): el operador veía el control del adjunto y no se enteraba de que faltaba otro archivo. En producción eran 5 de los 10 pedidos con nota.
- **Qué cambia**: el resultado del control lleva un campo aparte, `linkNote`, con la nota del link. La tarjeta lo muestra en "Archivo recibido" como "Link sin bajar: …", sea cual sea el resultado del control (bien, revisar, con problema o sin decidir).
- No cambia el veredicto ni el paso automático a "Archivo con error": es solo un aviso.
- **Después de subirlo** se vuelve a pasar el control por los pedidos que tienen una nota de link.
- **Por qué**: Ezequiel aprobó el cambio el 24/11 al ver el caso en producción ("sí, hacelo").

### D-078 · 24/11/2026 · Ezequiel · cierre de pendientes de la E1: push, backup fuera del VPS, `dtf@` y casillas
- **Push en teléfono real**: Ezequiel lo probó y funciona ("anda"). Con esto queda hecha la prueba de punta a punta mail → tablero → push de la definición de "hecho".
- **Copia de seguridad fuera del VPS: descartada** (cierra el pendiente de D-063). Queda solo el backup diario de la base en el mismo disco del servidor.
  - **Riesgo aceptado**: si se pierde el disco o el VPS, se pierden la base, los archivos y también las copias; no hay forma de restaurar desde otro lado.
  - **Por qué**: Ezequiel: "el VPS no va a fallar; si lo hace nos desquitamos con Hostinger". Si se quiere retomar, las opciones eran los backups de Hostinger, Google Drive o Backblaze/S3.
- **`dtf@` bloqueada para enviar (I-22)**: no depende de APOC. Lo tiene que pedir el cliente a Hostinger; no frena la entrega de la etapa.
- **Lectura de casillas**: el 24/11 se revisó el error 503 que la API de mail de Hostinger había devuelto una vez para DTF y Látex. Las 6 casillas se leen cada minuto sin error y no hubo fallos de lectura en 48 horas; fue una caída puntual de Hostinger. Dato a mirar: la casilla de **Látex** se lee bien pero nunca recibió un mail (I-26: confirmar si los trabajos de Látex entran por otra casilla).
- **Por qué**: respuestas de Ezequiel al repaso de lo que faltaba de la E1.

### D-079 · 24/11/2026 · Reunión con Verónica y Ricardo (grabación de Fathom) + Ezequiel · pulido de la E1: panel del pedido, seña al cotizar y fecha día/mes
- **Fuente**: reunión del 24/11 (Verónica, Ricardo y Ezequiel), los mensajes de WhatsApp de ese día y las indicaciones de Ezequiel al repasarla. La E2 no arranca hasta cerrar este pulido.
- **Implementado en este PR**:
  - **Panel del pedido**: al tocar una tarjeta del tablero se abre un panel dentro del sistema con todo el pedido: cliente, lo que escribió, medida, precio, seña, archivos para descargar, resultado del control del archivo, máquina, historial y las acciones (cotizar, error de archivo, cancelar, imprimir sin seña). Reemplaza a la ventana emergente que solo pedía precio y fecha, y a la tarjeta compacta que se abría dentro de la columna y quedaba cortada.
    - **Por qué**: Ezequiel: "se ve re mal que se abra una pestaña emergente"; quiere "una ventana ahí dentro del sistema con toda la información, el adjunto para descargar y demás". Además se cotizaba sin ver el pedido.
    - La descarga del archivo sigue la regla de D-062 (se libera al cotizar y, si lleva seña, al registrarla). `TODO(spec): I-17` sigue abierto: en la reunión Verónica describió "reciben el archivo, se descarga, se cotiza", que es descargar **antes** de cotizar. Falta que Ezequiel lo defina.
  - **Seña al cotizar**: el formulario de cotizar pide, además del precio, la seña que tiene que dejar el cliente (opcional). Con un monto, el pedido queda "Esperando seña de $X" (tarjeta, panel y app del cliente, que ya mostraba el monto) y no se puede imprimir sin registrarla (R-JOB-3). Vacío: el pedido no lleva seña y pasa directo a impresión. El cambio queda auditado (`deposit`).
    - **Por qué**: Verónica: "que el cliente vea que es tanta la cotización y que tiene que dejar tanto de seña… no quiero tener más deudas de clientes". Se deja abierto, a pedido de ella, que algunos clientes no dejen seña.
    - La seña no puede ser mayor que el precio.
  - **Fecha en día/mes/año y 24 h**: el campo "Listo para retirar" usaba el selector del navegador, que en la PC de la demo mostraba mes/día y AM/PM. Ahora se escribe `24/11/2026` y `18:00`; siempre es hora de Salta.
- **Definiciones de la reunión que quedan para los PR siguientes** (en este orden):
  1. **Columna "Esperando seña"** en el tablero, entre Cotizado y Seña recibida. **Hecho en D-081.**
  2. **Sectores reales (resuelve I-26)** — **hecho en D-082**: Gran Formato con Látex, Ecosolvente, UV rollo a rollo, UV rígidos y Cortes; DTF Textil, DTF UV y TPU; Sublimación y Calandrado aparte. Sin Embroidery ("vamos a tener solo TPU"). Látex deja de ser un tablero propio.
  3. **Sucursal de retiro** — **hecho en D-083** — (Av. Chile o San Juan) elegida al hacer el pedido, visible en la tarjeta. Hay una camioneta que cruza pedidos dos veces por día; el asistente no decide el lugar.
  4. **Trabajos por cliente** — **hecho en D-084**: ver todos los pedidos de un cliente en todos los sectores, para que caja los junte.
  5. **Número de cliente de Tango** visible y buscable; Ezequiel lo exporta cuando Ricardo le dé acceso por TeamViewer.
  6. **Máquinas reales por sector**: Ricardo pasa el listado (I-10). La asignación de máquina ya existe.
- **Error de archivo automático (I-24)**: Ezequiel pidió que el pedido con archivo mal pase solo a "Archivo con error" en vez de quedar marcado con un punto. El mecanismo ya existe (D-065) y está apagado en producción; se prende desde Configuración. Antes de prenderlo hay que revisar un caso visto en la demo (un pedido de DTF UV controlado como "2800 × 5000 cm, 3 dpi"), porque con el paso automático ese cliente habría recibido un aviso de error equivocado.
- **Sin definir todavía**: cómo calculan una cotización (para automatizarla), y cuándo se mandan las invitaciones a los clientes.

### D-080 · 24/11/2026 · Ezequiel + revisión de producción · una medida dudosa no da el archivo por malo
- **Qué pasaba**: de los 11 pedidos que el control marcaba como "Archivo con problema" el 24/11, 4 no tenían el archivo mal sino la medida mal leída: el cliente puso mal la unidad ("28x50 mts", "58 mts x 75.05 cm", "58 x 1,50mts") o escribió varias medidas y se tomó la que no era ("4mx2" junto a "58x 79").
- **Decisión**: en esos casos el control pide revisar en vez de marcar error:
  - **Medida imposible**: más de 3,2 m en el lado corto o más de 50 m en el largo. El aviso dice que la medida no parece real y cuánto se puede imprimir con ese archivo.
  - **Varias medidas**: si además de la medida usada el cliente escribió otro par suelto ("58x300"), la baja resolución queda como "Revisar el archivo".
- **Por qué**: Ezequiel pidió que el archivo con error pase solo a "Archivo con error" (D-079). Con el paso automático prendido, esos 4 clientes habrían recibido un aviso de error equivocado. El paso automático sigue saliendo solo con el caso claro: una sola medida, con unidad, posible, y resolución menor a la mitad del mínimo.
- **Impacto**: `checkFile` en `packages/contracts`. Sin migración. Al desplegar se vuelven a controlar los pedidos en "Archivo recibido" que estaban marcados con error.
- **Abierto**: `TODO(spec): I-24` — los topes (3,2 m y 50 m) son provisorios hasta tener el ancho real de cada máquina (I-10). El paso automático se prende desde Configuración.

### D-081 · 24/11/2026 · Reunión con Verónica y Ricardo · columna "Esperando seña" en el tablero
- **Decisión**: el tablero muestra una columna **Esperando seña** entre "Cotizado" y "Seña recibida", con los pedidos cotizados a los que se les pidió seña y todavía no la dejaron. Los cotizados sin seña quedan en "Cotizado", listos para imprimir.
- **Cómo**: no es un estado nuevo. El pedido sigue "Cotizado" hasta que se registra la seña; la API separa la columna según `depositRequired` y `depositPaidAt` (cada columna trae un `key`). Así no cambian las reglas de pasos (R-JOB-3), los avisos al cliente ni la app, y no hace falta migración.
- **Por qué**: en la reunión del 24/11 se acordó "una columnita más: cotizado, esperando seña y seña recibida", para ver de un vistazo qué pedidos están frenados por la seña (D-079).
- **Impacto**: `GET /jobs/board` devuelve una columna más en los sectores cuya secuencia tiene seña. El resumen de Inicio no cambia: sigue contando esos pedidos como cotizados.

### D-082 · 24/11/2026 · Reunión con Verónica y Ricardo + WhatsApp del 24/11 · sectores reales: sub-servicios de Gran Formato, DTF Textil y TPU (resuelve I-26)
- **Definición del cliente** (WhatsApp de Ricardo y Verónica, 24/11): "GRAN FORMATO: 1- Látex, 2- Ecosolvente, 3- UV rollo a rollo, 4- UV rígidos, 5- Cortes" y "DTF Textil, DTF UV, TPU". Sublimación y Calandrado van aparte. Embroidery no va ("vamos a tener solo TPU").
- **Decisión**:
  - **Tableros**: Calandrado, DTF Textil (antes "DTF"; el código sigue siendo `DTF`), DTF UV, Gran Formato, Sublimación y **TPU** (nuevo).
  - **Sub-servicios**: Látex, Ecosolvente, UV rollo a rollo, UV rígidos y Cortes son tableros hijos de Gran Formato (`Sector.parentId`). No tienen pestaña propia: sus pedidos se ven juntos en el tablero de Gran Formato, cada tarjeta dice de cuál es y se puede filtrar por sub-servicio.
  - **Látex deja de ser un tablero aparte**. Conserva su casilla: lo que llega a `latex@` entra a Gran Formato marcado como Látex.
  - Un pedido se puede pasar de un sub-servicio a otro desde el panel del pedido (por ejemplo, un mail que llegó a `granformato@` y era de Ecosolvente). Solo dentro del mismo tablero; queda auditado (`service`).
  - **Permisos (D-017)**: quien tiene Gran Formato ve todos sus sub-servicios; quien tiene solo un sub-servicio entra al tablero de Gran Formato y ve solo lo suyo.
  - **App de clientes**: al mandar un archivo, UV rígidos, Ecosolvente, UV rollo a rollo, Corte y Látex entran con su sub-servicio. TPU aparece como servicio para elegir.
  - **Avisos**: TPU se retira y se paga en la sucursal Centro, como DTF Textil y DTF UV (así lo dice la Ayuda cargada en D-053).
- **Por qué sub-servicios como tableros hijos y no un campo suelto**: cada uno puede tener su casilla, sus máquinas, sus pasos y sus operadores con lo que ya existe (D-064), sin duplicar reglas.
- **Impacto**: migración `20261124200000_sector_parent` (agrega `parentId`, renombra DTF, cuelga Látex de Gran Formato y crea Ecosolvente, UV rollo a rollo, UV rígidos, Cortes y TPU con los pasos y máquinas del tablero del que salen). `GET /sectors` devuelve solo tableros, con sus `services`; `GET /jobs/board` acepta `service`; nuevo `PATCH /jobs/:id/service`.
- **Abierto**:
  - **Casillas `cortes@` y `tpu@`**: los tableros nuevos nacen **sin casilla**, a propósito. Prenderlas hace que el sistema lea esas casillas y cree pedidos y avisos a clientes reales; se cargan desde Producción → Tableros cuando Ezequiel lo decida.
  - `TODO(spec): I-10` — máquinas reales por sector: los nuevos heredan las de Gran Formato o DTF hasta tener el listado de Ricardo.
  - Resolución mínima de TPU: queda en 100 dpi (el valor general) hasta confirmarla; DTF Textil y DTF UV siguen en 250.
  - Crear sub-servicios desde el ERP: hoy solo por migración.

### D-083 · 24/11/2026 · Reunión con Verónica y Ricardo · sucursal de retiro en cada pedido
- **Definición del cliente**: hay clientes que piden en varios sectores y quieren juntar todo en una sucursal ("retiro en la Chile" o "retiro en la San Juan"). Una camioneta cruza pedidos entre las dos dos veces por día. Verónica: "no quiero que el bot decida"; hay que saberlo "en el momento que hace el pedido para que ya salga con el destino".
- **Decisión**:
  - Cada pedido guarda dónde lo retira el cliente (`JobOrder.pickupBranch`: `chile` o `san-juan`).
  - **App**: al mandar un archivo, el cliente elige la sucursal en un paso propio (antes iba escrito en la nota). Se propone la sucursal donde se produce el servicio y la puede cambiar.
  - **Mail**: si el mail dice dónde retira ("retiro en la San Juan", "lo paso a buscar por la Chile"), se toma de ahí. Solo cuenta junto a retirar, buscar o pasar, para no confundirlo con la dirección de una firma; si nombra las dos o ninguna, queda **sin definir**.
  - **Taller**: la tarjeta muestra "Retira en …" y el panel del pedido tiene un desplegable para definirla o corregirla. El cambio queda auditado (`pickup`).
  - **Aviso de "listo para retirar"**: nombra la sucursal elegida (dirección y horario). Si no hay elección, la del servicio, como hasta ahora.
- **Por qué**: que caja pueda juntar los trabajos de un cliente y que el pedido se traslade a tiempo, sin depender de leer el mail.
- **Impacto**: migración `20261124230000_pickup_branch` (una columna, sin tocar datos). `POST /app/chat/files` acepta `pickupBranch` (opcional, para no romper la app ya instalada); nuevo `PATCH /jobs/:id/pickup`; `GET /app/jobs/:n` devuelve `pickup`.
- **Abierto**: los pedidos anteriores quedan sin definir. Ojo que "después lo vamos a tener que cambiar porque vamos a unificar todo" (Verónica): cuando unifiquen sucursales, esto se revisa. El asistente del chat todavía no pregunta la sucursal.

### D-084 · 24/11/2026 · Reunión con Verónica y Ricardo · pantalla "Trabajos por cliente"
- **Definición del cliente**: muchos clientes piden en Calandra, Gran Formato y DTF a la vez, y para encontrar todos sus trabajos había que ir tablero por tablero. Verónica: "trabajos por cliente me gustó"; lo usa la chica de caja para unificar los pedidos de un cliente.
- **Decisión**: nueva pantalla **Producción → Trabajos por cliente**.
  - Muestra los pedidos **en curso** (ni entregados ni cancelados) agrupados por cliente, de todos los sectores juntos: tablero y sub-servicio, estado ("Esperando seña" incluido), sucursal de retiro, importe y fecha prometida.
  - Arriba van los clientes con algo **listo para retirar**, después los que más trabajos tienen. Cada cliente dice en cuántos sectores tiene trabajos y la suma de lo cotizado.
  - Filtros: buscar por cliente, N.º de cliente o N.º de pedido; por sucursal de retiro (D-083); y "solo con trabajos en varios sectores", que es el caso que hay que juntar.
  - El número de pedido lleva al tablero donde se mueve. Es una pantalla de consulta: no cambia estados.
  - **Permisos (D-017)**: producción ve solo los trabajos de sus sectores.
- **Impacto**: `GET /jobs/by-customer`. Sin migración.
- **Abierto**: hasta 200 clientes por pantalla; si el volumen crece hay que paginar. Para el historial completo de un cliente (también lo entregado) sigue estando su ficha y Ventas → Pedidos.

### D-085 · 24/11/2026 · Ezequiel + revisión de producción · "Trabajos por cliente" por páginas y con los clientes plegados
- **Qué pasaba**: la pantalla de D-084 mostraba hasta 200 clientes con todos sus pedidos desplegados. En producción hay 303 clientes con trabajos en curso (562 pedidos), así que 103 quedaban afuera sin aviso salvo que se usara el buscador.
- **Decisión**:
  - La lista va **por páginas** de 30 clientes, con todos los clientes.
  - Cada cliente arranca **plegado**, con su renglón de resumen (sectores, cantidad de trabajos, listos para retirar y total cotizado); se abre con un clic. Si una búsqueda deja 5 clientes o menos, se muestran abiertos.
  - "Solo con trabajos en varios sectores" pasa a filtrarse en la API, para que el conteo y las páginas sean correctos.
- **Por qué**: una pantalla para juntar los trabajos de un cliente no puede esconder clientes. Ezequiel aprobó el arreglo al ver los números de producción.
- **Impacto**: `GET /jobs/by-customer` acepta `page`, `pageSize` y `several`, y devuelve `page` y `pageSize`. Sin migración. Cierra el punto abierto de D-084.

### D-086 · 24/11/2026 · Ezequiel (después de probar el sistema) · archivo descargable antes de cotizar, medida editable, arrastrar tarjetas y error automático prendido
- **Archivo descargable en cualquier paso (resuelve I-17)**: se quita el bloqueo de D-062 que liberaba el archivo recién al cotizar (y con la seña).
  - **Por qué**: Ezequiel: "el archivo se puede ver antes porque lo tienen que ver para cotizar, así que se lo habilitamos antes". Coincide con lo que describió Verónica el 24/11 ("reciben el archivo, se descarga, se cotiza").
  - **Qué se pierde**: el bloqueo era la forma de obligar a mover la tarjeta (D-032). Ahora el orden lo sostienen los pasos obligatorios y la seña (R-JOB-3), no la descarga. Sigue valiendo el permiso por sector (D-017).
- **Medida editable**: el taller corrige la medida pedida desde el panel del pedido (lápiz al lado de la medida). El control automático del archivo se vuelve a hacer con la medida corregida, que pasa a valer por sobre lo que escribió el cliente. Queda auditado (`measure`).
  - **Por qué**: las medidas mal escritas (D-080) quedaban "para revisar" sin forma de resolverlas en el sistema.
- **Arrastrar tarjetas**: una tarjeta se puede arrastrar a la columna siguiente para avanzarla; hace lo mismo que el botón (al cotizar abre el formulario). A "Archivo con error" pide el motivo. Soltarla más adelante no hace nada y avisa que los pasos no se saltean.
  - **Por qué**: Ezequiel esperaba que el tablero funcione arrastrando ("no funciona lo de arrastrar tarjetas"); hasta ahora solo se avanzaba con el botón.
- **Error de archivo automático prendido en producción (I-24)**: a pedido de Ezequiel, el 24/11 se prendió `auto-file-error`. Vale para los archivos que lleguen desde ese momento: un archivo con resolución menor a la mitad del mínimo, con una sola medida clara y posible (D-080), pasa solo a "Archivo con error" y el cliente recibe el aviso. Se apaga desde Configuración.
- **Pedido de prueba**: a pedido de Ezequiel se cargó un pedido de prueba (VV-000564, DTF Textil) en su cuenta de cliente N.º 1, para ver el seguimiento en la app. Es el único dato no real del sistema; borrarlo cuando termine de probar.
- **Impacto**: `GET /jobs/:id/files/:fileId` ya no devuelve 403 por el estado; nuevo `PATCH /jobs/:id/measure`. Sin migración.

### D-087 · 24/11/2026 · Ezequiel · "Enviar" de la app como formulario tipo mail (resuelve I-19)
- **Decisión**: el apartado **Enviar** de la app de clientes deja de ser una explicación con un link al correo y pasa a ser un formulario que arma el mismo mail que el cliente mandaba a la casilla: De (su nombre), Asunto (se arma solo: nombre, servicio, medida y copias), servicio, **ancho × alto con unidad**, copias, sucursal de retiro (D-083), aclaraciones y el archivo adjunto. Al enviar, el pedido se crea en el tablero del servicio y la app muestra el número.
- **Por qué**: Ezequiel: "que sea como armar el mail, así es mucho más fácil para el sistema pasarlo a pedido con esa info". Con cada dato en su campo el pedido nace con la medida exacta y no hay que interpretar texto libre, que es de donde salen las medidas mal leídas (D-080).
- **Cómo**:
  - Usa la subida que ya existía para el clip del chat (`POST /app/chat/files`), con tres campos nuevos y opcionales: `widthCm`, `heightCm` y `copies`. El pedido guarda la medida en `measure` y en `requestedSpecs.measures`, así el control del archivo no tiene que adivinarla.
  - El pedido queda también en el chat del cliente, como hasta ahora, con "Medida y cantidad".
  - Siguen funcionando el mail a la casilla y el clip del chat. El formulario ofrece abajo el mail como alternativa.
- **Impacto**: sin migración. Resuelve I-19 en lo que hace a subir archivos desde la app.
- **Abierto**: no hay tope de envíos por cliente ni aviso de archivo repetido (la otra mitad de I-19). Un trabajo con varias medidas distintas se manda de a uno o se aclara en el texto.

### D-088 · 24/11/2026 · Ezequiel · botón para eliminar pedidos
- **Decisión**: el panel del pedido tiene un botón **Eliminar pedido**, visible solo para el **dueño**. Pide el motivo y avisa qué pasa antes de confirmar.
  - Es un **borrado lógico** (`deletedAt`): el pedido deja de verse en el tablero, en los listados, en "Trabajos por cliente" y en la app del cliente, pero queda en la base con su historial. Queda en el log de auditoría (`delete`) con quién, cuándo, el estado, el importe y el motivo.
  - No avisa al cliente, y los avisos que el pedido tuviera pendientes no se mandan.
  - No hay "deshacer" en pantalla: recuperarlo es una operación de soporte sobre la base.
- **Por qué**: Ezequiel lo pidió al terminar de probar ("habilitame un botón para eliminar pedidos"): hacen falta para sacar pedidos de prueba, duplicados o cargados por error. Solo el dueño, porque un pedido eliminado desaparece también para el cliente; para una baja real del cliente sigue estando "Cancelar", que queda a la vista.
- **Impacto**: `DELETE /jobs/:id` con `reason`. Sin migración. El mail que originó el pedido no lo vuelve a crear: la idempotencia por Message-ID sigue valiendo porque el registro no se borra.
- **Abierto**: si atención también tiene que poder eliminar, se agrega el rol.

### D-089 · 24/11/2026 · Ezequiel (después de la prueba de punta a punta) · Inicio: estadísticas correctas, totales en pesos, filtros y permiso para verlos
- **Qué estaba mal** (informe `docs/INFORME-PRUEBAS-2026-11-24.md`):
  - "En producción" contaba todo lo no entregado: en producción mostraba 571 y 570 estaban en "Archivo recibido", sin cotizar.
  - El cuadro "Conversaciones" era un texto fijo ("todavía no hay") aunque había 312, con 283 sin leer.
  - No había ningún total en pesos ni forma de elegir el período.
  - Inicio bajaba los tableros completos y contaba en el navegador (con tope de 1.000 pedidos por tablero).
- **Decisión**: Inicio se rehace sobre un resumen que calcula la API (`GET /jobs/summary`).
  - **En el taller ahora** (no depende del período): Para cotizar, Con error de archivo, Esperando seña, En producción (cotizado sin seña pendiente, con seña, impreso o en calandra), Listos para retirar y Demorados.
  - **Período**: Hoy, 7 días, 30 días, Este mes o fechas elegidas (día/mes/año), y filtro por sector. Muestra pedidos que entraron y pedidos entregados.
  - **Totales en pesos del período**: Total entregado (precio de los pedidos entregados), Total cotizado y Señas registradas.
  - **Gráfico por sector** con las cinco franjas; los sub-servicios suman en su tablero. Cada fila lleva al tablero.
  - **Conversaciones sin leer**: cantidad y las últimas cinco. Solo para dueño y atención.
- **"Total facturado"**: Ezequiel lo pidió con ese nombre. Hoy el sistema no factura ni registra cobros (Etapa 3), así que se muestra como **Total entregado** con la aclaración en pantalla de que es lo que corresponde facturar, no lo cobrado. Cuando exista la facturación ARCA, ese número pasa a salir de los comprobantes.
- **Permiso para ver los pesos**: nuevo permiso por usuario `canSeeBilling` ("Puede ver el total entregado, cotizado y las señas en Inicio"), que el dueño marca en Configuración → Usuarios. El dueño los ve siempre. Sin el permiso la API no manda los montos (no es solo ocultarlos en pantalla). El cambio queda auditado.
  - **Por qué por usuario y no por rol**: los roles son tres y fijos; Ezequiel pidió poder asignar quién lo ve. Un permiso suelto lo resuelve sin rehacer el esquema de roles.
- **Impacto**: migración `20261125010000_user_can_see_billing` (una columna, por defecto apagado). Se actualiza también el texto de "Qué puede hacer cada rol".
- **Abierto**: el permiso solo cubre los totales de Inicio; los precios de cada pedido los siguen viendo todos los que ven el pedido, porque los necesitan para cotizar y cobrar la seña.

### D-090 · 24/11/2026 · Revisión de producción · el buscador de Ventas → Pedidos fallaba al buscar por nombre
- **Qué pasaba**: al buscar texto en Ventas → Pedidos ("pedro", "a") la API devolvía error 500 y la lista no cargaba. Se vio en los registros de producción el 24/11, justo después del despliegue de D-089, con alguien usando el buscador.
- **Causa**: una expresión regular mal escrita (`/D/` en vez de `/\D/`) dejaba el nombre como si fuera un número de pedido. Buscar por número sí andaba, por eso el test que había no lo detectó. El error estaba desde que se hizo el listado; no lo introdujo ningún cambio del 24/11.
- **Arreglo**: se corrige la expresión y se agrega un test que busca por nombre, por una letra y por "VV-000123".
- **Impacto**: solo `GET /jobs` con `search`. Sin migración.

### D-091 · 24/11/2026 · Ezequiel (pendientes del informe de pruebas) · medida corregida en pedidos con error, horas en 24 h y textos de avisos
- **Medida corregida en un pedido con error**: si el pedido está en "Archivo con error" porque lo puso el **control automático**, al corregir la medida vuelve a "Archivo recibido" y se controla de nuevo con la medida nueva. Al cliente no se le avisa "recibimos tu archivo" (no mandó nada). Si el error lo puso una persona (colores, fuentes, etc.), corregir la medida no mueve el pedido.
  - **Por qué**: antes quedaba el cartel viejo ("Para 58 × 100 cm da 25 dpi") y la única salida era tocar "Archivo corregido", que le mandaba al cliente un aviso falso.
- **Título del pedido**: en los pedidos de la app la descripción empieza con la medida; al corregirla se actualiza también ahí, para que tablero, Pedidos y app no muestren la vieja.
- **Horas en 24 h en la app del cliente** ("17:30" en vez de "05:30 p. m."), igual que el ERP. También se fija la zona horaria de Salta en el chat.
- **Avisos al cliente**:
  - El aviso de error ofrece mandar el archivo corregido **por el chat de la app** o por mail (antes solo nombraba la casilla). Se quita el doble punto final.
  - La descripción del pedido va recortada a 60 caracteres; entera hacía los avisos muy largos.
- **Descripción de los pedidos de la app**: ya no repite "Servicio: DTF Textil" (el servicio es el tablero del pedido).
- **Impacto**: sin migración. Resuelve los puntos A-2, A-3, A-7, A-8, A-9 y A-10 del informe `docs/INFORME-PRUEBAS-2026-11-24.md`.
- **Abierto**: A-1 (arrastre de tarjetas con mouse real y en pantallas táctiles) y A-12 (un pedido entregado sigue mostrando "Saldo a pagar", porque el cobro del saldo es de la Etapa 3).

### D-092 · 24/11/2026 · Ezequiel (captura de un chat real) · el bot informa el estado real del archivo, y los mails se clasifican en los sub-servicios sin casilla
- **Bot, qué pasó**: en un chat real el cliente preguntó "¿tenés mi archivo?" y "¿está correcto?" y el bot contestó tres veces lo mismo: "Apenas llegue tu archivo, lo veré en el sistema…", incluso con el pedido en "Archivo con error".
  - **Causa**: esas preguntas no estaban en los flujos fijos (D-060), así que las contestaba la IA, y el modelo local inventó. Además el bot no conocía el motivo del error de archivo, solo el nombre del estado.
- **Bot, decisión**:
  - Las preguntas por el archivo ("¿tenés mi archivo?", "¿llegó?", "¿está correcto?", "¿tiene algún error?") se contestan con un **flujo fijo**, sin IA, con los pedidos reales del cliente.
  - Por pedido dice: en "Archivo con error", el motivo y el detalle del control y que lo mande corregido con el clip; en "Archivo recibido", si el control dio bien, si lo está revisando el equipo o que falta cotizar; en el resto, el estado.
  - **No repite**: si la IA va a decir exactamente lo mismo que ya dijo en ese chat, el bot deriva a un asesor y se apaga en ese chat.
  - La IA también recibe el motivo del error en el contexto.
- **Mails a sub-servicios sin casilla**: Cortes, Ecosolvente, UV rollo a rollo, UV rígidos y TPU no tienen casilla. Cada mail que entra a la casilla de Gran Formato (o a la de DTF Textil y DTF UV, para TPU) se revisa: si nombra **un solo** sub-servicio, el pedido entra directo en ese; si nombra varios o ninguno, queda en el tablero de la casilla para que lo clasifique una persona.
  - **Por qué**: Ezequiel: "esas casillas que faltan, que revise todos los mails que llegan y se fije si es alguna de esas". Evita depender de crear casillas nuevas.
  - **Palabras**: látex; ecosolvente; "UV … rollo" o "rollo a rollo"; "UV … rígido", "rígidos" o "cama plana"; "ploteo/plotter/servicio de corte", "solo corte" o un asunto que empieza con "corte"; TPU. "Con corte" suelto no cuenta, porque lo dice casi cualquier pedido de vinilo.
  - El archivo corregido y el control de duplicados (Message-ID) miran toda la familia de la casilla, para no duplicar pedidos que quedaron en un sub-servicio.
- **Impacto**: sin migración. `bot-dry-run` acepta pedidos de ejemplo para probar el bot real con un pedido en error.
- **Abierto**: los pedidos que ya estaban en Gran Formato y DTF no se reclasifican solos; se puede correr una pasada sobre los existentes. `TODO(spec): I-10` — las palabras se ajustan cuando Ricardo pase cómo nombran los clientes cada servicio.

### D-093 · 24/11/2026 · Ezequiel (prueba del bot con el modelo real) · más formas de preguntar por el archivo, y precio y seña en el pedido cotizado
- **Fuente**: prueba del bot en el servidor con el modelo real (`bot-dry-run`, sin tocar la base) después de D-092.
- **Más formas de preguntar por el archivo**: "¿qué le pasa a mi archivo?", "¿por qué no avanza?", "mi archivo sirve así?", "el pedido está trabado" también van al flujo fijo con el estado real. En la prueba, "qué le pasa a mi archivo, por qué no avanza?" la había contestado la IA en 9,6 segundos y había marcado el chat para un asesor sin decírselo al cliente.
- **Pedido cotizado**: a "¿está listo mi pedido?" el bot contestaba solo "Cotizado". Ahora dice el precio y, si falta, la seña con su monto, y ofrece el alias para pagarla.
- **Impacto**: sin migración. Solo flujos fijos del bot.
- **Abierto**: las preguntas generales siguen yendo a la IA. En la prueba, "¿qué diferencia hay entre DTF y sublimación?" recibió una explicación imprecisa: es el límite del modelo local chico (D-057). Se resuelve cargando esas respuestas como fijas cuando la Ayuda sea editable (Etapa 2).

### D-094 · 24/11/2026 · Ezequiel · el cliente suma un archivo a un pedido que ya tiene, y el bot dice por pedido si tiene o no el archivo
- **Pedido de Ezequiel**: "el bot tiene que gestionar el caso de tener que cargar un archivo a su pedido"; si el cliente pregunta si se recibió el archivo, que diga de qué pedido habla y si lo tenemos o no, "que sea inteligente".
- **Sumar un archivo a un pedido existente**:
  - En el clip 📎 del chat, antes de elegir el servicio, el cliente elige **"Trabajo nuevo" o uno de sus pedidos** en curso. Con un pedido elegido solo pide el archivo y una aclaración opcional.
  - Se puede hasta "Seña recibida" (antes de imprimir). Si el pedido está en "Archivo con error", vuelve a "Archivo recibido" (D-065). Si no, el archivo se suma y el control automático se hace otra vez; queda en el historial sin mandar un aviso de estado.
  - La aclaración se suma a lo que ya tenía el pedido: antes, mandar el archivo corregido pisaba las medidas cargadas.
  - Desde el detalle de un pedido con error, "Reenviar el archivo por el chat" abre el clip con ese pedido ya elegido.
  - `POST /app/chat/files` acepta `job` (número de pedido del cliente) en lugar de `sector`. Un pedido de otro cliente da "no encontrado"; uno ya impreso, error claro.
- **El bot, por pedido**:
  - Sabe qué archivos tiene guardados cada pedido. Dice "recibimos el archivo (nombre)" o "tengo el pedido, pero todavía no tengo ningún archivo", o "llegó con un link que todavía no pudimos bajar", y cómo mandarlo eligiendo ese pedido en el clip.
  - Con **varios pedidos en curso** lista cada uno con su situación y pregunta "¿Por cuál me consultás?".
  - Si el cliente **nombra un pedido** ("VV-000051", "pedido 51", "orden #51") responde solo por ese; si no es suyo o no existe, lo dice y muestra los que sí tiene.
- **Límite de subidas**: 10 archivos por minuto por cliente, ahora configurable con `APP_UPLOADS_PER_MINUTE` (los tests suben muchos seguidos).
- **Impacto**: sin migración.

### D-095 · 24/11/2026 · Ricardo (mensaje del 24/11) + Ezequiel · materiales u opciones de impresión por tablero, con código en el pedido
- **Pedido del cliente**: "Hay sectores de impresión que necesitan más info para poder estar organizados. En DTF Textil tenemos distintas opciones: Normal, Reflectivo, Fluorescente, Glitter, Dorado, Plateado, Oro, Plata, Color change. Necesitamos que el cliente pueda elegir en qué material y que luego la orden tenga un código que nos permita identificarlo. Lo mismo pasa en los demás sectores (por ejemplo en Calandra, tela Jersey Set). Así podemos agrupar los trabajos según los materiales." Ricardo va a mandar un Excel con todas las alternativas de cada producto. Ezequiel: "andá haciendo esto".
- **Decisión**:
  - Cada tablero tiene su lista de **materiales u opciones** (`SectorVariant`), cada uno con un **código único** que identifica al pedido (por ejemplo `DTF-GLI`).
  - **App**: al mandar un trabajo (formulario de Enviar o clip del chat), si el servicio tiene materiales cargados el cliente **tiene que elegir uno**. El asunto del pedido lo incluye.
  - **Mail**: si el mail nombra un solo material del tablero ("glitter", "DTF-GLI"), el pedido nace con ese. "Normal" suelto no cuenta ("tamaño normal"). Si nombra varios o ninguno, lo define el taller.
  - **Tablero**: la tarjeta muestra el código; hay filtro "Todos los materiales"; buscar por código o nombre; "Agrupar por material" junta los pedidos del mismo material y "+N con el mismo material" los cuenta.
  - **Panel del pedido**: desplegable "Material" para definirlo o corregirlo. Queda auditado. Si el pedido pasa a otro sub-servicio, se le quita el material del anterior.
  - **Producción → Materiales por tablero** (dueño): agregar, activar y desactivar materiales. Desactivado deja de ofrecerse, pero los pedidos que lo tienen lo conservan.
  - **App, detalle del pedido**: muestra el material.
- **Cargado**: las nueve opciones de DTF Textil, con códigos provisorios `DTF-NOR`, `DTF-REF`, `DTF-FLU`, `DTF-GLI`, `DTF-DOR`, `DTF-PLA` (Plateado), `DTF-ORO`, `DTF-PLT` (Plata), `DTF-CCH`.
- **Por qué un catálogo por tablero y no el `Product` que ya existía**: `Product` es el catálogo de stock de la Etapa 3; las opciones de impresión las define cada tablero y las administra el dueño hoy.
- **Impacto**: migración `20261125030000_sector_variants` (tabla nueva y `JobOrder.variantId`; carga las opciones de DTF Textil). Endpoints: `GET /app/sectors/:code/variants`, `POST /sectors/:id/variants`, `PATCH /variants/:id`, `PATCH /jobs/:id/variant`; `GET /jobs/board` acepta `variant`.
- **Abierto**: `TODO(spec): I-28`.

### D-096 · 24/11/2026 · Ezequiel · la prueba del bot (bot-dry-run) pasa todos los datos del pedido
- **Qué pasaba**: al probar el bot en el servidor después de D-094, la herramienta de prueba no le pasaba los archivos de cada pedido ni el monto de la seña. Copiaba los datos campo por campo y los que se agregaron después se perdían sin aviso, así que la prueba respondía distinto que el worker real (por ejemplo, decía "recibimos el archivo" en un pedido sin archivos).
- **Arreglo**: los pedidos de ejemplo se arman completando solo lo que falta y pasando todo lo demás tal cual, así un dato nuevo del bot llega a la prueba sin tocarla. También acepta `alreadyTalking` y `noticesOn` por caso, y fechas como texto.
- **Impacto**: solo la herramienta de prueba (`apps/worker/src/bot-dry-run.ts` y `bot/dry-run-jobs.ts`). No cambia cómo responde el bot.

### D-097 · 24/11/2026 · Ezequiel · el bot pasa a ser una IA con herramientas, como el agente de Trip
- **Pedido de Ezequiel**: "¿pero cómo sin pasar por la IA? ¿No estás corriendo una IA local, como en Trip?". Elige el esquema de Trip.
- **Antes (D-060 a D-096)**: la IA local (`qwen2.5:3b`) solo contestaba lo que no cubrían las respuestas armadas por código (saludos, estado del pedido, archivos, horarios, pagos). Se hizo así porque el modelo chico inventaba.
- **Ahora, como Trip**:
  - La IA local responde todos los mensajes y **pide los datos con herramientas**: `ver_mis_pedidos` (estado, archivos, problema del archivo, precio y seña; por número si el cliente lo nombra), `info_servicio` (formato, requisitos, casilla, sucursal y seña de un servicio), `sucursales_y_horarios`, `datos_de_pago`, `preguntas_frecuentes` y `derivar_a_asesor`. Los datos salen del sistema y de la Ayuda, no del modelo.
  - El prompt quedó corto: las reglas y quién es el cliente. Lo demás lo pide con las herramientas.
  - **Modelo**: `qwen3:8b` (el mismo de Trip) por la API nativa de Ollama, con contexto de 8.192 tokens y hasta 4 rondas de herramientas por respuesta.
- **Qué se mantiene**:
  - La derivación fija a un asesor (precios sin cotizar, cancelar, reclamos, comprobantes, pedir una persona): no pasa por la IA.
  - Los controles sobre lo que escribe: de "vos", casillas bien escritas, sin promesas de aviso si están apagados, y no repetir la misma respuesta.
  - **Respaldo con los datos reales**: si la IA falla o tarda, o contesta sobre un pedido o un archivo **sin haber consultado `ver_mis_pedidos`**, va la respuesta armada por código (los flujos de D-060 a D-094). Así no se repite el "apenas llegue tu archivo lo veo" de la captura del 24/11.
- **Sin OpenAI de respaldo**: Trip lo tiene; acá Ezequiel pidió antes que el bot corra solo en local (D-057). El código lo soporta si se carga `OPENAI_API_KEY` sin `BOT_API_URL`.
- **Velocidad**: el servidor tiene 4 núcleos sin placa de video. Hay que medir `qwen3:8b` con `bot-dry-run` antes de prender el bot en más chats; con el 3B cada respuesta de la IA tardaba entre 6 y 10 segundos.
- **Impacto**: sin migración. `BOT_MODEL` por defecto pasa a `qwen3:8b` (compose, `.env.example` y código); hay que bajar el modelo en el servidor (`ollama pull qwen3:8b`, unos 5 GB).

### D-098 · 25/11/2026 · Ezequiel (medición del bot con qwen3:8b) · ajustes de la IA con herramientas
- **Medición del 25/11** (10 mensajes, `bot-dry-run` en el servidor, sin tocar la base): con herramientas respondió bien los pedidos y archivos, pero tardó 24 a 46 s (93 s el primero, al cargar el modelo), Ollama usó 7,85 de 8 GB, y 4 de 10 respuestas tuvieron problemas: horario de hoy equivocado (dio el del sábado un miércoles), explicó DTF y sublimación inventando, inventó un plazo de "5 días" y escribió la llamada a `derivar_a_asesor` en el texto en vez de derivar, y dio formatos de archivo sin consultar el servicio. Ezequiel eligió dejarlo andando y ajustarlo.
- **Ajustes**:
  - `sucursales_y_horarios` dice el día y la hora de hoy y, por sucursal, si está abierta y a qué hora cierra hoy.
  - Cada tipo de pregunta tiene **su herramienta** (pedido o archivo → `ver_mis_pedidos`; horarios → `sucursales_y_horarios`; alias → `datos_de_pago`; formato o trabajo nuevo → `info_servicio`; espejo, diseño, retiros, envíos, señas, tiempos, insumos → `preguntas_frecuentes`). Si la IA no la usó, va la respuesta armada con los datos.
  - Una pregunta que la IA contesta **sin ninguna herramienta** y sin respuesta armada (por ejemplo "¿qué diferencia hay entre DTF y sublimación?") va a un asesor: el bot no tiene de dónde sacar el dato.
  - Si la IA escribe el nombre de una herramienta en el texto, se saca; si era `derivar_a_asesor`, deriva igual. Se sacan asteriscos y títulos (el chat no muestra Markdown).
  - El modelo queda cargado 24 h (antes 30 min: cada recarga tardaba ~90 s) y Ollama pasa de 8 a 10 GB de memoria.
- **Impacto**: sin migración. Cambia `mem_limit` de Ollama en `deploy/docker-compose.prod.yml`.
- **Abierto**: la velocidad (20 a 45 s con herramientas) es el límite de este servidor sin placa de video. Las explicaciones técnicas de los servicios se resuelven cuando la Ayuda sea editable (Etapa 2).

### D-099 · 25/11/2026 · Ezequiel (chat real con el bot) · el bot dice en qué sucursal se retira el pedido
- **Qué pasó**: en un chat real, a "Hola, ¿mi pedido ya está para retirar?" el bot contestó solo "Terminado, listo para retirar", sin saludar ni decir dónde; el cliente tuvo que preguntar "¿en qué sucursal?". La IA acertó la sucursal por deducción, porque `ver_mis_pedidos` no tenía ese dato.
- **Arreglo**:
  - `ver_mis_pedidos` incluye `retira_en`: la sucursal que eligió el cliente (D-083) o, si no eligió, la del servicio.
  - La respuesta armada de un pedido listo dice "está listo para retirar en Sucursal Centro, San Juan 714 (horarios)".
  - Si el cliente saluda en su primer mensaje y la respuesta es la armada, también saluda.
  - "¿Ya está para retirar?" con tilde no se reconocía como pregunta por el pedido (el `` de las expresiones no corta después de una vocal con tilde): se compara sin tildes.
- **Medición del 25/11 después de D-098** (12 mensajes, `bot-dry-run`): las 12 respuestas correctas, incluidos horario de hoy, espejo y derivar. Tiempos: 3 a 17 s sin herramientas o con respaldo, 12 a 53 s consultando pedidos. Ollama usó 7,4 de 10 GB. La medición corrió a la par de un chat real, lo que la hizo más lenta.
- **Impacto**: sin migración.

### D-100 · 25/11/2026 · Ezequiel · "¿en qué sucursal?" con un pedido listo responde dónde se retira ese pedido
- **Qué pasaba**: probado con el modelo real después de D-099, a "¿en qué sucursal?" la IA buscaba los horarios y daba las dos sucursales, sin decir cuál era la del pedido.
- **Arreglo**: si el cliente tiene un pedido "Terminado, listo para retirar" y pregunta dónde ("¿en qué sucursal?", "¿dónde lo retiro?"), la pregunta va a `ver_mis_pedidos` y se responde con la sucursal de ese pedido. Si la IA no consulta el pedido, va la respuesta armada con la sucursal. "¿Hasta qué hora abren?" sigue yendo a los horarios, y sin pedido listo se muestran las dos sucursales.
- **Impacto**: sin migración.
### D-102 · 25/11/2026 · Ezequiel · "Materiales por tablero" pasa a llamarse "Opciones de impresión"
- **Qué**: el apartado de Producción y todo lo que ve la gente (tablero, panel del pedido, app de clientes, mensajes de error y la línea del chat al mandar un trabajo) dice "Opción de impresión" en vez de "Material". La dirección pasa a `/produccion/opciones`; la vieja (`/produccion/materiales`) redirige.
- **Por qué**: "Materiales" se confundía con el stock. No es stock: es la lista de opciones con que se hace un pedido (Glitter, Reflectivo, la tela de Calandra), sin cantidades ni movimientos. El stock es de la Etapa 3; ahí cada opción se va a poder vincular a su insumo para descontar lo que se consume.
- **Qué no cambia**: los nombres internos del código (`SectorVariant`, `variant`, `material`) y la pregunta del bot "¿de qué material es el trabajo?" (lona, vinilo, tela), que sirve para elegir la casilla y es otra cosa.
- **Impacto**: sin migración.

### D-101 · 25/11/2026 · Ezequiel · voseo con tilde y batería de casos del bot
- **Voseo**: el modelo a veces escribe el voseo sin tilde ("Podes retirarlo") o pasa a "usted" al derivar ("un asesor le responde"). Se corrigen al salir: podes → podés, tenes → tenés, queres → querés, decís, venís, elegís, pedís, preferís, recibís, retirás; "un asesor le responde" → "te responde", "le avisamos" → "te avisamos". No se tocan palabras que son otra cosa ("estas", "pagas") ni "le responde" referido a un tercero.
- **Batería de casos** (`docs/bot/casos-de-prueba.json`): 45 situaciones con lo que se espera de cada una: saludos, errores de tipeo, pedidos en cada estado, sin pedidos, varios pedidos, número inexistente, alta pendiente, formatos y casillas por servicio, horarios, pagos, preguntas frecuentes, derivaciones y preguntas fuera de tema. Son casos inventados, sin datos de clientes. Se corren con `bot-dry-run`, que ahora acepta la conversación anterior (`history`) para probar el contexto ("el 112", "lona") y muestra lo esperado al lado de la respuesta.
- **Arreglos que salieron de correr la batería con el modelo real**: entiende errores de tipeo comunes ("ola tenes mi archibo?" antes derivaba); "gracias" cierra con la respuesta fija (la IA volvía a ofrecer ayuda); la respuesta siempre arranca en mayúscula ("hola Lucía" → "Hola Lucía"); si el modelo consulta el pedido "número 0" se toma como sin número (antes contestaba "No hay un pedido número 0").
- **Segunda tanda de arreglos** (misma batería): un pedido "Impreso" ya no se informa como "listo para retirar" (a la IA le llegaba la sucursal de retiro de todos los pedidos; ahora solo de los terminados, y cada estado dice "todavía no está listo para retirar"); un pedido entregado se informa como entregado (decía "listo para retirar"); con varios pedidos en curso y sin decir cuál, va la lista con "¿Por cuál me consultás?" (la IA contestaba por uno y prometía mandar el presupuesto); "¿lo puedo pasar a buscar?" se entiende como retirar (derivaba); "¿cómo te mando el diseño?" ya no recibe "no diseñamos"; "¿cuánto es la seña?" contesta las reglas de seña en vez de derivar como precio; "me llegó todo despegado" deriva como reclamo; "???" pide que cuente qué necesita (derivaba); un pedido cotizado sin seña pendiente dice que entra a producción; imperativo de "tú" pasa a vos ("elige el servicio" → "elegí"); "¡Hola…!" y "¿En…" con los signos y la mayúscula.
- **Memoria de la IA**: en una tanda de ~60 consultas seguidas Ollama pasó su límite de 10 GB y se cortó el modelo (el bot cae en la respuesta armada o deriva, pero no conviene). Se sube a 12 GB: el resto de los servicios usa menos de 1 GB y el servidor tiene 16 GB.
- **Impacto**: sin migración. Cambia `mem_limit` de Ollama en `deploy/docker-compose.prod.yml` (se aplica al desplegar).
### D-103 · 25/11/2026 · Ezequiel · el bot dice que un pedido ya se entregó
- **Qué**: si el cliente pregunta por su pedido ("¿ya está lo mío?") y no tiene ninguno en curso, el bot contesta con la respuesta armada, sin la IA. Si el último ya se entregó lo dice ("No tenés pedidos en curso: el último, VV-000110 (DTF Textil), ya lo entregamos"); si no tiene ninguno, la de siempre. Cuando la IA consulta los pedidos por otro camino, la herramienta le manda esa misma frase armada.
- **Por qué**: probado con el modelo real, con un único pedido entregado la IA a veces contestaba "No, todavía no está lo tuyo" y pedía el archivo. Sin pedidos en curso la respuesta es un dato, no hay nada que la IA tenga que interpretar.
- **Impacto**: sin migración.
### D-104 · 25/11/2026 · Ezequiel · respuestas que quedaban mal en la batería del bot
- **"el 112" después de "¿Por cuál me consultás?"**: un número solo se toma como el número del pedido y se contesta con ese pedido (respuesta armada). La IA contestaba sin mirarlo ("Verifico…") y no decía cuál era el problema del archivo. Si no existe, dice que no lo encuentra y muestra los que tiene.
- **Relleno y ofrecimientos**: se sacan el "Verifico…" o "Un momento…" del principio, las preguntas tipo "¿Querés que te ayudemos a preparar el archivo / con las medidas?" (Via Vinilo no prepara ni corrige archivos) y las menciones a "el resumen" (es un dato interno de la herramienta).
- **Requisitos tal cual**: el prompt pide decir los requisitos como los da `info_servicio`, sin interpretarlos (la IA convirtió "Mínimo 50 cm" en "50 cm de margen").
- **Seña por servicio (error de código)**: la seña de un servicio se buscaba por la primera palabra del nombre, así que "DTF UV" tomaba la de "DTF Textil" (decía 50 % desde 10 m en vez de desde 3 m). Ahora se busca por el nombre del servicio. Si un servicio no figura en las reglas de seña (Ecosolvente, por ejemplo), la herramienta lo dice y la IA no afirma que lleva ni que no lleva.
- **Otros detalles**: "decime el alias" → "pedime el alias"; las instrucciones de cómo mandar el trabajo que recibe la IA van en vos ("elegí el servicio"); un archivo que revisa el equipo dice "todavía no se sabe si está bien" (la IA afirmaba que no tenía problemas).
- **Sin cambio**: "¿ya me aprobaron la cuenta?" sigue derivando a un asesor (lo esperado en la batería).
- **Impacto**: sin migración.
### D-105 · 25/11/2026 · Ezequiel · "lona" después de "¿de qué material?" da el formato
- **Qué**: si el bot preguntó "¿de qué material es el trabajo?" y el cliente contesta con el material ("lona", "remeras"), va la respuesta armada del trabajo nuevo: casilla, formato y requisitos. Además, esa respuesta armada ahora incluye los requisitos del servicio (por ejemplo "Resolución de 100 a 300 dpi. Mínimo 50 cm."), no solo el formato.
- **También cuando contesta la IA**: si la IA explica cómo mandar un trabajo nuevo (da la casilla del servicio) y no dice el formato, se agrega al final "Formato: … " con los requisitos. Pasaba con "necesito imprimir una lona de 3x1".
- **Corrige D-104**: para los servicios sin regla de seña, `info_servicio` mandaba la aclaración "No figura en las reglas de seña: no digas que lleva ni que no lleva" y la IA la copió tal cual en una respuesta (látex). Ahora no se manda el campo; la instrucción está en el prompt y, por las dudas, se sacan de la respuesta las frases que suenan a instrucción interna ("no digas…", "no figura en las reglas").
- **Por qué**: con "lona" sola la IA daba la casilla y la sucursal pero a veces no repetía el formato ni la resolución (último pendiente de la batería, D-104).
- **Impacto**: sin migración.
### D-106 · 25/11/2026 · Ezequiel · links del mapa y sin ofrecer el precio
- **Mapa**: si el cliente pregunta dónde quedan o cómo llegar, cada sucursal que nombra la respuesta va con su link del mapa (se agrega al final si la IA no lo pasó, y se saca la frase "si querés el mapa, mandame el link"). Los links en formato markdown (`[Sucursal Centro](https://…)`) pasan a texto, porque el chat no los muestra como link. Se saca el punto pegado al final de un link ("…Gpsviavinilo."), que en muchos chats lo rompe.
- **Precio**: se sacan las preguntas tipo "¿Querés saber cuánto sale?". La IA la hacía con un pedido todavía sin cotizar; el precio lo pasa el equipo cuando cotiza.
- **Por qué**: detalles que quedaron en la batería completa después de D-105.
- **Impacto**: sin migración.
### D-107 · 25/11/2026 · Ezequiel · detalles de redacción del bot
- **Qué**: "envías" → "enviás" y "Recuerda" → "Recordá" (formas de "tú" que se escapaban). Se saca la frase "si querés ver el archivo, mandá el clip…", que la IA agregaba con un archivo en revisión y no tiene sentido.
- **Por qué**: batería completa del 25/11 sobre el código en producción: los 45 casos con datos correctos y quedaban solo estos tres detalles.
- **Impacto**: sin migración.
### D-108 · 25/11/2026 · Ricardo (WhatsApp y Excel "DETALLE …" del 25/11) + Ezequiel · catálogo de opciones de impresión con código de Tango
- **Qué**: se cargan las opciones de impresión de los Excel de Ricardo: DTF Textil (7), DTF UV (1), Calandrado (39 telas) y Sublimación (4 papeles). Cada opción guarda su **código SKU de Tango**, el **ancho** y el **ancho útil** (en cm; texto porque A4 es "21x29,7"). Se ven y se cargan en Producción → Opciones de impresión. La migración las carga en producción sola al desplegar.
- **DTF Textil**: las provisorias de D-095 pasan a las del Excel con sus pedidos (Glitter, Dorado, Plateado, Color change, Normal; "Plata" pasa a "Plata sólida"). Reflectivo, Fluorescente y Oro no están en el Excel: se desactivan (el pedido que tenía "Oro" la conserva). Se suma Fotoluminiscente.
- **Códigos cortos**: sin guiones y en mayúsculas (`SET`, `COOL`, `GLI`, `TROP`…), para que en D-109 vayan adelante del número del pedido ("SET-000002") sin ambigüedad. Ricardo dio `SET` (Jersey Set) y `COOL` (Cool Dry Fit) de ejemplo; los demás los propuse a partir del nombre y faltan confirmar (`TODO(spec): I-28`).
- **Sin precios**: Ricardo prefiere no cargarlos todavía ("que los chicos coticen manualmente por ahora"). Los precios suben por el dólar o por el costo de un insumo, no por un porcentaje fijo; a futuro deberían sincronizarse con Tango (E3). La idea de un botón "subir precios por porcentaje" queda en el backlog.
- **Mails**: la detección de la opción en el mail se queda con la frase más completa ("polar antipeeling" no es también "polar"; "set de microfibra premium" no es "set").
- **App de clientes**: con más de 8 opciones (Calandrado) el selector es una lista desplegable en vez de botones.
- **En espera**: Ricardo propuso que el sistema junte solo los trabajos de la misma tela según el volumen (por ejemplo 10 trabajos de Jersey Set) para mandarlos a imprimir juntos. Ezequiel le preguntó si sería de distintos clientes, porque la cotización es individual; queda en espera hasta su respuesta. Hoy ya existe "Agrupar por opción" en el tablero (E1.4).
- **Impacto**: migración `20261125060000_sector_variants_tango` (columnas nuevas y carga del catálogo). Seed actualizado con el mismo catálogo.
### D-109 · 25/11/2026 · Ricardo (WhatsApp del 25/11) + Ezequiel · código del trabajo según la tela
- **Pedido**: "Necesitamos códigos distintos en los trabajos para organizar tipos de telas. Por ej.: SET-00002, COOL-00006. Cuando enviamos a imprimir, agrupamos los trabajos por material, independientemente del orden recibido."
- **Qué**: en el ERP (tarjeta del tablero y panel del pedido) el trabajo se muestra con el código de la opción de impresión adelante del número: `SET-000002` es una Jersey Set Premium, `COOL-000006` una Cool Dry Fit. Al lado, más chico, va el `VV-000002`. El buscador del tablero encuentra el pedido por `SET-000002`. Sin opción elegida se ve el `VV-` como hasta ahora.
- **Decisiones (por defecto, a confirmar con Ricardo)**: es el **mismo número** del pedido, no una numeración aparte por tela (así no hay dos pedidos con el mismo número y se cruza fácil con lo que dice el cliente). Seis dígitos, como el `VV-`. El **cliente sigue viendo `VV-`** en la app, el bot y los mails: el código por tela es para el taller.
- **En espera**: que el sistema junte solo los trabajos por volumen de tela (ver D-108).
- **Impacto**: sin migración. `formatJobCode` y `parseJobCode` en contracts; la tarjeta y el detalle del pedido traen `code`.
### D-110 · 25/11/2026 · Ricardo (WhatsApp del 25/11, con una imagen) · agrupar por tela es solo visual
- **Respuesta a D-108 "En espera"**: "la agrupación solo sería visual, poner un trabajo abajo del otro". Mandó de ejemplo una lista con SET-0003 a SET-0007 en gris, COOL-0003 y COOL-0004 en amarillo y COR-0003 y COR-0004 en rojo. No se juntan pedidos ni cotizaciones: cada trabajo sigue siendo un pedido aparte.
- **Qué**: con "Agrupar por opción" tildado, cada columna del tablero muestra los trabajos de la misma opción uno abajo del otro, dentro de un bloque con un color, el código ("SET"), el nombre y cuántos son. La barrita de cada tarjeta toma el color de su tela. Los bloques van por código; "Sin opción elegida" al final. Dentro de cada bloque, por orden de llegada. Los colores se reparten en orden dentro de la columna, así dos bloques seguidos nunca tienen el mismo color (con 39 telas no alcanza un color fijo por tela).
- **Abierto (a confirmar con Ricardo)**: en su imagen SET-0003 y COOL-0003 tienen el mismo número, o sea una **numeración aparte por tela** y de cuatro dígitos. Hoy (D-109) el código usa el número del pedido con seis dígitos. Cambiarlo es un contador por opción y una migración; no se hace hasta que lo confirme. `TODO(spec): I-29`.
- **Impacto**: sin migración. Solo el tablero del ERP.
### D-111 · 25/11/2026 · Ezequiel (captura del tablero de Calandrado) · mails que piden cancelar y respuestas con el asunto viejo
- **Lo que pasó**: una tarjeta de Calandrado decía "Re: PEDIDO CANCELADO". No era una cancelación: el cliente contestaba un mail del taller con ese asunto (le pedían corregir el archivo porque la tela admite hasta 1,45 m) con el archivo corregido, "Te lo vuelvo a enviar". El pedido estaba bien creado, pero la descripción tomaba el asunto del mail anterior. Revisando eso apareció otro caso que sí estaba mal: un mail "CANCELAR PEDIDO DE LAS 15:43 POR ERROR", con una captura adjunta, creó un pedido nuevo. Por el chat el bot deriva las cancelaciones (D-057); por mail no se miraba.
- **Pedir cancelar**: se mira solo lo que escribió el cliente (sin el texto citado ni el asunto de una respuesta). "Cancelado" no cuenta (describe, no pide), y "cancelar el saldo" tampoco (en Argentina también es pagar). Si pide cancelar:
  - **sin archivo**: no crea pedido; el mail va a Conversaciones con el hilo marcado "Pide por mail cancelar un pedido", para una persona (resultado `CANCEL_REQUEST` en el log de mails);
  - **con archivo**: el pedido se crea igual, porque muchas veces es "cancelen el anterior, va este" (pasó en producción). La tarjeta dice "Pide cancelar un pedido · …" y el hilo queda marcado igual.
- **Descripción de un pedido que llega como respuesta ("Re:")**: va lo que escribió el cliente y el asunto como referencia: "Te lo vuelvo a enviar. (en respuesta a «PEDIDO CANCELADO»)". Si solo saludó, mandó un emoji o un link, queda el asunto. En un reenvío ("Fwd:") va el asunto sin el prefijo.
- **Probado con los mails reales**: sobre los 914 mails que crearon pedidos, detecta 2 pedidos de cancelación (los dos correctos) y las 27 respuestas o reenvíos quedan con una descripción que se entiende.
- **No se tocaron los pedidos ya creados**: VV-000123 (el que se creó con el pedido de cancelar) y VV-000203 (pedía cancelar el anterior) los tiene que revisar el taller.
- **Impacto**: migración `20261125080000_mail_cancel_request` (valor nuevo del log de mails). Sin cambios en el ERP.
### D-112 · 25/11/2026 · Desarrollo (repaso para la entrega de la E1) · los avisos de "no entregado" son rebotes, no errores
- **Lo que se vio**: en el log de mails había 392 errores "El mail no tiene remitente", todos de `dtf@` entre el 20/11 y el 25/11. No eran pedidos perdidos: eran avisos de "Sin entregar: …" (216 de un mail titulado "RESPUESTA", que parece la respuesta automática de la casilla, y el resto respuestas a clientes, "RE: dtf textil"…). Llegan sin remitente, por eso caían como error.
- **Qué**: un mail sin remitente (o de un servidor de correo) con un asunto de "no entregado" ("Sin entregar", "Undeliverable", "Mail delivery failed"…), o con un informe de entrega adjunto, se toma como respuesta automática: queda en el log como `SKIPPED_AUTO_REPLY` y no ensucia los errores. Coincide con los 392 casos reales. Un cliente que escriba "undeliverable" en un asunto no cuenta.
- **Lo importante para el cliente (I-22)**: esos avisos confirman que **`dtf@` no puede enviar**: las respuestas que el equipo manda desde esa casilla no les llegan a los clientes. No es del sistema (el sistema manda desde `soporte@`). Lo tiene que resolver el cliente con Hostinger.
- **Impacto**: sin migración. Los 392 registros viejos quedan como estaban en el log.

### D-113 · 25/11/2026 · Verónica (WhatsApp) + Ezequiel · tela de Via Vinilo y tela del cliente en Calandrado
- **Definición**: "Se cotizan separado, pero se imprimen y calandran por tela siempre y cuando sea con tela de Via Vinilo. Si es tela propia del cliente se imprime separado, así que se suele imprimir primero lo de los clientes que mandan su tela y seguido lo de Via". Ezequiel: el orden lo elige el empleado, puede tomar el pedido que quiera primero.
- **Qué**: se suma en Calandrado la opción **"Tela del cliente"** (código `TCLI`, sin SKU ni ancho). Con "Agrupar por opción", esos trabajos quedan en su propio bloque, separados de las telas de Via Vinilo y de los que todavía no tienen opción. El sistema no impone un orden de impresión.
- **Impacto**: migración `20261125090000_tela_del_cliente`. Seed actualizado. El dueño la puede renombrar o desactivar en Producción → Opciones de impresión.
### D-114 · 25/11/2026 · Ezequiel · usuarios del equipo: perfiles e invitación por mail
- **Pedido**: crear los usuarios del equipo pensando qué ve cada uno; por ejemplo, a los vendedores no se les muestra el total vendido.
- **Perfiles** (con los roles que ya existen, D-017 y D-089):
  - **Dueño / encargada** → rol Dueño: todo, incluidos los totales en pesos de Inicio, usuarios y configuración.
  - **Vendedor / atención** → rol Atención, **sin** "ver totales en pesos": conversaciones, clientes y altas, cotizar y mover pedidos de todos los tableros con el precio de cada uno. No ve los totales vendidos de Inicio, ni configuración, ni puede eliminar pedidos, imprimir sin seña o dar de baja clientes. El permiso de los totales se le puede dar a uno en particular.
  - **Taller** → rol Producción con sus tableros: mover los pedidos, descargar el archivo, corregir la medida, asignar máquina. No ve clientes, conversaciones ni otros tableros.
  - Quien vende y además imprime puede tener los dos roles.
- **Invitación por mail**: hasta ahora, crear un usuario pedía escribirle la contraseña. Ahora lo recomendado es crearlo **sin contraseña**: el sistema le manda un mail (desde la casilla de avisos) con un link para que la cree la persona. Nadie más la sabe, ni el dueño ni quien desarrolla. El link vale 72 horas y sirve una vez; "Reenviar invitación" manda otro y anula el anterior (también sirve si alguien se olvida la contraseña). Se sigue pudiendo poner la contraseña a mano. En la lista de usuarios se ve quién todavía no creó la suya.
- **Por qué**: así el equipo arranca con sus propias claves y queda registrado quién hace cada cosa; y los vendedores trabajan con el precio de cada pedido sin ver la facturación del negocio.
- **Impacto**: migración `20261125100000_user_activation`. Variable nueva `ERP_PUBLIC_URL` (por defecto `https://erp.viavinilo.tech` en producción).
### D-115 · 25/11/2026 · Ezequiel · arranque el viernes 27/11 con el tablero limpio
- **Definición**: "Fecha de corte el viernes, lo empiezan a usar". Los usuarios del equipo los gestionan ellos desde Configuración (D-114).
- **Qué**: a las 00:00 del viernes 27/11 (hora de Salta) el sistema archiva solo, una vez, los pedidos que entraron antes: unos 900, casi todos en "Archivo recibido", que se trabajaron por mail. Dejan de verse en los tableros, la app de clientes, el bot y los números de Inicio y del panel de tiempos, pero quedan en la base con su historial y un registro de auditoría cada uno (`archive_before_go_live`), así que se pueden volver a mostrar. No se le avisa nada a ningún cliente. El pedido de prueba VV-000564 no se toca.
- **Cómo**: tarea del worker cada 5 minutos que lee el ajuste `goLive` (`{ "at": "2026-11-27T03:00:00.000Z", "keep": [564] }`); al terminar anota cuándo y cuántos archivó. Desde el viernes, lo que entra por mail es lo que se trabaja en el sistema.
- **Para deshacer** (si hiciera falta): volver a poner `deletedAt` en null a los pedidos con ese registro en la auditoría.
- **Ojo**: lo que entre el jueves a la noche también queda archivado (se trabaja por mail como hasta ahora). Para que alguien pueda crear usuarios hace falta que el cliente tenga al menos un usuario Dueño: hoy el único es Ezequiel.
- **Impacto**: sin migración (el ajuste se carga en producción). Cola nueva del worker `go-live`.
### D-116 · 26/11/2026 · Desarrollo · limpieza de los frontends: tipos, cliente HTTP y textos de estado
- **Qué**: los tipos de las respuestas de la API que usan el ERP y la app (tarjeta y panel del tablero, listado de pedidos, cliente, conversaciones, pedido y perfil de la app, usuario del personal) pasan a `packages/contracts` (`job-views.ts`, `app-views.ts`, `conversations.ts`, `customers.ts`, `auth.ts`). El cliente HTTP de los dos frontends es uno solo: `packages/api-client` (`createApiClient({ baseUrl, tokenKey, on401 })`).
- **Textos que cambian en la app de clientes**: los estados salen de `JOB_STATUS_LABELS`, los mismos que usa el ERP. "En calandra" pasa a "En proceso de calandra" y "Listo para retirar" pasa a "Terminado, listo para retirar".
- **Comportamiento**: el ERP ahora avisa "No hay conexión. Revisá internet y probá de nuevo." cuando no llega a la API (antes salía el error del navegador), y la app acepta respuestas 204.
- **Impacto**: paquete nuevo en el workspace (`pnpm i`, Dockerfile actualizado). Sin migración.
### D-117 · 26/11/2026 · Ricardo (Excel "LONAS Y VINILOS") · opciones de Gran Formato
- **Definición**: Ricardo mandó los vinilos y las lonas de Látex, Ecosolvente y UV rollo a rollo, con sus anchos de rollo. UV rígidos y Cortes los manda el 27/11.
- **Qué**: los tres tableros tienen los mismos 21 vinilos (Jaspe, DPI, LG, Inflex y microperforado; rollos de 106, 127, 137 y 152 cm) y las lonas 13 oz brillo, 13 oz mate y backlight (rollos de 91 a 160 cm). Ecosolvente suma la máquina de gran formato: esas lonas llegan a 320 cm y agrega lona 8 oz brillo y lona mesh. En total, 24 opciones en Látex, 24 en UV rollo a rollo y 26 en Ecosolvente.
- **Por qué cambia la unicidad**: el mismo vinilo está en tres tableros, así que el código corto y el SKU de Tango pasan a ser únicos dentro de cada tablero, no en todo el sistema. Un pedido de Látex en Jaspe base blanca y uno de Ecosolvente en el mismo vinilo llevan los dos `JBB`; el número del pedido sigue siendo único.
- **En el tablero de Gran Formato** (que muestra los cinco sub-servicios juntos) una opción es su código: el filtro "Opción de impresión" la muestra una vez y trae los pedidos de todos los sub-servicios, "Agrupar por opción" junta en un solo grupo los `JBB` de Látex y de Ecosolvente, y al pasar un pedido de Látex a Ecosolvente conserva la opción si el servicio nuevo la tiene.
- **Ojo**: en la app, al mandar un trabajo de Látex, Ecosolvente o UV rollo a rollo el cliente ahora tiene que elegir el material (como en DTF y Calandrado). Si el suyo no está en la lista no puede mandarlo por la app. Confirmar con Ricardo si hace falta una opción "Otro" (`TODO(spec): I-30`).
- **Anchos**: van todos los rollos en el campo "Ancho" ("91, 100, 110, 125, 137, 152, 160"), que ahora admite hasta 80 caracteres. No hay ancho útil.
- **Abierto**: `TODO(spec): I-30` (SKU de Tango, códigos cortos y si "Ecosolvente gran formato" es la máquina ancha del mismo tablero).
- **Impacto**: migración `20261126180000_gran_formato_materials` (índices únicos por tablero y alta del catálogo). Seed actualizado.

### D-118 · 27/11/2026 · Ricardo (Excel "UV RIGIDO" y "SERVICIO CORTE") · opciones de UV rígidos
- **Definición**: Ricardo mandó las placas de UV rígidos (material, espesor y medidas de placa) y el Excel de Cortes.
- **Qué**: 26 opciones en UV rígidos, una por material y espesor: corrugado (2,2 a 8 mm), alto impacto (0,3 a 3 mm), PVC espumado (2 a 10 mm), acrílico transparente y acrílico blanco traslúcido (2, 3 y 5 mm) y foam board 5 mm. El campo "Ancho" lleva las medidas de placa en cm ("61x61, 61x122, 122x122, 122x244").
- **Por qué en cm**: el Excel mezcla cm (66x50, 100x200) y mm (610x1220). Todo el catálogo está en cm, así que pasé las de mm a cm.
- **Cortes**: el Excel no trae materiales, solo "0,6 lineal" y "metro 2", que parecen unidades de cobro. No cargué opciones: el cliente sigue mandando cortes sin elegir material.
- **Ojo**: en la app de clientes, UV rígidos ahora pide elegir la placa, como Látex, Ecosolvente y UV rollo a rollo.
- **Filtro del tablero de Gran Formato**: el tablero padre junta las opciones de sus sub-servicios. Se ordenaban por la posición de cada una en su tablero y las placas quedaban mezcladas con los vinilos. Ahora salen agrupadas por sub-servicio.
- **Control**: un test compara lo que cargan las migraciones de D-117 y D-118 con el catálogo del seed, para que no se separen si alguien corrige un nombre.
- **Prueba de punta a punta (local, 27/11)**: base en memoria, API, ERP y app de clientes. El cliente mandó un trabajo de UV rígidos eligiendo "Alto impacto 1,5 mm". Llegó al tablero como `AI15-000001`, se cotizó, se registró la seña, se marcó impreso y terminado, y se entregó. La app mostró el estado y el precio, y llegaron los tres avisos (recibido, cotizado y listo). Corte se manda sin elegir opción. El worker no corrió como servicio: la vuelta de avisos se corrió a mano. El push no se probó (no hay claves en local).
- **Abierto**: `TODO(spec): I-31` (SKU, códigos cortos y qué hacer con Cortes).
- **Impacto**: migración `20261127120000_uv_rigidos_materials` (alta del catálogo, sin tocar lo que ya exista). Seed actualizado. Orden de las opciones del tablero en `jobs.service.ts`.

### D-119 · 30/11/2026 · Ezequiel · qué le decimos al cliente cuando ya no puede cancelar, y sin "De" y "Asunto" en Enviar
- **Definición** (Ezequiel): el cliente cancela solo en "Archivo recibido", "Archivo con error" y "Cotizado" (como en D-074). Más adelante, según el estado: "si hay seña ahí derive a WhatsApp; si está impreso que diga que ya está en impresión, que llame; o más adelante que diga que ya fue hecho".
- **App, detalle del pedido**:
  - En esas tres etapas, el botón "Cancelar este pedido" sigue igual.
  - Después, el botón sigue a la vista, pero al tocarlo explica por qué no se puede:
    - **Seña recibida**: "Este pedido ya tiene la seña paga. Para cancelarlo escribinos por WhatsApp al …", con el botón "Escribir por WhatsApp".
    - **Impreso o en calandra**: "Tu pedido ya está en impresión y no se puede cancelar desde acá. Si necesitás frenarlo, llamanos al …", con el botón "Llamar".
    - **Listo o entregado**: "Tu pedido ya está hecho, así que no se puede cancelar."
  - Si el pedido se movió justo mientras el cliente cancelaba, el error dice el motivo del estado nuevo.
- **Chat (bot)**: si el cliente pide cancelar y se sabe de qué pedido habla (lo nombra, o tiene uno solo en curso), el bot contesta sin derivar y sin pasar por la IA:
  - si se puede, le explica cómo cancelarlo en la app (el bot no cancela solo: una frase como "¿lo puedo cancelar?" no puede terminar en una cancelación);
  - si no, el mismo motivo de la app;
  - si ya está cancelado, lo dice.
  - Si no queda claro el pedido, deriva a un asesor como antes (D-057).
- **Contacto de las sucursales**: Configuración → Avisos tiene el WhatsApp y el teléfono de Av. Chile y de San Juan. Se usa el de la sucursal donde se hace el servicio (DTF Textil, DTF UV y TPU en San Juan; el resto en Av. Chile). Ezequiel pidió dejar números inventados por ahora (I-32).
- **Enviar trabajo**: se sacaron las filas "De" y "Asunto" del formulario (Ezequiel, con una captura: "esto de la app de clientes sacalo"). El asunto del pedido lo sigue armando la API.
- **Por qué no se cerró la subida de archivos en "Seña recibida"**: Ezequiel: "no la cierres, porque puede ser que agregue otra cosa". D-094 sigue igual.
- **Impacto**: sin migración. `GET /app/jobs/:n` suma `cancelBlocked` (texto, WhatsApp y teléfono). El contacto de las sucursales es su propia configuración (`branch-contacts`, `GET`/`PUT /admin/branch-contacts`), separada de la de los avisos; si no está cargada, van los provisorios.

### D-120 · 30/11/2026 · Ezequiel · el cliente modifica su pedido desde la app en las tres primeras etapas
- **Pedido de Ezequiel**: "pensá poder editar el archivo si está en esas 3 etapas, etc., todas esas posibilidades".
- **App, detalle del pedido** (reemplazado por D-159: ahora solo en "Archivo recibido"): "Modificar este pedido", solo en "Archivo recibido", "Archivo con error" y "Cotizado" (las mismas etapas que cancelar, D-119). Se completa solo lo que cambia:
  - **medida** (ancho × alto, en cm o metros) y **copias**;
  - **opción de impresión**, de las del mismo servicio (D-095);
  - **archivo**: "Reemplaza al que mandé" o "Se suma a lo que mandé". El reemplazado no se borra: queda en el pedido como archivo dado de baja, y el historial dice cuál reemplazó;
  - **aclaración**, que se suma a lo que ya tenía el pedido.
- **Qué pasa con el pedido**:
  - Si estaba **Cotizado** y cambia la medida, las copias, la opción o el archivo, vuelve a "Archivo recibido" para que el taller lo cotice de nuevo. El precio anterior queda de referencia, como al volver a pedirlo (D-075). Una aclaración sola no lo saca de "Cotizado".
  - Con archivo o medida nuevos, el control automático del archivo se hace otra vez; un pedido en "Archivo con error" vuelve a "Archivo recibido".
  - Si el taller lo movió justo antes de guardar, gana el taller y el cliente ve que ya no se puede modificar.
- **Rastro**: historial del pedido ("Modificado por el cliente desde la app: …"), auditoría (`customer_edit`) y un mensaje del cliente en Conversaciones con el detalle y el archivo, para que el equipo se entere.
- **Chat (bot)**: si pide cambiar la medida, las copias o el pedido, y se sabe cuál, le explica cómo hacerlo en la app. Si ya está en producción o no queda claro cuál, deriva a un asesor como antes. "Cambiar de sucursal" sigue yendo a un asesor.
- **Lo que no cambia**: el clip del chat sigue permitiendo sumar un archivo hasta "Seña recibida" (D-094; Ezequiel: "no la cierres").
- **Impacto**: sin migración. `POST /app/jobs/:n/edit` (multipart: `widthCm`, `heightCm`, `copies`, `variant`, `note`, `file` y `fileMode`) devuelve el pedido actualizado. `GET /app/jobs` suma `canEdit`, `sectorCode` y `copies`. Los controles de archivo subido (`checkUpload`, `storeUpload`) quedaron en `apps/api/src/files/upload.ts`, compartidos con Conversaciones.

### D-121 · 30/11/2026 · Ezequiel · cambios y cancelaciones de un pedido por mail
- **Pedido de Ezequiel**: "y también por mail, obvio, porque puede ser que manden".
- **Archivo para un pedido que ya existe**: si el mail trae archivo y nombra un pedido del cliente con el formato del número ("VV-000123"; las respuestas a los avisos lo traen en el asunto), el archivo se suma a ese pedido en vez de crear otro:
  - hasta "Seña recibida", como el clip del chat (D-094). El pedido no cambia de paso y queda en el historial ("El cliente sumó un archivo por mail: …"); si estaba en "Archivo con error", vuelve a "Archivo recibido" (D-065);
  - si el pedido ya está impreso o más adelante, entra como pedido nuevo (como hasta ahora) y el chat queda marcado para que lo vea una persona, con el motivo;
  - "Pedido 20" no cuenta como número de pedido: en un mail casi siempre es una cantidad;
  - si el mail pide cancelar ("cancelen el VV-000012, va este"), el archivo es otro pedido, como en D-111.
- **Pedir cancelar por mail**: sigue sin cancelarse solo; el chat queda marcado para una persona (D-111). Además, si se sabe qué pedido es (lo nombra, o el cliente tiene uno solo en curso), se le contesta en el mismo hilo desde la casilla del sector:
  - si todavía se puede: "Recibimos tu pedido para cancelar el VV-…. Lo vemos y te confirmamos por este mismo mail.";
  - si no, el mismo motivo de la app y el chat (D-119), con el WhatsApp o el teléfono de la sucursal.
  - Por qué no se cancela solo por mail: un mail puede decir "cancelar" sin pedirlo, o pedir cancelar otro pedido; y cualquiera puede escribir desde una dirección parecida.
- **Solo con los avisos al cliente prendidos** (D-060): es el interruptor de todo lo que el sistema le escribe solo al cliente. Apagados, el mail queda marcado para una persona, sin respuesta automática.
- **Revisión (30/11)**:
  - Un archivo sumado por mail a un pedido que ya existe marca el chat para una persona: puede ser un cambio o el comprobante de la seña en respuesta al mail de "cotizado".
  - El bot deriva primero los comprobantes, reclamos, precios y pedidos de hablar con una persona. "Ya cancelé el saldo" es pagar y "figura cancelado" describe: ninguno se toma como pedir cancelar (mismo criterio que el mail, D-111).
  - Una tabla en contracts (`customer-actions.ts`) dice qué puede hacer el cliente en cada estado (cancelar, modificar, sumar archivo). La usan la API, la app, el bot y el mail.
  - Pendiente: la respuesta automática por mail puede salir dos veces si el mismo mail se lee de nuevo o llega a dos casillas.
- **Impacto**: migración `20261130120000_mail_added_to_job` (resultado `ADDED_TO_JOB` en el registro de mails). La respuesta del "/reset" (D-061) usa la misma función de responder en el hilo.

### D-122 · 30/11/2026 · Ezequiel (prueba con Ricardo) · el mail del cliente ordenado en el pedido, y el bot no inventa sobre el archivo
- **Mail en el panel del pedido**: el tablero mostraba el mail tal cual llegó, con cada link de Drive entre `<…>` debajo del nombre del archivo. Ahora usa el mismo orden que Conversaciones (D-057): el texto del cliente, los archivos como lista de links con su nombre, y lo citado del mail anterior plegado. Es un componente común (`apps/web/app/(erp)/mail-body.tsx`).
- **Bot**: en la prueba, a "¿llegó bien mi archivo?" la IA contestó "El archivo no llegó con el pedido" de un pedido cotizado que tenía su archivo. Las preguntas por el archivo ahora se contestan siempre con los datos del sistema, sin pasar por la IA. El resto sigue como en D-097.
- **Lo que no era memoria**: en esa prueba el bot estaba apagado en el chat, así que los primeros mensajes quedaron sin respuesta.

### D-123 · 30/11/2026 · Ricardo (reunión de cierre de la fase 1) · definiciones y pendientes
- **Descargar el archivo antes de cotizar**: queda como está. Ricardo: lo necesitan bajar para confirmar que está todo bien antes de pasar el precio.
- **Fecha de retiro más simple**: en lugar del calendario del mes, "hoy", "mañana" (y el lunes si es fin de semana) más la hora. Hecho en D-125.
- **Etiqueta "Comprobante recibido"** en Conversaciones cuando el cliente manda el comprobante de la seña. La seña se sigue registrando a mano en esta etapa. Hecho en D-126.
- **Calandrado en dos usuarios**: quien imprime ve de "Archivo recibido" a "Impreso"; quien calandra ve "En proceso de calandra" y "Listo para retirar". Hecho en D-124.
- **"Pedidos en curso por sector"** de Inicio, a la vista de producción, para que cada sector vea cuánto trabajo tiene el otro. Ya lo ven (D-124).
- **Usuarios**: Ricardo pasa la lista (nombre, mail, rol y tableros) y los creamos nosotros.
- **Salida gradual**: se habilitan unos 50 clientes primero, sin invitaciones masivas. Faltan los mails de los clientes que solo tienen teléfono.
- **dtf@ bloqueada para enviar** (I-22): Ricardo la desbloquea.
- **Fechas**: revisión el miércoles 2/12; uso con clientes desde el lunes 7/12 si está todo bien.
- **Backlog (no se implementa sin priorizar)**: conectar el software de impresión (Inedit y Flexi SAI) para medir tinta, merma y tiempos por trabajo. Hay que ver si tienen API; Ricardo consigue capturas.

### D-124 · 30/11/2026 · Ricardo (reunión de cierre de la fase 1) · cada usuario de producción puede ver solo algunos pasos del tablero
- **Definición**: Calandrado se trabaja en dos partes. Quien recibe el archivo e imprime el papel ve de "Archivo recibido" a "Impreso". Quien pasa el papel a la tela ve "En proceso de calandra" y "Listo para retirar".
- **Qué se hizo**:
  - En Configuración → Usuarios, a un usuario de Producción se le marcan los **pasos del tablero que ve**. Sin marcar ninguno, ve todos, como hasta ahora.
  - El tablero le muestra solo esas columnas y esos pedidos. Un pedido que está en otro paso no lo puede mover.
  - Quien imprime pasa el pedido a "En proceso de calandra", y ahí lo toma quien calandra.
  - Dueño y Atención siguen viendo todo.
- **Pedidos en curso por sector** (Inicio): producción ya lo ve, con todos los pasos de sus tableros aunque en el tablero vea solo algunos. Así quien imprime ve cuánto hay para calandrar y al revés. No hizo falta cambiar nada.
- **Impacto**: migración `20261130180000_user_stages` (`User.stages`). `POST`/`PATCH /admin/users` aceptan `stages`.

### D-125 · 30/11/2026 · Ricardo (reunión) + Ezequiel · fecha de retiro con un toque, y desplegables con el estilo del sistema
- **Fecha de retiro** (Ricardo: "que no salgan todos los días del mes… hoy, mañana y, como mucho, si es un fin de semana, el lunes"): al cotizar, "Listo para retirar" tiene los botones **Hoy**, **Mañana** (**Lunes** si mañana es domingo) y **Otra fecha**, que abre el campo de siempre. La hora se escribe aparte.
- **Desplegables del ERP** (Ezequiel, con una captura del sistema de APOC): todos los `<select>` del ERP son ahora un desplegable propio con los colores de Via Vinilo. Muestra el valor elegido, abre una lista con borde redondeado, resalta la opción al pasar el mouse y pone un tilde en la elegida. Se maneja con el teclado.
- **En la app de clientes** quedan los desplegables del celular, porque abren el selector del sistema, que es el más cómodo. Cambian la flecha, el borde y el foco, con el color de la marca.
- **Error de archivo sin motivo**: antes lo frenaba el navegador; ahora lo frena el formulario ("Elegí el motivo del error.").

### D-126 · 30/11/2026 · Ricardo (reunión) · etiqueta "Comprobante recibido" automática
- **Definición**: cuando el cliente manda el comprobante de la seña, la conversación lo muestra con la etiqueta **"Comprobante recibido"**. La seña se sigue registrando a mano en esta etapa (Ricardo: "para evitar errores").
- **Cómo se reconoce**: por lo que escribe ("te mando el comprobante", "ya transferí", "cancelé el saldo", "seña pagada") o por el nombre del archivo ("comprobante", "transferencia", "recibo", "mercadopago"…). Vale para un mail, un mensaje del chat de la app o un archivo mandado con el clip a un pedido.
- **Hasta cuándo**: la etiqueta se va cuando alguien del equipo responde en esa conversación.
- **Impacto**: migración `20261130200000_conversation_receipt` (`Conversation.receiptAt`).

### D-127 · 30/11/2026 · Ezequiel · dos detalles del tablero
- **Antigüedad de la tarjeta**: "3 d" se cortaba en dos renglones en las tarjetas angostas. Ahora queda en uno.
- **Hora de retiro**: al cotizar, la hora se escribe solo con números y los dos puntos se ponen solos ("1300" queda "13:00", "930" queda "9:30").

### D-128 · 30/11/2026 · Ezequiel · avisos de la campanita que se puedan atender, y con ruido los importantes
- **Por qué**: la campanita mostraba 587 chats sin atención, 529 pedidos sin cotizar y 418 altas pendientes. Los números eran ciertos, pero casi todo era atraso: el sistema lee los mails desde el 20/11 y el equipo todavía atiende por fuera del ERP (en tres días hubo 6 movimientos hechos por personas).
- **Contar desde**: en Configuración → Avisos, una fecha desde la que cuentan los avisos (chats, pedidos, altas y archivos con problema). Lo anterior no cuenta. Vacío, cuenta todo, como antes. Conviene ponerle el día en que el equipo empieza a usar el ERP.
- **Aviso nuevo, "Comprobantes recibidos"** (D-126): urgente, con los chats donde el cliente mandó el comprobante y nadie respondió.
- **Ruido**: cuando aumentan los chats que piden un asesor, los comprobantes o los chats con mensajes nuevos, el ERP hace un sonido corto. Si el navegador tiene permiso (lo pide la primera vez que se toca la campanita), también sale un aviso del sistema, aunque el ERP esté en otra pestaña. Lo que ya estaba al abrir el ERP no suena.
- **Impacto**: sin migración. La configuración de avisos suma `countSince`; cada aviso de `GET /notifications` trae `loud`.

### D-129 · 30/11/2026 · Ezequiel · comprobante en verde y borrar avisos como en el iPhone
- **Comprobante recibido en verde** en la campanita (fondo y punto verdes; el punto de la campanita también se pone verde si hay uno). Sigue haciendo ruido cuando llega uno nuevo (D-128).
- **Borrar avisos**: cada aviso tiene una ✕ y arriba está "Borrar todo". Un aviso borrado vuelve a aparecer solo si entra algo nuevo de ese tipo. Si se atendió algo, lo borrado baja con la cantidad, así lo que entre después avisa.
- Lo borrado queda en esa compu (almacenamiento del navegador): es una comodidad de cada persona, no cambia nada del sistema.
- **Contar los avisos desde**: Ezequiel pidió ponerlo en el 1/12 (D-128).

### D-130 · 01/12/2026 · Ezequiel · orden de columnas, bot que agrupa mensajes y comprobante con el clip
Fuente: prueba de Ezequiel en la app (1/12). Escribió "quiero hacer un pedido", cargó el pedido con el clip y el bot le contestó después "¿de qué material es el trabajo?", como si no lo hubiera hecho.
- **Por qué pasó**: la IA local tarda unos segundos. El archivo entró mientras pensaba y la respuesta salió igual, vieja. Además, el bot respondía cada mensaje suelto.
- **Bot que agrupa**: un mensaje espera 8 s sin otro nuevo del cliente antes de responderse. La respuesta lee juntos todos los mensajes desde la última respuesta. Si mientras la IA piensa llega otro mensaje o un archivo, esa respuesta no sale.
- **El bot toma el pedido desde el chat**: a "quiero hacer un pedido" contesta que lo cargue con el clip 📎 (servicio, medidas, retiro y archivo) y ya queda en el tablero, sin mandarlo a una casilla de mail. Si dice el material, le da el formato (D-105).
- **Comprobante con el clip**: el clip pregunta primero "¿Qué nos mandás?": un trabajo o un comprobante. El comprobante no crea un pedido: el cliente elige de qué pedido es (si tiene uno en curso), queda en el chat y en el historial del pedido, y marca "Comprobante recibido" (D-126), que suena en verde en la campanita (D-129). La seña la sigue registrando una persona.
- **Orden de las columnas del tablero**: cada columna tiene un menú ⋮ con "Más nuevos abajo" (orden de llegada, como estaba) o "Más nuevos arriba". Se recuerda por columna en esa compu.

### D-131 · 01/12/2026 · Ezequiel · mail que habla de un archivo que no vino
Fuente: mail real a Calandrado (1/12) que decía "es el archivo que mandé para …, el escudo que está en la carpeta .rar", sin adjunto. El sistema no tenía ningún archivo de ese cliente: el mail quedó como una conversación más y se podía pasar por alto.
- Un mail sin adjunto ni link que habla de un archivo que mandó o adjunta ("el archivo que mandé", "te paso el diseño", "va adjunto", "la carpeta .rar") marca el chat **"Pide asesor"**, con el motivo "Habla de un archivo, pero el mail no trae ninguno…". Sigue sin crear un pedido (I-15).
- Solo cuenta lo que escribió el cliente, no lo citado de un mail anterior (D-111).
- No se responde solo: una persona revisa si llegó por otro lado (WhatsApp, otro mail) y, si no, le pide que lo reenvíe.

### D-132 · 01/12/2026 · Ezequiel · pedidos que se abren desde Conversaciones y comprobante en el tablero
Fuente: prueba de Ezequiel (1/12). El comprobante se veía en Conversaciones, pero no en el tablero, que es donde se registra la seña para pasar al paso siguiente.
- **Pedidos clickeables**: en Conversaciones, cada pedido de la columna derecha abre su tablero con ese pedido abierto (`/produccion/<tablero>?pedido=<id>`). Si es un sub-servicio, abre el tablero del padre.
- **Comprobante en el tablero**: si el chat del cliente está "Comprobante recibido" (D-126), sus pedidos con algo por cobrar muestran en verde "Comprobante recibido", en la tarjeta y en el panel del pedido (con un link a Conversaciones). Se considera que hay algo por cobrar cuando el pedido está cotizado y tiene la seña pendiente, o cuando está terminado (el saldo).
- Se apaga solo: cuando se registra la seña, el pedido deja de tener algo por cobrar. Y cuando el equipo responde el chat, se limpia la marca del chat (D-126).
- La marca es del chat, no de un pedido: si el cliente tiene varios pedidos con la seña pendiente, aparece en todos. Revisar el comprobante dice de cuál es.

### D-133 · 01/12/2026 · Ricardo (hoja de operadores) + Ezequiel · usuario de sucursal, solo para consultar
- **Pedido**: la hoja de operadores pide para "Chile" y "San Juan" el permiso "visualizar trabajos para informar al cliente". Ezequiel: "que los de una sucursal solo vean lo de su sucursal; solo los administradores, ambas".
- **Qué se hizo**:
  - Rol nuevo **Sucursal**, con la sucursal elegida (Av. Chile o San Juan). Va solo: no se combina con otros roles, porque con otro vería y cambiaría más.
  - Ve todos los tableros y "Trabajos por cliente", pero solo los pedidos que se retiran en su sucursal. Si el cliente no eligió, cuenta la sucursal donde se produce el servicio (DTF Textil, DTF UV y TPU en San Juan; el resto en Av. Chile), igual que el aviso de "listo para retirar" (D-083).
  - Solo consulta: ve el estado, el precio, la seña y la fecha de retiro. No mueve ni cambia pedidos, no descarga archivos (tampoco ve los links de WeTransfer o Drive del cliente) y no entra a Inicio, Conversaciones, Clientes, Pedidos, la campanita ni Configuración. Entra directo a "Trabajos por cliente" y tiene el desplegable de tableros en Producción. Un pedido de la otra sucursal no aparece ni se abre por link.
  - Si el dueño le cambia el rol o la sucursal a alguien, el ERP lo toma al recargar, sin volver a iniciar sesión.
  - La API lo frena por defecto: la sucursal solo entra a las rutas marcadas para consultar. Lo que se agregue después queda cerrado para ella sin hacer nada.
  - El dueño ve las dos sucursales, como hasta ahora. Atención y Producción no cambian.
  - En "Trabajos por cliente", el número del pedido ahora abre el pedido en su tablero (antes abría solo el tablero), para todos.
- **Usuarios**: Chile y San Juan se crearon el 01/12 con rol Atención (era lo más parecido) y pasan a Sucursal con su sucursal cuando sale esto.
- **Impacto**: migración `20261201190000_branch_role` (valor `BRANCH` en `UserRole` y `User.branch`). `POST`/`PATCH /admin/users` aceptan `branch`; `/auth/login` y `/auth/me` la devuelven.

### D-134 · 01/12/2026 · Ezequiel · Inicio por sucursal
- **Pedido**: "un administrador estaría bueno que vea todo o tenga un select en Inicio que pueda poner solo los datos de una sucursal".
- **Qué se hizo**: Inicio suma el desplegable **Las dos sucursales / Sucursal Av. Chile / Sucursal San Juan**. Con una sucursal elegida, todo cuenta solo sus pedidos: los del taller ahora, los pedidos en curso por sector, los números y los totales en pesos del período, y los demorados. La regla es la misma de D-133: donde se retira o, si no se eligió, donde se produce el servicio.
- **Conversaciones**: no se filtran, porque un chat es del cliente y no de una sucursal.
- **También se confirmó** (Ezequiel, mismo día):
  - Conversaciones sigue sin asignación: Dueño y Atención ven todos los chats.
  - "Ve totales en pesos" es solo para los totales de Inicio. Quien tiene los pasos Cotizado y Seña recibida ve y carga el precio de cada pedido de su tablero (D-114).
- **Impacto**: `GET /jobs/summary` y `GET /jobs/times` aceptan `branch` (`chile` o `san-juan`). Sin migración.

### D-135 · 02/12/2026 · Verónica (WhatsApp) + Ezequiel · Ayuda: plazos y retiro en San Juan
- **Pedido** (Verónica): las fotos con condiciones y requisitos se ven con poca resolución. El "avisar por WhatsApp hasta las 16:30" para retirar en San Juan no va, porque a esa hora ya se fue la camioneta. Y lo de Preguntas frecuentes, que lo que llega el sábado a la tarde se entrega el lunes a la mañana, "no sería tan así". Ezequiel: sacarlo de Preguntas frecuentes y que el cliente le pregunte al bot, que tiene la información real de su pedido.
- **Qué se hizo**:
  - **"¿Cuánto tarda mi pedido?"**: en la Ayuda ahora dice que depende del servicio y del trabajo del taller, y que lo pregunte en el Chat.
  - **El bot**: si el cliente tiene pedidos en curso, contesta cómo va cada uno (los mismos datos que "¿está listo?"). Sin pedidos, da el plazo general (24 a 48 horas hábiles, por orden de llegada), sin lo del sábado.
  - **Nada de avisar por WhatsApp** (Verónica: "si en la propia aplicación hay un botón donde dice de qué sucursal lo va a retirar, no tiene que decir que puede avisar por WhatsApp hasta X hora"; la app no deja terminar el pedido sin elegir la sucursal). Se sacaron de la Ayuda las tres fotos que lo decían:
    - "Retiro en San Juan" (además tenía el horario equivocado);
    - "Condiciones" de Calandra;
    - "Condiciones de envío" de Sublimación.
  - **Fichas nuevas en alta resolución** (Ezequiel: "regenerá las fotos con mejor calidad y sacá lo de WhatsApp"): se rehicieron con los colores de Via Vinilo, el mismo contenido y la letra legible, en `apps/pwa/public/instructivos/`:
    - Sublimación: condiciones y requisitos;
    - Calandra: condiciones y cómo enviar los archivos;
    - Gran Formato: requisitos, que también se muestran en Látex y Ecosolvente.
  - En lugar del aviso por WhatsApp, dicen que la sucursal de retiro se elige al mandar el pedido desde la app.
  - En la Ayuda también quedaron como texto dos indicaciones: si hay que repetir, traer el papel o la tela con la falla, y que en Calandra las máquinas no reconocen Pantone.
- **Pendiente (I-33)**: quedan en baja resolución las fotos con dibujos o ejemplos (DTF Textil, DTF UV, área útil, Látex, troquelado, cortes y envío en general). Para esas hacen falta los originales.

### D-136 · 02/12/2026 · Ricardo + Ezequiel · el cliente pide el alta desde la app
- **Pedido**: Ricardo probó darse de alta desde la app y quedó "a la espera de un mail". El botón "¿Primera vez o te olvidaste la contraseña?" solo le manda el link a un cliente ya aprobado; con otro email no pasaba nada y nadie del equipo se enteraba. Ezequiel: que el pedido de alta llegue al equipo (D-137 define cómo).

### D-137 · 02/12/2026 · Ezequiel · alta desde la app con sus datos y clave temporal al aprobar
- **Definición**: "cuando el cliente se da de alta, que tenga que llenar mail, nombre, empresa, CUIT de la empresa y número de teléfono. Así cuando le llega al administrador y aprueba, queda listo para usar y puede ingresar a la app. Cuando se apruebe, que le llegue un mail […] con la clave temporal".
- **Qué se hizo**:
  - **Pedí tu alta** (`/alta` en la app, con link desde Ingresar y desde Crear contraseña). Pide nombre, apellido, empresa, CUIT, teléfono y email, y valida el CUIT y el teléfono. Crea un **alta pendiente** con todo cargado y una nota "Pidió el alta desde la app"; queda en la auditoría (`signup_request`).
    - Aparece en Ventas → Clientes y, pasado el tiempo configurado, en la campanita.
    - Si el email ya es de un cliente, no se crea nada. La respuesta es la misma, así nadie averigua quién es cliente.
    - Si el CUIT o el teléfono ya son de otro cliente, el alta se crea sin ese dato y la nota lo avisa, para que el asesor revise si es la misma persona.
  - **Aprobar con CUIT**: aprobar un alta pide nombre, apellido, **DNI o CUIT**, email y teléfono. Antes pedía el DNI siempre (actualización §2.1). Así un alta de la app se aprueba sin pedir más datos.
  - **Mail al aprobar**: si el cliente tiene email y todavía no tiene contraseña de la app, le llega un mail desde la casilla de avisos (`MAIL_SENDER_ADDRESS`) con su usuario y una **clave temporal**.
    - Vale para cualquier alta, también las que llegan por mail. Queda en la auditoría (`temporary_password`).
    - La clave no queda guardada: el worker la reemplaza por "[enviada]" apenas sale el mail, o por "[no enviada]" si el mail se da por fallido.
    - Dos aprobaciones seguidas (doble clic) mandan una sola clave.
    - El ERP avisa al aprobar si se mandó la clave.
  - **Primera entrada**: con la clave temporal, la app le pide crear su propia contraseña antes de seguir. La temporal deja de servir y la sesión se renueva.
  - **Vencimiento**: la clave temporal vale **7 días**. Después, el ingreso le dice que use "¿Primera vez o te olvidaste la contraseña?", que le manda el link de siempre. Si el mail no le llegó, el asesor lo invita desde la ficha ("Invitar a la app").
  - **Cambiar la contraseña desde la sesión** sirve solo para dejar la clave temporal: para cambiar una contraseña propia sigue el link de "¿Te olvidaste?", así una sesión robada no alcanza. Crear la contraseña por link o que la ponga un asesor también saca la marca de temporal.
  - Los clientes con la clave temporal cuentan como "sin contraseña" en Clientes y en "Invitar a todos los pendientes".
  - "¿Primera vez?" sigue igual: con un email que no es de un cliente aprobado, no manda nada.
- **Riesgo aceptado**: cualquiera puede pedir un alta con datos falsos; el asesor la rechaza. Límite de 5 pedidos por minuto. Abierto (I-34): si alguien pide el alta con el email de otra persona y el asesor la rechaza, ese email queda bloqueado y los pedidos por mail de su dueño real se rechazan.
- **Impacto**: migración `20261202120000_app_password_temporary` (`Customer.appPasswordTemporary`). Endpoints nuevos `POST /app/auth/signup` y `POST /app/auth/password`. `/app/me` devuelve `mustChangePassword`.

### D-138 · 02/12/2026 · Ezequiel · la Fase 2 es toda la producción
- **Definición**: "La Fase 2 es todo lo de producción y la 3 es todo lo administrativo y de facturación. También va acá la parte de descuento de stock por trabajo". Ricardo pidió saber qué se va a hacer en la Fase 2 y qué información necesitamos.
- **Qué cambia**: el **stock de insumos de producción con descuento automático por trabajo** pasa de la Etapa 3 a la 2. Incluye:
  - cada opción de impresión vinculada a su insumo;
  - el descuento al marcar "Impreso", con la medida más el excedente del material y la corrección del operador;
  - stock por depósito o sucursal, ingresos y ajustes con auditoría;
  - el aviso de mínimo y el consumo en el panel.
- **Lo demás de la Etapa 2 sigue igual**: catálogo completo (I-28, I-30, I-31), máquinas reales (I-10), Ayuda editable desde el ERP, asistente con respuestas fijas y el WhatsApp único de reclamos.
- **La Etapa 3 queda con lo administrativo**: facturación ARCA, POS, compras y proveedores, cuentas corrientes, caja y bancos, y migración desde Tango. El stock de venta (variantes, multidepósito para venta, BOM) sigue en la E3 y usa la misma base de insumos.
- **Documento para el cliente**: `Fase_2_Via_Vinilo_APOC.pdf`, con el alcance, la información que necesitamos y el plazo estimado de 2 a 3 semanas desde que llegue la lista de insumos y el stock actual.
- **Abierto**: es un cambio de orden dentro del contrato (cláusula 2.2: se pueden reordenar funcionalidades sin cambiar el alcance). Confirmar con el cliente por escrito al arrancar la Fase 2.

### D-139 · 02/12/2026 · Ezequiel (prueba del alta desde la app) · eliminar clientes y aviso de altas de la app
- **Pedido**: "que pueda eliminar clientes". Y al probar el alta desde la app, la campanita no avisó. Como usó su teléfono, que ya era de otro cliente, al cargarlo el ERP decía "repetido", no lo dejaba aprobar, y la terminó rechazando, con lo que su email quedó bloqueado (el caso de I-34).
- **Qué se hizo**:
  - **Eliminar** en la ficha del cliente (solo el dueño, D-017). La API ya hacía la baja lógica. Sus emails y teléfonos quedan libres para otra alta y en la auditoría, y sus pedidos siguen en el historial. Es la salida para un alta repetida: no bloquea el email, como sí lo hace rechazar.
  - **Dato repetido**: al cargar un email o un teléfono que ya es de otro cliente, el ERP dice de cuál ("Ese teléfono ya es del cliente N.º 1234 (Juan Pérez). Si es la misma persona…"). La nota del alta de la app también lo dice.
  - **Campanita**: las altas pedidas desde la app tienen su propio aviso, apenas llegan y con sonido ("alta pedida desde la app"). El aviso de "altas pendientes sin aprobar hace más de X horas" queda para las que llegan por mail.
  - Con una sola alta de la app, el aviso abre directo su ficha; con varias, la pestaña "Altas pendientes" de Clientes. Antes llevaba a Clientes en "Todos" y, si la lista ya estaba abierta, no se recargaba (Ezequiel: "la alerta salió pero acá no está").
  - El recuadro del alta pendiente ahora dice que, si es el mismo cliente, se elimine el alta en vez de rechazarla.
- **I-34** sigue abierto para el caso de alguien que pide el alta con un email ajeno. Ahora el dueño tiene la salida de eliminarla en vez de rechazarla.

### D-140 · 02/12/2026 · Ezequiel · la ficha muestra arriba lo que cargó el cliente
- **Pedido**: "cuando se da de alta un cliente pone el CUIT de la empresa, pero no aparece cargado cuando entrás a la ficha. Que todos esos datos que llenó el cliente aparezcan ahí".
- **Causa**: sí se guardaban, pero la empresa y el CUIT estaban abajo de todo, en "Empresa y facturación".
- **Qué se hizo**:
  - La primera sección de la ficha pasa a ser "Datos del cliente": nombre, apellido, DNI, empresa y CUIT, que es lo que carga el cliente en "Pedí tu alta". Abajo queda "Facturación" con el resto de los datos de ARCA.
  - Al editar, el DNI deja de ser obligatorio si hay CUIT (D-137). Para un alta nueva desde el ERP sigue pidiéndose.
  - El recuadro del alta pendiente muestra la nota del sistema, por ejemplo cuando el teléfono que puso ya era de otro cliente y por eso no quedó cargado.

### D-141 · 02/12/2026 · Ezequiel · mensaje al cliente según el control del archivo
- **Pedido**: "que se mande un mensaje automático cuando se recibe el archivo. Si está todo OK, que diga que en primera instancia parece estar correcto y que a la brevedad le pasamos la cotización; si algo está mal, que le vamos a avisar. Si está dudoso, que le vamos a confirmar si está todo OK y la cotización. Y si está con error, que lo recibimos con error. Que sean 3 automatizaciones y que se puedan apagar y prender desde Configuración".
- **Qué se hizo**: apenas el control automático revisa el archivo (D-065), el cliente recibe uno de tres mensajes por el chat de la app y por mail (nunca WhatsApp, R-NOT-1):
  - **Bien** (`ok`): "En una primera revisión está todo bien: en breve te pasamos la cotización. Si encontramos algo, te avisamos."
  - **Hay que revisarlo** (dudoso, o un archivo que no se puede controlar solo): "Lo está revisando el equipo: te confirmamos si está todo bien junto con la cotización."
  - **Con un problema** (`error`): "Lo recibimos con un problema: <detalle>. Mandalo corregido…". Solo si el pedido pasó solo a "Archivo con error" (el paso automático está prendido). Si no, el pedido sigue en "Archivo recibido" y va el de revisarlo, para que el cliente no mande el corregido a un pedido que no lo espera.
- **Interruptores**: cada mensaje se prende o apaga solo, en **Configuración → Avisos** (solo el dueño), donde se ve un ejemplo de cada uno. Arrancan apagados.
  - Al prender uno, vale para los archivos que lleguen desde ese momento.
  - Funcionan aunque los avisos de estado (D-060) estén apagados, que es como están hoy en producción.
- **Sin mensajes repetidos**:
  - Un solo proceso (el de los avisos) decide qué se le dice por cada evento.
  - El aviso de "Archivo recibido" espera a que el archivo esté controlado (hasta 15 minutos) y, si el mensaje que corresponde está prendido, lo reemplaza. Si el pedido pasó solo a "Archivo con error", reemplaza también ese aviso.
  - El resultado del control y el paso automático se guardan juntos.
  - Cada archivo se avisa una vez: si el taller corrige la medida y se vuelve a controlar, no se repite.
  - Un archivo que llega por link se avisa cuando se bajó (o se sabe por qué no) y se controló.
- **Textos**: los avisos de estado y estos mensajes están en un solo módulo (`customer-notices.ts`) y usan el mismo saludo ("¡Hola Ana!").
- **Impacto**: ajuste `file-check-notices` (desde cuándo está prendido cada mensaje). `GET`/`PUT /settings/file-check-notices`. Los mails salen como `file-check-notice`.

### D-142 · 02/12/2026 · Ezequiel · altas pendientes al instante y eliminar libera el DNI y el CUIT
- **Pedido**: "que sea al instante, porque si no no me aparece en la campanita". Y al eliminar un cliente, su DNI y su CUIT seguían ocupados: no dejaba dar de alta a la misma persona.
- **Qué se hizo**:
  - **Campanita**: las altas pendientes que llegan por mail avisan apenas llegan. Antes esperaban las horas de Configuración → Avisos ("Alta pendiente sin aprobar después de…"); ese campo se sacó. Las altas pedidas desde la app ya avisaban al instante (D-139).
  - **Eliminar** también vacía el DNI y el CUIT, además del email y el teléfono (D-139). Quedan guardados en la auditoría de la baja.
  - **Producción**: a los 3 clientes ya eliminados que seguían ocupando un DNI o un CUIT se les vaciaron, con un registro `free_identifiers` en la auditoría.

### D-143 · 02/12/2026 · Ezequiel · bot para los que escriben desde la app
- **Pedido**: "agregame una acción rápida para prender el bot a todos los que escriban desde la app, no desde el mail".
- **Qué se hizo**: en el menú del bot de Conversaciones, **"Prender el bot para los que escriben desde la app"**, con confirmación y el estado a la vista (Prendido/Apagado).
  - Prende el bot en los chats de los clientes que ya escribieron desde la app. Los que solo escribieron por mail no se tocan: el bot no contesta mails.
  - Deja la regla puesta: el cliente que escribe desde la app por primera vez arranca con el bot, aunque antes haya escrito por mail.
  - Si el equipo apaga el bot en un chat, queda apagado aunque el cliente siga escribiendo. Los que piden asesor siguen esperando a una persona.
  - Al apagarlo, los nuevos ya no arrancan con el bot y los chats que lo tenían siguen igual. Para apagarlo en todos está "Apagar el bot en todos los chats".
  - Queda en la auditoría (`app_bot`).
- **Impacto**: ajuste `app-bot`. `PUT /conversations/app-bot`. `GET /conversations/bot` devuelve `appBot`. El bot sigue apagado en producción hasta que alguien lo prenda.

### D-144 · 02/12/2026 · Ezequiel · el pedido en el chat de la app, prolijo
- **Pedido**: "los pedidos se ven en un formato feo" (el archivo quedaba pegado al final del texto) y "controlá según los últimos chats de la aplicación si la gente que manda muchos pedidos juntos está entrando correctamente".
- **Control**: en los últimos 5 días entraron 6 pedidos por la app (más 1117 por mail). Cada mensaje con archivo creó su pedido, con el archivo guardado. Los que mandaron dos seguidos quedaron como dos pedidos distintos. No se perdió ninguno.
- **Qué se hizo**: en el chat de la app, el mensaje del pedido muestra el texto arriba, el archivo en su propia línea y abajo "Quedó en tu pedido VV-002666 · verlo en Pedidos", con link al pedido. El chat de la app (`GET /app/chat`) trae el número del pedido de cada mensaje.

### D-145 · 02/12/2026 · Ezequiel · un solo aviso por tanda de pedidos, y la indicación de otro mail queda en el pedido
- **Pedido**: "agrupalo... así mandás un solo mensaje" (un cliente que manda 3 archivos recibía 3 avisos) y "cuando la persona manda un mensaje y después el pedido no toma la indicación". Caso real: un cliente de calandra mandó 3 mails con archivos y, un minuto después, otro sin archivo con el material ("para calandra en tela jersey set premium"). Ese mail quedó como "Pide asesor" y los pedidos nacieron sin material.
- **Avisos agrupados**: el worker espera 2 minutos sin pedidos nuevos del mismo cliente antes de avisar "Recibimos tu archivo" o el resultado del control. Los pedidos de esa tanda con el mismo aviso van en un solo mensaje, en plural ("para los pedidos VV-002673, VV-002674 y VV-002675 de Calandrado"). Si los resultados son distintos (uno bien, otro con error), van por separado. Los demás avisos de estado no cambian.
- **Indicación en otro mail**: un mail sin archivo que habla de archivos o trae medidas se suma a los pedidos abiertos del mismo cliente y la misma casilla de los últimos 30 minutos, antes o después de los archivos. Queda en el pedido como "Indicación en otro mail (HH:MM): …" y completa lo que faltaba: material del tablero, medidas, descripción y sucursal. Si se suma, el chat deja de figurar "Pide asesor". Un mail que no habla de archivos ni medidas ("¿a qué hora cierran?") no se toca.
- **Porqué 2 y 30 minutos**: los clientes mandan la tanda en uno o dos minutos; el aviso sale un poco más tarde pero una sola vez. La indicación suele llegar enseguida; 30 minutos cubre el caso sin mezclar con un pedido de otro día.

### D-146 · 02/12/2026 · Ezequiel · por dónde va cada mensaje del control del archivo
- **Pedido**: "el mensaje de recibimiento automático se podría responder tanto por la app como por mail... por ahora habilitemos en la app y agregame unos selects para poder configurarlo desde el ERP".
- **Qué se hizo**: en Configuración → Avisos, cada uno de los tres mensajes del control del archivo (D-141) tiene un select: "Por la app", "Por mail" o "Por la app y por mail". Arrancan todos en "Por la app", también los que ya estaban prendidos: desde este cambio no salen por mail hasta que se elija.
- **Cómo va cada canal**: "Por la app" es el chat de la app, con push y no leído. "Por mail" manda el mail; el mensaje igual queda en el chat del cliente para que el equipo lo vea, pero como mail, sin push ni no leído. Los avisos de estado (D-060) siguen yendo por los dos.

### D-147 · 02/12/2026 · Ezequiel · "por la app" no escribe a quien no tiene la app
- **Pedido**: "tengo prendido el saludo automático en la app solamente pero le manda igual al cliente".
- **Qué pasaba**: desde D-146 no salió ningún mail. El mensaje quedaba escrito en el chat de clientes que mandaron el pedido por mail y no tienen la app, así que en el ERP parecía enviado aunque al cliente no le llegaba nada.
- **Qué se hizo**: un mensaje del control del archivo "por la app" solo se escribe si el cliente tiene la app (ya tiene contraseña). Si no la tiene y el mensaje no va también por mail, no se escribe nada. Con "app y mail", a quien no tiene la app le llega solo el mail. Los avisos de estado (D-060) no cambian. En el select dice "Por la app (solo a quien la usa)".

### D-148 · 02/12/2026 · Cliente (vía Ezequiel) · servicio de urgencia (+30%) desde la app
- **Pedido**: "en el sector donde hacen los pedidos por la aplicación falta un botón de servicio de urgencia por 30% más... y que pase al tablero también, que se vea con una etiqueta".
- **Qué se hizo**: en "Enviar trabajo" de la app hay un paso "¿Para cuándo?" con dos opciones: "Normal" o "Urgente · +30%". El pedido urgente queda marcado (`JobOrder.urgent`) y en el tablero lleva la etiqueta roja "Urgente +30%" y va primero en su columna. En el chat del pedido figura "Servicio de urgencia (+30%)".
- **Precio**: el sistema no suma el 30% solo, porque el precio lo carga el equipo a mano. La etiqueta avisa que hay que cotizarlo con el recargo.
- **Alcance**: solo los pedidos enviados desde el formulario de la app. Los que entran por mail no se marcan solos.

### D-149 · 03/12/2026 · Cliente (vía Ezequiel) · urgencia: sin "pasa primero en la fila" y con pregunta frecuente
- **Pedido**: "mejor si no dice pasa primero en la fila" y "hay que poner algo en preguntas frecuentes sobre el servicio de urgencia, cómo funciona".
- **Qué se hizo**: el botón "Urgente · +30%" de la app ahora dice solo "El precio lleva un 30% más". En Preguntas frecuentes (que también usa el asistente del chat) está "¿Tienen servicio de urgencia?": se elige en "¿Para cuándo?" al enviar por la app, se hace con prioridad, el 30% va en la cotización, por mail se pide por el Chat y el plazo se consulta en el Chat. No promete un plazo fijo.
- **Tablero**: el ERP ordenaba cada columna por fecha en el navegador (D-130) y pisaba el orden del servidor, así que el urgente no quedaba arriba. Ahora el urgente va primero en los dos órdenes ("más nuevos arriba" o "abajo").

### D-150 · 03/12/2026 · Ezequiel · urgencia también por mail, y el botón dice solo "Urgente"
- **Pedido**: "que también lo puedan pedir por mail... si va con el mail es con urgencia que se ponga la etiqueta" y "si abajo ya especifica que lleva un 30% más, que diga solo urgente".
- **Qué se hizo**: un pedido por mail que dice "urgente" o "con urgencia" en el asunto o en lo que escribió el cliente entra con la etiqueta "Urgente +30%" y primero en su columna, igual que desde la app. "No es urgente", "sin urgencia" o un "urgente" que está en un mail citado o en el asunto de una respuesta ("Re:") no cuentan. El botón de la app dice "Urgente" y abajo "El precio lleva un 30% más". La pregunta frecuente ahora dice que por mail se pone "urgente" en el asunto o en el mensaje.

### D-151 · 03/12/2026 · Verónica y Ezequiel · cupo en curso de urgencia · resuelve I-35, I-36 e I-37
- **Pedido**: el servicio de urgencia (+30%) sale en el día y se intenta en un par de horas. Hay un cupo en metros (por ejemplo 20 m). Cuando se llena o está en `0`, se apaga el botón. Además: "para todos es urgente, pero no todos quieren pagar el 30%". Un mail solo pide el servicio si dice "servicio de urgencia" o "30%", no un "urgente" suelto.
- **Qué se definió (plan en `docs/PLAN-CUPO-URGENCIA.md`)**:
  - **Cálculo (resuelve I-35)**: **metros lineales** (`alto/largo × copias`, en cm pasados a metros). Los trabajos chicos sí cuentan (suman sus centímetros). Si un mail pide urgencia sin medidas legibles, entra normal y se deriva automáticamente a un asesor.
  - **Cupo en curso y alcance global (resuelve I-37)**: un único cupo global en metros para todo el taller. Se mide sobre los pedidos urgentes activos en producción (sin reinicio a medianoche) y **se libera al pasar a "Terminado, listo para retirar" (`READY`)**, "Entregado" o "Cancelado".
  - **Ventana horaria configurable (resuelve I-36)**: para evitar que al liberarse el cupo al final del día o de noche entren urgencias fuera de horario, Configuración permite definir un horario habilitado para clientes (lunes a viernes `desde–hasta`, sábado opcional `desde–hasta`; vacío = sin límite horario). En el ERP el equipo **solo respeta el cupo de metros**, no el horario.
  - **Configuración**: sin panel ni pestaña aparte; solo el cupo en metros (`0` bloquea urgencias), la ventana horaria opcional y lo ocupado en curso dentro de **Configuración → Tableros y máquinas**.
  - **App**: botón "Urgente" bloqueado si el cupo está en `0`, agotado, fuera de horario o si los metros superan el restante, tanto en **Enviar trabajo**, en el **clip 📎 del Chat** (que suma campos numéricos de medida/copias y el selector Normal/Urgente) y al **Volver a pedir** un pedido cancelado. Revalidación en servidor (`409`) al crear, volver a pedir y **editar** medidas/copias de un urgente en curso.
  - **Bot**: deja de derivar automáticamente por menciones de urgencia y responde con el cupo real en curso y el horario habilitado (sin confirmar urgencias).
  - **ERP**: indicador "Urgencia en curso: X de Y m" en Inicio, y switch manual de "Urgente +30%" en el detalle del pedido con auditoría para cualquiera que opere el tablero (Dueño, Atención y Producción), **respetando el cupo de metros** (no el horario).
- **Porqué en metros en curso y no por día**: si quedan urgentes del día anterior sin terminar, no se reinicia a 0 en falso; y si el equipo termina temprano los urgentes, el cupo vuelve a abrirse en vivo mientras esté dentro del horario configurado.

### D-152 · 05/12/2026 · Ricardo (vía Ezequiel) · Sublimación sin calandra: "Impreso, listo para retirar" · resuelve I-11 para Sublimación
- **Pedido**: "en sublimación no va proceso de calandra". Sobre una captura del tablero tachó "En proceso de calandra" y "Terminado, listo para retirar", y escribió en la columna "Impreso": "Impreso, listo para retirar".
- **Decisión**: la secuencia de Sublimación queda Archivo recibido → Cotizado → Seña recibida → **Impreso, listo para retirar** → Entregado. Ese paso es el estado `READY` de siempre, con otro nombre solo en ese tablero (`stageLabel` en `@viavinilo/contracts`). Calandrado sigue igual.
- **Porqué `READY` y no `PRINTED`**: "listo para retirar" es lo que dispara el aviso al cliente, lo que libera el cupo de urgencia y lo que ven las sucursales para entregar. Si el paso fuera `PRINTED`, nada de eso pasaría.
- **Ajustes que trae**: "Imprimir sin seña" (R-JOB-3) va al paso que sigue a la seña en cada tablero (`skipDepositTarget`), ya no a "Impreso" fijo. El error de archivo se corta en el primer paso de impreso o posterior. El botón para pasar a `READY` dice "Listo para retirar" en todos los tableros.
- **Migración**: `20261205120000_sublimation_print_is_ready` saca los dos pasos del tablero en la base y pasa a `READY` los pedidos de Sublimación que estuvieran en "Impreso" o en calandra.

### D-153 · 05/12/2026 · Ricardo (vía Ezequiel) · cupo de urgencia por sector · cambia D-151
- **Pedido**: "como operador, en todos los sectores sale el mismo número". Ricardo va a mandar la capacidad de urgencia de cada sector.
- **Decisión**: cada tablero tiene su cupo en metros (`bySector` en la configuración, por código de sector). Un tablero sin cupo propio usa el general, así nada se bloquea mientras no lleguen los números. Los sub-servicios (Látex, Ecosolvente…) usan el cupo del tablero que los contiene. Se carga en Configuración → Tableros y máquinas, en una tabla con lo que cada sector tiene en curso.
- **Dónde se aplica**: la app consulta el cupo del servicio elegido; la API valida contra el cupo del sector del pedido (app, volver a pedir, editar, marcar urgente en el ERP); el mail usa el cupo de la casilla; el bot responde con el del último pedido del cliente. En Inicio, con un sector elegido se ve su cupo; con todos, la suma.
- **Lo de "como usuario no está disponible"**: no era una falla. El horario configurado es de lunes a viernes de 9 a 18 y los sábados están apagados; Ricardo probó un sábado a las 9:30.

### D-154 · 05/12/2026 · Ricardo y Ezequiel · arranque desde cero de pedidos y mensajes
- **Pedido**: "resetear todas las sincronizaciones, en todos los tableros. Así el lunes los chicos arrancan los trabajos de hoy y los nuevos. Así tenemos estadísticas más reales." Ezequiel: sacar todo, dejar solo los clientes, borrar también los mensajes y que no aparezcan en la app de clientes.
- **Decisión**: se borran en producción todos los pedidos (con sus archivos registrados y su historial de estados), las conversaciones con sus mensajes, los mails salientes y el log de ingesta de mails. Quedan los clientes con sus mails, teléfonos y acceso a la app, los usuarios, los tableros, materiales, máquinas, configuraciones y el log de auditoría.
- **Cuidados**: antes se guarda un `pg_dump` completo fuera de la carpeta del deploy. No se toca el estado de las casillas (`MailboxState.lastUid`), así los mails viejos no vuelven a entrar como pedidos nuevos. La numeración `VV-` sigue desde donde estaba, para que un mail viejo que nombra un pedido (D-121) no se pegue a uno nuevo con el mismo número. Los archivos en disco no se borran.

### D-155 · 05/12/2026 · Ezequiel · editar el nombre de las máquinas
- **Pedido**: poder cambiar el nombre de las máquinas desde Configuración (las sembradas se llaman "DTF 1", "DTF 2"…; I-10 sigue esperando los nombres reales).
- **Decisión**: cada fila de Máquinas tiene "Editar nombre", que se edita en el lugar (Guardar o Cancelar, Esc cancela). Usa el `PATCH /admin/machines/:id` que ya existía: solo el dueño, sin nombres repetidos y queda en la auditoría. Los pedidos siguen asignados a la misma máquina con el nombre nuevo.
- **Hecho el 05/12 (D-154)**: se borraron en producción todos los pedidos, conversaciones, mensajes, mails salientes y el log de ingesta, con backup previo en el VPS (`~/backups/pre-reset-20261205.dump`).

### D-156 · 05/12/2026 · Ezequiel · cupo de urgencia propio para cada servicio · cambia D-153
- **Pedido**: que el cupo quede configurable por servicio o tablero, con 60 m de arranque en cada uno y que lo editen si quieren. Después: separar también los servicios de Gran Formato.
- **Decisión**: cada servicio tiene su cupo y solo cuenta sus propios urgentes, también Látex, Ecosolvente, UV rollo a rollo, UV rígidos y Cortes, que antes compartían el de Gran Formato. La tabla de Configuración → Tableros y máquinas lista todos los servicios. En Inicio, con Gran Formato elegido se ve la suma de Gran Formato y sus servicios.
- **Carga inicial**: 60 m en cada servicio, cargados en producción el 05/12 (queda en la auditoría). El general sigue en 60 para un servicio nuevo que no tenga número.

### D-157 · 07/12/2026 · Verónica (vía Ezequiel) · los mails de WeTransfer entran al tablero
- **Reporte**: "Los correos que envían por medio de WeTransfer no aparecen en el tablero" (también con .zip y .rar).
- **Causa**: WeTransfer manda el aviso desde `noreply@wetransfer.com` y pone al cliente en "Responder a". La ingesta tomaba `noreply@` como respuesta automática y lo descartaba: 16 avisos entre el 05/12 y el 07/12 quedaron en el log como `SKIPPED_AUTO_REPLY`.
- **Decisión**: si el mail viene de WeTransfer, el remitente del pedido es el de "Responder a", y el pedido entra como cualquier otro: el aviso nunca cuenta como respuesta automática. De los links del aviso se guarda una vez el de la transferencia, sin los parámetros de seguimiento; los de ayuda, cuenta o explorar del pie no.
- **Descarga**: el link del aviso por mail trae el destinatario en el medio (`/downloads/<transferencia>/<destinatario>/<clave>`, visto en los avisos reales del 07/12). La descarga automática (D-076) lo acepta y se lo manda a la API de WeTransfer; antes solo aceptaba el link sin destinatario.
- **Los 16 avisos descartados** no se reprocesan solos: quedaron en el log y en la casilla.

### D-158 · 07/12/2026 · Verónica (vía Ezequiel) · pedido sin asunto: se ve con el nombre del archivo
- **Reporte**: "Salen sin nombre los archivos; mandé uno por correo y en la aplicación no sale el nombre que le puse, en el mail sí se ve."
- **Causa**: el nombre del archivo se guardaba bien. El pedido se muestra con el asunto del mail, y un mail sin asunto dejaba el pedido sin nombre en el tablero, en el detalle y en la app del cliente (9 pedidos el 07/12).
- **Decisión**: sin asunto, el pedido se muestra con los nombres de sus archivos (los tres primeros y "y N más"), en el tablero, el detalle, la lista de Pedidos, Por cliente, Conversaciones y la app. En la lista de Pedidos también se busca por nombre de archivo. Se resuelve al mostrarlo y no se guarda como descripción, así sirve también para los pedidos que ya entraron y no pisa la indicación que llega en otro mail (D-145).

### D-159 · 07/12/2026 · Ricardo (vía Ezequiel) · "Modificar pedido" solo en "Archivo recibido" · cambia D-120
- **Pedido**: "Después de cotizado no debería el cliente poder modificar el pedido": si lo modifica después de cotizar, los chicos tendrían que estar atentos a cambios y rehacer la cotización.
- **Decisión**: el cliente modifica su pedido desde la app solo en "Archivo recibido" (y con el alta pendiente, que él ve igual). Cotizado, con error de archivo o más adelante, el botón no aparece y la API lo rechaza. Cancelar no cambia: sigue hasta "Cotizado" (D-119). El bot ofrece "Modificar este pedido" solo cuando se puede; si no, lo ve una persona.
- **Simplificación**: como ya no se modifica un pedido cotizado ni con error, el cambio del cliente no mueve el pedido de paso (antes lo devolvía a "Archivo recibido").

### D-160 · 07/12/2026 · Ezequiel · volver al paso anterior en el tablero
- **Pedido**: "agregá lo de retroceder, porque la gente se equivocó y movió sin esperar".
- **Decisión**: en el panel del pedido, "Volver a «paso»"; también se puede soltar la tarjeta en la columna anterior. Un paso por vez, dentro de la secuencia del tablero: no se saltean pasos ni para atrás. Desde "Entregado" vuelve a "Listo para retirar". No aplica a "Archivo con error" (tiene su propio "Archivo corregido"), alta pendiente ni cancelado.
- **Lo que deshace**: volver desde "Cotizado" borra el precio y la fecha de cotización: "Cotizar" lo vuelve a pedir, así no se recotiza en un clic con un precio equivocado (el anterior queda en la auditoría). Desde "Seña recibida" borra la fecha de la seña y deja el pago pendiente; desde "Entregado", la fecha de entrega. Volver a "Seña recibida" solo si el pedido pide seña y está paga: si se imprimió sin seña (R-JOB-3), vuelve a "Cotizado".
- **Arrastre**: soltar en la columna anterior vuelve un paso, salvo desde "Seña recibida" o "Entregado", que abren el panel para hacerlo con el botón.
- **Límite conocido**: un usuario de producción que solo ve algunos pasos (D-124) no ve el pedido que mandó por error a un paso que no ve; lo vuelve el dueño o quien tenga ese paso.
- **Cliente**: no se le avisa la vuelta atrás. Si el aviso del paso equivocado todavía no había salido, ya no sale; si ya salió, no se puede recuperar.
- **Quién**: el mismo que puede mover ese pedido en ese paso. Queda en el historial ("Volvió al paso anterior") y en la auditoría (`step_back`, con la seña y la entrega que tenía).

### D-161 · 07/12/2026 · Ezequiel · corregir el precio después de cotizar
- **Pedido**: "que se pueda editar el precio, por si cotizan $10.000 y cuando confirman sale $10.550".
- **Decisión**: en el panel del pedido, el precio tiene un lápiz para corregirlo mientras el pedido esté cotizado y abierto (de "Cotizado" a "Listo para retirar"). No cambia el paso. Antes había que volver el pedido atrás (D-160) y cotizarlo de nuevo.
- **Reglas**: solo pedidos que ya tienen precio. No puede quedar por debajo de la seña pedida. No se corrige en un pedido entregado o cancelado.
- **Cliente**: no se le manda aviso; ve el precio nuevo en la app. Si hace falta, el asesor se lo explica por WhatsApp (R-NOT-1).
- **Registro**: queda en el historial ("Precio corregido: $ 10.000,00 → $ 10.550,00") y en la auditoría (`price`, con el precio anterior).
- **Quién**: quien puede mover el pedido en ese paso (D-124). La sucursal (D-133) solo lo ve. Si otro movió el pedido o cambió el precio al mismo tiempo, no se pisa: pide volver a intentar.
- **Línea de tiempo de la app**: los eventos sin cambio de paso (precio corregido, urgencia) no cambian la fecha de cada paso que ve el cliente. Pendiente: el panel de Tiempos todavía los cuenta como un cambio de estado (corta el tramo y reinicia "Demorados").

### D-162 · 07/12/2026 · Ezequiel · color de las tarjetas por sucursal y envío
- **Pedido** del cliente: "¿es posible que los trabajos de cada sucursal se diferencien por color? ¿Y los envíos con otro? Serían 3 colores en total: San Juan, Chile, Envío". Ezequiel definió que el envío lo marca solo el equipo, en el ERP.
- **Decisión**: cada tarjeta del tablero lleva el color de su destino: San Juan en azul, Av. Chile en naranja y Envío en violeta. La sucursal es donde retira el cliente o, si no eligió, donde se produce (la misma regla que D-133). Rojo y verde quedan para urgente y comprobante.
- **Envío**: casilla "Se envía" en el panel del pedido (campo `shipping`). La marca el equipo; el cliente sigue eligiendo solo sucursal en la app. Queda auditado (`shipping`). Un pedido marcado para envío sigue contando para su sucursal en los filtros y en la vista de sucursal (D-133, D-134).
- **Tarjeta**: la etiqueta dice "Envío", "Retira en San Juan" si lo eligió el cliente, o la sucursal donde se produce.
- **Abierto**: el cliente de un pedido con envío igual recibe el aviso de "listo para retirar" (I-38).

### D-163 · 07/12/2026 · Ezequiel · limpieza del disco del VPS
- **Pedido**: "para mejorar el espacio en el VPS, ¿qué podemos hacer?". El disco estaba al 93 %: de 166 GB de archivos, solo 7,8 GB eran de pedidos de la base. El resto (unos 158 GB) eran archivos de pedidos borrados en el reinicio del 05/12, que vació la base y dejó los archivos.
- **Decisión**: todas las noches, después de la retención (D-015), el worker borra los archivos que no usa ningún pedido (`JobFile`), mensaje del chat (`Message.attachments`) ni mail (`OutboundEmail.attachments`). No toca archivos de menos de 24 h, que pueden estar guardándose. Los de pedidos eliminados (D-088) siguen en la base y no se borran. Queda en la auditoría (`orphans_purged`, con cantidad y bytes). Se puede ver qué borraría con `dist/purge-orphans.js --dry-run`.
- **Resguardos**: solo mira las carpetas de archivos (`mail/`, `links/`, `app/`, `conversations/`). No borra nada si la base no tiene archivos registrados. Si fuera a borrar más del 20 % del espacio se frena, porque la base puede estar vacía o restaurada; a mano se pasa con `--force`. Si un archivo falla, sigue con el resto. La auditoría guarda la lista de lo borrado.
- **Cambia D-154**: los archivos de los pedidos borrados en el reinicio ya no quedan en el disco, y el dump de D-154 no los trae de vuelta.
- **Restaurar la base (D-063)**: parar el worker antes del `pg_restore`. Después de restaurar un dump viejo, revisar con `--dry-run` antes de la corrida de la noche: los archivos que llegaron después del dump quedarían huérfanos.
- **Docker**: `deploy/deploy.sh` compila, levanta y borra las imágenes viejas sin etiqueta y la caché de build de más de un día. No toca imágenes en uso ni volúmenes.
- **Descartado**: poner un tope de tamaño a los links de WeTransfer y Drive. Ezequiel prefirió no limitarlos.
- **Primera corrida**: el 07/12, a mano, con la lista guardada antes en el VPS.

### D-164 · 07/12/2026 · Equipo de Via Vinilo (WhatsApp) + Ezequiel · la sucursal entrega los pedidos
- **Pedido**: "una vez que está impreso, ya los de impresión terminaron su trabajo, pasa al sector de ventas [...] necesito que ellos puedan cliquear el botón que pasa terminado y listo para retirar, y el de entregado". Lo mismo para la caja de Av. Chile, que entrega los trabajos.
- **Qué se hizo**:
  - El usuario de sucursal (D-133) ve en la tarjeta y en el panel del pedido el botón «Listo para retirar» cuando el pedido está en Impreso, y «Entregar» cuando está listo para retirar. Es el mismo botón que usa el taller y avisa al cliente igual que siempre.
  - Puede volver esos dos pasos con «Volver a…» (D-160), por si tocó el botón por error.
  - Lo demás sigue siendo del taller: cotizar, registrar la seña, imprimir, calandrar, marcar error de archivo y cancelar. En Sublimación «Impreso, listo para retirar» es imprimir (D-152), así que lo marca el taller y la sucursal solo entrega. En Calandrado «Terminado» lo marca quien calandra.
  - Solo en los pedidos de su sucursal: uno de la otra no se encuentra, tampoco por la API.
  - No arrastra tarjetas, no cambia datos del pedido ni descarga archivos, como en D-133.
- **Porqué**: ventas cotiza en Tango y entrega en el mostrador; hasta que esté la facturación (E2) son ellos los que saben cuándo un trabajo está cobrado y retirado.
- **Impacto**: `POST /jobs/:id/transition` y `POST /jobs/:id/step-back` aceptan al usuario de sucursal (`@BranchCanDeliver`). `jobActions` (contratos) decide los botones según quién mira, y la API valida con esa misma función. Esas dos rutas ahora también filtran por sucursal. Sin migración. Queda para otro PR: el campo `readOnly` ya no quiere decir "sin acciones" sino "sin cambiar datos del pedido"; conviene renombrarlo.

### D-165 · 07/12/2026 · Equipo de Via Vinilo (WhatsApp) + Ezequiel · pedido que llegó al mail de otro tablero
- **Pedido**: los clientes confunden `dtf@` (DTF Textil) con el mail de DTF UV, y a DTF Textil llegan archivos para la máquina de UV. El taller no tenía cómo sacarlo: no es un error del archivo y eliminar es solo del dueño. Ezequiel propuso la opción «no va en este servicio» para pasarlo al que corresponde; el cliente: "Me gusta". Por la app no pasa, porque el cliente elige el servicio.
- **Qué se hizo**:
  - En el panel del pedido, junto a «Error de archivo» y «Cancelar», está **No va en este tablero**. Se elige el tablero de una lista y el pedido pasa ahí con el mismo número. Desaparece del tablero de origen.
  - Lo puede hacer quien ve el pedido (el impresor de DTF Textil lo pasa a DTF UV aunque no tenga ese tablero). La sucursal no.
  - Solo antes de cotizar (Archivo recibido, Archivo con error o Alta pendiente), porque el precio, la seña y la máquina son de cada tablero. Si ya estaba cotizado, primero se vuelve a «Archivo recibido» (D-160).
  - Se pasa a un tablero, no a un sub-servicio: el sub-servicio (Látex, Ecosolvente…) se elige después en el tablero nuevo (D-082). Se saca la máquina si no trabaja ahí y la opción si el tablero nuevo no la tiene. Un pedido con «Archivo con error» vuelve a «Archivo recibido»: el error se marcó con las reglas del tablero equivocado (la resolución mínima cambia) y el archivo se controla de nuevo en el nuevo. Con alta pendiente sigue igual.
  - Si alguien lo cotizó en el mismo momento, no se pisa: pide actualizar. Si el cliente mandó el mismo mail a las dos casillas y el otro tablero ya tiene ese pedido, lo avisa: hay que eliminar este.
  - La marca de urgencia pasa como está; no se vuelve a mirar el cupo del tablero nuevo.
  - Queda en el historial ("No iba en DTF Textil: pasado a DTF UV") y en la auditoría (`board`). No le avisa nada al cliente.
- **Fase 2 (backlog, no se implementa sin priorizar)**: mandarle al cliente un mail automático diciendo que lo mandó al mail equivocado y que el pedido ya se pasó al área que corresponde. Mientras tanto, el panel le recuerda al taller avisarle.
- **Impacto**: `PATCH /jobs/:id/board` con `{ sector }`. `GET /jobs/:id` devuelve `boards` (vacío si no se puede pasar). Mover de servicio (D-082) y de tablero quedan en `JobSectorMoveService`. Sin migración.

### D-166 · 09/12/2026 · Ricardo y el equipo de Via Vinilo (WhatsApp) + Ezequiel · colores de tarjeta y motivos «en espera»
- **Pedido**: (1) los urgentes con fondo rojo y los efectos especiales de DTF Textil con fondo verde, para distinguirlos en el tablero. (2) Poder mandar un pedido a «Archivo con error» con un motivo como "ESPERANDO TELA CLIENTE", elegido de una lista, sin agregar otra columna.
- **Qué se hizo**:
  - La tarjeta urgente va con fondo rojo suave y borde rojo; la de un efecto especial, con fondo verde. Si es las dos cosas, gana el rojo. El tinte va por encima del color de la sucursal (D-162), pero la etiqueta de la sucursal mantiene su color. No es un rojo pleno, para que el texto se siga leyendo.
  - Efecto especial = cualquier opción de DTF Textil que no sea Normal (Glitter, Dorado, Plateado, Fotoluminiscente, Color change, Plata sólida y las que se agreguen).
  - La lista de motivos ya existía (Configuración → Motivos de error, D-067). Ahora cada motivo es «Problema del archivo» o «En espera». Se agregó **Esperando tela del cliente**, en espera.
  - Un pedido que entra a «Archivo con error» con un motivo en espera queda marcado en espera. Así no se le pide otro archivo al cliente en ningún lado: el aviso dice «Tu pedido está en espera: Esperando tela del cliente», y la app y el bot dicen lo mismo.
  - Un archivo nuevo del cliente tampoco se toma como el corregido. Antes, si tenía un solo pedido con error en ese tablero, su trabajo nuevo (por la app o por mail) se sumaba a ese pedido y lo volvía a «Archivo recibido». Con un pedido en espera ya no pasa: el trabajo nuevo es otro pedido. Si el cliente le suma un archivo a ese pedido, sigue en espera. Cuando el taller lo saca de la espera, el aviso no dice «recibimos el archivo corregido».
  - La tarjeta en «Archivo con error» muestra el motivo: en rojo si es del archivo, en naranja si es en espera.
  - Si se cambia un motivo de «Problema del archivo» a «En espera», los pedidos que ya estaban en error con ese motivo siguen como entraron.
- **Por qué no es otra columna**: lo pidió el equipo. El límite es el de siempre: solo se pasa a «Archivo con error» antes de «Impreso».
- **Impacto**: migración `FileErrorReason.onHold`, `JobOrder.onHold` (se pone cada vez que el pedido entra a error; el control automático lo deja en false) y alta del motivo `WAITING_FABRIC`. Un solo criterio en contracts: `fileErrorState` y `awaitsCorrectedFile`. La tarjeta trae `fileError`, `specialEffect` y `customer.business`; el pedido en la app, `onHold`.

### D-167 · 09/12/2026 · Equipo de Via Vinilo (WhatsApp) + Ezequiel · nombre y marca obligatorios al enviar un trabajo
- **Pedido**: unos clientes ponen el nombre de fantasía y otros su nombre, y el taller pierde tiempo averiguando quién es. Que al mandar el archivo tengan que poner las dos cosas (o «No tengo» marca), y que sin eso no puedan mandarlo. Ezequiel: se pide al enviar el pedido, no al registrarse.
- **Qué se hizo**:
  - En «Enviar trabajo» de la app, arriba, «¿Quién lo envía?». Si la ficha ya tiene nombre, apellido y marca (o «No tengo»), se ve en una línea con «Cambiar». Si falta algo, se piden: sin eso el botón de enviar no se habilita. Lo que pone queda en su ficha (auditado como `app_identity`), así la próxima vez ya está. Si después el asesor le carga una marca en el ERP, deja de figurar como «No tengo».
  - La tarjeta del tablero muestra la marca y la persona («Taller Norte · Lucía Torres»).
- **Límite**: los pedidos que llegan por mail no pasan por un formulario, así que no se puede exigir ahí. Se completa la primera vez que ese cliente envía desde la app. Tampoco se exige al mandar un archivo por el clip del chat.
- **Impacto**: migración `Customer.noBusinessName`. `PATCH /app/me/identity`; `GET /app/me` devuelve `noBusinessName`.

### D-168 · 09/12/2026 · Equipo de Via Vinilo (WhatsApp) + Ezequiel · «Archivo descargado» y «Archivo preparado» en DTF Textil, DTF UV y TPU
- **Pedido**: entre «Archivo recibido» y «Cotizado» faltan dos pasos que el taller hace siempre: bajar el archivo y armarlo. Ezequiel: apenas se toca «Descargar», el pedido pasa a descargado; después se marca a mano «Archivo preparado» y sigue el flujo de siempre. El error se marca como hoy: si al descargarlo ven que tiene un error, lo pasan a «Archivo con error» y listo.
- **Qué se hizo**:
  - DTF Textil, DTF UV y TPU tienen dos columnas nuevas después de «Archivo recibido»: «Archivo descargado» y «Archivo preparado». Los demás tableros no cambian.
  - Al tocar «Descargar» en la tarjeta (o un archivo en el panel del pedido) de un pedido recibido, el archivo se baja y el pedido pasa solo a descargado. «Marcar preparado» es el botón de la tarjeta. No se cotiza sin pasar por los dos pasos.
  - «Archivo con error» se puede marcar desde los dos pasos nuevos, como antes de imprimir. Con el archivo corregido el pedido vuelve a «Archivo recibido» y se descarga de nuevo.
  - Para el cliente son pasos internos: en la app, en los avisos y en el bot sigue viendo «Archivo recibido», con la fecha en que llegó.
  - Descargado y preparado todavía no tienen precio, así que cuentan como «para cotizar» en Inicio y en el aviso de pedidos sin cotizar, y el pedido se puede pasar a otro tablero (D-165). En el tablero nuevo vuelve a «Archivo recibido».
  - Quien tenía elegido «Archivo recibido» en sus pasos (D-124) ve también los dos nuevos, para no perder el pedido cuando lo descarga.
  - En la app, el cliente ya no puede modificar el pedido una vez descargado (como pasa al cotizar, D-159). Lo puede cancelar y sumarle archivos igual que en «Archivo recibido».
  - El control automático del archivo (D-065) corre también si el operador lo descargó antes de que el control llegara a correr. El resultado se ve en la tarjeta hasta cotizar.
  - En la app, «Archivo recibido» muestra la fecha en que llegó el pedido. Antes, si el alta estaba pendiente, mostraba la fecha de aprobación del alta.
- **Resuelto en D-171**: un archivo nuevo sobre un pedido ya descargado o preparado es otro pedido (I-39).
- **Impacto**: migraciones `20261210120000_file_prep_statuses` (valores `DOWNLOADED` y `PREPARED` del enum) y `20261210120100_file_prep_stages` (columnas de los tres tableros y pasos de los usuarios). En contracts: `BEFORE_QUOTE_STATUSES`, `isBeforeQuote` y `customerStatus`. Los pedidos en curso no cambian de paso.

### D-169 · 09/12/2026 · Equipo de Via Vinilo (WhatsApp) + Ezequiel · mover columnas del tablero
- **Pedido**: poder correr una columna para adelante o para atrás si alguien lo prefiere, desde el menú ⋮ al lado del título. Ezequiel: «no sería lo ideal», pero que se pueda.
- **Qué se hizo**: el menú ⋮ de cada columna suma «Mover a la izquierda» y «Mover a la derecha», y «Volver al orden de los pasos» si se cambió algo. Solo cambia dónde se ve la columna: los pasos y el número de paso siguen siendo los mismos.
- **Alcance**: cada usuario en su navegador y por tablero, como el orden de las tarjetas (D-130). No cambia lo que ven los demás.


### D-170 · 09/12/2026 · Ezequiel (feedback del equipo) · motivo del error escrito a mano
- **Pedido**: «dejalo abierto que puedan poner el error del archivo, que puedan escribir».
- **Qué se hizo**: en «Error de archivo» el motivo de la lista pasa a ser opcional si se escribe qué tiene el archivo. Sin ninguno de los dos no se manda. Lo escrito es lo que le llega al cliente (D-172).

### D-171 · 09/12/2026 · Ezequiel · otro archivo es otro pedido (resuelve I-39)
- **Definición**: «si manda otro pedido, se genera otro pedido. Si es la misma medida y en la conversación dice anteriormente el error del pedido, ahí que se cambie».
- **Qué se hizo**:
  - Con el pedido descargado o preparado, el cliente ya no le suma archivos desde la app, y un mail que lo nombra entra como pedido nuevo con el aviso de siempre para el taller (D-121).
  - El archivo que llega mientras hay un pedido en «Archivo con error» lo corrige solo si es para la misma medida (con 5 % de margen, girado o no). Con otra medida es otro pedido. Si alguno de los dos no dice una sola medida, se toma como el corregido, como antes. Si el error era justamente «La medida no coincide con lo pedido», el corregido trae otra medida y corrige igual. Vale la medida que corrigió el taller (D-086).
- **Cotizado y Seña recibida**: también es otro pedido (D-177).
- **Indicaciones sin archivo**: un mail con solo una indicación (material, medida, sucursal) se sigue sumando al pedido descargado o preparado (D-145): no es otro pedido.

### D-172 · 09/12/2026 · Ezequiel · el motivo del error le llega al cliente solo
- **Pedido**: que el motivo del error se le mande automáticamente, por mail y por la app.
- **Qué se hizo**: un aviso nuevo en Configuración → Avisos, «El taller marcó el archivo con error». Sale cuando una persona pasa el pedido a «Archivo con error» y dice el motivo y el detalle. Con un motivo de espera (D-166) dice que el pedido quedó en espera. Va por la app y por mail salvo que se elija otra cosa. A quien no usa la app le llega solo por mail.
- **Por qué aparte de los avisos de estado**: esos siguen apagados (también mandan «recibido», «cotizado» y «listo»). Este se prende solo.
- **Sin cambiar**: el paso automático del control no lo dispara; ese lo cuenta el mensaje «El archivo tiene un problema» (D-141).
- **Prendido en producción** el 09/12 a las 15:50, por la app y por mail, a pedido de Ezequiel. Se cambió directo en la base (no desde Configuración → Avisos), así que no figura en la auditoría del ERP.

### D-173 · 09/12/2026 · Ezequiel · el archivo corregido reemplaza al dañado
- **Qué se hizo**: cuando el archivo corregido vuelve el pedido a «Archivo recibido» (mail o app), el dañado deja de verse en el panel. Si el pedido tenía un solo archivo, ese. Con varios, el que marcó el control automático (si hay varios con ese nombre, el último). Si no se sabe cuál era, quedan todos y el nuevo se suma. El historial dice a cuál reemplazó.
- **El dañado no se pierde**: queda borrado (soft delete).
- **Técnico**: la consulta que oculta el archivo dañado vive en `packages/contracts` (`replaceDamagedFiles`), porque la usan la API y el worker y no hay otro paquete compartido entre los dos. Es la única consulta a la base en contracts; si aparecen más, va un paquete `db` aparte.
- **Medidas**: la lectura de la medida del pedido (`measuresOf`, D-071, D-086) pasó del worker a contracts, así el archivo que llega por la app se compara igual que el que llega por mail (D-171).

### D-174 · 09/12/2026 · Ezequiel · signo «?» cuando el cliente pregunta
- **Pedido**: una clienta preguntó en el mail si el pedido iba a estar para la tarde y se leyó tarde. «Agregar un signo de ? en amarillo si tiene alguna consulta el mensaje».
- **Qué se hizo**: la tarjeta muestra un «?» amarillo al lado del número si el mensaje del pedido (asunto, cuerpo o nota de la app) tiene un signo de pregunta. No cuentan los links ni el mail citado al responder (se corta igual que en D-111, también con los encabezados «De:» de Outlook). Se ve hasta que el pedido se imprime.

### D-175 · 09/12/2026 · Ezequiel · la app se recarga sola después de subir una versión
- **Pedido**: «la app de clientes se cayó de nuevo y ahí volvió, ¿qué pasó?».
- **Qué pasó**: a las 11:44 (hora de Salta) se subió la versión nueva. Al subirla, la app de clientes y el ERP se reinician y quedan sin responder un momento. Después, una pantalla que ya estaba abierta pide partes de la versión anterior que ya no existen y muestra un error hasta que se recarga a mano. Desde entonces la app no se reinició (0 reinicios, sin falta de memoria).
- **Qué se hizo**: si una pantalla falla por eso, la app de clientes y el ERP se recargan solos una vez. Si vuelve a fallar enseguida, se ve «Esta pantalla no cargó bien» con un botón para volver a cargarla, sin quedar recargando sin fin.
- **Pendiente**: que subir una versión no deje la app sin responder ese momento (arrancar la nueva antes de apagar la vieja). Va al backlog.

### D-176 · 09/12/2026 · Ezequiel · botón para pedirle al cliente el archivo corregido
- **Pedido**: «un botón de envío de mensaje al cliente para que reenvíe el pedido del archivo con error».
- **Qué se hizo**: en el panel de un pedido en «Archivo con error» hay un botón «Pedirle el archivo corregido». Le manda al cliente el mismo mensaje del aviso de D-172, con el motivo y el detalle del error: por la app si la usa y por mail si tiene email. Queda en el chat del cliente a nombre de quien tocó el botón. Si el cliente no tiene ni app ni email, avisa que hay que pedírselo por teléfono.
- **Sin cambiar**: no sale solo ni por WhatsApp (R-NOT-1). Con un motivo de espera (D-166) el botón no aparece: no se le pide archivo.
- **Detalles**: el mail sale desde la casilla del tablero, como las respuestas del equipo. Va aunque el cliente haya apagado los avisos por mail: lo manda una persona, como una respuesta del chat. Si ya se le pidió en los últimos 10 minutos (otra persona, o el panel abierto de nuevo), no se repite.

### D-169 (ajuste) · 09/12/2026 · Ezequiel · el menú ⋮ de la columna entra entero
- **Pedido**: el menú de la columna se cortaba y mostraba una barrita de scroll.
- **Qué se hizo**: el menú se abre fijo en la pantalla, alineado al botón y siempre adentro de lo visible, sin scroll. Si se mueve el tablero, se cierra.

### D-177 · 09/12/2026 · Ezequiel · cotizado o con seña, otro archivo es otro pedido
- **Pedido**: a la pregunta de si en «Cotizado» y «Seña recibida» el cliente podía seguir sumando archivos al mismo pedido: «no, ahí tiene que ser otro pedido».
- **Qué se hizo**: un archivo que llega para un pedido cotizado o con seña (por mail que nombra el VV-, o desde la app) entra como pedido nuevo, y el chat queda marcado «Pide asesor» para que una persona lo vea. En la app, esos pedidos ya no aparecen para sumarles un archivo. Antes se sumaban (D-094, D-119).
- **Sin cambiar**: el archivo se suma solo en «Archivo recibido», con alta pendiente o en «Archivo con error» (el corregido, D-171). Una indicación por mail sin archivo se sigue sumando hasta imprimir (D-145).

### D-178 · 09/12/2026 · Ezequiel · rojo y verde de las tarjetas más oscuros
- **Pedido**: «el color rojo y el color verde que agregaste a las tarjetas, más oscuros así se ve mejor».
- **Qué se hizo**: el fondo de las tarjetas urgentes (rojo) y de efecto especial (verde, D-166) es más cargado y el borde va con el color pleno. El texto secundario de esas tarjetas se oscurece con el mismo tono para que se siga leyendo (contraste mayor a 7:1).

### D-179 · 09/12/2026 · Ezequiel · guía de colores en el tablero
- **Pedido**: «poneme en el tablero una guía con un ! de qué significan los colores de fondo de las tarjetas».
- **Qué se hizo**: a la derecha de la barra del tablero hay un botón «!». Abre una guía con una tarjeta en miniatura por color:
  - Rojo: urgente; tapa a todos los otros colores.
  - Verde: efecto especial de DTF Textil.
  - Naranja: Av. Chile. Azul: San Juan. Violeta: envío.
  - Abajo aclara que la etiqueta con la flecha dice siempre dónde se entrega.
- Se cierra al tocar afuera o con Escape.
- **Técnico**: la miniatura usa las mismas variables de color que la tarjeta, así que si cambia un color, cambia en los dos lados. El cierre al tocar afuera quedó en un solo hook (`useDismiss`) que usan esta guía y el menú ⋮ de la columna.

### D-180 · 10/12/2026 · Ezequiel · «urgente» sin pedir el servicio: se le pregunta por el 30%
- **Caso**: VV-004493 llegó por mail con el archivo «…_ dtf uv_ urgencia.png» y el mail sin texto. No se tomó como pedido de urgencia.
- **Definición de Ezequiel**: «todos piden con urgencia pero no todos quieren pagar el servicio de urgencia, que es 30% más». No se marca urgente por decir «urgente» o por el nombre del archivo; se le pregunta.
- **Qué se hizo**: si el mail dice «urgente» o «urgencia» (en el asunto, el cuerpo o el nombre de un archivo) y no pide el servicio de forma explícita (D-151), el pedido entra normal y se le responde por el mismo hilo, desde la casilla del sector:
  - «Hola {nombre}. Vimos que el pedido VV-… lo necesitás con urgencia. Tenemos un servicio de urgencia, que tiene un costo adicional del 30%. ¿Lo querés con ese servicio? Respondé este mail y te confirmamos. Si no, el pedido sigue en el orden normal.»
  - Al mismo cliente se le pregunta como mucho una vez cada 12 horas, para no repetirle el mensaje si manda varios archivos.
  - «Sin urgencia» o «no es urgente» no cuentan.
  - La respuesta del cliente llega al chat y la ve una persona, que lo marca urgente si acepta.
- **Sin cambiar (D-151)**: si pide el servicio o acepta el 30% en el mail, sigue igual (cupo, medidas y horario).
- **Por mail, no por WhatsApp** (R-NOT-1). Sale aunque los avisos automáticos (D-060) estén apagados, porque responde algo que el cliente escribió.
- **VV-004493**: no se cambió y no se le manda nada retroactivo.

### D-181 · 10/12/2026 · Ricardo (vía Ezequiel) · buscar clientes por empresa
- **Pedido** (WhatsApp, 10/12 15:51): «que en el buscador de clientes se pueda localizar con nombre (que ya lo hace) y también por empresa. Lo busco con empresa y no me sale el cliente».
- **Qué se hizo**: el buscador de Clientes también busca en la marca (`businessName`) y la razón social (`legalName`):
  - sin importar tildes ni mayúsculas;
  - cada palabra puede estar en el nombre o en la empresa, así que «juan gráfica» encuentra a Juan de Gráfica Norte;
  - el texto de ayuda del buscador ahora dice «Nombre, empresa, N.º de cliente, DNI, email o teléfono».
- **Técnico**: columna `Customer.companySearchText`, con la empresa en minúsculas y sin tildes. La mantiene un trigger de Postgres, porque la empresa se guarda desde varios lados (ERP, app, mails, importación) y así no hay que acordarse de cada uno. La migración llena la columna para los clientes que ya existen. No se tocó `searchText`, que sigue siendo solo nombre y apellido (lo usa la detección de clientes repetidos, D-054).

### D-182 · 10/12/2026 · Ezequiel · la empresa en todos los buscadores de clientes
- **Caso**: en «Trabajos por cliente» buscó «tano sportwear» y no salió nada. La empresa sí está cargada (cliente N.º 1474, con 2 trabajos en curso), pero D-181 solo había cambiado el buscador de la pantalla Clientes.
- **Qué se hizo**: todos los buscadores que buscan un cliente por nombre ahora buscan también por su empresa (marca o razón social), con las mismas reglas que D-181. Son estos:
  - Clientes;
  - Trabajos por cliente;
  - la lista de pedidos;
  - el buscador del tablero;
  - Conversaciones.
- **Técnico**: la búsqueda por nombre o empresa quedó en una sola función (`customerNameOrCompany`), que usan todos. Así un buscador nuevo no puede quedar afuera.

### D-183 · 11/12/2026 · Ezequiel · la app no dejaba enviar con «No tengo» empresa
- **Caso**: un cliente quiso mandar un trabajo desde la app y le salió «Invalid input: expected string, received null».
- **Causa** (bug de D-167): con «No tengo» marcado, la app deja la marca en `null` y se la manda así a la API. La API vuelve a validar con el mismo schema, que pedía texto, y la rechazaba. Nadie pudo guardar «No tengo»: en producción no había ningún cliente con esa marca.
- **Qué se hizo**: el schema acepta la marca en `null`, que es lo que él mismo devuelve. Hay un test de contracts que valida dos veces lo que arma la app, y un e2e que guarda «No tengo» como lo manda la app.

### D-184 · 11/12/2026 · Verónica y el equipo de caja (vía Ezequiel) · historial de entregados
- **Pedido**: «que no se borre el historial de entregados, solo 10/15 días, que sea configurable». Sirve para responderle a un cliente que pregunta por un trabajo de hace unos días. También: en Trabajos por cliente buscaban a un cliente y no salía nada.
- **Causa de lo segundo**: no era un problema de permisos. El cliente buscado (N.º 1674) solo tenía un pedido, y ya estaba entregado. Trabajos por cliente mostraba solo lo que está en curso, y la columna Entregados del tablero mostraba solo lo entregado en el día.
- **Qué se hizo**:
  - En Configuración → Tableros y máquinas, «Historial de entregados»: cuántos días se siguen viendo los entregados. Por defecto 10, entre 1 y 30. Solo lo cambia el dueño y queda auditado.
  - La columna Entregados de cada tablero muestra lo entregado en esos días (antes, solo lo de hoy).
  - En Trabajos por cliente, al buscar un cliente, también aparecen sus entregados de esos días, al final y en gris, con la fecha de entrega. No cuentan como trabajos en curso: un cliente con solo entregados dice «Sin trabajos en curso». Sin búsqueda, la lista sigue mostrando solo lo que está en curso.
- **Volumen**: DTF entrega unos 13 pedidos por día, así que con 10 días su columna Entregados tiene unos 130.

### D-185 · 11/12/2026 · Verónica (vía Ezequiel) · sin los botones repetidos de WeTransfer en el pedido
- **Caso**: VV-004582 llegó con un aviso de WeTransfer. En la sección «Pedido» del panel se veían 10 botones «WeTransfer» y el texto «Descarga tus archivos», y eso confundía: el archivo ya estaba descargado más abajo, en «Archivos».
- **Causa**: «Archivos» muestra los links que guardó el sistema, que de WeTransfer es uno solo, sin el seguimiento (D-157). En cambio, el texto del mail en «Pedido» mostraba como botón cada link del aviso: logo, botones, seguimiento y pie.
- **Qué se hizo**: en el panel del pedido, el texto del mail se muestra sin sus links. Los que sirven siguen en «Archivos». En Conversaciones el mail se sigue viendo completo, con sus links.

### D-186 · 11/12/2026 · Ezequiel · la sucursal puede ver también los pedidos de la otra
- **Pedido**: «agregá un tilde para que puedan ver las de las 2». La administrativa de caja buscaba un cliente y no lo encontraba. Esta vez era porque el pedido ya estaba entregado (ver D-184). Pero la regla de D-133 también esconde los pedidos de la otra sucursal, y un cliente puede preguntar en cualquiera de las dos.
- **Qué se hizo**: en Configuración → Usuarios, el usuario con rol Sucursal tiene el tilde «Ve también los pedidos de la otra sucursal».
  - Con el tilde puesto, ve los pedidos de las dos sucursales en los tableros, en Trabajos por cliente y en el detalle del pedido. En Trabajos por cliente tiene además el filtro por sucursal de retiro.
  - Sigue siendo solo consulta y entrega, como en D-133. Tampoco ve los links ni los totales en pesos.
  - Por defecto, apagado: sin tocarlo, cada sucursal sigue viendo solo lo suyo. Si el usuario pasa a otro rol, el tilde se borra. Queda en la auditoría.
- **Técnico**: columna `User.seesBothBranches` (migración `20261211160000_branch_sees_both`). `branchJobsWhere` no filtra cuando está prendido. Esa regla la usan el tablero, Trabajos por cliente y el detalle, así que vale igual en los tres.

- **11/12, en producción**: Ezequiel pidió prenderlo en los dos usuarios de sucursal y se prendió directo en la base («Sí, y prendelo»). Por eso no figura en la auditoría como un cambio hecho desde Configuración.

### D-187 · 11/12/2026 · Ezequiel · «Ver las dos sucursales» en la barra del tablero
- **Pedido**: Ezequiel esperaba el tilde en la barra del tablero, no en Configuración: «¿dónde está el tilde? Pensé que iba a estar acá».
- **Qué se hizo**: en la barra del tablero, la sucursal con el permiso de D-186 tiene el tilde «Ver las dos sucursales».
  - Apagado, que es lo de siempre, ve solo los pedidos de su sucursal. Prendido, ve también los de la otra.
  - La elección se recuerda en esa computadora, como «Vista compacta».
  - El tilde no aparece sin el permiso, ni para el dueño o producción, que ya ven todo. Sin el permiso, la API ignora el pedido de ver las dos.
- **Sin cambiar (D-186)**: el permiso sigue en Configuración → Usuarios. Con el permiso, el detalle del pedido y Trabajos por cliente muestran las dos sucursales; en Trabajos por cliente está el filtro «Retira en…». Así un pedido abierto desde el tablero con las dos a la vista no da error.

### D-188 · 11/12/2026 · Cliente, vía Ezequiel · «Imprimiendo» y «Listo para retirar»
- **Pedido**: «En todos los tableros y al cliente. Cambiaría: IMPRESO por IMPRIMIENDO; TERMINADO, LISTO PARA RETIRAR por LISTO PARA RETIRAR».
- **Qué se hizo**: el paso `PRINTED` se llama «Imprimiendo» y `READY` se llama «Listo para retirar». El cambio vale en los tableros, en la app de clientes, en los avisos, en el bot y en el historial del pedido.
  - En Sublimación, «Impreso, listo para retirar» pasa a «Listo para retirar», igual que el resto. Se borró el nombre propio por tablero (`stageLabel`, D-152), que ya no hacía falta.
- **Cambia la actualización §2.4**: la actualización había sacado «Imprimiendo» de lo que ve el cliente, para que no saliera a buscar un trabajo sin terminar. Ahora lo pide el cliente. Ese riesgo baja porque «Listo para retirar» es el único paso que dice que se puede retirar, y el bot sigue contestando «Todavía no está listo para retirar» en cualquier otro paso (D-101).
- **Técnico**: solo cambian textos en `JOB_STATUS_LABELS`. Los estados y la base de datos quedan igual, y no hay migración.

### D-189 · 15/12/2026 · Cristian (Sublimación), vía Ezequiel · links de Transfer.it
- **Problema**: Cristian avisó que los pedidos de una clienta no aparecían en el tablero de Sublimación. Entre el 09/12 y el 14/12 llegaron 4 mails suyos, cada uno con un link de `transfer.it`, el servicio de transferencias de MEGA. El sistema no tenía ese servicio en su lista, así que los tomó como mails sin archivo: no creó pedidos y los mandó a Conversaciones (I-15, D-045).
- **Qué se hizo**: se agregaron `transfer.it` y `swisstransfer.com` a la lista de servicios de transferencia. Desde ahora, un mail con uno de esos links crea el pedido con el link guardado, igual que con WeTransfer o Drive. El archivo se baja a mano: la descarga automática (D-157) sigue siendo solo para Drive, OneDrive, WeTransfer y Dropbox.
- **Los mails que ya entraron** no se vuelven a procesar solos. Son 3 pedidos distintos, porque uno de los 4 mails se reenvió dos veces.

### D-190 · 15/12/2026 · Ezequiel · el cliente borra sus pedidos entregados
- **Pedido**: que en la app de clientes, cuando un pedido pasa a «Entregado», el cliente lo pueda borrar cuando quiera.
- **Qué se hizo**: en el detalle de un pedido entregado aparece «Borrar de mis pedidos», con confirmación. El pedido deja de aparecer en la lista y en el detalle de la app de ese cliente.
- **Qué no borra**: el pedido sigue en el sistema, porque lo necesitan el tablero, el historial del cliente en el ERP, la facturación y la auditoría. Se guarda la fecha en `JobOrder.hiddenByCustomerAt` y queda una fila `customer_hide` en la auditoría. No se puede deshacer desde la app; si el cliente lo necesita, lo consulta por el chat.
- **Solo entregados**: un pedido en curso o cancelado no se puede borrar (un cancelado se puede volver a pedir, D-075).
- **Si el equipo lo vuelve atrás** desde «Entregado» (D-160), el pedido reaparece en la app del cliente: un pedido en curso nunca queda oculto.
- El bot de WhatsApp sigue viendo los pedidos borrados cuando el cliente pregunta por uno viejo.

### D-191 · 15/12/2026 · Ezequiel · un mail por archivo es el mismo pedido
- **Reemplazado por D-194** (16/12): ya no se juntan solos; el equipo los junta a mano.
- **Pedido**: muchos clientes (por ejemplo Contreras) mandan un mail por archivo, todos para el mismo rubro, y para ellos es un solo pedido. Que se junten. Ezequiel eligió hacerlo **en todos los tableros** y **solo mientras el pedido está en «Archivo recibido»**: «después que se cotiza no entra más nada en ese pedido».
- **Qué se hizo**: si llega un mail con archivo o link de un cliente que ya tiene un pedido por mail en ese mismo tablero en «Archivo recibido» (o con el alta pendiente), el mail se suma a ese pedido en vez de crear otro:
  - Se suman los archivos, los links, las medidas (los metros del pedido cuentan todo) y el texto del mail (sin lo citado), que queda en el pedido debajo del primero. Si el texto se hace muy largo, se pierde lo más viejo.
  - Un link nuevo se baja solo, aunque los del primer mail ya se hayan bajado (D-157).
  - Si el mail dice dónde retira o nombra el material y el pedido todavía no lo tenía, se carga (D-083, D-095).
  - En el historial queda «Se juntó otro mail del cliente («asunto»): archivos». No cambia de paso ni le manda aviso al cliente, y el chat no queda marcado «Pide asesor» (no es un cambio para revisar, como en D-121).
  - **Control automático del archivo** (D-065): con varios mails juntos no se sabe qué medida va con qué archivo. El pedido queda con «Se juntaron N mails del cliente: revisá cada archivo con su medida», lo revisa el equipo y nunca pasa solo a «Archivo con error». Al cliente le llega el aviso de que lo está revisando el equipo.
  - Una indicación en otro mail sin archivo (D-145) llega también al pedido que juntó un mail en la última media hora, aunque se haya creado antes.
  - El mismo mail leído dos veces no se suma de nuevo, tampoco si el pedido ya avanzó. Si el taller lo baja justo mientras entra el mail, el mail queda como pedido nuevo.
- **Cuándo no se junta** (entra como pedido nuevo, como antes):
  - El taller ya lo bajó, lo preparó, lo cotizó o está más adelante (D-171, D-177).
  - Es para otro tablero (también un sub-servicio distinto, D-092).
  - Los dos mails nombran materiales distintos (D-095).
  - El pedido es urgente: sumarle metros pasaría por encima del cupo de urgencia (D-151).
  - El mail pide el servicio de urgencia (D-151), pide cancelar algo (D-111) o nombra un pedido que ya está en producción (D-121): esos casos siguen su propio camino.
  - En «Archivo con error» tampoco: ahí el archivo es el corregido (D-065, D-171).
  - Pedidos cargados en mostrador o por la app no reciben mails.
- **Copias**: para los metros cuentan las del primer mail. Si un mail posterior dice otra cantidad, el taller la lee en el texto del pedido.
- **Riesgo aceptado**: dos trabajos distintos del mismo rubro mandados antes de que el taller baje el primero quedan en el mismo pedido.

### D-192 · 15/12/2026 · Caja de Av. Chile + Ricardo (grupo de WhatsApp) + Ezequiel · la caja de Av. Chile pasa a Atención
- **Pedido**: la cajera de Av. Chile no podía corregir precios (el taller cotiza con $1 cuando no sabe el precio) ni cerrar pedidos de Calandrado que ya entregó y seguían en «Impreso». El rol Sucursal (D-133, D-164) solo entrega desde «Impreso» o «Listo para retirar», y en Calandrado «En proceso de calandra» lo marca quien calandra. Ricardo: que cotice ella hasta que el sistema cotice todo.
- **Decisión** (Ezequiel: «que vea todo y lo pueda mover, administración si quiere»): el usuario «Sucursal Chile» pasa al rol **Atención**. Cotiza, corrige precios (D-161), ve todos los tableros y mueve cualquier pedido. Los pasos siguen siendo obligatorios: un pedido trabado en «Impreso» lo avanza ella paso por paso.
- **Sin código**: es un cambio de configuración del usuario, auditado (`User`, `update`). «Sucursal San Juan» sigue con el rol Sucursal.
- **A tener en cuenta**: con Atención también ve clientes y las conversaciones de WhatsApp, y es un usuario compartido. Si eso molesta, la salida es un usuario propio para la cajera.

### D-193 · 16/12/2026 · Ezequiel · el botón de descargar se pinta cuando el archivo ya se bajó
- **Pedido**: «cuando se descarga el archivo el botón de descargar se pinte de otro color para saber que ya se descargó».
- **Qué se hizo**:
  - Cada archivo del pedido guarda la fecha de su primera descarga desde el ERP (`JobFile.downloadedAt`). Bajarlo de nuevo no la cambia.
  - En el panel del pedido, el botón de cada archivo ya bajado pasa a verde y dice «Descargado». Se puede tocar igual para bajarlo otra vez.
  - En la tarjeta del tablero, «Descargar archivo» pasa a «Descargado» cuando se bajaron todos los archivos del pedido.
  - Lo ve todo el equipo, no solo quien lo bajó: el dato está en el pedido, no en el navegador. Cuenta la descarga de cualquier usuario del ERP (también Atención o el dueño). En otra pantalla abierta se ve al recargar o con el próximo movimiento del tablero, no al instante.
- **Archivos nuevos**: un archivo corregido o el de otro mail juntado (D-191) entra sin descargar, así que el botón vuelve a gris hasta que se baje.
- **Impacto**: migración `20261216120000_file_downloaded_at`. `GET /jobs/:id` devuelve `downloadedAt` por archivo y el tablero `filesDownloaded` por tarjeta.

### D-194 · 16/12/2026 · Vero (Via Vinilo) + Ezequiel · ventas cotiza, «Marcar imprimiendo» y juntar pedidos a mano
- **Pedido** (audio de Vero, reenviado por Ezequiel): en DTF Textil (y después en UV) cotizar sobre la marcha atrasa a los chicos del taller. Que ventas pueda cotizar. El botón «Marcar impreso» confunde: el paso se llama «Imprimiendo». Y el agrupado automático de mails (D-191) les mezcla trabajos: un cliente manda un mail con tela tropical y al día siguiente otro con otra tela, y se juntan en un pedido; que decidan ellos qué juntar.
- **Ventas cotiza**: el rol Sucursal ahora también cotiza, desde el paso que va antes de «Cotizado» en cada tablero («Archivo preparado» en DTF Textil, DTF UV y TPU; «Archivo recibido» donde no hay preparación). Puede volver la cotización a ese paso. Sigue sin «Corregir precio» (D-161), sin cambiar datos del pedido y sin descargar archivos (D-133). Ojo: al volver la cotización el precio se borra y puede cotizar de nuevo, así que en la práctica sí cambia un precio mientras el pedido siga en «Cotizado» (queda en el historial y la auditoría). Hoy el único usuario con ese rol es «Sucursal San Juan», el que pasó Vero; ve los pedidos de su sucursal y, con el tilde, los de las dos (D-187).
- **Botón**: «Marcar impreso» pasa a «Marcar imprimiendo». El paso y lo que ve el cliente no cambian (ya decían «Imprimiendo»).
- **Juntar pedidos a mano** (reemplaza el agrupado automático de D-191):
  - Cada mail vuelve a entrar como un pedido separado, como antes de D-191.
  - En el panel del pedido aparece «Juntar con otro pedido» cuando el cliente tiene otro pedido por mail en el mismo tablero (y sub-servicio), sin urgencia y sin cotizar: alta pendiente, «Archivo recibido», «Descargado» o «Preparado». Se elige con cuál; ese es el que queda. **Cambiado por D-198** (17/12): se tildan uno o varios y el que queda es el abierto.
  - El que queda suma los archivos, los links (si no se habían bajado, se bajan; los ya bajados no se bajan de nuevo), las medidas (los metros cuentan todo) y el texto del otro mail, con la nota del cliente si la hay. Si le faltaba el material, la sucursal de retiro o la medida, toma los del otro. Una medida corregida a mano en uno solo deja de mandar, para que cuenten las de los dos. El control del archivo pasa a «lo revisa el equipo», como en D-191.
  - Si un link del otro pedido se estaba bajando justo cuando se juntaron, el archivo termina en el que quedó.
  - El otro pedido se elimina como en D-088: deja de verse en el tablero y en la app del cliente, sigue en la base con su historial. Al cliente no le llega aviso. Los dos quedan en el historial («Se juntó el VV-…» / «Se juntó con el VV-…») y en la auditoría (`group`).
  - Lo hace el taller, atención o el dueño, con los mismos permisos de tablero y de pasos visibles (D-124) que para mover el pedido; la sucursal no. **Cambiado por D-197** (17/12): la sucursal también.
  - El número del pedido juntado puede seguir apareciendo en Conversaciones (el mail entró con ese número) y abre «no encontrado». Si el cliente responde nombrándolo, su mail entra como pedido nuevo.
  - Un mail que ya se había juntado (con D-191 o a mano), leído de nuevo, no crea otro pedido.
- **Por qué antes de cotizar**: lo dijo Ezequiel en D-191, «después que se cotiza no entra más nada en ese pedido». Se permite también en «Descargado» y «Preparado» porque el taller recién sabe qué tela es al abrir el archivo, y al bajarlo el pedido ya pasa a «Descargado» (D-168).
- **Impacto**: `POST /jobs/:id/group` con `{ into }`; `GET /jobs/:id` devuelve `groupTargets`. Sin migración. Los pedidos que ya se habían juntado solos con D-191 quedan como están.

### D-195 · 16/12/2026 · Via Vinilo (WhatsApp) + Ezequiel · unir altas con el cliente real y boletines que no cancelan
- **Pedido**: dos clientas dijeron que sus mails «no entran» (con WeTransfer). Sí entraban, pero a altas pendientes nuevas («Nory C.», un mail suelto) y no a su ficha: de los 1.796 clientes activos, 1.416 no tienen mail cargado, así que el primer mail de cada uno arma un alta (D-054). Hoy hay 742 altas pendientes con más de 1.000 pedidos abiertos. Ezequiel: «ideal que el ERP las matchee por nombre o DNI o nombre de empresa, sea en el mail por el dominio o por cuerpo de mail». También pidió arreglar los boletines que se tomaban como pedido de cancelación.
- **Buscar el cliente real**: para cada alta pendiente se compara la ficha y el texto de sus últimos 10 mails con los clientes activos. Cuenta, de más a menos fuerte:
  - DNI o CUIT (en la ficha, o escrito en el mail con «DNI»/«documento» o como CUIT).
  - Teléfono (de la ficha o escrito en el mail, llevado al mismo formato que la ficha).
  - Mail de la misma empresa (mismo dominio; no cuentan Gmail, Hotmail, Outlook, Yahoo y parecidos).
  - Mismo nombre y apellido.
  - Nombre de la empresa del cliente escrito en el mail.
  - «Soy el cliente N.º …» en el mail o «Dice ser el cliente N.º …» en la nota.
  - Nombre parecido (una letra de diferencia, «Nory» / «Nora»).
  - Nombre y apellido del cliente juntos en el mail (en cualquier orden, con hasta dos palabras en el medio). No cuentan nombres hechos solo de palabras del rubro («Sucursal San Juan»).
  - Queda «Casi seguro» con DNI, CUIT o teléfono, o con dos señales juntas (por ejemplo, mail de la empresa y mismo nombre). Si coincide una sola de las otras, «Revisar».
- **Unir**: en la ficha del alta («¿Ya es cliente?») y en la pantalla nueva **Clientes → Altas para unir**, con el botón «Unir con N.º …» y una confirmación. Pasa todo a la ficha del cliente: pedidos, mails (si no tenía, el primero queda como principal), teléfonos y la conversación (si los dos tenían, los mensajes se juntan en la del cliente). Si al cliente le faltaba DNI, CUIT, empresa, razón social, condición de IVA o domicilio, toma los del alta; lo que ya tenía no se pisa. Las notas del alta pasan a la ficha del cliente. El alta se elimina como en D-142 (queda en la auditoría `merge`) y sus links de activación se borran. Lo hace atención o el dueño: es la única forma en que atención da de baja una ficha, y solo un alta pendiente. Se compara solo contra clientes activos (no contra otras altas ni bloqueados).
- **Por qué no se une solo**: sumar un mail a una ficha le da acceso a la app de ese cliente (D-049) con solo pedir el link. Si el sistema lo hiciera solo con un nombre parecido, alguien podría escribir haciéndose pasar por otro cliente y entrar a su cuenta. Por eso propone y una persona confirma, y la confirmación avisa con qué mail se va a poder entrar a la app. Un DNI o un número de cliente escritos en el mail los pone quien escribe: «Casi seguro» quiere decir que coinciden, no que estén verificados.
- **Prueba con los datos de producción** (solo lectura, 16/12): de 742 altas, 121 tienen un cliente «Casi seguro» (todas por teléfono) y 180 uno para revisar. Las dos clientas del pedido aparecen: «Nory C.» con el N.º 1106 y el mail suelto con el N.º 1536.
- **Boletines**: un mail que trae `List-Unsubscribe` u otro encabezado de lista (boletines, publicidades) ya no se toma como pedido de cancelación. Un cliente que escribe desde una lista de Google Groups también trae ese encabezado: si pide cancelar así, no se marca. En cualquier mail, las líneas que hablan de la suscripción («cancelá tu suscripción», «darte de baja de esta lista») tampoco cuentan.
- **Impacto**: `GET /customers/pending-matches`, `GET /customers/:id/matches` (ahora con motivos) y `POST /customers/:id/merge` con `{ into }`. Sin migración.

### D-196 · 17/12/2026 · Via Vinilo (WhatsApp) + Ezequiel · la medida real se carga al cotizar
- **Pedido**: «que podamos agregarle la medida real del trabajo en la sección de cotizar». Ezequiel: que puedan poner la medida real en ese paso, de archivo recibido a cotizar.
- **Cómo queda**: «Cotizar» tiene el campo «Medida real del trabajo», con la medida que ya tenía el pedido. Se guarda junto con el precio. Vacío deja la que estaba.
- **Quién**: todos los que cotizan, también la sucursal (D-194). Hasta ahora la medida solo se corregía con el lápiz del bloque «Pedido», que la sucursal no tiene: corregir la medida es parte de cotizar.
- **Igual que el lápiz (D-086)**: queda en la auditoría (`measure`), manda sobre las medidas del mail al juntar pedidos (D-194) y actualiza la descripción de los pedidos de la app (D-091). El archivo ya controlado no se vuelve a controlar: al cotizar el pedido ya pasó ese paso. Si se vuelve la cotización (D-160), la medida queda: es una corrección, como la del lápiz.
- **Impacto**: `POST /jobs/:id/transition` acepta `measure` al pasar a «Cotizado». Sin migración.

### D-197 · 17/12/2026 · Via Vinilo + Ezequiel · la sucursal también junta pedidos
- **Pedido**: las chicas de la sucursal San Juan no tenían «Juntar con otro pedido» al entrar al pedido. Era así por D-194 («la sucursal no»). Ezequiel: habilitarlo.
- **Cómo queda**: la sucursal junta pedidos con las mismas reglas que el resto (por mail, del mismo cliente y tablero, sin urgencia, antes de cotizar). Solo con los pedidos que ve en su tablero: los de su sucursal, o los de las dos si tiene el tilde (D-187). Queda en el historial y en la auditoría con su usuario, como siempre.
- **Por qué está bien**: juntar se hace antes de cotizar, que es justo lo que la sucursal ya hace desde D-194; no toca precios ni descarga archivos (D-133). Sí cambia datos de los dos pedidos y saca el juntado del tablero y de la app del cliente, como cuando lo hace el taller: es una excepción aceptada al «sin cambiar datos del pedido» de D-194 y no es el «Eliminar pedido» del dueño (D-088).
- **Impacto**: `POST /jobs/:id/group` abierto al rol Sucursal; `groupTargets` filtra por la sucursal. Sin migración.

### D-198 · 17/12/2026 · Via Vinilo + Ezequiel · juntar varios pedidos de una vez
- **Pedido**: «Juntar con otro pedido» dejaba elegir uno solo. Si un cliente manda 4 mails que son un trabajo, había que juntar de a uno, tres veces.
- **Cómo queda**: se entra al pedido que tiene que quedar y en «Juntar con otros pedidos» se tildan uno o varios. Todos pasan a ese pedido (archivos, links, medidas y el texto de cada mail, debajo del suyo y del más viejo al más nuevo) y dejan de verse en el tablero y en la app del cliente, igual que en D-194. El panel queda abierto en el pedido que quedó. Si hay uno solo para juntar, el botón y el título dicen «Juntar con otro pedido».
- **Cambia quién queda**: antes quedaba el pedido elegido en la lista; ahora queda el abierto. Con varios tildados no hay uno elegido, y es más claro entrar al que queda.
- **Todos o ninguno**: si alguno de los tildados cambió mientras tanto (se cotizó, se movió o lo juntó otra persona), no se junta ninguno y se pide actualizar el tablero. Se juntan hasta 20 de una vez, los mismos que puede mostrar la lista.
- **Impacto**: `POST /jobs/:id/group` pasa de `{ into }` a `{ from: [...] }` (los que se juntan en `:id`). Cada juntado queda en el historial y en la auditoría (`group`) como antes. Sin migración.

### D-199 · 17/12/2026 · Via Vinilo + Ezequiel · en DTF el archivo que no es PNG pasa a error, y el efecto se lee del nombre del archivo
- **Casos**: VV-006223 (DTF Textil) llegó con un PDF y el control dijo «no se pudo controlar solo»; el equipo lo pasó a mano a «Archivo con error». VV-006229 llegó con el mail vacío y el archivo «… 0,58x0,52 - efecto dorado.png»: quedó sin opción de impresión, así que la tarjeta no salió en verde (D-166), y sin medida.
- **Formato en DTF**: en DTF Textil y DTF UV el archivo tiene que ser PNG con fondo transparente (lo dicen los agentes de Runamatic, `docs/referencias/runamatic-agentes.md`). Ahí mismo dice que un PDF, CDR, AI o PSD «se imprime bajo responsabilidad del cliente». Ezequiel define: que lo marque con error. Si el cliente igual lo quiere así, el equipo lo vuelve al paso anterior.
  - Si el pedido no trae ningún PNG y todos sus archivos son de otro formato de impresión (PDF, JPG, TIF, AI, EPS, PSD, CDR, SVG), el control da error con el motivo nuevo «Formato equivocado» y el texto «El archivo es PDF. Para DTF Textil tiene que ser PNG con fondo transparente.».
  - Con el paso automático prendido (D-065) el pedido pasa solo a «Archivo con error» y al cliente le llega el aviso de siempre (D-141) con ese texto.
  - No se opina si hay un ZIP, un RAR o un archivo sin extensión conocida (puede traer el PNG), si un link del pedido se está bajando o no se pudo bajar (el PNG puede estar ahí), ni en pedidos con varios mails juntos (D-191, D-194).
  - Si una persona del equipo saca el pedido de «Archivo con error» (el cliente lo quiere igual), el formato no lo vuelve a mandar solo, aunque el archivo se controle de nuevo.
  - Un JPG en DTF ya no se controla por resolución: también es formato equivocado.
- **Nombre del archivo**: al controlar el archivo de un pedido de DTF Textil sin opción de impresión, se busca el efecto en los nombres de sus archivos («dorado», «glitter»), con la misma regla que en el mail (D-095): tiene que nombrar una sola. Solo por el nombre de la opción, no por el código: «foto 1.png» no es Fotoluminiscente. No se carga si alguien ya eligió la opción ni con varios mails juntos.
- **Medida del nombre**: si el mail no trae una medida clara, el control usa la del nombre del archivo que controla (no la de los otros archivos); si no tiene unidad, se supone y nunca mueve el pedido solo (D-071). Lo que dice el mail manda, y la medida corregida por el taller (D-086) también. Vale para los archivos que llegan por link.
- **Sin tocar**: la medida del nombre del archivo solo se usa para el control; no se guarda en el pedido ni cuenta metros. Los pedidos ya controlados no se vuelven a controlar.
- **Impacto**: migración `20261217120000_wrong_format_reason` (agrega el motivo). Avanza I-24: el formato equivocado en DTF es un caso de paso automático.

### D-200 · 18/12/2026 · Via Vinilo + Ezequiel · la medida escrita con «de ancho» y «de largo» se lee como ancho × alto
- **Caso**: el dueño preguntó por qué el mail de una clienta del 14/12 «no pasó a la aplicación». Sí entró (VV-005307, a las 19:36), pero el mail decía «Tamaño de Archivo: 57cm de ancho x 61 cm de largo» y el sistema no lo leyó como medida: guardó dos largos sueltos (57 y 61 cm) y el control dijo «El cliente no escribió la medida». Ezequiel pidió arreglarlo.
- **Regla**: dos números con «ancho», «alto», «altura» o «largo» al lado forman un par ancho × alto.
  - La palabra puede ir antes («ancho: 50cm», «Alto 100 cm»), después («58 cm de ancho», «58 cm d ancho», «58 cm ancho») o entre paréntesis («58cm(ancho)»). Suelta y seguida de un número, es de ese número: en «ancho 58cm, largo 27cm» el largo es del 27.
  - «de ancho», «(ancho)», «Ancho:» y la unidad pueden quedar en la línea de abajo, como cuando el programa de mail corta la línea («150cm» y abajo «DE ANCHO»). Una palabra suelta, no: si una línea termina en «brillo alto», ese alto no es del número de abajo.
  - Entre los dos números: si los dos tienen palabra, «x», «por», «y», «más», una coma, un punto, «/», «-», «;», una viñeta o nada, aunque estén en líneas distintas. Si la tiene uno solo, «x» o «por»: «58 cm de ancho más 5 cm de sangrado» no es un par.
  - El ancho va primero: el que dice «ancho», después el que no dice nada, después el alto o el largo. «80 cm de alto por 58 cm de ancho» es 58 × 80 y «Alto 100 cm x 58 cm» es 58 × 100. Con alto y largo, sin ancho, manda el orden escrito (I-40).
  - Un par unido solo por una coma, un punto, «y» o un salto de línea no vale si otro número con palabra se le pega, porque no se sabe cuáles van juntos. En «2 m de largo» y abajo «10 cm de ancho por 10 cm de alto», el par es 10 × 10. En «Largo: 1 m, ancho: 15 cm, alto: 10 cm» no hay par. Con «x» o «por» el par vale igual.
  - Si un lado no tiene unidad, toma la del otro solo si el número solo dice lo mismo (D-071). «40 de ancho por 1 m de largo» no son 40 m, «58 cm de ancho x 2 de largo» no son 2 cm, y en «1 m de ancho x 8 de alto» D-071 no sabe qué es el 8. En esos casos no hay par y el pedido no pasa solo a error. Si ninguno tiene unidad («145 ancho x 80 largo»), se guarda el par y la unidad se supone al controlar, como en D-071: nunca pasa solo a error.
  - No es un par: la misma palabra dos veces («80 cm de alto y 90 cm de alto») ni un número con una palabra antes y otra distinta después («58cm ancho 30cm alto»: no se sabe de cuál es el ancho).
  - «Ancho x alto: 58 x 100 cm», «Ancho por alto 58 x 100 cm» y «Ancho y alto: …» son un rótulo: se lee «58 x 100 cm», como antes.
  - Números: no se cortan en el medio («1.747» no es 1). No se leen «4.022.977» ni «1/2». En «4.091,67» se lee 4.091, como antes. «1 metro y medio» es 1,5 m; antes era 1 m.
  - Repetidos: un largo suelto igual a un lado del par no se guarda otra vez («58 cm de ancho por 250 cm de largo (2,5 metros)»), y el par sin unidad tampoco si el mail trae el mismo con unidad («90 de ancho por 200 de alto» y «90x200cm»). Lo escrito con «x» queda como antes.
- **Por qué**: en los últimos 30 días, 143 de los 1856 pedidos por mail sin una medida legible la tenían escrita con esas palabras. Sobre los 3266 pedidos por mail de los 30 días anteriores al 20/12, la regla nueva lee 83 pares que antes no salían (82 revisados uno por uno) y no pierde ningún par real. Cambian 2 que ya se leían: uno queda bien (antes armaba el par con otro número) y el otro era un número sin sentido antes y después. Además deja de leer 2 pares falsos que salían de cortar un número por la mitad: en «0,50 x 0,70.5 MTS x 1» se leía «5 MTS x 1», 500 × 100 cm; ahora queda «0,50 x 0,70» y la unidad se supone al controlar.
- **Impacto**:
  - Más pedidos se controlan solos. Si el archivo no alcanza la resolución para esa medida y el paso automático está prendido (D-065), el pedido pasa a «Archivo con error» y se avisa al cliente, igual que con «58 x 30 cm».
  - Cupo de urgencia (D-151): «57cm de ancho x 61 cm de largo» cuenta 0,61 m y no 1,18 m. En esos 3266 pedidos los metros dan igual en 3166, bajan en 90 (se contaba el ancho o un largo repetido), suben en 9 (el «y medio» o una segunda medida que antes no se leía) y 1 que no sumaba metros ahora suma. Vale para la medida leída del mail. La «Medida pedida» corregida en el ERP se unificó después, en D-202.
  - Vale también para la medida del nombre del archivo (D-199).
  - Los pedidos que ya entraron no se vuelven a controlar solos; si uno se controla de nuevo, usa la regla nueva. Sin migración.
  - Sin cambios: lo citado de un mail anterior se sigue leyendo; «1.200 mm» se sigue leyendo como 1,2 mm y no como 1200 mm; «Alto x ancho: 100 x 58 cm» sigue en el orden escrito.

### D-201 · 20/12/2026 · Ezequiel + revisión de producción · la sucursal se lee también de «Sucursal: San Juan Retiro»
- **Qué pasaba**: un formulario que mandan algunos clientes por mail trae el renglón «Sucursal: San Juan Retiro», con la sucursal antes del verbo. D-083 solo la tomaba con el verbo antes («retiro en la San Juan»), así que VV-005307 (14/12) quedó sin sucursal. En DTF no se notó porque sin elección va a San Juan, donde se produce. En un servicio de Av. Chile el pedido lo habría visto la sucursal Chile (D-133) y el aviso de «listo para retirar» habría nombrado Chile.
- **Decisión**: además de lo de D-083, la sucursal se toma:
  - con «retiro» (o retira, retirar…) **justo después** del nombre: «San Juan Retiro», «Av. Chile, retiro el jueves».
  - de un renglón que es **solo** «Sucursal: X» (con dos puntos o guion). «Sucursal de retiro: X» ya lo tomaba D-083.
  - En estas dos formas nuevas solo cuentan «San Juan» y «Chile». «Centro» (que es San Juan) y los verbos buscar y pasar quedan solo para la forma de D-083, con el verbo antes: son palabras comunes y daban falsos positivos («estuve en el centro buscando precios», «soy de Chile, busco vinilo», una firma con «Sucursal: Centro» de un banco).
- **Sigue sin alcanzar** una dirección o una firma: «Calle San Juan 123», «Sucursal: San Juan 450» (con número atrás) o «sucursal San Juan» suelto dentro de una frase. Si el mail nombra las dos sucursales, sigue quedando sin definir.
- **Prueba con los datos de producción** (solo lectura, 20/12, pedidos por mail de los últimos 30 días): de 3242 pedidos, cambian 8, todos del renglón «Sucursal: San Juan Retiro» o «Sucursal: san juan». 2 son de Calandrado, que sin elección se habrían visto en Av. Chile; otro de Calandrado ya lo había corregido el taller a San Juan. Ninguno pasa de una sucursal a la otra ni a sin definir. Revisados uno por uno.
- **Abierto**: hay frases que siguen sin leerse, como «pedir que lo envíen a la sucursal de la San Juan» o «en sucursal San Juan», porque se confunden con direcciones. Si el taller sigue corrigiéndolas a mano, se revisa con más casos.
- **Impacto**: `detectPickupBranch` en `packages/contracts`. Vale para los mails que lleguen desde el despliegue; los pedidos anteriores no se tocan. Sin migración.

### D-202 · 20/12/2026 · Ezequiel · el cupo de urgencia lee la medida igual que el mail (D-200)
- **Caso**: después de D-200, el cupo de urgencia (D-151) seguía leyendo con su propia regla la «Medida pedida» corregida en el ERP (D-086). Si el taller escribía «57cm de ancho x 61 cm de largo», contaba 1,18 m en vez de 0,61 m. Ezequiel pidió unificarlo.
- **Regla**: el cupo lee la medida corregida con la misma lectura que el mail (D-200), y suma el alto de cada par o cada largo suelto. Un par sin unidad cuenta su alto supuesto por el número (D-071), como hasta ahora, aunque el ancho no se pueda suponer («143,427 x 713,07» cuenta 7,13 m). La misma medida escrita dos veces cuenta dos veces («58x100 cm y 58x100 cm» son 2 m): en el mail se descarta la repetida porque viene en el asunto y en el cuerpo, pero en la medida del taller son dos piezas.
- **Por qué**: una sola forma de leer medidas en todo el sistema. Antes había dos, y una medida en palabras contaba los dos lados como largo.
- **Impacto**: en los 3263 pedidos de los 60 días anteriores al 20/12 (530 con la medida corregida en el ERP), los metros del cupo dan iguales en todos: hoy nadie escribe la medida corregida con palabras. Sin migración.

### D-203 · 30/12/2026 · Ricardo y Verónica (reunión del 29/12) + Ezequiel · las sucursales editan clientes y unen fichas repetidas
- **Pedido**: Ricardo quiere que los usuarios de Chile y San Juan puedan modificar clientes y sacar los repetidos, para no hacerlo todo él. Ezequiel eligió unir las fichas en vez de borrarlas.
- **Qué**:
  - El rol Sucursal entra a Clientes: ve la lista completa (un cliente no es de una sucursal), edita la ficha y sus mails y teléfonos, y une fichas. No crea, invita, aprueba, rechaza, bloquea, carga contraseñas ni elimina. Atención ya podía editar y ahora también une fichas activas.
  - «Unir» (D-195) ya no es solo para altas pendientes: también une dos fichas activas. Al final de la ficha está «¿Tiene otra ficha?», con las parecidas y un buscador por N.º de cliente, para la importada con otro nombre, que el sistema no reconoce como parecida. La ficha abierta se da de baja y sus pedidos, mails, teléfonos y chat pasan a la otra.
  - No se une con una ficha bloqueada, ni una ficha activa hacia un alta pendiente, ni dos fichas activas con DNI o CUIT distintos (pueden ser dos personas y no se puede deshacer): primero se corrige el equivocado.
  - Si la ficha que se da de baja usaba la app, sus celulares siguen recibiendo los avisos y, si la otra no tenía contraseña, se queda con la suya. El cliente tiene que volver a entrar.
  - La búsqueda de parecidas corre al abrir ese panel, no en cada ficha: compara contra todos los clientes.
- **Por qué unir y no borrar**: al borrar una ficha, sus pedidos y mails quedan sin el cliente correcto. Eliminar un cliente sigue siendo solo del dueño.
- **Cambia D-133**: la sucursal ya no es solo de consulta en Clientes. En pedidos no cambia nada.
- **Impacto**: `GET /customers` acepta `number` (N.º exacto). Sin migración.

### D-204 · 30/12/2026 · Ricardo y Verónica (reunión del 29/12) + Ezequiel · un mail a DTF Textil que dice UV pasa a «Archivo con error»
- **Pedido**: hay clientes que mandan a DTF Textil un trabajo que es de DTF UV.
- **Regla**: si un mail que entró a DTF Textil dice «UV» como palabra suelta (o «DTF UV») en el nombre del archivo, el asunto o el texto, el control automático lo pasa a «Archivo con error» con el motivo nuevo **Casilla equivocada**, y le dice al cliente que, si es de UV, lo mande a la casilla de DTF UV y, si es Textil, avise. No cuentan las direcciones de mail, lo citado de otro mail, los renglones que también dicen «Textil» (una firma con los servicios) ni palabras como «uvas». El pedido no se cambia solo de tablero.
- Se marca una sola vez por pedido: si el equipo lo saca o el cliente contesta con otro archivo, sigue el control normal. Los pedidos de la app no entran: ahí el cliente elige el servicio. Tampoco los que entraron por otra casilla y alguien pasó a DTF Textil (el pedido guarda la casilla en `requestedSpecs.inboxSector`).
- El archivo que el cliente reenvía a la otra casilla entra como pedido nuevo de ese tablero, aunque el asunto nombre el anterior, que queda en «Archivo con error» para cancelarlo.
- **Prueba con los datos de producción** (solo lectura, 60 días): de 1580 pedidos por mail a DTF Textil, marca 15 (7 por el archivo, 5 por el asunto, 3 por el texto). 10 terminaron cancelados y 5 entregados.
- **Impacto**: migración `20261230120000_wrong_mailbox_reason` (agrega el motivo). Vale para los mails que entren después de subirlo. Avanza I-24.

### D-205 · 30/12/2026 · Ricardo (reunión del 29/12) · la tarjeta completa del tablero abre el pedido al tocarla
- **Caso**: Ricardo contó que con su usuario no se le abre el pedido para cotizar y con otro sí. Los permisos son iguales para todos los roles que cotizan. La diferencia encontrada es la vista: con «Vista compacta» abría toda la tarjeta, y sin ella solo el número del pedido. Cada navegador recuerda su elección, así que parece un problema del usuario. **Falta confirmar con Ricardo que era esto.**
- **Qué**: en las dos vistas, tocar cualquier parte de la tarjeta abre el pedido (como dice D-079). Los botones y el selector de máquina siguen haciendo lo suyo.

### D-206 · 30/12/2026 · Ezequiel · los archivos se borran a los 15 días de entregado o cancelado el pedido
- **Caso**: el 30/12 el disco del servidor llegó al 100 %. Unos 180 de los 193 GB eran archivos de clientes. Desde el 19/12, con menos de 10 GB libres (D-076), los archivos que llegan por link no se bajaban: 746 pedidos quedaron con el aviso «el servidor se está quedando sin lugar en el disco».
- **Limpieza de ese día** (a mano, aprobada por Ezequiel): 1275 archivos, 41 GB, de 955 pedidos entregados hacía más de 15 días o cancelados hacía más de 7. Quedaron 38 GB libres. Está en la auditoría de cada pedido.
- **Regla** (reemplaza los 30 días de D-015 y D-063): cada madrugada se borran los archivos de los pedidos entregados hace más de 15 días. También los de cancelados, que antes no se borraban nunca; como no guardan la fecha de cancelación, se cuenta desde su último cambio. Los pedidos en curso y los listos sin retirar no se tocan. El pedido, el precio y el historial quedan.
- **Configurable**: en Configuración → Tableros y máquinas, «Borrado de archivos», entre 5 y 60 días. Solo lo cambia el dueño y queda auditado. Vale desde la próxima limpieza.
- En el pedido se ve «Se borró por antigüedad», y en la app del cliente, «Ya no está guardado».
- **Cambia D-075**: un pedido cancelado se puede volver a pedir desde la app solo mientras se guarde su archivo. Después, la app le pide que lo mande como un pedido nuevo. Alcanza también a los que se limpiaron el 30/12.
- La limpieza borraba hasta 500 archivos por noche. En los días más cargados entran casi 500, así que se podía atrasar: el tope pasa a 5000 pedidos. Si un pedido se vuelve a abrir durante la limpieza, sus archivos quedan.
- **Por qué 15**: medido el 30/12, con 7 días quedaban 58 GB guardados, con 10 días 104 GB y con 15 días 138 GB. Ningún pedido volvió de Entregado después de 5 días. **Riesgo**: en la semana más cargada entraron 98 GB; dos semanas así seguidas no entran en el disco con 15 días. Si pasa, hay que bajar los días o agrandar el disco.
- **No alcanza** a los pedidos eliminados del ERP cuando estaban en curso (D-088) ni a los archivados en el arranque (D-115): conservan su estado y sus archivos siguen en el disco. Falta medir cuánto ocupan.
- **Conformidad**: el contrato dice 30 días. Ricardo aceptó los 15; lo informó Ezequiel el 30/12, después de la publicación (cierra I-41).
- **Impacto**: setting `file-retention-days`. Sin migración.

### D-207 · 30/12/2026 · Ricardo (WhatsApp) + Ezequiel · la casilla de TPU conectada y las casillas se cambian desde el ERP
- **Caso**: "los mail de tpu no entran a la aplicación de tpu". El tablero TPU nació sin casilla (D-082) y el token de la API de mail no incluía `tpu@`: los mails que llegaban ahí no los leía nadie en el sistema.
- **Hecho en producción el 30/12**:
  - Ezequiel creó un token nuevo de Hostinger con acceso a **todas** las casillas de `viavinilo.com`, para que Via Vinilo conecte tableros nuevos sin pedir otro. Reemplaza al de 7 casillas (D-043), que falta revocar. El token también puede leer y mandar desde `admin@`, `rick@` y `ventas@`; el sistema solo lee las casillas asignadas a un tablero.
  - Se le puso `tpu@viavinilo.com` al tablero TPU.
  - Se trajeron los 12 mails de clientes que había en la casilla, del 07/12 al 23/12 (pedidos VV-008442 a VV-008453), aprobado por Ezequiel. El equipo revisa cuáles ya se hicieron.
- **Cambiar la casilla (D-064)**: en Producción → Administrar tableros, el dueño pone, cambia o saca la casilla de un tablero que ya existe. Antes solo se podía al crearlo.
  - Al cambiarla se empieza a leer en la vuelta siguiente (un minuto): los mails anteriores no se traen. La marca de lectura guarda de qué casilla es.
  - Las respuestas a mails de la casilla anterior salen por la nueva como mail suelto, no dentro del hilo: el número de mail es de la otra casilla.
  - Solo se aceptan casillas del dominio de las demás. Los mails de esos dominios se toman como del equipo (D-057): con un `@gmail.com` cargado, los clientes de Gmail dejarían de crear pedidos.
  - Si Hostinger no muestra la casilla o falla la lectura, el motivo se ve al lado. Antes la salteaba sin avisar.
- **Abierto**: `cortes@` existe y sigue sin conectar. La conecta Via Vinilo cuando quiera.
- **Impacto**: migración `20261230200000_mailbox_state_address` (`MailboxState.inboxEmail`, cargado con la casilla actual). `GET /sectors/all` suma `inboxError`.

## 5. Pendientes del cliente para arrancar la E1

Actualizar cuando llegue cada cosa.

| Pendiente | Para qué | Estado |
| --- | --- | --- |
| Logo en PDF vectorial | Paleta de colores, íconos y manifest de la PWA (D-019) | **Recibido el 18/11** (D-021, D-022) |
| Mascota con vinilos en los brazos | Logo e ícono de la app de clientes (D-022) | **Recibida el 19/11** (D-031) |
| Nombres reales de las 16 máquinas y su sector | Seed de máquinas (I-10) | Pendiente |
| Acceso al VPS de Hostinger | Alojar el sistema (D-007) | **Recibido el 19/11**: servidor preparado (D-035) |
| Dominios para el ERP y la app de clientes | HTTPS, PWA y push (D-035) | **Recibido el 19/11**: `viavinilo.tech`, `www` y `erp` apuntan al VPS, con HTTPS (D-036) |
| Casillas de mail por sector en Hostinger | Ingesta IMAP (D-027) y envío de mails (SMTP, D-037) | **Recibidas**: las 6 casillas se leen cada minuto (D-043, D-078). `dtf@` sigue sin poder enviar (I-22, D-112) |
| Datos de clientes de Runamatic y Tango | Migración del alta de clientes | Runamatic **importado** (D-048, D-049). Falta el acceso a Tango para el número de cliente |
| Capturas del CRM de Runamatic con los estados por sector | Definir la secuencia de estados de cada sector | Pendiente (actualización §6) |

**Expectativa a cuidar**: Ezequiel les dijo que "en lo posible el lunes" (23/11, inicio de la E1) vayan viendo algo. Con la regla "prometer de más en tiempo y entregar antes" (actualización §4), lo que se muestre ese día tiene que estar acotado, por ejemplo la app con la marca y el tablero vacío, y depende de tener el acceso a Hostinger y el logo antes.
