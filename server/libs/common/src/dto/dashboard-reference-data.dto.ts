import { ApiProperty } from '@nestjs/swagger';

export class SegmentDto {
  @ApiProperty() id: string;
  @ApiProperty() name: string;
  @ApiProperty() code: string;
}

export class DivisionDto {
  @ApiProperty() id: string;
  @ApiProperty() segmentId: string;
  @ApiProperty() name: string;
  @ApiProperty() code: string;
}
