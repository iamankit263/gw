import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import type { CreateTaskDto } from '@app/common';
import { Task } from './entities/task.entity.js';

@Injectable()
export class CoreService {
  constructor(@InjectRepository(Task) private readonly tasks: Repository<Task>) {}

  createTask(dto: CreateTaskDto): Promise<Task> {
    return this.tasks.save(this.tasks.create({ title: dto.title }));
  }

  listTasks(): Promise<Task[]> {
    return this.tasks.find();
  }
}
