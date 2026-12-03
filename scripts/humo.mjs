#!/usr/bin/env node
// Prueba de humo del despliegue de demostración de SIGES SR.
// Uso: node scripts/humo.mjs [URL] [VERSION_ESPERADA]
// Ejemplo: node scripts/humo.mjs http://localhost:8080 0.2.0
// Sin dependencias: usa fetch de Node 18+. No usa credenciales ni datos reales.

const URL_BASE = (process.argv[2] ?? 'http://localhost:8080').replace(/\/$/, '');
const ESPERADA = process.argv[3] ?? '0.2.0';

function comprobar(nombre, ok, detalle = '') {
  console.log(`[${ok ? 'OK' : 'FALLA'}] ${nombre}${detalle ? ` (${detalle})` : ''}`);
  return ok;
}

async function pedir(ruta) {
  try {
    const r = await fetch(`${URL_BASE}${ruta}`, { signal: AbortSignal.timeout(5000) });
    const texto = await r.text();
    let json = null;
    try {
      json = JSON.parse(texto);
    } catch {
      json = null;
    }
    return { status: r.status, json };
  } catch (error) {
    return { status: 0, json: null, error: error.cause?.code ?? error.name };
  }
}

const resultados = [];
const salud = await pedir('/api/health');
resultados.push(comprobar('GET /api/health responde 200', salud.status === 200, salud.error ?? `HTTP ${salud.status}`));
resultados.push(comprobar('la base de datos responde', salud.json?.db === 'ok'));
resultados.push(
  comprobar(`versión desplegada = ${ESPERADA}`, salud.json?.version === ESPERADA, `recibida: ${salud.json?.version ?? 'ninguna'}`),
);
const contrato = await pedir('/api/openapi.json');
resultados.push(comprobar('GET /api/openapi.json publica el contrato (200)', contrato.status === 200));
const protegido = await pedir('/api/billing/patients?q=00000000');
resultados.push(comprobar('una ruta clínica sin token responde 401', protegido.status === 401, `HTTP ${protegido.status}`));

const aprobada = resultados.every(Boolean);
console.log(`RESULTADO: ${aprobada ? 'APROBADA' : 'RECHAZADA'}`);
process.exit(aprobada ? 0 : 1);
