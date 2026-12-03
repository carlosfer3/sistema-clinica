# Ejecución en contenedores y CI

## Configuración local

Requiere Docker Engine/Desktop con Compose. Copiar `.env.example` a `.env` en la raíz solo si no existe y configurar `JWT_SECRET` con al menos 32 caracteres. Las contraseñas en la URL de PostgreSQL deben estar codificadas como URL si contienen caracteres reservados.

```powershell
docker compose --profile app up --build -d --wait
```

- Web: `http://localhost:8080`.
- Pacientes: `http://localhost:8080/pacientes/login`.
- Swagger por el proxy: `http://localhost:8080/api/docs`.
- Mailpit: `http://localhost:8025`.

El perfil `app` incorpora API, web y un proceso de migración/carga del catálogo. Sin ese perfil se conserva la ejecución de infraestructura para quienes usan API/web locales. `migrate` aplica las migraciones y carga el catálogo CIE-10 versionado antes de iniciar la API; no crea pacientes ni cuentas automáticamente. La web sirve la SPA mediante Nginx y usa `/api` en el mismo origen. La imagen de API ejecuta el compilado como usuario `node`, sin credenciales incorporadas ni dependencias de desarrollo. Su comprobación HTTP de disponibilidad no sustituye una prueba clínica.

Para cuentas ficticias, definir temporalmente `DEMO_PASSWORD` en el entorno local y ejecutar:

```powershell
docker compose run --rm -e DEMO_PASSWORD migrate npm run db:seed:demo
```

No escribir la contraseña en el comando. Este seed está limitado a desarrollo y preserva las claves existentes. Para ver recordatorios/avisos en Mailpit, habilitar `REMINDERS_ENABLED=true` y `NOTIFICATIONS_ENABLED=true` en `.env` de la raíz y recrear la API. El host SMTP dentro de la red es `mailpit`, no `localhost`.

Validación de integridad con HTTP y PostgreSQL reales dentro del contenedor de herramientas:

```powershell
docker compose run --rm --no-deps migrate npm run test:db -- integrity
```

Las pruebas usan un esquema temporal independiente y no reinician los datos de la aplicación. Para detener el entorno conservando datos: `docker compose --profile app down`. No usar `down --volumes` en un entorno cuyos datos se quieran conservar.

## GitHub Actions

`.github/workflows/ci.yml` define verificaciones para push y pull request, con permisos de lectura:

1. API: instalación reproducible, Prisma Client, build, lint, pruebas unitarias, HTTP y PostgreSQL 16.
2. Web: build, lint y Playwright con Chromium; conserva evidencias cuando falla una prueba.
3. Contenedores: construye y levanta Compose, ejecuta integridad HTTP/PostgreSQL dentro de Docker y comprueba web, rutas SPA y OpenAPI por Nginx. Solo en este entorno efímero de CI elimina volúmenes al terminar.

Las claves de CI son ficticias y los trabajadores de correo están deshabilitados. El catálogo se lee de los archivos versionados: CI no depende del sitio de RIS Chota. Las pruebas SMTP utilizan un receptor efímero local. No hay publicación de imágenes ni despliegue automático.

## Estado de verificación

**03/12/2026 — ejecución local real** (Docker 29.8.2, Compose v5.6.0, Windows 11):

| Comprobación | Resultado |
| --- | --- |
| `docker compose --profile app up --build -d --wait` | postgres, redis, mailpit, migrate, api y web sanos. |
| `migrate` | Migraciones aplicadas; catálogo CIE-10 idempotente (15.037 existentes, 0 insertados). |
| `docker compose run --rm --no-deps migrate npm run test:db` | 5 archivos, 41 pruebas aprobadas con PostgreSQL real. |
| Nginx (`/`, `/pacientes/login`, `/api/docs`, `/api/openapi.json`) | HTTP 200. |
| API fuera de contenedor: unitarias / HTTP | 23 / 367 aprobadas. |
| Web: build, lint, Playwright | Correctos; 98 casos aprobados (API simulada). |

Notas del entorno: si el repositorio está en una carpeta sincronizada con la nube (OneDrive), BuildKit falla con `invalid file request` porque los archivos son *reparse points*; construir desde una copia fuera de la carpeta sincronizada. Si el puerto 8080 está ocupado, usar `WEB_PORT=8081`. `JWT_SECRET` debe existir en el `.env` de la raíz o en el entorno.

El resultado de GitHub Actions y la revisión por PR se registran en el PR de entrega.

## Prueba de humo del despliegue

`GET /api/health` devuelve `{"status":"ok","db":"ok","version":"0.2.0"}`. La versión sale de `APP_VERSION` (por defecto `0.2.0`; en Compose se pasa desde el `.env`). Con el stack levantado:

```bash
node scripts/humo.mjs http://localhost:8080 0.2.0
```

Comprueba que `/api/health` responde 200 con la base disponible y la versión esperada, que `/api/openapi.json` se publica y que una ruta clínica sin token responde 401. Termina con `RESULTADO: APROBADA` (código 0) o `RECHAZADA` (código 1). Si la versión no coincide o la aplicación no responde, se vuelve a la imagen anterior (ver el plan de retorno en el informe del Sprint 2).

## Disponibilidad (RNF03)

`GET /api/health` es público y responde `{"status":"ok","db":"ok"}` tras ejecutar `SELECT 1`; si PostgreSQL falla responde 503. El healthcheck del contenedor `api` en `docker-compose.yml` lo utiliza.

Monitoreo externo (no se puede configurar desde el repositorio): crear en UptimeRobot un monitor "HTTP(s)" con la URL pública `https://<dominio>/api/health`, intervalo de 5 minutos, y activar alertas por correo. El porcentaje de disponibilidad (>= 99 % en horario de atención) se toma del reporte de UptimeRobot. Evidencia local equivalente durante el horario de atención:

```powershell
powershell -File scripts/uptime-check.ps1 -Url http://localhost:8080/api/health -IntervalSeconds 60 -Csv uptime.csv
```

Agrega `timestamp,status` por cada sondeo (200 = disponible, 503/0 = caída). `uptime.csv` está ignorado por git.

## HTTPS opcional con certificado autofirmado (RNF05)

El flujo HTTP por defecto y CI no cambian. Para habilitar TLS en el contenedor web:

```sh
MSYS_NO_PATHCONV=1 sh scripts/gen-dev-cert.sh   # crea certs/dev.crt y certs/dev.key (ignorados por git)
docker compose -f docker-compose.yml -f docker-compose.tls.yml --profile app up -d --build
curl -k https://localhost:8443/api/health
```

`docker-compose.tls.yml` monta `apps/web/nginx-tls.conf` (TLS 1.2/1.3 en 443, HSTS) y `./certs`, y publica `127.0.0.1:8443` (`WEB_TLS_PORT`). El certificado es solo de desarrollo; en producción debe usarse un certificado de una CA (por ejemplo Let's Encrypt) o terminar TLS en el proveedor.
