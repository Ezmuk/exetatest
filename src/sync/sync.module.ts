import { Module } from '@nestjs/common';
import { SequelizeModule } from '@nestjs/sequelize';
import { AuthModule } from '../auth/auth.module';
import { SyncEvent } from '../models/sync-event.model';
import { SyncMutation } from '../models/sync-mutation.model';
import { SyncRecord } from '../models/sync-record.model';
import { User } from '../models/user.model';
import { SyncController } from './sync.controller';
import { SyncService } from './sync.service';

@Module({
  imports: [
    AuthModule,
    SequelizeModule.forFeature([User, SyncEvent, SyncMutation, SyncRecord]),
  ],
  controllers: [SyncController],
  providers: [SyncService],
})
export class SyncModule {}
