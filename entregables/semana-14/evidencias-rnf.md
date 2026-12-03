# Evidencias de requisitos no funcionales (RNF)

Fecha de ejecución: 03/12/2026. Todos los datos son ficticios. Entorno: Windows 11, Node 24, PostgreSQL 16 en Docker (puerto 5433), Docker Desktop con Compose v5.6, ejecución local en un solo equipo.

## RNF01 — Historia clínica en menos de 2 s con 8 000 pacientes

- **Método:** prueba de carga automatizada `apps/api/test/performance.perf-spec.ts`. Crea un esquema PostgreSQL temporal, aplica todas las migraciones, inserta 8 000 pacientes ficticios por SQL masivo (`generate_series`), un médico, 2 000 citas y 5 consultas con 2 diagnósticos CIE-10 y 2 ítems de receta cada una para 2 000 pacientes, y 30 consultas (con 2 diagnósticos y 2 recetas cada una) para el paciente medido. Llama a `GET /api/patients/:id/history?limite=30` por HTTP (supertest) con el token del médico asignado: 1 llamada de calentamiento y 30 mediciones. Afirma p95 < 2000 ms.
- **Comando:** `cd apps/api && npm run test:perf` (configuración `vitest.config.perf.ts`; no forma parte de `test:db`).
- **Resultado medido (30 repeticiones, 8 000 pacientes, 30 consultas del paciente):**

| min | promedio | p95 | máx | umbral |
|---|---|---|---|---|
| 12,8 ms | 16,4 ms | 25,7 ms | 38,8 ms | 2000 ms |

Medición repetida el 03/12/2026 sobre la rama integrada, con los códigos generados por el trigger real. La primera corrida, con el trigger desactivado, dio p95 = 90,4 ms.

- **Conclusión:** cumple con amplio margen (p95 = 25,7 ms). La medición es en la misma máquina que la base (sin latencia de red) y mide la API, no el renderizado del navegador.
- **Hallazgo corregido:** el trigger de códigos de actor (formato `P001`–`P999`) limitaba el sistema a 999 pacientes. La migración `20261203000050_wider_actor_codes` conserva los códigos existentes y, cuando se agotan, emite códigos de 6 dígitos (por ejemplo `P004821`). Lo cubre `test/actor-codes.db-spec.ts` con 1 005 pacientes, y la prueba de rendimiento carga los 8 000 con el trigger activo.

## RNF02 — Seguridad

Cubierto por las pruebas de seguridad existentes (`apps/api/test/security.e2e-spec.ts` y pruebas de roles/autorización). Sin evidencia adicional en esta entrega.

## RNF03 — Disponibilidad

- **Implementado:** `GET /api/health` (público) ejecuta `SELECT 1` y devuelve `{"status":"ok","db":"ok"}`; responde 503 si la base falla. Documentado en OpenAPI y cubierto por pruebas e2e (200 con base disponible, 503 con base caída). El healthcheck del contenedor `api` en `docker-compose.yml` lo usa.
- **Verificado:** el contenedor `api` alcanzó el estado `healthy` usando `/api/health` y `curl http://localhost:8090/api/health` devolvió `{"status":"ok","db":"ok"}` (HTTP 200) en un proyecto Compose temporal.
- **Monitoreo externo:** UptimeRobot no puede configurarse desde el repositorio; los pasos están en `docs/DOCKER-CI.md`. Para evidencia local durante el horario de atención: `powershell -File scripts/uptime-check.ps1 -Url http://localhost:8080/api/health -IntervalSeconds 60 -Csv uptime.csv` (CSV `timestamp,status`). Se probó el script con 2 sondeos contra un puerto cerrado (registró `status=0`, como se espera). **No se dispone aún de un porcentaje de disponibilidad medido**; debe obtenerse del reporte de UptimeRobot o del CSV tras operar en horario clínico.

## RNF05 — Cifrado en tránsito (TLS)

- **Implementado:** opción HTTPS para el contenedor Nginx sin alterar el flujo HTTP por defecto ni CI: `docker-compose.tls.yml` (publica `127.0.0.1:8443`), `apps/web/nginx-tls.conf` (TLS 1.2/1.3, HSTS) y `scripts/gen-dev-cert.sh` (certificado autofirmado en `certs/`, ignorado por git).
- **Comandos:** `MSYS_NO_PATHCONV=1 sh scripts/gen-dev-cert.sh` y `docker compose -f docker-compose.yml -f docker-compose.tls.yml --profile app up -d --build`.
- **Verificado** en un proyecto temporal (`-p siges-tls-check`, puertos 8090/8453/3090/5490, volúmenes y red con nombres propios, eliminado con `down --volumes`): `curl -k https://localhost:8453/api/health` devolvió 200 `{"status":"ok","db":"ok"}`; la ruta SPA `/pacientes/login` por HTTPS devolvió 200; HTTP en el puerto 80 sigue respondiendo 200; `curl` sin `-k` rechaza el certificado autofirmado (esperado).
- **Límite:** el certificado es solo de desarrollo. Producción requiere un certificado de CA y verificación externa (p. ej. SSL Labs), no realizada.

## RNF06 — Respaldo y recuperación

Cubierto por la evidencia de HU18: `entregables/semana-8/pruebas/hu18-respaldo-restauracion.md`.
