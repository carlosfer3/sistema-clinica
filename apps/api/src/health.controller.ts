import { Controller, Get, ServiceUnavailableException } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { ApiContract } from './openapi/api-contract.decorator.js';
import { Public } from './auth/auth.decorators.js';
import { PrismaService } from './prisma/prisma.service.js';

@ApiTags('General')
@Controller('health')
export class HealthController {
  constructor(private readonly prisma: PrismaService) {}

  @ApiContract('Estado de disponibilidad', 'Health', {
    description:
      'Público. Ejecuta SELECT 1 en PostgreSQL; responde 503 si la base no responde. Para monitores externos.',
    errors: { 503: 'PostgreSQL no disponible.' },
  })
  @Get()
  @Public()
  async check() {
    try {
      await this.prisma.$queryRaw`SELECT 1`;
    } catch {
      throw new ServiceUnavailableException({ status: 'error', db: 'error' });
    }
    return { status: 'ok', db: 'ok' };
  }
}
