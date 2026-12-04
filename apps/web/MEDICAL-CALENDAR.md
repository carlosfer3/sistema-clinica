# Agenda del médico

El portal del médico incluye **Mi agenda**, con FullCalendar React 6 y Luxon 3 para mantener la zona `America/Lima` incluso si el navegador usa otra zona horaria. Ofrece mes, semana, día y lista, navegación entre períodos, botón Hoy y búsqueda por fecha. En móvil abre como lista mensual. El calendario se carga al entrar a esta sección.

Muestra todas las citas propias en estado `programada`, `confirmada` o `reprogramada` del período visible, sin exigir llegada ni triaje. Las reservas presenciales creadas por admisión tienen estado `programada` y se incluyen; las solicitudes del portal en `pendiente_confirmacion` se excluyen hasta su confirmación. Tampoco se muestran citas canceladas, atendidas o con inasistencia.

Al abrir una cita se presentan paciente y documento, fecha y hora, especialidad, modalidad, estado y preparación. La agenda es de consulta. La atención clínica continúa en **Pacientes preparados**. Se actualiza cada 30 segundos mientras está visible, al recuperar el foco y mediante **Actualizar citas**. Los errores se muestran con opción de reintentar, sin conservar eventos antiguos como si fueran actuales.

`GET /api/agenda/medical-calendar?desde=2026-11-01&hasta=2026-12-01` requiere rol `medico`. Ambos parámetros son fechas locales: `desde` incluido y `hasta` excluido, con máximo 62 días por consulta. El servidor restringe las citas mediante el usuario autenticado y no admite filtros de otro médico o paciente. Devuelve todas las citas del rango sin truncarlas y audita `READ_OWN_MEDICAL_CALENDAR` antes de consultarlas. No requiere migraciones nuevas.

Validación: pruebas HTTP de autenticación, roles, fechas, alcance propio y auditoría; integración PostgreSQL con citas propias y otro médico; pruebas de navegador de navegación, detalle, hora de Lima desde un navegador en Tokio, actualización, errores y diseño móvil. Compilación y lint de web y API.

Biblioteca: [FullCalendar React](https://fullcalendar.io/docs/react). Dependencias fijadas en `package-lock.json`.
