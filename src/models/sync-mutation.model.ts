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

interface SyncMutationCreationAttributes {
  userId: string;
  clientMutationId: string;
  requestHash: string;
  result: Record<string, unknown>;
}

@Table({
  tableName: 'sync_mutations',
  timestamps: true,
})
export class SyncMutation extends Model<
  SyncMutation,
  SyncMutationCreationAttributes
> {
  @Column({
    type: DataType.UUID,
    defaultValue: DataType.UUIDV4,
    primaryKey: true,
  })
  declare id: string;

  @ForeignKey(() => User)
  @Unique('sync_mutations_user_client_id_unique')
  @Column({
    type: DataType.UUID,
    allowNull: false,
  })
  declare userId: string;

  @BelongsTo(() => User)
  declare user: User;

  @Unique('sync_mutations_user_client_id_unique')
  @Column({
    type: DataType.STRING(128),
    allowNull: false,
  })
  declare clientMutationId: string;

  @Column({
    type: DataType.STRING(64),
    allowNull: false,
  })
  declare requestHash: string;

  @Column({
    type: DataType.JSONB,
    allowNull: false,
  })
  declare result: Record<string, unknown>;

  declare createdAt: Date;
  declare updatedAt: Date;
}
