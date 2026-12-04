import { Controller, Get, ServiceUnavailableException } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { ApiContract } from './openapi/api-contract.decorator.js';
import { Public } from './auth/auth.decorators.js';
import { PrismaService } from './prisma/prisma.service.js';

const DEFAULT_VERSION = '0.2.0';

@ApiTags('General')
@Controller('health')
export class HealthController {
  constructor(private readonly prisma: PrismaService) {}

  @ApiContract('Estado de disponibilidad', 'Health', {
    description:
      'Público. Ejecuta SELECT 1 en PostgreSQL y devuelve la versión desplegada (APP_VERSION); responde 503 si la base no responde. Para monitores externos y la prueba de humo.',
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
    return { status: 'ok', db: 'ok', version: process.env.APP_VERSION || DEFAULT_VERSION };
  }
}
