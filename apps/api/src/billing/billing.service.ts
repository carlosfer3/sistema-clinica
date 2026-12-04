import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service.js';
import { AuditService } from '../audit/audit.service.js';
import {
  ChargesQueryDto,
  CreateChargeDto,
  SettleChargeDto,
} from './billing.dto.js';
import { NursingQueueDto } from '../agenda/nursing-queue.dto.js';

const fields = {
  id: true,
  concepto: true,
  montoCentimos: true,
  estado: true,
  creadoEn: true,
  pagadoEn: true,
  metodoPago: true,
  referencia: true,
  citaId: true,
  precioCentimos: true,
  convenio: { select: { id: true, nombre: true, tipo: true } },
} as const;
const agreement = {
  select: { id: true, nombre: true, tipo: true, coberturaPct: true },
} as const;
// Copago: lo que el convenio no cubre. La parte cubierta se redondea hacia abajo.
export const copayment = (price: number, coveragePct: number) =>
  price - Math.floor((price * coveragePct) / 100);
const billableAppointments = {
  where: { estado: 'atendida', cobro: null },
  select: {
    id: true,
    fechaHoraInicio: true,
    medico: {
      select: {
        usuario: { select: { nombres: true, apellidos: true } },
        especialidad: { select: { nombre: true, tarifaCentimos: true } },
      },
    },
  },
  orderBy: { fechaHoraInicio: 'desc' },
  take: 20,
} as const;
@Injectable()
export class BillingService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  async search(dni: string, actor: number, ip?: string) {
    await this.audit.record(
      actor,
      'BILLING_SEARCH_PATIENT',
      'billing/patients',
      ip,
    );
    const rows = await this.prisma.paciente.findMany({
      where: { tipoDocumento: 'DNI', numeroDocumento: dni },
      select: {
        id: true,
        nombres: true,
        apellidos: true,
        numeroDocumento: true,
        convenio: agreement,
        citas: billableAppointments,
      },
      take: 1,
    });
    return rows.map(({ citas, ...patient }) => ({
      ...patient,
      citasPorCobrar: citas.map((cita) => ({
        id: cita.id,
        inicio: cita.fechaHoraInicio,
        especialidad: cita.medico.especialidad.nombre,
        medico: cita.medico.usuario,
        precioCentimos: cita.medico.especialidad.tarifaCentimos,
        copagoCentimos: copayment(
          cita.medico.especialidad.tarifaCentimos,
          patient.convenio.coberturaPct,
        ),
      })),
    }));
  }
  async create(dto: CreateChargeDto, actor: number, ip?: string) {
    if (dto.citaId !== undefined) return this.createForAppointment(dto.citaId, actor, ip);
    return this.prisma.$transaction(async (tx) => {
      if (
        !(await tx.paciente.findUnique({
          where: { id: dto.pacienteId! },
          select: { id: true },
        }))
      )
        throw new NotFoundException('Patient not found');
      const charge = await tx.cobro.create({
        data: {
          pacienteId: dto.pacienteId!,
          concepto: dto.concepto!,
          montoCentimos: dto.montoCentimos!,
          creadoPor: actor,
        },
        select: fields,
      });
      await tx.bitacoraAuditoria.create({
        data: {
          usuarioId: actor,
          accion: 'CREATE_CHARGE',
          recurso: `billing/charges/${charge.id}`,
          ipOrigen: ip,
        },
      });
      return charge;
    });
  }
  private async createForAppointment(citaId: number, actor: number, ip?: string) {
    try {
      return await this.prisma.$transaction(async (tx) => {
        const cita = await tx.cita.findUnique({
          where: { id: citaId },
          select: {
            estado: true,
            cobro: { select: { id: true } },
            paciente: { select: { id: true, convenio: agreement } },
            medico: {
              select: {
                especialidad: { select: { nombre: true, tarifaCentimos: true } },
              },
            },
          },
        });
        if (!cita) throw new NotFoundException('Appointment not found');
        if (cita.estado !== 'atendida')
          throw new ConflictException('Appointment is not attended');
        if (cita.cobro) throw new ConflictException('Appointment already charged');
        const { convenio } = cita.paciente;
        const price = cita.medico.especialidad.tarifaCentimos;
        const amount = copayment(price, convenio.coberturaPct);
        if (amount === 0)
          throw new ConflictException('Fully covered by agreement; nothing to charge');
        const charge = await tx.cobro.create({
          data: {
            pacienteId: cita.paciente.id,
            citaId,
            convenioId: convenio.id,
            precioCentimos: price,
            montoCentimos: amount,
            concepto: `Consulta de ${cita.medico.especialidad.nombre} (${convenio.nombre})`.slice(0, 160),
            creadoPor: actor,
          },
          select: fields,
        });
        await tx.bitacoraAuditoria.create({
          data: {
            usuarioId: actor,
            accion: 'CREATE_CHARGE',
            recurso: `billing/charges/${charge.id}`,
            ipOrigen: ip,
          },
        });
        return charge;
      });
    } catch (error) {
      // Doble clic concurrente: la restricción UNIQUE de cobro.cita_id gana.
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2002'
      )
        throw new ConflictException('Appointment already charged');
      throw error;
    }
  }
  async list(query: ChargesQueryDto, actor: number, ip?: string) {
    await this.audit.record(actor, 'READ_CHARGES', 'billing/charges', ip);
    const rows = await this.prisma.cobro.findMany({
      where: { pacienteId: query.pacienteId },
      select: {
        ...fields,
        paciente: {
          select: {
            id: true,
            nombres: true,
            apellidos: true,
            numeroDocumento: true,
          },
        },
      },
      orderBy: [{ creadoEn: 'desc' }, { id: 'desc' }],
      skip: (query.pagina - 1) * query.limite,
      take: query.limite + 1,
    });
    return {
      cobros: rows.slice(0, query.limite),
      hayMas: rows.length > query.limite,
      pagina: query.pagina,
      moneda: 'PEN',
    };
  }
  async own(query: NursingQueueDto, actor: number, ip?: string) {
    await this.audit.record(actor, 'READ_OWN_PAYMENTS', 'portal/payments', ip);
    const patient = await this.prisma.paciente.findUnique({
      where: { usuarioId: actor },
      select: { id: true },
    });
    if (!patient) throw new NotFoundException('Linked patient not found');
    const [rows, sum] = await this.prisma.$transaction(
      [
        this.prisma.cobro.findMany({
          where: { pacienteId: patient.id },
          select: fields,
          orderBy: [{ creadoEn: 'desc' }, { id: 'desc' }],
          skip: (query.pagina - 1) * query.limite,
          take: query.limite + 1,
        }),
        this.prisma.cobro.aggregate({
          where: { pacienteId: patient.id, estado: 'pendiente' },
          _sum: { montoCentimos: true },
          _count: true,
        }),
      ],
      { isolationLevel: 'RepeatableRead' },
    );
    return {
      cobros: rows.slice(0, query.limite),
      hayMas: rows.length > query.limite,
      pagina: query.pagina,
      moneda: 'PEN',
      saldoPendienteCentimos: sum._sum.montoCentimos ?? 0,
      cantidadPendientes: sum._count,
    };
  }
  async settle(id: number, dto: SettleChargeDto, actor: number, ip?: string) {
    if (dto.metodoPago !== 'efectivo' && !dto.referencia?.trim())
      throw new BadRequestException('Payment reference is required');
    return this.prisma.$transaction(
      async (tx) => {
        await tx.$queryRaw`SELECT id FROM cobro WHERE id = ${id} FOR UPDATE`;
        const charge = await tx.cobro.findUnique({
          where: { id },
          select: fields,
        });
        if (!charge) throw new NotFoundException('Charge not found');
        if (charge.estado === 'pagado') {
          if (
            charge.metodoPago !== dto.metodoPago ||
            (charge.referencia ?? '') !== (dto.referencia?.trim() ?? '')
          )
            throw new ConflictException('Payment is already recorded');
          return charge;
        }
        const result = await tx.cobro.update({
          where: { id },
          data: {
            estado: 'pagado',
            pagadoEn: new Date(),
            pagadoPor: actor,
            metodoPago: dto.metodoPago,
            referencia: dto.referencia?.trim(),
          },
          select: fields,
        });
        await tx.bitacoraAuditoria.create({
          data: {
            usuarioId: actor,
            accion: 'SETTLE_CHARGE',
            recurso: `billing/charges/${id}`,
            ipOrigen: ip,
          },
        });
        return result;
      },
      { isolationLevel: 'ReadCommitted' },
    );
  }
  async receipt(id: number, actor: number, ip?: string) {
    await this.audit.record(
      actor,
      'READ_OWN_RECEIPT',
      `portal/payments/${id}/receipt`,
      ip,
    );
    const charge = await this.prisma.cobro.findFirst({
      where: { id, estado: 'pagado', paciente: { usuarioId: actor } },
      select: fields,
    });
    if (!charge)
      throw new NotFoundException('Paid charge not found for this patient');
    return { ...charge, moneda: 'PEN', tipo: 'Constancia interna de pago' };
  }
}
