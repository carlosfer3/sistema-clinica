import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { AuditService } from '../audit/audit.service.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { CreatePatientDto, SearchPatientsDto } from './patient.dto.js';
import { NursingQueueDto } from '../agenda/nursing-queue.dto.js';

const demographics = {
  id: true,
  tipoDocumento: true,
  numeroDocumento: true,
  nombres: true,
  apellidos: true,
  fechaNacimiento: true,
  sexo: true,
  telefono: true,
  correo: true,
  direccion: true,
} satisfies Prisma.PacienteSelect;

@Injectable()
export class PatientsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  async history(
    id: number,
    query: NursingQueueDto,
    actorId: number,
    ip?: string,
  ) {
    await this.audit.record(actorId, 'READ_HCE', `patients/${id}/history`, ip);
    const patient = await this.prisma.paciente.findFirst({
      where: {
        id,
        citas: {
          some: {
            medico: { usuarioId: actorId },
            estado: { not: 'cancelada' },
          },
        },
      },
      select: {
        ...demographics,
        antecedentes: { orderBy: [{ registradoEn: 'desc' }, { id: 'desc' }] },
        alergias: { orderBy: { id: 'asc' } },
        consultas: {
          orderBy: [{ fechaHora: 'desc' }, { id: 'desc' }],
          skip: (query.pagina - 1) * query.limite,
          take: query.limite + 1,
          select: {
            id: true,
            fechaHora: true,
            motivo: true,
            indicaciones: true,
            estado: true,
            motivoAnulacion: true,
            anuladoEn: true,
            medico: {
              select: {
                usuario: { select: { nombres: true, apellidos: true } },
                especialidad: { select: { nombre: true } },
              },
            },
            diagnosticos: {
              orderBy: { orden: 'asc' },
              select: { codigo: true, descripcion: true, tipo: true },
            },
            recetaItems: {
              orderBy: { orden: 'asc' },
              select: {
                medicamento: true,
                dosis: true,
                via: true,
                frecuencia: true,
                duracion: true,
                indicaciones: true,
              },
            },
            ordenes: {
              orderBy: { id: 'asc' },
              select: {
                id: true,
                estado: true,
                solicitadaEn: true,
                indicaciones: true,
                items: { orderBy: { id: 'asc' }, select: { estudio: { select: { nombre: true, tipo: true } } } },
                resultado: { select: { texto: true, registradoEn: true } },
              },
            },
          },
        },
      },
    });
    if (!patient)
      throw new NotFoundException('Patient not found or not assigned');
    const { consultas, ...profile } = patient;
    return {
      paciente: profile,
      consultas: consultas.slice(0, query.limite),
      pagina: query.pagina,
      limite: query.limite,
      hayMas: consultas.length > query.limite,
    };
  }

  async create(dto: CreatePatientDto, actorId: number, ip?: string) {
    if (dto.tipoDocumento === 'DNI' && !/^\d{8}$/.test(dto.numeroDocumento)) {
      throw new BadRequestException('DNI must contain exactly 8 digits');
    }
    if (new Date(dto.fechaNacimiento) > new Date()) {
      throw new BadRequestException('Birth date cannot be in the future');
    }
    try {
      return await this.prisma.$transaction(async (tx) => {
        const patient = await tx.paciente.create({
          data: {
            tipoDocumento: dto.tipoDocumento,
            numeroDocumento: dto.numeroDocumento,
            nombres: dto.nombres,
            apellidos: dto.apellidos,
            fechaNacimiento: new Date(dto.fechaNacimiento),
            sexo: dto.sexo,
            telefono: dto.telefono,
            correo: dto.correo,
            direccion: dto.direccion,
            convenioId: dto.convenioId,
          },
          select: demographics,
        });
        await tx.bitacoraAuditoria.create({
          data: {
            usuarioId: actorId,
            accion: 'CREATE_PATIENT',
            recurso: `patients/${patient.id}`,
            ipOrigen: ip,
          },
        });
        return patient;
      });
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2003'
      )
        throw new BadRequestException('Unknown agreement');
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2002'
      ) {
        const existing = await this.prisma.paciente.findUnique({
          where: {
            tipoDocumento_numeroDocumento: {
              tipoDocumento: dto.tipoDocumento,
              numeroDocumento: dto.numeroDocumento,
            },
          },
          select: { id: true },
        });
        if (existing) {
          await this.audit.record(
            actorId,
            'DUPLICATE_PATIENT',
            `patients/${existing.id}`,
            ip,
          );
          throw new ConflictException({
            message: 'Patient document already exists',
            patientId: existing.id,
          });
        }
      }
      throw error;
    }
  }

  agreements() {
    return this.prisma.convenio.findMany({
      select: { id: true, nombre: true, tipo: true, coberturaPct: true },
      orderBy: { id: 'asc' },
    });
  }

  async search(dto: SearchPatientsDto, actorId: number, ip?: string) {
    // Audit before returning data, without storing names or document numbers in logs.
    await this.audit.record(actorId, 'SEARCH_PATIENTS', 'patients', ip);
    return this.prisma.paciente.findMany({
      where: { tipoDocumento: 'DNI', numeroDocumento: dto.q },
      select: demographics,
      take: 1,
    });
  }

  async findOne(id: number, actorId: number, ip?: string) {
    await this.audit.record(actorId, 'READ_PATIENT', `patients/${id}`, ip);
    const patient = await this.prisma.paciente.findUnique({
      where: { id },
      select: demographics,
    });
    if (!patient) throw new NotFoundException('Patient not found');
    return patient;
  }

  async clinicalProfile(id: number, actorId: number, ip?: string) {
    await this.audit.record(
      actorId,
      'READ_CLINICAL_PROFILE',
      `patients/${id}/clinical-profile`,
      ip,
    );
    const patient = await this.prisma.paciente.findUnique({
      where: { id },
      select: { ...demographics, antecedentes: true, alergias: true },
    });
    if (!patient) throw new NotFoundException('Patient not found');
    return patient;
  }
}
