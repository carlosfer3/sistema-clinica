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

describe('Management indicators (isolated PostgreSQL schema)', () => {
  const schema = `test_reports_${randomUUID().replaceAll('-', '')}`;
  let admin: PrismaClient;
  let db: PrismaClient;
  let app: INestApplication;
  let created = false;
  let gerenciaToken: string;
  let medicoToken: string;
  let specialtyA: number;
  const range = 'desde=2026-11-02&hasta=2026-11-08';
  const lima = (hhmm: string) => new Date(`2026-11-02T${hhmm}:00-05:00`);
  const get = (path: string, bearer = gerenciaToken) =>
    request(app.getHttpServer()).get(path).auth(bearer, { type: 'bearer' });

  async function doctor(tag: string, end: string) {
    const d = await db.medico.create({
      data: {
        cmp: `RPT${tag}`,
        usuario: {
          create: {
            username: `doctor-rpt-${tag}`,
            passwordHash: 'unused-test-hash',
            rol: 'medico',
            nombres: 'Medico',
            apellidos: 'Ficticio',
          },
        },
        especialidad: { create: { nombre: `Especialidad ficticia ${tag}` } },
      },
    });
    const room = await db.consultorio.create({
      data: { nombre: `Consultorio ficticio ${tag}` },
    });
    await db.horarioMedico.create({
      data: {
        medicoId: d.id,
        consultorioId: room.id,
        diaSemana: 1, // Monday 2026-11-02
        horaInicio: new Date('1970-01-01T08:00:00Z'),
        horaFin: new Date(`1970-01-01T${end}:00Z`),
      },
    });
    return d;
  }
  async function cita(
    d: { id: number; usuarioId: number },
    patientId: number,
    start: string,
    estado: 'atendida' | 'no_asistio' | 'cancelada' | 'programada' | 'pendiente_confirmacion',
    arrival?: string,
    consult?: string,
  ) {
    const inicio = lima(start);
    const c = await db.cita.create({
      data: {
        pacienteId: patientId,
        medicoId: d.id,
        creadoPor: d.usuarioId,
        fechaHoraInicio: inicio,
        fechaHoraFin: new Date(inicio.getTime() + 20 * 60000),
        estado,
        llegadaEn: arrival ? lima(arrival) : null,
      },
    });
    if (consult)
      await db.consulta.create({
        data: {
          pacienteId: patientId,
          medicoId: d.id,
          citaId: c.id,
          fechaHora: lima(consult),
          motivo: 'Motivo ficticio',
        },
      });
  }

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
        timeout: 45000,
        stdio: 'pipe',
      },
    );
    db = new PrismaClient({ datasourceUrl: url.toString() });
    await db.$connect();
    const patient = await db.paciente.create({
      data: {
        tipoDocumento: 'DNI',
        numeroDocumento: '87654322',
        nombres: 'Paciente',
        apellidos: 'Ficticio',
        fechaNacimiento: new Date('1990-01-01'),
        sexo: 'F',
        telefono: '999888777',
        correo: 'ficticio@example.test',
      },
    });
    // Specialty A: capacity 240 min on the Monday in range.
    const a = await doctor('A', '12:00');
    specialtyA = a.especialidadId;
    await cita(a, patient.id, '08:00', 'atendida', '07:50', '08:10'); // wait 20
    await cita(a, patient.id, '08:20', 'atendida', '08:20', '08:30'); // wait 10
    await cita(a, patient.id, '08:40', 'programada'); // vencida sin llegada: cuenta como inasistencia
    await cita(a, patient.id, '09:00', 'cancelada');
    await cita(a, patient.id, '09:20', 'pendiente_confirmacion'); // solicitud sin confirmar: no cuenta
    // Specialty B: capacity 120 min, one attended appointment with 5 min wait.
    const b = await doctor('B', '10:00');
    await cita(b, patient.id, '08:00', 'atendida', '08:00', '08:05');
    const users = await Promise.all(
      (['gerencia', 'medico'] as const).map((rol) =>
        db.usuario.create({
          data: {
            username: `${rol}-rpt`,
            passwordHash: 'unused-test-hash',
            rol,
            nombres: 'Usuario',
            apellidos: 'Ficticio',
          },
        }),
      ),
    );
    process.env.JWT_SECRET = 'isolated-db-test-secret-at-least-32-characters';
    const module = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(PrismaService)
      .useValue(db)
      .compile();
    app = module.createNestApplication();
    configureApp(app);
    await app.init();
    const jwt = module.get(JwtService);
    gerenciaToken = await jwt.signAsync({ sub: users[0].id });
    medicoToken = await jwt.signAsync({ sub: users[1].id });
  });
  afterAll(async () => {
    await app?.close();
    await db?.$disconnect();
    if (created)
      await admin.$executeRawUnsafe(`DROP SCHEMA "${schema}" CASCADE`);
    await admin?.$disconnect();
  });

  it('computes exact indicators per specialty and in total', async () => {
    const { body } = await get(`/api/reports/indicators?${range}`).expect(200);
    const a = body.especialidades.find(
      (e: { id: number }) => e.id === specialtyA,
    );
    expect(a).toMatchObject({
      citas: 3,
      atendidas: 2,
      noAsistio: 1,
      inasistenciaPct: 33.3,
      ocupacionPct: 25, // 60 booked / 240 capacity
      esperaPromedioMin: 15,
    });
    expect(body.especialidades).toHaveLength(2);
    expect(body.total).toMatchObject({
      citas: 4,
      atendidas: 3,
      noAsistio: 1,
      inasistenciaPct: 25,
      ocupacionPct: 22.2, // 80 / 360
      esperaPromedioMin: 11.7, // (20 + 10 + 5) / 3
    });
    expect(
      await db.bitacoraAuditoria.count({
        where: { accion: 'READ_REPORT_INDICATORS' },
      }),
    ).toBe(1);
  });

  it('filters by specialty and returns nulls without data', async () => {
    const { body } = await get(
      `/api/reports/indicators?${range}&especialidadId=${specialtyA}`,
    ).expect(200);
    expect(body.especialidades).toHaveLength(1);
    expect(body.total).toMatchObject({ citas: 3, ocupacionPct: 25 });
    const empty = await get(
      '/api/reports/indicators?desde=2026-11-09&hasta=2026-11-09',
    ).expect(200);
    expect(empty.body.total).toMatchObject({
      citas: 0,
      inasistenciaPct: null,
      ocupacionPct: 0,
      esperaPromedioMin: null,
    });
  });

  it('lists specialties, validates ranges and restricts to gerencia', async () => {
    expect((await get('/api/reports/specialties').expect(200)).body).toHaveLength(2);
    await get('/api/reports/indicators?desde=2026-01-01&hasta=2026-12-31').expect(400);
    await get('/api/reports/indicators?desde=2026-11-08&hasta=2026-11-02').expect(400);
    await get('/api/reports/indicators?desde=2026-02-31&hasta=2026-03-02').expect(400);
    await get(`/api/reports/indicators?${range}`, medicoToken).expect(403);
    await get('/api/reports/specialties', medicoToken).expect(403);
  });
});
