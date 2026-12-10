import { Controller } from '@nestjs/common';
import { MessagePattern, Payload } from '@nestjs/microservices';
import { CORE_PATTERNS, type CreateTaskDto } from '@app/common';
import { CoreService } from './core.service.js';

@Controller()
export class CoreController {
  constructor(private readonly coreService: CoreService) {}

  @MessagePattern(CORE_PATTERNS.CREATE_TASK)
  createTask(@Payload() dto: CreateTaskDto) {
    return this.coreService.createTask(dto);
  }

  @MessagePattern(CORE_PATTERNS.LIST_TASKS)
  listTasks() {
    return this.coreService.listTasks();
  }
}
