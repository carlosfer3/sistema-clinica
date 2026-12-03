import 'dotenv/config';
import { execFileSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { Test } from '@nestjs/testing';
import type { INestApplication } from '@nestjs/common';
import { PrismaClient } from '@prisma/client';
import { JwtService } from '@nestjs/jwt';
import request from 'supertest';
import { AppModule } from '../src/app.module.js';
import { configureApp } from '../src/configure-app.js';
import { PrismaService } from '../src/prisma/prisma.service.js';

// RNF01: historia clinica < 2 s con 8 000 pacientes (datos ficticios, esquema aislado).
const PATIENTS = 8000;
const RUNS = 30;
const CONSULTATIONS = 30;

describe('RNF01 performance: GET /api/patients/:id/history', () => {
  const schema = `test_perf_${randomUUID().replaceAll('-', '')}`;
  let admin: PrismaClient;
  let db: PrismaClient;
  let app: INestApplication;
  let created = false;

  beforeAll(async () => {
    if (!process.env.DATABASE_URL) throw new Error('DATABASE_URL required');
    admin = new PrismaClient();
    await admin.$executeRawUnsafe(`CREATE SCHEMA "${schema}"`);
    created = true;
    const url = new URL(process.env.DATABASE_URL);
    url.searchParams.set('schema', schema);
    execFileSync(
      process.execPath,
      ['node_modules/prisma/build/index.js', 'migrate', 'deploy'],
      {
        env: { ...process.env, DATABASE_URL: url.toString() },
        timeout: 90000,
        stdio: 'pipe',
      },
    );
    db = new PrismaClient({ datasourceUrl: url.toString() });
    await db.$connect();
    process.env.JWT_SECRET = 'isolated-db-test-secret-at-least-32-characters';
  }, 180000);

  afterAll(async () => {
    await app?.close();
    await db?.$disconnect();
    if (created)
      await admin.$executeRawUnsafe(`DROP SCHEMA "${schema}" CASCADE`);
    await admin?.$disconnect();
  }, 60000);

  it('p95 < 2000 ms con 8 000 pacientes', async () => {
    const doctor = await db.medico.create({
      data: {
        cmp: 'PERF01',
        usuario: {
          create: {
            username: 'doctor-perf',
            passwordHash: 'unused-test-hash',
            rol: 'medico',
            nombres: 'Medico',
            apellidos: 'Ficticio',
          },
        },
        especialidad: { create: { nombre: 'General ficticia' } },
      },
    });
    // El trigger de codigos de actor admite solo 999 pacientes (P001-P999): se desactiva
    // en este esquema temporal para cargar 8 000 con un codigo hexadecimal.
    await db.$executeRawUnsafe(
      'ALTER TABLE paciente DISABLE TRIGGER paciente_codigo',
    );
    await db.$executeRawUnsafe(`
      INSERT INTO paciente (codigo, nombres, apellidos, tipo_documento, numero_documento,
        fecha_nacimiento, sexo, telefono, correo, direccion)
      SELECT lpad(to_hex(n), 4, '0'), 'Paciente' || n, 'Ficticio' || n, 'DNI', lpad(n::text, 8, '0'),
        DATE '1950-01-01' + (n % 25000), CASE WHEN n % 2 = 0 THEN 'F' ELSE 'M' END,
        '9' || lpad((n % 100000000)::text, 8, '0'), 'p' || n || '@example.test', 'Direccion ficticia ' || n
      FROM generate_series(1, ${PATIENTS}) n`);
    await db.cie10.createMany({
      data: ['J00', 'I10'].map((codigo) => ({
        codigo,
        descripcion: `Descripcion de prueba ${codigo}`,
      })),
    });
    const patientId = 4000;
    const total = await db.paciente.count();
    // Muestra: 2 000 pacientes con cita y 5 consultas; el medido tiene 30.
    await db.$executeRawUnsafe(`
      INSERT INTO cita (paciente_id, medico_id, fecha_hora_inicio, fecha_hora_fin, estado, creado_por)
      SELECT p.id, ${doctor.id}, now() + interval '1 day' + p.id * interval '30 minutes', now() + interval '1 day 20 minutes' + p.id * interval '30 minutes',
        'programada', ${doctor.usuarioId}
      FROM paciente p WHERE p.id <= 2000 OR p.id = ${patientId}`);
    await db.$executeRawUnsafe(`
      INSERT INTO consulta (paciente_id, medico_id, fecha_hora, motivo, indicaciones)
      SELECT p.id, ${doctor.id}, now() - (k || ' days')::interval, 'Motivo ficticio ' || k, 'Indicaciones ficticias'
      FROM paciente p, generate_series(1, 5) k WHERE p.id <= 2000`);
    await db.$executeRawUnsafe(`
      INSERT INTO consulta (paciente_id, medico_id, fecha_hora, motivo, indicaciones)
      SELECT ${patientId}, ${doctor.id}, now() - (k || ' days')::interval, 'Motivo ficticio ' || k, 'Indicaciones ficticias'
      FROM generate_series(1, ${CONSULTATIONS}) k`);
    await db.$executeRawUnsafe(`
      INSERT INTO consulta_diagnostico (consulta_id, cie10_codigo, descripcion, tipo, orden)
      SELECT c.id, 'J00', 'Descripcion de prueba J00', 'principal', 1 FROM consulta c
      UNION ALL
      SELECT c.id, 'I10', 'Descripcion de prueba I10', 'secundario', 2 FROM consulta c`);
    await db.$executeRawUnsafe(`
      INSERT INTO receta_item (consulta_id, orden, medicamento, dosis, via, frecuencia, duracion)
      SELECT c.id, o, 'Medicamento ficticio ' || o, '1 tableta', 'Oral', 'Cada 8 horas', '7 dias'
      FROM consulta c, generate_series(1, 2) o`);
    await db.$executeRawUnsafe('ANALYZE');

    const module = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(PrismaService)
      .useValue(db)
      .compile();
    app = module.createNestApplication();
    configureApp(app);
    await app.init();
    const token = await module
      .get(JwtService)
      .signAsync({ sub: doctor.usuarioId });
    const get = () =>
      request(app.getHttpServer())
        .get(`/api/patients/${patientId}/history?limite=${CONSULTATIONS}`)
        .auth(token, { type: 'bearer' });

    const warm = await get().expect(200);
    expect(warm.body.consultas.length).toBe(CONSULTATIONS);
    const times: number[] = [];
    for (let i = 0; i < RUNS; i++) {
      const t0 = performance.now();
      await get().expect(200);
      times.push(performance.now() - t0);
    }
    const sorted = [...times].sort((a, b) => a - b);
    const r = (n: number) => Math.round(n * 10) / 10;
    const p95 = sorted[Math.ceil(0.95 * sorted.length) - 1];
    console.log(
      JSON.stringify({
        rnf: 'RNF01',
        patients: total,
        consultationsMeasuredPatient: warm.body.consultas.length,
        runs: RUNS,
        minMs: r(sorted[0]),
        avgMs: r(times.reduce((a, b) => a + b, 0) / RUNS),
        p95Ms: r(p95),
        maxMs: r(sorted[sorted.length - 1]),
        thresholdMs: 2000,
      }),
    );
    expect(total).toBe(PATIENTS);
    expect(p95).toBeLessThan(2000);
  }, 300000);
});
