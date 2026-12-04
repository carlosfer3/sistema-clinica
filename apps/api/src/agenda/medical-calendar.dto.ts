import { ApiProperty } from '@nestjs/swagger';
import { IsDateString, Matches } from 'class-validator';

export class MedicalCalendarDto {
  @Matches(/^\d{4}-\d{2}-\d{2}$/)
  @IsDateString({ strict: true })
  @ApiProperty({ format: 'date', description: 'Primer día incluido, en America/Lima.' })
  desde!: string;

  @Matches(/^\d{4}-\d{2}-\d{2}$/)
  @IsDateString({ strict: true })
  @ApiProperty({ format: 'date', description: 'Primer día excluido, en America/Lima. Rango máximo: 62 días.' })
  hasta!: string;
}
