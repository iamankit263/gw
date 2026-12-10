import { Module } from '@nestjs/common';
import { ExtractionMonitoringController } from './extraction-monitoring.controller.js';
import { ExtractionMonitoringRepository } from './extraction-monitoring.repository.js';

@Module({
  controllers: [ExtractionMonitoringController],
  providers: [ExtractionMonitoringRepository],
})
export class ExtractionMonitoringModule {}
