import {
  BadRequestException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectConnection, InjectModel } from '@nestjs/sequelize';
import { createHmac, createHash, timingSafeEqual } from 'crypto';
import { Op, Sequelize } from 'sequelize';
import { User } from '../models/user.model';
import { SyncEvent } from '../models/sync-event.model';
import { SyncMutation } from '../models/sync-mutation.model';
import { SyncRecord } from '../models/sync-record.model';

const SYNC_PAGE_SIZE = 100;
const MUTATION_ID_PATTERN = /^[A-Za-z0-9._:-]{1,128}$/;
const REVISION_PATTERN = /^(0|[1-9]\d{0,19})$/;

interface AnswerData extends Record<string, string> {
  selectedOption: string;
}

interface ValidatedChange {
  clientMutationId: string;
  entityType: 'answer';
  entityId: string;
  operation: 'upsert' | 'delete';
  data?: AnswerData;
  baseRevision?: string;
}

export interface CanonicalAnswer {
  entityType: 'answer';
  entityId: string;
  operation: 'upsert' | 'delete';
  data?: AnswerData;
  serverRevision: string;
}

export type ChangeResult =
  | {
      clientMutationId: string;
      status: 'accepted';
      canonical: CanonicalAnswer;
    }
  | {
      clientMutationId: string;
      status: 'conflict';
      reason: string;
      canonical?: CanonicalAnswer;
    }
  | {
      clientMutationId: string;
      status: 'invalid';
      reason: string;
    };

interface CursorPayload {
  userId: string;
  revision: string;
}

@Injectable()
export class SyncService {
  constructor(
    private readonly configService: ConfigService,
    @InjectConnection()
    private readonly sequelize: Sequelize,
    @InjectModel(User)
    private readonly userModel: typeof User,
    @InjectModel(SyncRecord)
    private readonly syncRecordModel: typeof SyncRecord,
    @InjectModel(SyncEvent)
    private readonly syncEventModel: typeof SyncEvent,
    @InjectModel(SyncMutation)
    private readonly syncMutationModel: typeof SyncMutation,
  ) {}

  private cursorSecret(): string {
    return this.configService.getOrThrow<string>('JWT_SECRET');
  }

  private encodeCursor(payload: CursorPayload): string {
    const encodedPayload = Buffer.from(JSON.stringify(payload)).toString(
      'base64url',
    );
    const signature = createHmac('sha256', this.cursorSecret())
      .update(encodedPayload)
      .digest('base64url');
    return `${encodedPayload}.${signature}`;
  }

  private decodeCursor(cursor: string | undefined, userId: string): string {
    if (!cursor) {
      return '0';
    }

    const [encodedPayload, signature, extra] = cursor.split('.');
    if (!encodedPayload || !signature || extra !== undefined) {
      throw new BadRequestException('Invalid sync cursor');
    }

    const expectedSignature = createHmac('sha256', this.cursorSecret())
      .update(encodedPayload)
      .digest();
    let suppliedSignature: Buffer;
    try {
      suppliedSignature = Buffer.from(signature, 'base64url');
    } catch {
      throw new BadRequestException('Invalid sync cursor');
    }

    if (
      suppliedSignature.length !== expectedSignature.length ||
      !timingSafeEqual(suppliedSignature, expectedSignature)
    ) {
      throw new BadRequestException('Invalid sync cursor');
    }

    try {
      const payload = JSON.parse(
        Buffer.from(encodedPayload, 'base64url').toString('utf8'),
      ) as CursorPayload;
      if (
        payload.userId !== userId ||
        typeof payload.revision !== 'string' ||
        !REVISION_PATTERN.test(payload.revision)
      ) {
        throw new Error('Invalid cursor payload');
      }
      return payload.revision;
    } catch {
      throw new BadRequestException('Invalid sync cursor');
    }
  }

  private validateChange(
    input: Record<string, unknown>,
  ):
    | { change: ValidatedChange; requestHash: string }
    | { clientMutationId: string; reason: string } {
    const clientMutationId = input.clientMutationId;
    if (
      typeof clientMutationId !== 'string' ||
      !MUTATION_ID_PATTERN.test(clientMutationId)
    ) {
      return {
        clientMutationId:
          typeof clientMutationId === 'string' ? clientMutationId : '',
        reason: 'invalid_client_mutation_id',
      };
    }
    const allowedKeys = new Set([
      'clientMutationId',
      'entityType',
      'entityId',
      'operation',
      'data',
      'baseRevision',
    ]);
    if (Object.keys(input).some((key) => !allowedKeys.has(key))) {
      return { clientMutationId, reason: 'unexpected_change_field' };
    }
    if (input.entityType !== 'answer') {
      return { clientMutationId, reason: 'unsupported_entity_type' };
    }
    if (
      typeof input.entityId !== 'string' ||
      input.entityId.length < 1 ||
      input.entityId.length > 128
    ) {
      return { clientMutationId, reason: 'invalid_entity_id' };
    }
    if (input.operation !== 'upsert' && input.operation !== 'delete') {
      return { clientMutationId, reason: 'invalid_operation' };
    }

    let data: AnswerData | undefined;
    if (input.operation === 'upsert') {
      if (
        !input.data ||
        typeof input.data !== 'object' ||
        Array.isArray(input.data)
      ) {
        return { clientMutationId, reason: 'invalid_answer_data' };
      }
      const dataObject = input.data as Record<string, unknown>;
      if (
        Object.keys(dataObject).length !== 1 ||
        typeof dataObject.selectedOption !== 'string' ||
        dataObject.selectedOption.length < 1 ||
        dataObject.selectedOption.length > 256
      ) {
        return { clientMutationId, reason: 'invalid_answer_data' };
      }
      data = { selectedOption: dataObject.selectedOption };
    } else if (input.data !== undefined) {
      return { clientMutationId, reason: 'delete_must_not_include_data' };
    }

    let baseRevision: string | undefined;
    if (input.baseRevision !== undefined) {
      if (
        typeof input.baseRevision !== 'string' ||
        !REVISION_PATTERN.test(input.baseRevision)
      ) {
        return { clientMutationId, reason: 'invalid_base_revision' };
      }
      baseRevision = input.baseRevision;
    }

    const change: ValidatedChange = {
      clientMutationId,
      entityType: 'answer',
      entityId: input.entityId,
      operation: input.operation,
      ...(data ? { data } : {}),
      ...(baseRevision ? { baseRevision } : {}),
    };
    const requestHash = createHash('sha256')
      .update(JSON.stringify(change))
      .digest('hex');
    return { change, requestHash };
  }

  private canonicalFromRecord(record: SyncRecord): CanonicalAnswer {
    return {
      entityType: 'answer',
      entityId: record.entityId,
      operation: record.isDeleted ? 'delete' : 'upsert',
      ...(!record.isDeleted ? { data: record.data as AnswerData } : {}),
      serverRevision: record.revision,
    };
  }

  private async applyChange(
    userId: string,
    change: ValidatedChange,
    requestHash: string,
  ): Promise<ChangeResult> {
    return this.sequelize.transaction(async (transaction) => {
      const user = await this.userModel.findByPk(userId, {
        transaction,
        lock: transaction.LOCK.UPDATE,
      });
      if (!user) {
        throw new UnauthorizedException('Authentication required');
      }

      const previousMutation = await this.syncMutationModel.findOne({
        where: { userId, clientMutationId: change.clientMutationId },
        transaction,
        lock: transaction.LOCK.UPDATE,
      });
      if (previousMutation) {
        if (previousMutation.requestHash !== requestHash) {
          return {
            clientMutationId: change.clientMutationId,
            status: 'conflict',
            reason: 'client_mutation_id_reused',
          };
        }
        return previousMutation.result as ChangeResult;
      }

      const currentRecord = await this.syncRecordModel.findOne({
        where: {
          userId,
          entityType: change.entityType,
          entityId: change.entityId,
        },
        transaction,
        lock: transaction.LOCK.UPDATE,
      });
      const currentRevision = currentRecord?.revision ?? '0';

      let result: ChangeResult;
      if (
        change.baseRevision !== undefined &&
        change.baseRevision !== currentRevision
      ) {
        result = {
          clientMutationId: change.clientMutationId,
          status: 'conflict',
          reason: 'revision_mismatch',
          ...(currentRecord
            ? { canonical: this.canonicalFromRecord(currentRecord) }
            : {}),
        };
      } else {
        const event = await this.syncEventModel.create(
          {
            userId,
            entityType: change.entityType,
            entityId: change.entityId,
            operation: change.operation,
            data: change.operation === 'upsert' ? change.data! : null,
          },
          { transaction },
        );
        const recordValues = {
          userId,
          entityType: change.entityType,
          entityId: change.entityId,
          data: change.operation === 'upsert' ? change.data! : {},
          revision: event.id,
          isDeleted: change.operation === 'delete',
        };

        if (currentRecord) {
          await currentRecord.update(recordValues, { transaction });
        } else {
          await this.syncRecordModel.create(recordValues, { transaction });
        }

        result = {
          clientMutationId: change.clientMutationId,
          status: 'accepted',
          canonical: {
            entityType: 'answer',
            entityId: change.entityId,
            operation: change.operation,
            ...(change.operation === 'upsert' ? { data: change.data } : {}),
            serverRevision: event.id,
          },
        };
      }

      await this.syncMutationModel.create(
        {
          userId,
          clientMutationId: change.clientMutationId,
          requestHash,
          result: result as unknown as Record<string, unknown>,
        },
        { transaction },
      );
      return result;
    });
  }

  async push(userId: string, changes: Record<string, unknown>[]) {
    const results: ChangeResult[] = [];
    for (const input of changes) {
      const validated = this.validateChange(input);
      if ('reason' in validated) {
        results.push({
          clientMutationId: validated.clientMutationId,
          status: 'invalid',
          reason: validated.reason,
        });
        continue;
      }
      results.push(
        await this.applyChange(userId, validated.change, validated.requestHash),
      );
    }
    return { results };
  }

  async pull(userId: string, cursor?: string) {
    const afterRevision = this.decodeCursor(cursor, userId);
    const events = await this.syncEventModel.findAll({
      where: {
        userId,
        id: { [Op.gt]: afterRevision },
      },
      order: [['id', 'ASC']],
      limit: SYNC_PAGE_SIZE,
    });

    const lastRevision =
      events.length > 0 ? events[events.length - 1].id : afterRevision;
    const changes: Array<{
      entityType: string;
      entityId: string;
      operation: 'upsert';
      data: Record<string, string>;
      serverUpdatedAt: string;
      serverRevision: string;
    }> = [];
    const deleted: Array<{
      entityType: string;
      entityId: string;
      serverUpdatedAt: string;
      serverRevision: string;
    }> = [];

    for (const event of events) {
      if (event.operation === 'delete') {
        deleted.push({
          entityType: event.entityType,
          entityId: event.entityId,
          serverUpdatedAt: event.createdAt.toISOString(),
          serverRevision: event.id,
        });
      } else {
        changes.push({
          entityType: event.entityType,
          entityId: event.entityId,
          operation: 'upsert',
          data: event.data as Record<string, string>,
          serverUpdatedAt: event.createdAt.toISOString(),
          serverRevision: event.id,
        });
      }
    }

    return {
      changes,
      deleted,
      nextCursor: this.encodeCursor({ userId, revision: lastRevision }),
    };
  }
}
