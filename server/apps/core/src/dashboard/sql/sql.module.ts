import { Module } from '@nestjs/common';
import { SqlController } from './sql.controller.js';
import { SqlService } from './sql.service.js';
import { SqlRepository } from './sql.repository.js';

@Module({
  controllers: [SqlController],
  providers: [SqlService, SqlRepository],
})
export class SqlModule {}
