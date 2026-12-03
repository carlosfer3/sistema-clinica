import { Test } from '@nestjs/testing';
import type { INestApplication } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import request from 'supertest';
import { AppModule } from '../src/app.module.js';
import { configureApp } from '../src/configure-app.js';
import { PrismaService } from '../src/prisma/prisma.service.js';

describe('Doctor calendar (HTTP)', () => {
  let app: INestApplication;
  let token: string;
  const actor = vi.fn();
  const findMany = vi.fn();
  const audit = vi.fn();
  const path = '/api/agenda/medical-calendar';
  const get = (query = '?desde=2026-11-01&hasta=2026-12-01') => request(app.getHttpServer()).get(path + query).auth(token, { type: 'bearer' });
  beforeAll(async () => {
    process.env.JWT_SECRET = 'test-only-secret-with-at-least-32-characters';
    const module = await Test.createTestingModule({ imports: [AppModule] }).overrideProvider(PrismaService).useValue({
      usuario: { findUnique: actor }, cita: { findMany }, bitacoraAuditoria: { create: audit },
    }).compile();
    app = module.createNestApplication();
    configureApp(app);
    await app.init();
    token = await module.get(JwtService).signAsync({ sub: 7 });
  });
  beforeEach(() => {
    vi.clearAllMocks();
    actor.mockResolvedValue({ id: 7, rol: 'medico', activo: true });
    findMany.mockResolvedValue([]);
    audit.mockResolvedValue({ id: 1 });
  });
  afterAll(async () => { await app?.close(); });
  it('requires login', async () => { await request(app.getHttpServer()).get(path).expect(401); });
  it.each(['admision', 'enfermeria', 'paciente', 'gerencia', 'cajero', 'laboratorio'])('denies %s', async rol => {
    actor.mockResolvedValue({ id: 7, rol, activo: true });
    await get().expect(403);
    expect(findMany).not.toHaveBeenCalled();
  });
  it.each([
    '', '?desde=2026-11-01', '?desde=2026-02-30&hasta=2026-03-10',
    '?desde=2026-1-01&hasta=2026-02-01', '?desde=2026-11-01&hasta=2026-11-01',
    '?desde=2026-12-01&hasta=2026-11-01', '?desde=2026-01-01&hasta=2026-04-01',
    '?desde=2026-11-01&hasta=2026-12-01&medicoId=99',
    '?desde=2026-11-01&hasta=2026-12-01&pacienteId=99',
  ])('rejects invalid or foreign filters %s', async query => {
    await get(query).expect(400);
    expect(findMany).not.toHaveBeenCalled();
  });
  it('returns every own reserved appointment in the local range, even without arrival or triage', async () => {
    findMany.mockResolvedValue([{
      id: 12, fechaHoraInicio: new Date('2026-11-13T01:00:00Z'), fechaHoraFin: new Date('2026-11-13T01:30:00Z'),
      estado: 'confirmada', modalidad: 'presencial', llegadaEn: null, preparacionCompletadaEn: null,
      paciente: { id: 3, nombres: 'Paciente', apellidos: 'Prueba', tipoDocumento: 'DNI', numeroDocumento: '87654321' },
      medico: { especialidad: { nombre: 'Cardiología' } },
    }]);
    const response = await get().expect(200);
    expect(response.body.citas[0]).toMatchObject({ id: 12, inicio: '2026-11-13T01:00:00.000Z', especialidad: 'Cardiología' });
    expect(response.body.zonaHoraria).toBe('America/Lima');
    expect(findMany).toHaveBeenCalledWith(expect.objectContaining({
      where: { medico: { usuarioId: 7 }, estado: { in: ['programada', 'confirmada', 'reprogramada'] },
        fechaHoraInicio: { gte: new Date('2026-11-01T05:00:00Z'), lt: new Date('2026-12-01T05:00:00Z') } },
      orderBy: [{ fechaHoraInicio: 'asc' }, { id: 'asc' }],
    }));
    expect(Object.keys(findMany.mock.calls[0][0].select.paciente.select).sort()).toEqual(['id', 'nombres', 'apellidos', 'tipoDocumento', 'numeroDocumento'].sort());
    expect(audit.mock.invocationCallOrder[0]).toBeLessThan(findMany.mock.invocationCallOrder[0]);
  });
  it('does not read appointments if audit fails', async () => {
    audit.mockRejectedValueOnce(new Error('Audit unavailable'));
    await get().expect(500);
    expect(findMany).not.toHaveBeenCalled();
  });
});
