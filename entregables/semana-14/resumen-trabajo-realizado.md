# Resumen del trabajo realizado: cierre de SIGES SR

Fecha: **03/12/2026**, actualizado el **10/12/2026** (entrega final). Resume todo lo implementado, verificado y pendiente para cerrar el proyecto antes de la sustentación final (semana 16).

## 1. Dónde está el trabajo

**Todo está fusionado en `main`** desde el 04/12/2026, con commits de fusión (sin squash). La versión entregada es **v0.2.0**: la etiqueta y el release de GitHub están en el historial de `main`, y el CI de `main` está en verde.

| PR | Rama | Contenido | Fusionado | CI |
| --- | --- | --- | :---: | :---: |
| #2 | `fase-0/estabilizacion` → `main` | Estabilización y verificación en Docker | 04/12 | ✅ |
| #3 | `fase-1/hu14-convenios` → `fase-0/estabilizacion` | HU14: convenio y tarifa en caja, y corrección del límite de 999 pacientes | 04/12 | ✅ |
| #4 | `sprint-2/integracion` → `fase-1/hu14-convenios` | HU12, HU13, HU15, RNF y documentación del Entregable 2 | 04/12 | ✅ |
| #5 | `claude/project-thread-yo9vhf` → `sprint-2/integracion` | Versión en `/api/health`, prueba de humo, CHANGELOG, informe del Sprint 2 y evidencias del despliegue | 04/12 | ✅ |
| #6 | `sprint-2/integracion` → `main` | Integración final del Sprint 2 en `main` | 04/12 | ✅ |

**Desviación de la DoD (se declara):** los PR se fusionaron **sin una revisión registrada** de otro integrante en GitHub.

## 2. Fase 0: estabilización

- Se commiteó el trabajo que estaba pendiente: calendario médico (`GET /agenda/medical-calendar`), lectura de notificaciones del portal (`POST /portal/notifications/read`) y horario vespertino extendido.
- Se corrigió la prueba de contrato OpenAPI, que fallaba porque había un endpoint sin documentar.
- Se corrigió el texto `m?dulo` en `App.tsx`.
- **Docker se verificó por primera vez de verdad:** el stack completo quedó sano, las migraciones se aplicaron, el catálogo CIE-10 se cargó sin duplicar registros y Nginx respondió 200.
- Problemas de entorno detectados (documentados en [Docker y CI](../../docs/DOCKER-CI.md)):
  - El repo está en una carpeta sincronizada con la nube (OneDrive), y Docker falla con `invalid file request`. Hay que construir desde una copia fuera de esa carpeta.
  - El puerto 8080 lo ocupa otro proyecto (finguard); usar `WEB_PORT=8081`.
  - El `.env` de la raíz no tenía `JWT_SECRET`.

## 3. Historias implementadas en el Sprint 2

| Historia | Qué hace | Archivos principales |
| --- | --- | --- |
| **HU12** Órdenes de laboratorio/imágenes | El médico autor de una consulta activa solicita estudios de un catálogo de 15 ítems ficticios. La orden llega `pendiente` a la bandeja de laboratorio. | `apps/api/src/laboratory/`, `apps/api/src/consultations/`, `ClinicalAnnulments.tsx` ("Solicitar estudios") |
| **HU13** Resultado digital | Laboratorio registra el resultado y la orden pasa a `completada`; un segundo intento devuelve 409. El médico lo ve en la HCE y el paciente en su portal. No se puede borrar ni editar. | `Laboratory.tsx`, `PatientHistory.tsx`, [LABORATORY.md](../../apps/api/LABORATORY.md) |
| **HU14** Convenio y tarifa en caja | El paciente tiene un convenio (Particular, 5 EPS ficticias o SOAT) con su % de cobertura, y cada especialidad una tarifa. Caja busca el DNI, ve el convenio y las citas atendidas con tarifa, cobertura y copago, y genera el cobro sin escribir el importe. Cada cita se cobra una sola vez. Con cobertura del 100 % no hay cobro. | `apps/api/src/billing/`, `Cashier.tsx`, `PatientRegistration.tsx` (selector de convenio) |
| **HU15** Reportes gerenciales | Gerencia filtra por fechas (máx. 92 días) y especialidad, y ve citas, atendidas, inasistencia %, ocupación % y espera promedio. | `apps/api/src/reports/`, `Reports.tsx`, [REPORTS.md](../../apps/api/REPORTS.md) |
| **HU16** Portal: agendar en línea | Ya estaba hecha antes de este trabajo. | — |

**Roles nuevos habilitados en la web:** `laboratorio` y `gerencia`. Antes veían "Tu cuenta no tiene un módulo habilitado".

**Cuentas demo nuevas:** `demo.laboratorio` y `demo.gerencia`, con la misma contraseña `DEMO_PASSWORD` del `.env`.

### Migraciones nuevas

| Migración | Para qué |
| --- | --- |
| `20261203000050_wider_actor_codes` | Permite más de 999 pacientes (ver sección 5) |
| `20261203000100_agreements_tariffs` | Tabla `convenio`, tarifa por especialidad, convenio del paciente y vínculo cobro–cita |
| `20261203000200_lab_orders` | Tablas `estudio`, `orden_estudio`, `orden_item` y `resultado`, con triggers contra el borrado y la edición |

## 4. Requisitos no funcionales

| RNF | Estado | Dónde |
| --- | --- | --- |
| RNF01 Rendimiento | ✅ Medido: con 8 000 pacientes, la HCE abre con **p95 = 25,7 ms** (límite 2 s) | [evidencias-rnf.md](evidencias-rnf.md), `npm run test:perf` |
| RNF02 Seguridad | ✅ RBAC y auditoría con pruebas; los roles nuevos reciben 403 fuera de su módulo | Pruebas de seguridad |
| RNF03 Disponibilidad | 🟡 `GET /api/health`, healthcheck de Docker y script `scripts/uptime-check.ps1`. **Falta medir el % real** | [evidencias-rnf.md](evidencias-rnf.md) |
| RNF04 Usabilidad | 🟡 Protocolo listo. **Falta ejecutarlo con 3 personas** | [prueba-usabilidad-rnf04.md](prueba-usabilidad-rnf04.md) |
| RNF05 Cifrado | ✅ HTTPS opcional (TLS 1.2/1.3) con certificado de desarrollo, verificado en Docker | `docker-compose.tls.yml`, `apps/web/nginx-tls.conf` |
| RNF06 Respaldo | ✅ Evidencia de HU18 (semana 8) | [HU18](../semana-8/pruebas/hu18-respaldo-restauracion.md) |

## 5. Problemas encontrados y corregidos

1. **El sistema no admitía más de 999 pacientes.** Un trigger generaba códigos `P001`–`P999` y fallaba con el paciente 1 000, mientras RNF01 exige 8 000. Ahora, cuando se agota ese formato, se emiten códigos de 6 dígitos (por ejemplo `P004821`). Los códigos existentes no cambian.
2. **La inasistencia salía subestimada.** El estado `no_asistio` solo se guarda cuando el paciente abre su portal. El reporte ahora cuenta como inasistencia toda cita terminada sin llegada registrada.
3. **Correcciones tras una revisión de código independiente:**
   - La ocupación ya no cuenta médicos ni consultorios inactivos.
   - Las solicitudes del portal sin confirmar ya no cuentan como citas.
   - La inasistencia se cuenta al terminar la cita, para no marcar a quien llega tarde.
   - Las órdenes de una consulta anulada salen de la bandeja de laboratorio y no admiten resultados.
   - Enviar `citaId: null` a caja ya no provoca un error 500.
4. **Se revisó y se mantuvo:** "Citas del día" se ordena de la más reciente a la más antigua. Venía del trabajo previo y sus pruebas lo esperan así; cambiarlo si no era intencional.

## 6. Verificación (`main`, commit `b7279ad`, v0.2.0)

| Comprobación | Resultado |
| --- | --- |
| Build y lint de API y web | Correctos |
| API unitarias | 23 ✅ (CI y local, 10/12) |
| API HTTP | 370 ✅ (CI y local, 10/12) |
| PostgreSQL (esquemas temporales) | 54 ✅ (CI) |
| Integridad PostgreSQL dentro del contenedor `migrate` | 25 ✅ (CI) |
| Rendimiento RNF01 | 1 ✅ (03/12, local) |
| Navegador (Playwright, API simulada) | 104 ✅ (CI) |
| GitHub Actions en `main` (api, web, containers) | ✅ tras la fusión del PR #6 |
| Smoke test con cuentas demo en Docker | ✅ gerencia, laboratorio, caja y admisión |
| Prueba de humo del despliegue (`scripts/humo.mjs`) | ✅ v0.2.0; el plan de retorno también se probó ([evidencias](evidencias/)) |

Una corrida del CI falló por un corte del registro de npm (`EIDLETIMEOUT`), no por el código. Al relanzarla pasó.

## 7. Pendiente para el equipo

- [x] **Fusionar** los PR #2 a #6 en `main` (04/12/2026) y publicar el release v0.2.0. Quedó sin revisión registrada de otro integrante (ver sección 1).
- [ ] **Ejecutar la prueba de usabilidad** (RNF04) con 3 personas y llenar la tabla de resultados del protocolo.
- [ ] **Medir la disponibilidad real** (RNF03): configurar UptimeRobot o correr `scripts/uptime-check.ps1` durante el horario de atención.
- [ ] **Ensayar la demo completa en el navegador** contra la API real. Las pruebas de navegador usan una API simulada; el guion está en [aceptacion-sprint-2.md](aceptacion-sprint-2.md#guion-de-demostración-sugerido).
- [ ] Registrar la **aprobación del Product Owner** de cada historia.
- [ ] Actualizar la presentación final con los módulos nuevos (laboratorio, caja con convenio, reportes).

## 8. Fuera de alcance (declararlo en la sustentación)

- Telemedicina: el campo `modalidad=virtual` existe pero no tiene flujo.
- Pagos en línea y comprobante fiscal SUNAT; la constancia de pago es interna.
- Firma digital y envío por SMS/WhatsApp; los avisos salen solo por correo.
- Laboratorio: sin validación en dos pasos, adjuntos ni catálogo de unidades.
- Admisión no puede cambiar el convenio de un paciente ya registrado.
- La ocupación no descuenta feriados ni ausencias, porque el sistema no los modela.

## 9. Cómo levantar el sistema localmente

Detalle completo en [Docker y CI](../../docs/DOCKER-CI.md). Resumen:

1. Copiar el repo a una carpeta **fuera de OneDrive**, o construir desde una copia.
2. Tener `JWT_SECRET` (32 o más caracteres) en el `.env` de la raíz o en el entorno.
3. `WEB_PORT=8081 docker compose --profile app up --build -d --wait`
4. Cuentas demo: con `DEMO_PASSWORD` definido, ejecutar `docker compose run --rm -e DEMO_PASSWORD migrate npm run db:seed:demo`.
5. Web: `http://localhost:8081`. Portal de pacientes: `/pacientes/login`. Swagger: `/api/docs`. Mailpit: `http://localhost:8025`.

## 10. Documentos relacionados

- [Informe del Sprint 2](../../docs/informe_sprint2.md) y [CHANGELOG](../../CHANGELOG.md)
- [Matriz de aceptación del Sprint 2](aceptacion-sprint-2.md)
- [Matriz de aceptación del Sprint 1](../semana-8/aceptacion-sprint-1.md)
- [Evidencias de RNF](evidencias-rnf.md)
- [Protocolo de usabilidad RNF04](prueba-usabilidad-rnf04.md)
- Guías técnicas: [LABORATORY.md](../../apps/api/LABORATORY.md), [REPORTS.md](../../apps/api/REPORTS.md), [Docker y CI](../../docs/DOCKER-CI.md)
