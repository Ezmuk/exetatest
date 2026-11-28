import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Post,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiBody,
  ApiOperation,
  ApiQuery,
  ApiResponse,
  ApiTags,
} from '@nestjs/swagger';
import { Request } from 'express';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { SyncPullQueryDto } from './dto/sync-pull-query.dto';
import { SyncPushDto } from './dto/sync-push.dto';
import { SyncService } from './sync.service';

interface AuthenticatedRequest extends Request {
  user: { id: string };
}

@ApiTags('sync')
@ApiBearerAuth('JWT-auth')
@UseGuards(JwtAuthGuard)
@Controller('sync')
export class SyncController {
  constructor(private readonly syncService: SyncService) {}

  @Post('push')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Push offline answer changes',
    description:
      'Processes up to 100 user-owned answer mutations. Retries with the same clientMutationId and payload return the original result.',
  })
  @ApiBody({ type: SyncPushDto })
  @ApiResponse({
    status: 200,
    description:
      'Per-mutation accepted, conflict, or validation results. Conflicts are returned per item with HTTP 200.',
    schema: {
      example: {
        results: [
          {
            clientMutationId: 'mutation-123',
            status: 'accepted',
            canonical: {
              entityType: 'answer',
              entityId: 'answer-id',
              operation: 'upsert',
              data: { selectedOption: 'B' },
              serverRevision: '42',
            },
          },
        ],
      },
    },
  })
  @ApiResponse({ status: 400, description: 'Malformed changes array' })
  @ApiResponse({ status: 401, description: 'Authentication required' })
  @ApiResponse({ status: 429, description: 'Too many sync requests' })
  push(@Req() req: AuthenticatedRequest, @Body() dto: SyncPushDto) {
    return this.syncService.push(req.user.id, dto.changes);
  }

  @Get('pull')
  @ApiOperation({
    summary: 'Pull answer changes since a server cursor',
    description:
      'Returns an incremental page of user-owned answer changes and deletion tombstones. Cursors use a signed server revision, not client timestamps.',
  })
  @ApiQuery({ name: 'cursor', required: false, type: String })
  @ApiResponse({
    status: 200,
    description: 'Incremental changes, tombstones, and the next cursor',
    schema: {
      example: {
        changes: [
          {
            entityType: 'answer',
            entityId: 'answer-id',
            operation: 'upsert',
            data: { selectedOption: 'B' },
            serverUpdatedAt: '2026-11-27T10:00:00.000Z',
            serverRevision: '42',
          },
        ],
        deleted: [],
        nextCursor: '<opaque-signed-cursor>',
      },
    },
  })
  @ApiResponse({
    status: 401,
    description: 'Authentication required or invalid cursor',
  })
  pull(@Req() req: AuthenticatedRequest, @Query() query: SyncPullQueryDto) {
    return this.syncService.pull(req.user.id, query.cursor);
  }
}
