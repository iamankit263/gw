import { Controller } from '@nestjs/common';
import { MessagePattern, RpcException } from '@nestjs/microservices';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';
import { DASHBOARD_CORE_PATTERNS } from '@app/common';

@Controller()
export class DashboardHealthController {
  constructor(@InjectDataSource() private readonly dataSource: DataSource) {}

  @MessagePattern(DASHBOARD_CORE_PATTERNS.HEALTH)
  async check() {
    try {
      await this.dataSource.query('SELECT 1');
      return { status: 'healthy' };
    } catch {
      throw new RpcException({ status: 503, code: 'DATABASE_UNAVAILABLE', message: 'Database is unavailable' });
    }
  }
}
