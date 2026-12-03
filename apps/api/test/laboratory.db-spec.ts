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

describe('Laboratory orders and results (isolated PostgreSQL schema)', () => {
  const schema = `test_lab_${randomUUID().replaceAll('-', '')}`;
  let admin: PrismaClient;
  let db: PrismaClient;
  let app: INestApplication;
  let created = false;
  let doctorId: number;
  let doctorUserId: number;
  let patientId: number;
  const tokens: Record<string, string> = {};
  let sequence = 0;
  const http = () => request(app.getHttpServer());
  async function consultation(estado: 'activo' | 'anulado' = 'activo') {
    const start = new Date(Date.UTC(2026, 0, 5, 14) + sequence++ * 30 * 60000);
    const cita = await db.cita.create({
      data: { pacienteId: patientId, medicoId: doctorId, creadoPor: doctorUserId, fechaHoraInicio: start, fechaHoraFin: new Date(start.getTime() + 20 * 60000), estado: 'atendida' },
    });
    return db.consulta.create({
      data: { citaId: cita.id, pacienteId: patientId, medicoId: doctorId, motivo: 'Motivo ficticio', indicaciones: 'Indicaciones ficticias', estado, ...(estado === 'anulado' ? { motivoAnulacion: 'Error ficticio', anuladoPor: doctorUserId, anuladoEn: new Date() } : {}) },
    });
  }
  const order = (consultaId: number, role = 'doctor', estudios = [1, 11]) =>
    http().post(`/api/consultations/${consultaId}/lab-orders`).auth(tokens[role], { type: 'bearer' }).send({ estudios, indicaciones: 'Ayuno de 8 horas' });
  const tray = (estado = 'pendiente', role = 'lab') =>
    http().get(`/api/laboratory/orders?estado=${estado}&pagina=1&limite=100`).auth(tokens[role], { type: 'bearer' });
  const result = (id: number, role = 'lab') =>
    http().post(`/api/laboratory/orders/${id}/results`).auth(tokens[role], { type: 'bearer' }).send({ texto: 'Hemoglobina: 14 g/dL (ref. 12-16)' });

  beforeAll(async () => {
    if (!process.env.DATABASE_URL) throw new Error('DATABASE_URL required');
    admin = new PrismaClient();
    await admin.$executeRawUnsafe(`CREATE SCHEMA "${schema}"`);
    created = true;
    const url = new URL(process.env.DATABASE_URL);
    url.searchParams.set('schema', schema);
    execFileSync(process.execPath, ['node_modules/prisma/build/index.js', 'migrate', 'deploy'], {
      env: { ...process.env, DATABASE_URL: url.toString() },
      timeout: 45000,
      stdio: 'pipe',
    });
    db = new PrismaClient({ datasourceUrl: url.toString() });
    await db.$connect();
    const user = (username: string, rol: 'medico' | 'enfermeria' | 'admision' | 'laboratorio') =>
      db.usuario.create({ data: { username, rol, passwordHash: 'unused-test-hash', nombres: 'Usuario', apellidos: 'Ficticio' } });
    const doctor = await db.medico.create({
      data: { cmp: 'TESTLAB', usuario: { create: { username: 'doctor-lab', passwordHash: 'unused-test-hash', rol: 'medico', nombres: 'Medico', apellidos: 'Ficticio' } }, especialidad: { create: { nombre: 'General ficticia' } } },
    });
    doctorId = doctor.id;
    doctorUserId = doctor.usuarioId;
    const patient = await db.paciente.create({
      data: { tipoDocumento: 'DNI', numeroDocumento: '11223344', nombres: 'Paciente', apellidos: 'Laboratorio', fechaNacimiento: new Date('1990-01-01'), sexo: 'F', telefono: '999888777', correo: 'lab@example.test' },
    });
    patientId = patient.id;
    process.env.JWT_SECRET = 'isolated-db-test-secret-at-least-32-characters';
    const module = await Test.createTestingModule({ imports: [AppModule] }).overrideProvider(PrismaService).useValue(db).compile();
    app = module.createNestApplication();
    configureApp(app);
    await app.init();
    const jwt = module.get(JwtService);
    tokens.doctor = await jwt.signAsync({ sub: doctorUserId });
    for (const [key, rol] of [['other', 'medico'], ['nurse', 'enfermeria'], ['admission', 'admision'], ['lab', 'laboratorio']] as const)
      tokens[key] = await jwt.signAsync({ sub: (await user(`${key}-lab`, rol)).id });
  });
  afterAll(async () => {
    await app?.close();
    await db?.$disconnect();
    if (created) await admin.$executeRawUnsafe(`DROP SCHEMA "${schema}" CASCADE`);
    await admin?.$disconnect();
  });

  it('seeds the study catalog visible only to doctors', async () => {
    const catalog = await http().get('/api/consultations/lab-catalog').auth(tokens.doctor, { type: 'bearer' }).expect(200);
    expect(catalog.body.length).toBe(15);
    expect(new Set(catalog.body.map((s: { tipo: string }) => s.tipo))).toEqual(new Set(['laboratorio', 'imagenes']));
    await http().get('/api/consultations/lab-catalog').auth(tokens.lab, { type: 'bearer' }).expect(403);
  });

  it('creates an order that reaches the lab tray as pending, completes it once and shows the result in history', async () => {
    const consulta = await consultation();
    const created = await order(consulta.id).expect(201);
    expect(created.body).toMatchObject({ estado: 'pendiente', consultaId: consulta.id, solicitadaPor: doctorUserId, resultado: null });
    expect(created.body.items).toHaveLength(2);
    const pending = await tray().expect(200);
    const entry = pending.body.ordenes.find((o: { id: number }) => o.id === created.body.id);
    expect(entry).toMatchObject({ estado: 'pendiente', paciente: { id: patientId, numeroDocumento: '11223344' }, solicitante: { nombres: 'Medico' } });
    await tray('pendiente', 'doctor').expect(403);
    await result(created.body.id, 'doctor').expect(403);

    const done = await result(created.body.id).expect(201);
    expect(done.body).toMatchObject({ estado: 'completada', resultado: { texto: 'Hemoglobina: 14 g/dL (ref. 12-16)' } });
    await result(created.body.id).expect(409);
    expect(await db.resultado.count({ where: { ordenId: created.body.id } })).toBe(1);
    expect((await tray().expect(200)).body.ordenes.some((o: { id: number }) => o.id === created.body.id)).toBe(false);
    expect((await tray('completada').expect(200)).body.ordenes.some((o: { id: number }) => o.id === created.body.id)).toBe(true);

    const history = await http().get(`/api/patients/${patientId}/history`).auth(tokens.doctor, { type: 'bearer' }).expect(200);
    const visit = history.body.consultas.find((c: { id: number }) => c.id === consulta.id);
    expect(visit.ordenes[0]).toMatchObject({ estado: 'completada', resultado: { texto: 'Hemoglobina: 14 g/dL (ref. 12-16)' } });
    expect(await db.bitacoraAuditoria.count({ where: { recurso: `lab-orders/${created.body.id}` } })).toBe(2);
    await expect(db.resultado.delete({ where: { ordenId: created.body.id } })).rejects.toThrow();
    await expect(db.ordenEstudio.update({ where: { id: created.body.id }, data: { estado: 'pendiente' } })).rejects.toThrow();
  });

  it('drops pending orders of a consultation annulled afterwards and refuses their results', async () => {
    const consulta = await consultation();
    const created = await order(consulta.id).expect(201);
    await db.consulta.update({ where: { id: consulta.id }, data: { estado: 'anulado', motivoAnulacion: 'Error ficticio', anuladoPor: doctorUserId, anuladoEn: new Date() } });
    expect((await tray().expect(200)).body.ordenes.some((o: { id: number }) => o.id === created.body.id)).toBe(false);
    await result(created.body.id).expect(409);
    expect(await db.resultado.count({ where: { ordenId: created.body.id } })).toBe(0);
  });

  it('accepts exactly one of two simultaneous results', async () => {
    const consulta = await consultation();
    const created = await order(consulta.id).expect(201);
    const statuses = (await Promise.all([result(created.body.id), result(created.body.id)])).map((r) => r.status).sort((a, b) => a - b);
    expect(statuses).toEqual([201, 409]);
  });

  it('rejects orders from other doctors, other roles, annulled consultations and unknown studies without writes', async () => {
    const consulta = await consultation();
    const before = await db.ordenEstudio.count();
    await order(consulta.id, 'other').expect(404);
    await order(consulta.id, 'nurse').expect(403);
    await order(consulta.id, 'admission').expect(403);
    await order(consulta.id, 'lab').expect(403);
    await order(consulta.id, 'doctor', []).expect(400);
    await order(consulta.id, 'doctor', [9999]).expect(400);
    await order((await consultation('anulado')).id).expect(409);
    await result(999999).expect(404);
    expect(await db.ordenEstudio.count()).toBe(before);
  });
});
