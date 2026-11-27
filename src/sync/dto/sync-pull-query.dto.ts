import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsOptional, IsString, MaxLength } from 'class-validator';

export class SyncPullQueryDto {
  @ApiPropertyOptional({ description: 'Opaque cursor from the previous pull.' })
  @IsOptional()
  @IsString()
  @MaxLength(512)
  cursor?: string;
}
