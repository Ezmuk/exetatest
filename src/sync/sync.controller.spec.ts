import { GUARDS_METADATA } from '@nestjs/common/constants';
import { Test, TestingModule } from '@nestjs/testing';
import type { Request } from 'express';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { SyncController } from './sync.controller';
import { SyncService } from './sync.service';

describe('SyncController', () => {
  let controller: SyncController;
  const syncService = {
    push: jest.fn(),
    pull: jest.fn(),
  };

  beforeEach(async () => {
    jest.clearAllMocks();
    const module: TestingModule = await Test.createTestingModule({
      controllers: [SyncController],
      providers: [{ provide: SyncService, useValue: syncService }],
    }).compile();
    controller = module.get(SyncController);
  });

  it('protects sync routes and derives the user from the verified request', async () => {
    expect(Reflect.getMetadata(GUARDS_METADATA, SyncController)).toContain(
      JwtAuthGuard,
    );

    const changes = [
      {
        clientMutationId: 'mutation-123',
        entityType: 'answer',
        entityId: 'answer-id',
        operation: 'upsert',
        data: { selectedOption: 'B' },
      },
    ];
    await controller.push(
      {
        user: { id: 'verified-user-id' },
      } as Request & { user: { id: string } },
      { changes },
    );

    expect(syncService.push).toHaveBeenCalledWith('verified-user-id', changes);
  });
});
