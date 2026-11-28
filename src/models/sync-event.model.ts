import {
  AutoIncrement,
  BelongsTo,
  Column,
  DataType,
  ForeignKey,
  Model,
  PrimaryKey,
  Table,
} from 'sequelize-typescript';
import { User } from './user.model';

interface SyncEventCreationAttributes {
  userId: string;
  entityType: string;
  entityId: string;
  data: Record<string, string> | null;
  operation: 'upsert' | 'delete';
}

@Table({
  tableName: 'sync_events',
  timestamps: true,
  updatedAt: false,
})
export class SyncEvent extends Model<SyncEvent, SyncEventCreationAttributes> {
  @PrimaryKey
  @AutoIncrement
  @Column(DataType.BIGINT)
  declare id: string;

  @ForeignKey(() => User)
  @Column({
    type: DataType.UUID,
    allowNull: false,
  })
  declare userId: string;

  @BelongsTo(() => User)
  declare user: User;

  @Column({
    type: DataType.STRING(32),
    allowNull: false,
  })
  declare entityType: string;

  @Column({
    type: DataType.STRING(128),
    allowNull: false,
  })
  declare entityId: string;

  @Column({
    type: DataType.STRING(8),
    allowNull: false,
  })
  declare operation: 'upsert' | 'delete';

  @Column({
    type: DataType.JSONB,
    allowNull: true,
  })
  declare data: Record<string, string> | null;

  declare createdAt: Date;
}
