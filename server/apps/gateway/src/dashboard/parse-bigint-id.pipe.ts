import { BadRequestException, Injectable, type PipeTransform } from '@nestjs/common';

const MAX_POSTGRES_BIGINT = 9_223_372_036_854_775_807n;

@Injectable()
export class ParseBigintIdPipe implements PipeTransform<string, string> {
  transform(value: string): string {
    if (!/^[1-9]\d*$/.test(value) || BigInt(value) > MAX_POSTGRES_BIGINT) {
      throw new BadRequestException('ID must be a positive BIGINT');
    }
    return value;
  }
}
