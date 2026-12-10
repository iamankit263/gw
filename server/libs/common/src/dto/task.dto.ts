import { ApiProperty } from '@nestjs/swagger';
import { IsString, MinLength } from 'class-validator';

export class CreateTaskDto {
  @ApiProperty() @IsString() @MinLength(1) title: string;
}

export class TaskDto {
  @ApiProperty() id: string;
  @ApiProperty() title: string;
  @ApiProperty() completed: boolean;
}
