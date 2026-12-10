# Sprint 2: matriz de aceptación y estado de entrega

Revisión técnica del **03/12/2026**, actualizada el **10/12/2026**: el incremento está fusionado en `main` (PR #2 a #6, 04/12/2026) y publicado como **v0.2.0**. El Sprint 2 compromete **5 historias y 25 puntos** de los módulos M3 a M6. La matriz del Sprint 1 está en [aceptación del Sprint 1](../semana-8/aceptacion-sprint-1.md).

## Matriz funcional

| Historia | Pts | Incremento implementado | Evidencia principal |
| --- | ---: | --- | --- |
| HU12 | 5 | El médico autor de una consulta activa solicita estudios de un catálogo de 15 ítems ficticios. La orden aparece `pendiente` en la bandeja de laboratorio. El médico se toma de la sesión y el paciente se deriva de la consulta. Una consulta anulada no admite órdenes. | `laboratory.db-spec.ts`, `e2e/laboratory.spec.ts`, [guía](../../apps/api/LABORATORY.md) |
| HU13 | 5 | Laboratorio registra el resultado y la orden pasa a `completada` en una sola transacción con bloqueo de fila; un segundo intento devuelve 409. El resultado se ve en la HCE del médico y en el historial del portal. Órdenes y resultados no se pueden borrar ni editar. | `laboratory.db-spec.ts`, `e2e/laboratory.spec.ts`, `e2e/medical.spec.ts` |
| HU14 | 5 | Convenio del paciente (Particular, 5 EPS ficticias y SOAT) con su % de cobertura, más una tarifa por especialidad. Caja ve el convenio y las citas atendidas por cobrar con tarifa, cobertura y copago calculados en el servidor. El cobro se genera con `citaId`, una sola vez por cita. Si la cobertura es del 100 %, no hay cobro. | `billing-agreements.db-spec.ts`, `e2e/cashier.spec.ts`, `e2e/patient-registration.spec.ts` |
| HU15 | 5 | Gerencia filtra por especialidad y rango de fechas (máx. 92 días) y ve citas, atendidas, inasistencia, ocupación y espera promedio. Una cita vencida sin llegada cuenta como inasistencia. | `reports.db-spec.ts` (fixture con resultados conocidos), `e2e/reports.spec.ts`, [fórmulas](../../apps/api/REPORTS.md) |
| HU16 | 5 | Ya estaba hecha en el incremento anterior: reserva desde el portal con la misma validación de disponibilidad, en estado `pendiente_confirmacion` hasta que admisión confirma. | `portal.e2e-spec.ts`, `patient-login.db-spec.ts`, `e2e/patient-portal.spec.ts` |

"Implementado con evidencia técnica" no equivale a aceptación académica. La aceptación la registran el Product Owner y el revisor del PR.

## Requisitos no funcionales

| RNF | Estado | Evidencia |
| --- | --- | --- |
| RNF01 Rendimiento | Medido: p95 = 25,7 ms con 8 000 pacientes (umbral: 2 000 ms) | [evidencias RNF](evidencias-rnf.md), `npm run test:perf` |
| RNF02 Seguridad | RBAC y auditoría cubiertos por pruebas. Los roles nuevos (`laboratorio`, `gerencia`) reciben 403 fuera de su módulo | `security.e2e-spec.ts`, specs por módulo |
| RNF03 Disponibilidad | `GET /api/health` (con 503 si la BD falla), healthcheck de Docker y script de sondeo. Falta tomar el % real con UptimeRobot | [evidencias RNF](evidencias-rnf.md) |
| RNF04 Usabilidad | Protocolo listo; **falta ejecutarlo** con 3 participantes | [protocolo](prueba-usabilidad-rnf04.md) |
| RNF05 Cifrado en tránsito | TLS 1.2/1.3 opcional en Nginx con certificado de desarrollo, verificado en Docker | [evidencias RNF](evidencias-rnf.md) |
| RNF06 Respaldo | Se mantiene la evidencia de HU18 | [HU18](../semana-8/pruebas/hu18-respaldo-restauracion.md) |

**Hallazgo corregido:** los códigos de actor (`P001`–`P999`) impedían registrar el paciente número 1 000. La migración `20261203000050_wider_actor_codes` emite códigos de 6 dígitos cuando se agota el formato.

## Resultado de las verificaciones (`main`, v0.2.0)

| Comprobación | Resultado |
| --- | --- |
| Build y lint de API y web | Correctos |
| API unitarias | 23 aprobadas |
| API HTTP | 370 aprobadas (persistencia simulada) |
| PostgreSQL (esquemas temporales) | 54 aprobadas en CI; 25 de integridad dentro del contenedor `migrate` |
| GitHub Actions en `main` | En verde tras la fusión del PR #6 (04/12/2026) |
| Rendimiento (RNF01) | 1 aprobada; 30 repeticiones con 8 000 pacientes |
| Navegador (Playwright) | 104 aprobadas (API simulada) |
| Docker Compose | Stack sano; las migraciones nuevas se aplicaron sobre la base existente; Nginx responde 200 en `/`, `/pacientes/login`, `/api/docs`, `/api/openapi.json` y `/api/health` |
| Smoke test con cuentas demo | `demo.gerencia` consulta indicadores (200), `demo.laboratorio` ve su bandeja (200), caja recibe 403 en laboratorio, y admisión lista los 7 convenios |

## Cuentas demo

Ejecutar `db:seed:demo` (ver [Docker y CI](../../docs/DOCKER-CI.md)) crea `demo.admision`, `demo.enfermeria`, `demo.medico`, `demo.medico.pediatria`, `demo.caja`, `demo.laboratorio` y `demo.gerencia`. La contraseña es `DEMO_PASSWORD`, no se publica en el repositorio.

## Guion de demostración sugerido

1. Admisión registra un paciente con convenio **EPS Andina** y reserva una cita.
2. Admisión registra la llegada y enfermería registra los signos vitales.
3. El médico registra la consulta y, desde "Consultas registradas", **solicita estudios**.
4. Laboratorio ve la orden pendiente y registra el resultado. El médico lo ve en la HCE y el paciente en su portal.
5. Caja busca el DNI, ve el convenio, la tarifa y el copago (80 % de cobertura) y genera el cobro. El paciente ve su saldo en el portal.
6. Gerencia consulta los indicadores del mes filtrando por especialidad.

## Fuera de alcance (se declara)

- Telemedicina (el campo `modalidad=virtual` existe pero no tiene flujo), pagos en línea, comprobante fiscal SUNAT, firma digital y envío por SMS/WhatsApp.
- Laboratorio no tiene validación en dos pasos, adjuntos ni catálogo de unidades.
- Admisión no puede cambiar el convenio de un paciente ya registrado.
- La ocupación no descuenta feriados ni ausencias, porque el sistema no los modela.

## Pendientes para declarar el sprint terminado

- [x] Fusión a `main` (PR #2 a #6, 04/12/2026), sin revisión registrada de otro integrante en GitHub (desviación de la DoD que se declara).
- [x] GitHub Actions en verde en el commit de entrega (`b7279ad`, v0.2.0).
- [ ] Ejecutar la prueba de usabilidad RNF04 y registrar sus resultados.
- [ ] Tomar la disponibilidad real (RNF03) durante el horario de atención.
- [ ] Aprobación del Product Owner de los criterios de cada historia.
