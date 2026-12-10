import { Controller } from '@nestjs/common';
import { MessagePattern, Payload } from '@nestjs/microservices';
import { DASHBOARD_CORE_PATTERNS } from '@app/common';
import { SqlService } from './sql.service.js';

@Controller()
export class SqlController {
  constructor(private readonly sqlService: SqlService) {}

  @MessagePattern(DASHBOARD_CORE_PATTERNS.SQL_LIST_TABLES)
  listTables() {
    return this.sqlService.listTables();
  }

  @MessagePattern(DASHBOARD_CORE_PATTERNS.SQL_RUN_QUERY)
  runQuery(@Payload() { sql }: { sql: string }) {
    return this.sqlService.runSelect(sql);
  }

  @MessagePattern(DASHBOARD_CORE_PATTERNS.SQL_EXPORT_QUERY)
  exportQuery(@Payload() { sql }: { sql: string }) {
    return this.sqlService.runSelectForExport(sql);
  }
}
