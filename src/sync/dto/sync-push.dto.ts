import { ApiProperty } from '@nestjs/swagger';
import { ArrayMaxSize, IsArray, IsObject } from 'class-validator';

export class SyncPushDto {
  @ApiProperty({
    type: [Object],
    description:
      'Changes are validated individually. At most 100 mutations may be sent per request.',
  })
  @IsArray()
  @ArrayMaxSize(100)
  @IsObject({ each: true })
  changes: Record<string, unknown>[];
}
