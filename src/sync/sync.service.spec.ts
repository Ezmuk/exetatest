import { ConfigService } from '@nestjs/config';
import { Test, TestingModule } from '@nestjs/testing';
import { getConnectionToken, getModelToken } from '@nestjs/sequelize';
import { SyncEvent } from '../models/sync-event.model';
import { SyncMutation } from '../models/sync-mutation.model';
import { SyncRecord } from '../models/sync-record.model';
import { User } from '../models/user.model';
import { SyncService } from './sync.service';

describe('SyncService', () => {
  let service: SyncService;
  const transaction = { LOCK: { UPDATE: 'UPDATE' } };
  const sequelize = {
    transaction: jest.fn(
      async (callback: (value: typeof transaction) => Promise<unknown>) =>
        callback(transaction),
    ),
  };
  const userModel = { findByPk: jest.fn() };
  const syncRecordModel = { findOne: jest.fn(), create: jest.fn() };
  const syncEventModel = { create: jest.fn(), findAll: jest.fn() };
  let createdMutation:
    | {
        requestHash: string;
        result: Record<string, unknown>;
      }
    | undefined;
  const syncMutationModel = {
    findOne: jest.fn(),
    create: jest.fn(
      async (values: {
        requestHash: string;
        result: Record<string, unknown>;
      }) => {
        createdMutation = values;
        return {};
      },
    ),
  };

  beforeEach(async () => {
    jest.clearAllMocks();
    createdMutation = undefined;
    userModel.findByPk.mockResolvedValue({ id: 'user-from-token' });
    syncMutationModel.findOne.mockResolvedValue(null);
    syncRecordModel.findOne.mockResolvedValue(null);
    syncRecordModel.create.mockResolvedValue({});
    syncEventModel.create.mockResolvedValue({ id: '42' });

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        SyncService,
        {
          provide: ConfigService,
          useValue: { getOrThrow: () => 'test-cursor-signing-secret' },
        },
        { provide: getConnectionToken(), useValue: sequelize },
        { provide: getModelToken(User), useValue: userModel },
        { provide: getModelToken(SyncRecord), useValue: syncRecordModel },
        { provide: getModelToken(SyncEvent), useValue: syncEventModel },
        { provide: getModelToken(SyncMutation), useValue: syncMutationModel },
      ],
    }).compile();

    service = module.get(SyncService);
  });

  it('scopes answer writes to the authenticated user and returns server canonical data', async () => {
    const result = await service.push('user-from-token', [
      {
        clientMutationId: 'mutation-123',
        entityType: 'answer',
        entityId: 'answer-id',
        operation: 'upsert',
        data: { selectedOption: 'B' },
      },
    ]);

    expect(result.results[0]).toMatchObject({
      clientMutationId: 'mutation-123',
      status: 'accepted',
      canonical: {
        entityType: 'answer',
        entityId: 'answer-id',
        operation: 'upsert',
        data: { selectedOption: 'B' },
        serverRevision: '42',
      },
    });
    expect(userModel.findByPk).toHaveBeenCalledWith(
      'user-from-token',
      expect.objectContaining({ transaction }),
    );
    expect(syncRecordModel.create).toHaveBeenCalledWith(
      expect.objectContaining({ userId: 'user-from-token' }),
      { transaction },
    );
    expect(syncMutationModel.create).toHaveBeenCalledWith(
      expect.objectContaining({ userId: 'user-from-token' }),
      { transaction },
    );
  });

  it('reports per-change validation errors without applying invalid data', async () => {
    const result = await service.push('user-from-token', [
      {
        clientMutationId: 'bad-answer',
        entityType: 'answer',
        entityId: 'answer-id',
        operation: 'upsert',
        data: { selectedOption: 'B', isCorrect: true },
      },
    ]);

    expect(result.results).toEqual([
      {
        clientMutationId: 'bad-answer',
        status: 'invalid',
        reason: 'invalid_answer_data',
      },
    ]);
    expect(sequelize.transaction).not.toHaveBeenCalled();
  });

  it('replays the original result for an idempotent client mutation', async () => {
    const change = {
      clientMutationId: 'mutation-replay',
      entityType: 'answer',
      entityId: 'answer-id',
      operation: 'upsert',
      data: { selectedOption: 'B' },
    };
    const firstResult = await service.push('user-from-token', [change]);
    const storedMutation = createdMutation;
    if (!storedMutation) {
      throw new Error('Sync mutation was not recorded');
    }
    syncMutationModel.findOne.mockResolvedValue({
      requestHash: storedMutation.requestHash,
      result: firstResult.results[0],
    });

    await expect(service.push('user-from-token', [change])).resolves.toEqual(
      firstResult,
    );

    expect(syncRecordModel.create).toHaveBeenCalledTimes(1);
    expect(syncEventModel.create).toHaveBeenCalledTimes(1);
  });

  it('returns the canonical server answer when the client revision is stale', async () => {
    syncRecordModel.findOne.mockResolvedValue({
      entityId: 'answer-id',
      data: { selectedOption: 'C' },
      revision: '7',
      isDeleted: false,
    });

    const result = await service.push('user-from-token', [
      {
        clientMutationId: 'stale-mutation',
        entityType: 'answer',
        entityId: 'answer-id',
        operation: 'upsert',
        data: { selectedOption: 'B' },
        baseRevision: '6',
      },
    ]);

    expect(result.results[0]).toMatchObject({
      status: 'conflict',
      reason: 'revision_mismatch',
      canonical: {
        entityId: 'answer-id',
        data: { selectedOption: 'C' },
        serverRevision: '7',
      },
    });
    expect(syncEventModel.create).not.toHaveBeenCalled();
  });

  it('returns a server revision cursor and includes tombstones on pull', async () => {
    syncEventModel.findAll.mockResolvedValue([
      {
        id: '8',
        entityType: 'answer',
        entityId: 'deleted-answer',
        operation: 'delete',
        data: null,
        createdAt: new Date('2026-11-27T10:00:00.000Z'),
      },
    ]);

    const result = await service.pull('user-from-token');

    expect(result).toMatchObject({
      changes: [],
      deleted: [
        {
          entityType: 'answer',
          entityId: 'deleted-answer',
          serverRevision: '8',
        },
      ],
    });
    expect(result.nextCursor).toContain('.');
    expect(syncEventModel.findAll).toHaveBeenCalledTimes(1);
  });
});
