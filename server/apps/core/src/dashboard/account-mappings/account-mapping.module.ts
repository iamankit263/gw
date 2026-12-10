import { Module } from '@nestjs/common';
import { AccountMappingController } from './account-mapping.controller.js';

@Module({
  controllers: [AccountMappingController],
})
export class AccountMappingModule {}
