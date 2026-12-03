import { Body, Controller, Get, Ip, Param, Post, Query, Req } from '@nestjs/common';
import { ApiBody, ApiParam, ApiTags } from '@nestjs/swagger';
import { Roles } from '../auth/auth.decorators.js';
import type { AuthRequest } from '../auth/auth.types.js';
import { ApiContract } from '../openapi/api-contract.decorator.js';
import { ArrivalParamsDto } from '../agenda/arrival-params.dto.js';
import { LabOrdersQueryDto, RegisterLabResultDto } from './laboratory.dto.js';
import { LaboratoryService } from './laboratory.service.js';

@ApiTags('Laboratorio')
@Controller('laboratory')
export class LaboratoryController {
  constructor(private readonly laboratory: LaboratoryService) {}

  @ApiContract('Consultar bandeja de órdenes', 'LabTray', {
    description: 'Solo laboratorio. Filtra por estado (pendiente por defecto), paginada. Incluye paciente, estudios y médico solicitante.',
    errors: { 400: 'Filtro o paginación inválidos.' },
  })
  @Get('orders')
  @Roles('laboratorio')
  tray(@Query() query: LabOrdersQueryDto, @Req() req: AuthRequest, @Ip() ip: string) {
    return this.laboratory.tray(query, req.user!.id, ip);
  }

  @ApiContract('Registrar resultado de una orden', 'LabOrder', {
    status: 201,
    description: 'Solo laboratorio. La orden debe estar pendiente; el resultado y el estado completada se guardan juntos con auditoría.',
    errors: { 400: 'Resultado vacío o demasiado largo.', 404: 'Orden inexistente.', 409: 'Orden ya completada.' },
  })
  @ApiBody({ type: RegisterLabResultDto })
  @ApiParam({ name: 'id', type: Number, description: 'ID de la orden.' })
  @Post('orders/:id/results')
  @Roles('laboratorio')
  registerResult(@Param() params: ArrivalParamsDto, @Body() dto: RegisterLabResultDto, @Req() req: AuthRequest, @Ip() ip: string) {
    return this.laboratory.registerResult(params.id, dto.texto, req.user!.id, ip);
  }
}
