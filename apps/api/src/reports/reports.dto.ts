import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsInt, IsOptional, Matches, Max, Min } from 'class-validator';

const DATE = /^\d{4}-\d{2}-\d{2}$/;
export class IndicatorsQueryDto {
  @Matches(DATE)
  @ApiProperty({ example: '2026-12-01', description: 'Fecha local Lima.' })
  desde: string;
  @Matches(DATE)
  @ApiProperty({ example: '2026-12-31', description: 'Inclusive.' })
  hasta: string;
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(32767)
  @ApiPropertyOptional({ type: Number, minimum: 1 })
  especialidadId?: number;
}
