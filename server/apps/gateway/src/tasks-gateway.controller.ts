import { Body, Controller, Get, Inject, Post, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiResponse, ApiTags } from '@nestjs/swagger';
import { ClientProxy } from '@nestjs/microservices';
import { CORE_PATTERNS, CreateTaskDto, TaskDto } from '@app/common';
import { JwtAuthGuard } from './auth/jwt-auth.guard.js';

@ApiTags('tasks')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller('tasks')
export class TasksGatewayController {
  constructor(@Inject('CORE_SERVICE') private readonly coreClient: ClientProxy) {}

  @Post()
  @ApiResponse({ status: 201, type: TaskDto })
  createTask(@Body() dto: CreateTaskDto) {
    return this.coreClient.send(CORE_PATTERNS.CREATE_TASK, dto);
  }

  @Get()
  @ApiResponse({ status: 200, type: [TaskDto] })
  listTasks() {
    return this.coreClient.send(CORE_PATTERNS.LIST_TASKS, {});
  }
}
