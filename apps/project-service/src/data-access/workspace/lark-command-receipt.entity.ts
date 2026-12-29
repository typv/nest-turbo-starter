import { Entity, PrimaryKey, Property } from '@mikro-orm/decorators/legacy';

/** One row per Lark message already executed as a command, so redelivery cannot run it twice. */
@Entity({ tableName: 'lark_command_receipts' })
export class LarkCommandReceipt {
  @PrimaryKey({ type: 'string' })
  messageId: string;

  @Property({ type: 'string' })
  workspaceId: string;

  @Property({ type: 'timestamp with time zone', onCreate: () => new Date() })
  createdAt: Date = new Date();

  constructor(partial?: Partial<LarkCommandReceipt>) {
    if (partial) Object.assign(this, partial);
  }
}
