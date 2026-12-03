/**
 * D-148: servicio de urgencia. El cliente lo pide al enviar el trabajo por la app y paga un 30% más.
 * El pedido entra al tablero con la etiqueta y primero en su columna; el precio lo carga el equipo.
 */
export const URGENT_SURCHARGE_PERCENT = 30;
export const URGENT_SERVICE_LABEL = `Servicio de urgencia (+${URGENT_SURCHARGE_PERCENT}%)`;
export const URGENT_TAG = `Urgente +${URGENT_SURCHARGE_PERCENT}%`;
