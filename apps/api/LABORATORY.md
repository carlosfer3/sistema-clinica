# Laboratorio (HU12 y HU13)

Alcance MVP: el médico solicita estudios desde una consulta activa y el laboratorio registra un resultado en texto. Sin validación en dos pasos, adjuntos ni catálogo de unidades.

## Datos

Migración `20261203000200_lab_orders`:

- `estudio`: catálogo ficticio de 15 estudios (`tipo` laboratorio | imagenes), cargado en la migración.
- `orden_estudio`: `consulta_id`, `solicitada_por` (usuario de la sesión), `solicitada_en`, `estado` pendiente | completada, `indicaciones`. El paciente se deriva de la consulta.
- `orden_item`: estudios de cada orden (sin repetir).
- `resultado`: uno por orden (`orden_id` único), `texto`, `registrado_por`, `registrado_en`.

Triggers: no se borran ni truncan órdenes, ítems ni resultados; ítems y resultados son inmutables; en la orden solo cambia el estado de pendiente a completada.

## Endpoints

| Método | Ruta | Rol | Notas |
| --- | --- | --- | --- |
| GET | `/api/consultations/lab-catalog` | medico | Catálogo de estudios. |
| POST | `/api/consultations/:id/lab-orders` | medico | Solo el autor de una consulta activa (404 si no es suya, 409 si está anulada). Body `{ estudios: number[], indicaciones? }`. |
| GET | `/api/laboratory/orders?estado=pendiente\|completada&pagina&limite` | laboratorio | Bandeja con paciente, documento, estudios, solicitante y fecha. |
| POST | `/api/laboratory/orders/:id/results` | laboratorio | Body `{ texto }`. Bloquea la fila; guarda resultado y estado completada en una transacción. Segundo intento: 409. |

Las escrituras registran `CREATE_LAB_ORDER` y `REGISTER_LAB_RESULT` en `bitacora_auditoria` dentro de la misma transacción. `GET /api/patients/:id/history` incluye las órdenes y resultados de cada consulta; `GET /api/portal/history` muestra al paciente solo las órdenes completadas con su resultado.

## Web

- Rol `laboratorio`: bandeja con filtro pendiente/completada y formulario de resultado (`Laboratory.tsx`).
- Médico: botón "Solicitar estudios" en Consultas registradas; órdenes y resultados en la HCE.
- Portal: resultados completados en el detalle de cada consulta del historial.

Pruebas: `test/laboratory.db-spec.ts` (PostgreSQL aislado) y `apps/web/e2e/laboratory.spec.ts`.
