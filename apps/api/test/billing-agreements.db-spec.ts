import { JwtService } from '@nestjs/jwt';
import 'dotenv/config';
import { execFileSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { Test } from '@nestjs/testing';
import type { INestApplication } from '@nestjs/common';
import { PrismaClient } from '@prisma/client';
import request from 'supertest';
import { AppModule } from '../src/app.module.js';
import { configureApp } from '../src/configure-app.js';
import { PrismaService } from '../src/prisma/prisma.service.js';
import { copayment } from '../src/billing/billing.service.js';

describe('HU14 agreements and tariffs (isolated PostgreSQL schema)', () => {
  const schema = `test_billing_agreements_${randomUUID().replaceAll('-', '')}`;
  const admin = new PrismaClient();
  let db: PrismaClient;
  let app: INestApplication;
  let created = false;
  let admissionToken: string;
  let cashierToken: string;
  let doctorId: number;
  const http = () => request(app.getHttpServer());
  const user = async (username: string, rol: 'admision' | 'cajero' | 'medico') => {
    const account = await db.usuario.create({
      data: { username, rol, nombres: 'Ficticio', apellidos: 'Prueba', passwordHash: 'unused' },
    });
    return account;
  };
  const register = (numeroDocumento: string, convenioId?: number) =>
    http()
      .post('/api/patients')
      .auth(admissionToken, { type: 'bearer' })
      .send({
        tipoDocumento: 'DNI',
        numeroDocumento,
        nombres: 'Paciente',
        apellidos: 'Convenio',
        fechaNacimiento: '1990-01-01',
        sexo: 'F',
        telefono: '999888777',
        correo: `${numeroDocumento}@example.test`,
        ...(convenioId ? { convenioId } : {}),
      });
  let slot = 0;
  const appointment = (pacienteId: number, estado: 'atendida' | 'programada') => {
    const start = new Date(Date.UTC(2026, 10, 2, 14, 0) + slot++ * 30 * 60000);
    return db.cita.create({
      data: {
        pacienteId,
        medicoId: doctorId,
        fechaHoraInicio: start,
        fechaHoraFin: new Date(start.getTime() + 20 * 60000),
        estado,
        creadoPor: doctorId,
      },
    });
  };
  const charge = (citaId: number) =>
    http().post('/api/billing/charges').auth(cashierToken, { type: 'bearer' }).send({ citaId });

  beforeAll(async () => {
    const url = new URL(process.env.DATABASE_URL!);
    url.searchParams.set('schema', schema);
    await admin.$executeRawUnsafe(`CREATE SCHEMA "${schema}"`);
    created = true;
    execFileSync(process.execPath, ['node_modules/prisma/build/index.js', 'migrate', 'deploy'], {
      env: { ...process.env, DATABASE_URL: url.toString() },
      stdio: 'pipe',
      timeout: 45000,
    });
    db = new PrismaClient({ datasourceUrl: url.toString() });
    process.env.JWT_SECRET = 'test-only-secret-with-at-least-32-characters';
    const module = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(PrismaService)
      .useValue(db)
      .compile();
    app = module.createNestApplication();
    configureApp(app);
    await app.init();
    const jwt = app.get(JwtService);
    admissionToken = await jwt.signAsync({ sub: (await user('hu14-admision', 'admision')).id });
    cashierToken = await jwt.signAsync({ sub: (await user('hu14-caja', 'cajero')).id });
    const specialty = await db.especialidad.create({
      data: { nombre: 'Cardiología HU14', tarifaCentimos: 15000 },
    });
    const doctor = await db.medico.create({
      data: { usuarioId: (await user('hu14-medico', 'medico')).id, especialidadId: specialty.id, cmp: 'HU14' },
    });
    doctorId = doctor.id;
  }, 60000);
  afterAll(async () => {
    await app?.close();
    await db?.$disconnect();
    if (created) await admin.$executeRawUnsafe(`DROP SCHEMA "${schema}" CASCADE`);
    await admin.$disconnect();
  });

  it('computes the copayment as the uncovered part, rounding coverage down', () => {
    expect(copayment(15000, 0)).toBe(15000);
    expect(copayment(15000, 80)).toBe(3000);
    expect(copayment(12345, 75)).toBe(3087);
    expect(copayment(15000, 100)).toBe(0);
  });

  it('lists agreements and stores the patient agreement chosen by admission', async () => {
    const list = (await http().get('/api/patients/agreements').auth(admissionToken, { type: 'bearer' }).expect(200)).body;
    expect(list.map((a: { tipo: string }) => a.tipo)).toEqual([
      'particular', 'eps', 'eps', 'eps', 'eps', 'eps', 'soat',
    ]);
    await register('11111111', 99).expect(400);
    const patient = (await register('11111111', 2).expect(201)).body;
    expect((await db.paciente.findUniqueOrThrow({ where: { id: patient.id } })).convenioId).toBe(2);
    const fallback = (await register('22222222').expect(201)).body;
    expect((await db.paciente.findUniqueOrThrow({ where: { id: fallback.id } })).convenioId).toBe(1);
  });

  it('shows the agreement and tariff at checkout and charges an attended appointment once', async () => {
    const patient = await db.paciente.findFirstOrThrow({ where: { numeroDocumento: '11111111' } });
    const attended = await appointment(patient.id, 'atendida');
    const scheduled = await appointment(patient.id, 'programada');
    const lookup = async () =>
      (await http().get('/api/billing/patients?q=11111111').auth(cashierToken, { type: 'bearer' }).expect(200)).body[0];
    const before = await lookup();
    expect(before.convenio).toMatchObject({ nombre: 'EPS Andina', tipo: 'eps', coberturaPct: 80 });
    expect(before.citasPorCobrar).toEqual([
      expect.objectContaining({ id: attended.id, precioCentimos: 15000, copagoCentimos: 3000 }),
    ]);
    await charge(scheduled.id).expect(409);
    const results = await Promise.all([charge(attended.id), charge(attended.id)]);
    expect(results.map((r) => r.status).sort((x, y) => x - y)).toEqual([201, 409]);
    const saved = await db.cobro.findUniqueOrThrow({ where: { citaId: attended.id } });
    expect(saved).toMatchObject({ montoCentimos: 3000, precioCentimos: 15000, convenioId: 2, pacienteId: patient.id });
    expect((await lookup()).citasPorCobrar).toEqual([]);
  });

  it('does not create a charge when the agreement covers everything', async () => {
    const patient = (await register('33333333', 7).expect(201)).body;
    const attended = await appointment(patient.id, 'atendida');
    await charge(attended.id).expect(409);
    expect(await db.cobro.count({ where: { citaId: attended.id } })).toBe(0);
  });
});
