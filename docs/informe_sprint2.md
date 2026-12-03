# Informe del Sprint 2 — SIGES SR (Clínica San Rafael)

Periodo: 2026-11-22 al 2026-12-03 · Versión: v0.2.0 (etiqueta pendiente de crear tras fusionar)

## 1. Objetivo y resultado

Objetivo: eliminar el papel en laboratorio, mostrar el convenio en caja, dar indicadores a gerencia y ofrecer el agendamiento en línea (M3 a M6). Resultado: las 5 historias comprometidas (HU12 a HU16, 25 puntos) están implementadas con pruebas automatizadas. El sprint no se declara cerrado según la DoD hasta que otro integrante revise y se fusionen los PR #2, #3, #4 y #5, y el Product Owner apruebe los criterios.

## 2. Métricas del sprint

- Comprometido: 25 puntos (5 historias). Implementado con evidencia: 25 puntos (100 %). Hecho según la DoD (fusionado y aprobado): 0 puntos a la fecha de este informe.
- Ritmo: 25 puntos en 9 días hábiles (23/11 al 03/12) = 2,8 puntos por día hábil.
- Sprint 1: 58 puntos comprometidos y 58 implementados en 15 días hábiles (3,9 por día), también con la DoD pendiente de cierre.
- Tiempo de ciclo: no medible; el tablero no registró fechas de inicio por historia.

## 3. Calidad del incremento

- API: 23 pruebas unitarias, 370 HTTP (persistencia simulada) y 54 con PostgreSQL en esquemas temporales, todas aprobadas (03/12/2026).
- Navegador: 104 pruebas Playwright con API simulada, aprobadas (según `entregables/semana-14/aceptacion-sprint-2.md`).
- RNF01: p95 = 25,7 ms con 8 000 pacientes (umbral 2 000 ms).
- Cobertura con ramas: no medida en este sprint.
- Defectos: 2 hallados y 2 corregidos. D1: códigos de actor agotados en el paciente 1 000 (regresión `test/actor-codes.db-spec.ts`). D2: inasistencia subestimada en los reportes. Además, 5 correcciones tras la revisión de código.

## 4. Despliegue de demostración

- Entorno: Docker Compose local (PostgreSQL 16, API NestJS, web con Nginx); sin URL pública.
- Versión: 0.2.0, informada por `GET /api/health` desde `APP_VERSION`.
- Prueba de humo: `node scripts/humo.mjs <url> 0.2.0` → APROBADA contra la API con PostgreSQL; RECHAZADA al esperar otra versión (0.9.9) o con la API detenida, como corresponde.
- Plan de retorno: si la prueba de humo falla, se baja el stack y se levanta el commit anterior; la demostración no se entrega.

## 5. Retrospectiva

- A1 (ninguna historia de más de 5 puntos): cumplida; las 5 historias son de 5 puntos.
- A2 (casos de prueba antes de codificar): sin evidencia en el repositorio.
- A3 (tablero actualizado a diario): sin evidencia en el repositorio.
- A4 (revisar los PR en 24 horas): no cumplida; los PR #2 a #4 siguen sin revisión.
- Nuevas acciones (propuestas, a confirmar por el equipo): revisar y fusionar los PR en orden en 24 horas; registrar fecha de inicio y fin de cada historia en el tablero; ejecutar las pruebas de aceptación antes de abrir cada PR.

## 6. Pendientes y siguiente paso

- Fusionar #2 → #3 → #4 → #5, crear la etiqueta `v0.2.0` y publicar el release.
- RNF03: medir el porcentaje real de disponibilidad. RNF04: prueba de usabilidad con 3 participantes.
- Aprobación del Product Owner de HU12 a HU16.
- Siguiente paso: documentación final y pre-sustentación (semana 16).
