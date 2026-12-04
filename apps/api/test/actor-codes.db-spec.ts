import 'dotenv/config';
import { execFileSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { PrismaClient } from '@prisma/client';

// RNF01: la base debe admitir 8 000 pacientes; el formato P001-P999 se agotaba en 999.
describe('Actor codes beyond 999 patients (isolated PostgreSQL schema)', () => {
  const schema = `test_actor_codes_${randomUUID().replaceAll('-', '')}`;
  const admin = new PrismaClient();
  let db: PrismaClient;
  let created = false;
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
  }, 60000);
  afterAll(async () => {
    await db?.$disconnect();
    if (created) await admin.$executeRawUnsafe(`DROP SCHEMA "${schema}" CASCADE`);
    await admin.$disconnect();
  });

  it('keeps 3-digit codes until exhausted and then issues unique 6-digit codes', async () => {
    await db.$executeRawUnsafe(`
      INSERT INTO paciente (nombres, apellidos, tipo_documento, numero_documento, fecha_nacimiento, sexo, telefono, correo)
      SELECT 'Paciente', 'Ficticio', 'DNI', lpad(n::text, 8, '0'), DATE '1990-01-01', 'F', '999888777', 'p' || n || '@example.test'
      FROM generate_series(1, 1005) n`);
    const rows = await db.paciente.findMany({ select: { codigo: true } });
    expect(rows).toHaveLength(1005);
    expect(new Set(rows.map((r) => r.codigo)).size).toBe(1005);
    expect(rows.filter((r) => /^P\d{3}$/.test(r.codigo))).toHaveLength(999);
    expect(rows.filter((r) => /^P\d{6}$/.test(r.codigo))).toHaveLength(6);
  }, 60000);
});
