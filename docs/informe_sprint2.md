# Informe del Sprint 2 — SIGES SR (Clínica San Rafael)

Periodo: 2026-11-22 al 2026-12-03 · Versión: v0.2.0 · Actualizado: 2026-12-10 (entrega final)

## 1. Objetivo y resultado

Objetivo: eliminar el papel en laboratorio, mostrar el convenio en caja, dar indicadores a gerencia y ofrecer el agendamiento en línea (M3 a M6). Resultado: las 5 historias comprometidas (HU12 a HU16, 25 puntos) están implementadas con pruebas automatizadas. El incremento quedó fusionado en `main` el 04/12/2026 (PR #2 a #6, commits de fusión) y publicado como release v0.2.0, con el CI en verde. Para cerrar la DoD faltan la aprobación del Product Owner y la revisión de otro integrante, que no quedó registrada en los PR.

## 2. Métricas del sprint

- Comprometido: 25 puntos (5 historias). Implementado con evidencia y fusionado en `main`: 25 puntos (100 %). Hecho según la DoD completa (revisado y aprobado por el PO): 0 puntos, porque falta la aprobación del PO y la revisión no se registró.
- Ritmo: 25 puntos en 9 días hábiles (23/11 al 03/12) = 2,8 puntos por día hábil.
- Sprint 1: 58 puntos comprometidos y 58 implementados en 15 días hábiles (3,9 por día), también en `main` y con la aprobación del PO pendiente.
- Tiempo de ciclo: no medible; el tablero no registró fechas de inicio por historia.

## 3. Calidad del incremento

- API: 23 pruebas unitarias, 370 HTTP (persistencia simulada) y 54 con PostgreSQL en esquemas temporales, todas aprobadas en el CI de `main` (04/12/2026). Las unitarias y HTTP se repitieron en local el 10/12/2026 con el mismo resultado.
- Navegador: 104 pruebas Playwright con API simulada, aprobadas en el CI de `main`.
- Contenedores: 25 pruebas de integridad dentro del contenedor `migrate`, aprobadas en CI.
- RNF01: p95 = 25,7 ms con 8 000 pacientes (umbral 2 000 ms).
- Cobertura con ramas: no medida en este sprint.
- Defectos: 2 hallados y 2 corregidos. D1: códigos de actor agotados en el paciente 1 000 (regresión `test/actor-codes.db-spec.ts`). D2: inasistencia subestimada en los reportes. Además, 5 correcciones tras la revisión de código.

## 4. Despliegue de demostración

- Entorno: Docker Compose (PostgreSQL 16, Redis, Mailpit, API NestJS y web con Nginx) en `http://localhost:8081`; sin URL pública. Capturas en `entregables/semana-14/evidencias/`.
- Versión: 0.2.0 (etiqueta `v0.2.0`), informada por `GET /api/health` desde `APP_VERSION`.
- Prueba de humo: `node scripts/humo.mjs http://localhost:8081 0.2.0` → APROBADA; esperando 0.9.9 → RECHAZADA, como corresponde.
- Plan de retorno probado: con `APP_VERSION=0.3.0-demo` la prueba de humo rechaza el despliegue; al volver a levantar la API con 0.2.0, aprueba de nuevo.

## 5. Retrospectiva

- A1 (ninguna historia de más de 5 puntos): cumplida; las 5 historias son de 5 puntos.
- A2 (casos de prueba antes de codificar): parcial. Cada commit de funcionalidad del Sprint 2 trae sus pruebas (por ejemplo, `e25ee12` con 6 archivos de prueba y 18 de código), pero ningún commit agrega las pruebas antes que el código.
- A3 (tablero actualizado a diario): no cumplida. El repositorio no tiene issues ni tablero, y el historial del Sprint 2 se concentra en un solo día (03/12/2026, sin commits entre el 13/11 y el 02/12).
- A4 (revisar los PR en 24 horas): no cumplida. Los PR #2 a #6 se fusionaron el 04/12/2026 sin una revisión registrada en GitHub.
- Nuevas acciones (propuestas, a confirmar por el equipo): revisar y fusionar los PR en orden en 24 horas; registrar fecha de inicio y fin de cada historia en el tablero; ejecutar las pruebas de aceptación antes de abrir cada PR.

## 6. Pendientes y siguiente paso

- Hecho: #2 → #3 → #4 → #5 → #6 fusionados con commits de fusión (no squash); la etiqueta `v0.2.0` está en el historial de `main`.
- RNF03: medir el porcentaje real de disponibilidad. RNF04: prueba de usabilidad con 3 participantes.
- Aprobación del Product Owner de HU12 a HU16.
- Siguiente paso: documentación final y pre-sustentación (semana 16).
