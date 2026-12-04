import { BadRequestException, Injectable } from '@nestjs/common';
import { AuditService } from '../audit/audit.service.js';
import { PrismaService } from '../prisma/prisma.service.js';
import type { IndicatorsQueryDto } from './reports.dto.js';

type Sums = {
  citas: number;
  atendidas: number;
  noAsistio: number;
  bookedMin: number;
  capacityMin: number;
  waitSum: number;
  waitN: number;
};
type Row = Sums & { id: number; nombre: string };
const ratio = (n: number, d: number, scale = 100) =>
  d > 0 ? Math.round((n / d) * scale * 10) / 10 : null;
const shape = (r: Sums) => ({
  citas: r.citas,
  atendidas: r.atendidas,
  noAsistio: r.noAsistio,
  inasistenciaPct: ratio(r.noAsistio, r.atendidas + r.noAsistio),
  ocupacionPct: ratio(r.bookedMin, r.capacityMin),
  esperaPromedioMin: ratio(r.waitSum, r.waitN, 1),
});

@Injectable()
export class ReportsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  async specialties(actorId: number, ip: string) {
    await this.audit.record(
      actorId,
      'READ_REPORT_SPECIALTIES',
      'reports/specialties',
      ip,
    );
    return this.prisma.especialidad.findMany({
      select: { id: true, nombre: true },
      orderBy: { nombre: 'asc' },
    });
  }

  async indicators(q: IndicatorsQueryDto, actorId: number, ip: string) {
    const d0 = new Date(`${q.desde}T00:00:00-05:00`);
    const d1 = new Date(`${q.hasta}T00:00:00-05:00`);
    // Reject impossible dates such as 2026-02-31 (JS would roll them over).
    const valid = (s: string, d: Date) =>
      !Number.isNaN(d.getTime()) &&
      new Date(d.getTime() - 5 * 3600000).toISOString().slice(0, 10) === s;
    if (!valid(q.desde, d0) || !valid(q.hasta, d1))
      throw new BadRequestException('Fecha inválida');
    const days = Math.round((d1.getTime() - d0.getTime()) / 86400000) + 1;
    if (days < 1 || days > 92)
      throw new BadRequestException('El rango debe ser de 1 a 92 días');
    const end = new Date(d1.getTime() + 86400000);
    const esp = q.especialidadId ?? null;
    await this.audit.record(
      actorId,
      'READ_REPORT_INDICATORS',
      `reports/indicators?${q.desde}..${q.hasta}${esp ? `&esp=${esp}` : ''}`,
      ip,
    );
    const rows = await this.prisma.$queryRaw<Row[]>`
      WITH cap AS (
        SELECT m.especialidad_id AS eid,
          SUM(EXTRACT(EPOCH FROM (h.hora_fin - h.hora_inicio)) / 60)::float8 AS mins
        FROM horario_medico h
        JOIN medico m ON m.id = h.medico_id
        -- Igual que la agenda: solo médicos y consultorios activos ofrecen turnos.
        JOIN usuario u ON u.id = m.usuario_id AND u.activo
        JOIN consultorio co ON co.id = h.consultorio_id AND co.activo
        JOIN generate_series(${q.desde}::date, ${q.hasta}::date, interval '1 day') d
          ON EXTRACT(ISODOW FROM d) = h.dia_semana
        GROUP BY 1
      ), cit AS (
        SELECT m.especialidad_id AS eid,
          COUNT(*)::int AS citas,
          COUNT(*) FILTER (WHERE c.estado::text = 'atendida')::int AS atendidas,
          -- Misma regla que el portal: cita vencida sin llegada cuenta como inasistencia aunque nadie la haya marcado.
          COUNT(*) FILTER (WHERE c.estado::text = 'no_asistio'
            OR (c.estado::text IN ('programada', 'confirmada', 'reprogramada') AND c.llegada_en IS NULL AND c.fecha_hora_fin < now()))::int AS no_asistio,
          SUM(EXTRACT(EPOCH FROM (c.fecha_hora_fin - c.fecha_hora_inicio)) / 60)::float8 AS booked,
          COALESCE(SUM(EXTRACT(EPOCH FROM (k.fecha_hora - c.llegada_en)) / 60)
            FILTER (WHERE c.estado::text = 'atendida' AND c.llegada_en IS NOT NULL AND k.id IS NOT NULL), 0)::float8 AS wsum,
          COUNT(*) FILTER (WHERE c.estado::text = 'atendida' AND c.llegada_en IS NOT NULL AND k.id IS NOT NULL)::int AS wn
        FROM cita c
        JOIN medico m ON m.id = c.medico_id
        LEFT JOIN consulta k ON k.cita_id = c.id
        WHERE c.estado::text NOT IN ('cancelada', 'pendiente_confirmacion')
          AND c.fecha_hora_inicio >= ${d0} AND c.fecha_hora_inicio < ${end}
        GROUP BY 1
      )
      SELECT e.id::int AS "id", e.nombre,
        COALESCE(cit.citas, 0)::int AS "citas",
        COALESCE(cit.atendidas, 0)::int AS "atendidas",
        COALESCE(cit.no_asistio, 0)::int AS "noAsistio",
        COALESCE(cit.booked, 0)::float8 AS "bookedMin",
        COALESCE(cap.mins, 0)::float8 AS "capacityMin",
        COALESCE(cit.wsum, 0)::float8 AS "waitSum",
        COALESCE(cit.wn, 0)::int AS "waitN"
      FROM especialidad e
      LEFT JOIN cap ON cap.eid = e.id
      LEFT JOIN cit ON cit.eid = e.id
      WHERE (${esp}::int IS NULL OR e.id = ${esp}::int)
      ORDER BY e.nombre`;
    const sum = (k: keyof Sums) => rows.reduce((a, r) => a + Number(r[k]), 0);
    return {
      desde: q.desde,
      hasta: q.hasta,
      zonaHoraria: 'America/Lima',
      especialidades: rows.map((r) => ({
        id: r.id,
        nombre: r.nombre,
        ...shape(r),
      })),
      total: shape({
        citas: sum('citas'),
        atendidas: sum('atendidas'),
        noAsistio: sum('noAsistio'),
        bookedMin: sum('bookedMin'),
        capacityMin: sum('capacityMin'),
        waitSum: sum('waitSum'),
        waitN: sum('waitN'),
      }),
    };
  }
}
