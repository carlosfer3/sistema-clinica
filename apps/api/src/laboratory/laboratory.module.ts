import { Module } from '@nestjs/common';
import { LaboratoryController } from './laboratory.controller.js';
import { LaboratoryService } from './laboratory.service.js';

@Module({ controllers: [LaboratoryController], providers: [LaboratoryService] })
export class LaboratoryModule {}
