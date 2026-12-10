# Changelog

Todos los cambios relevantes de SIGES SR se registran en este archivo. El formato sigue [Keep a Changelog](https://keepachangelog.com/es-ES/1.1.0/) y el proyecto usa [versionado semántico](https://semver.org/lang/es/).

## [0.2.0] - 2026-12-03

Incremento del Sprint 2 (módulos M3 a M6): laboratorio sin papel, convenio y copago en caja, reportes gerenciales y evidencias de los requisitos no funcionales.

### Agregado

- HU12: el médico autor de una consulta activa solicita estudios de un catálogo de 15 ítems ficticios; la orden llega `pendiente` a la bandeja de laboratorio.
- HU13: laboratorio registra el resultado digital y la orden pasa a `completada` en una sola transacción; un segundo intento responde 409. El resultado se ve en la HCE del médico y en el portal del paciente.
- HU14: convenio del paciente (Particular, 5 EPS ficticias y SOAT) con su % de cobertura y tarifa por especialidad; caja ve tarifa, cobertura y copago calculados en el servidor y cobra cada cita una sola vez.
- HU15: indicadores de gerencia por especialidad y rango de fechas (máximo 92 días): citas, atendidas, inasistencia, ocupación y espera promedio.
- Roles `laboratorio` y `gerencia` en la web, con cuentas demo `demo.laboratorio` y `demo.gerencia`.
- Calendario médico (`GET /api/agenda/medical-calendar`) y lectura de notificaciones del portal.
- RNF01: prueba de rendimiento `npm run test:perf` con 8 000 pacientes (p95 = 25,7 ms).
- RNF03: `GET /api/health` con 503 si la base falla, healthcheck de Docker y `scripts/uptime-check.ps1`.
- RNF05: HTTPS opcional en Nginx (TLS 1.2/1.3) con `docker-compose.tls.yml`.
- `GET /api/health` informa la versión desplegada (`APP_VERSION`) y `scripts/humo.mjs` ejecuta la prueba de humo del despliegue.

### Corregido

- D1: el trigger de códigos de actor (`P001`–`P999`) impedía registrar el paciente 1 000. La migración `20261203000050_wider_actor_codes` emite códigos de 6 dígitos al agotarse el formato; regresión en `test/actor-codes.db-spec.ts`.
- D2: la inasistencia salía subestimada; ahora cuenta toda cita terminada sin llegada registrada.
- Correcciones de revisión: la ocupación excluye médicos y consultorios inactivos, las solicitudes del portal sin confirmar no cuentan como citas, las órdenes de una consulta anulada salen de la bandeja y `citaId: null` en caja ya no provoca un error 500.
- Prueba de contrato OpenAPI que fallaba por un endpoint sin documentar.

### Pendiente

- Revisión por otro integrante de los PR del sprint (se fusionaron en `main` el 04/12/2026 sin revisión registrada).
- RNF03: medir el porcentaje real de disponibilidad.
- RNF04: ejecutar la prueba de usabilidad con 3 participantes.
- Aprobación del Product Owner de HU12 a HU16.
- Fuera de alcance: telemedicina, pagos en línea, comprobante SUNAT, firma digital, SMS/WhatsApp y cambio de convenio de un paciente ya registrado.

[0.2.0]: https://github.com/carlosfer3/sistema-clinica/releases/tag/v0.2.0
