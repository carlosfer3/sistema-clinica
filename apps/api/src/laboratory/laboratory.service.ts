import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { AuditService } from '../audit/audit.service.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { labOrderDetails } from '../consultations/consultations.service.js';
import { LabOrdersQueryDto } from './laboratory.dto.js';

@Injectable()
export class LaboratoryService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  async tray(query: LabOrdersQueryDto, actorId: number, ip?: string) {
    await this.audit.record(actorId, 'READ_LAB_ORDERS', 'laboratory/orders', ip);
    const rows = await this.prisma.ordenEstudio.findMany({
      where: { estado: query.estado },
      include: {
        ...labOrderDetails,
        solicitante: { select: { nombres: true, apellidos: true } },
        consulta: { select: { paciente: { select: { id: true, tipoDocumento: true, numeroDocumento: true, nombres: true, apellidos: true } } } },
      },
      // Pending: oldest first (work queue); completed: newest first.
      orderBy: [{ solicitadaEn: query.estado === 'pendiente' ? 'asc' : 'desc' }, { id: 'asc' }],
      skip: (query.pagina - 1) * query.limite,
      take: query.limite + 1,
    });
    return {
      ordenes: rows.slice(0, query.limite).map(({ consulta, ...order }) => ({ ...order, paciente: consulta.paciente })),
      pagina: query.pagina,
      limite: query.limite,
      hayMas: rows.length > query.limite,
    };
  }

  async registerResult(id: number, texto: string, actorId: number, ip?: string) {
    return this.prisma.$transaction(async (tx) => {
      const [order] = await tx.$queryRaw<{ estado: string }[]>`SELECT estado FROM orden_estudio WHERE id = ${id} FOR UPDATE`;
      if (!order) throw new NotFoundException('Lab order not found');
      if (order.estado !== 'pendiente') throw new ConflictException('Lab order already completed');
      await tx.resultado.create({ data: { ordenId: id, texto: texto.trim(), registradoPor: actorId } });
      const updated = await tx.ordenEstudio.update({ where: { id }, data: { estado: 'completada' }, include: labOrderDetails });
      await tx.bitacoraAuditoria.create({ data: { usuarioId: actorId, accion: 'REGISTER_LAB_RESULT', recurso: `lab-orders/${id}`, ipOrigen: ip } });
      return updated;
    });
  }
}
