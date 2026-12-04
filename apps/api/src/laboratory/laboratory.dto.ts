import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsIn, IsOptional, IsString, Matches, MaxLength } from 'class-validator';
import { NursingQueueDto } from '../agenda/nursing-queue.dto.js';

export class LabOrdersQueryDto extends NursingQueueDto {
  @IsOptional()
  @IsIn(['pendiente', 'completada'])
  @ApiPropertyOptional({ enum: ['pendiente', 'completada'], default: 'pendiente' })
  estado: 'pendiente' | 'completada' = 'pendiente';
}

export class RegisterLabResultDto {
  @IsString()
  @Matches(/\S/)
  @MaxLength(5000)
  @ApiProperty({
    type: String,
    maxLength: 5000,
    example: 'Hemoglobina: 14 g/dL (ref. 12-16)',
    description: 'Resultado en texto, con valores y referencias que entrega el laboratorio.',
  })
  texto: string;
}
