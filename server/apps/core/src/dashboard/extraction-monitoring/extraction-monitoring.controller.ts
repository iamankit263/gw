import { Controller } from '@nestjs/common';
import { MessagePattern, Payload, RpcException } from '@nestjs/microservices';
import { DASHBOARD_CORE_PATTERNS, type GetDailySummaryQueryDto, type GetExtractionRunsQueryDto } from '@app/common';
import { ExtractionMonitoringRepository } from './extraction-monitoring.repository.js';

@Controller()
export class ExtractionMonitoringController {
  constructor(private readonly repository: ExtractionMonitoringRepository) {}

  @MessagePattern(DASHBOARD_CORE_PATTERNS.EXTRACTION_OVERVIEW)
  async overview() {
    const [metrics, entityHealth] = await Promise.all([this.repository.getTodayMetrics(), this.repository.getEntityHealth()]);
    return { metrics, entityHealth };
  }

  @MessagePattern(DASHBOARD_CORE_PATTERNS.EXTRACTION_DAILY_SUMMARY)
  dailySummary(@Payload() { filters }: { filters: GetDailySummaryQueryDto }) {
    return this.repository.getDailySummary(filters);
  }

  @MessagePattern(DASHBOARD_CORE_PATTERNS.EXTRACTION_RUNS)
  async runs(@Payload() { filters }: { filters: GetExtractionRunsQueryDto }) {
    const { items, totalItems } = await this.repository.getExtractionRuns(filters);
    const page = Math.max(1, Number(filters.page) || 1);
    const limit = Math.max(1, Number(filters.limit) || 20);
    const totalPages = Math.max(1, Math.ceil(totalItems / limit));
    return { items, pagination: { page, limit, totalItems, totalPages, hasNext: page < totalPages, hasPrev: page > 1 } };
  }

  @MessagePattern(DASHBOARD_CORE_PATTERNS.EXTRACTION_FILTER_OPTIONS)
  filterOptions() {
    return this.repository.getFilterOptions();
  }

  @MessagePattern(DASHBOARD_CORE_PATTERNS.EXTRACTION_RUN_GET)
  async runById(@Payload() { id }: { id: number }) {
    const run = await this.repository.getRunById(id);
    if (!run) throw new RpcException({ status: 404, code: 'NOT_FOUND', message: `Pipeline run #${id} not found` });
    return run;
  }

  @MessagePattern(DASHBOARD_CORE_PATTERNS.EXTRACTION_RUN_EVENTS)
  async runEvents(@Payload() { id }: { id: number }) {
    const run = await this.repository.getRunById(id);
    if (!run) throw new RpcException({ status: 404, code: 'NOT_FOUND', message: `Pipeline run #${id} not found` });
    return this.repository.getRunEvents(id);
  }
}
