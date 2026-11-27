import {
  BelongsTo,
  Column,
  DataType,
  ForeignKey,
  Model,
  Table,
  Unique,
} from 'sequelize-typescript';
import { User } from './user.model';

interface SyncRecordCreationAttributes {
  userId: string;
  entityType: string;
  entityId: string;
  data: Record<string, string>;
  revision: string;
}

@Table({
  tableName: 'sync_records',
  timestamps: true,
})
export class SyncRecord extends Model<
  SyncRecord,
  SyncRecordCreationAttributes
> {
  @Column({
    type: DataType.UUID,
    defaultValue: DataType.UUIDV4,
    primaryKey: true,
  })
  declare id: string;

  @ForeignKey(() => User)
  @Unique('sync_records_user_entity_unique')
  @Column({
    type: DataType.UUID,
    allowNull: false,
  })
  declare userId: string;

  @BelongsTo(() => User)
  declare user: User;

  @Unique('sync_records_user_entity_unique')
  @Column({
    type: DataType.STRING(32),
    allowNull: false,
  })
  declare entityType: string;

  @Unique('sync_records_user_entity_unique')
  @Column({
    type: DataType.STRING(128),
    allowNull: false,
  })
  declare entityId: string;

  @Column({
    type: DataType.JSONB,
    allowNull: false,
  })
  declare data: Record<string, string>;

  @Column({
    type: DataType.BIGINT,
    allowNull: false,
  })
  declare revision: string;

  @Column({
    type: DataType.BOOLEAN,
    allowNull: false,
    defaultValue: false,
  })
  declare isDeleted: boolean;

  declare createdAt: Date;
  declare updatedAt: Date;
}
