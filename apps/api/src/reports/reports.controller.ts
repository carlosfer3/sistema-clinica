import { Controller, Get, Ip, Query, Req } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { Roles } from '../auth/auth.decorators.js';
import type { AuthRequest } from '../auth/auth.types.js';
import { ApiContract } from '../openapi/api-contract.decorator.js';
import { IndicatorsQueryDto } from './reports.dto.js';
import { ReportsService } from './reports.service.js';

@ApiTags('Reportes de gestión')
@Controller('reports')
@Roles('gerencia')
export class ReportsController {
  constructor(private readonly reports: ReportsService) {}

  @Get('specialties')
  @ApiContract(
    'Listar especialidades para filtros de reportes',
    'ReportSpecialty',
    { array: true },
  )
  specialties(@Req() req: AuthRequest, @Ip() ip: string) {
    return this.reports.specialties(req.user!.id, ip);
  }

  @Get('indicators')
  @ApiContract(
    'Consultar indicadores de ocupación, espera e inasistencia',
    'Indicators',
    {
      description:
        'Solo gerencia. Fechas locales America/Lima, hasta inclusive, máximo 92 días. Ver apps/api/REPORTS.md.',
      errors: { 400: 'Fechas inválidas, rango invertido o mayor a 92 días.' },
    },
  )
  indicators(
    @Query() query: IndicatorsQueryDto,
    @Req() req: AuthRequest,
    @Ip() ip: string,
  ) {
    return this.reports.indicators(query, req.user!.id, ip);
  }
}
