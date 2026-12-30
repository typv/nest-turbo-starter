import { Entity, PrimaryKey, Property, Unique } from '@mikro-orm/decorators/legacy';
import { v7 } from 'uuid';

/** The Telegram account of a workspace member, so that the bot can tag them. */
@Entity({ tableName: 'workspace_telegram_members' })
@Unique({
  name: 'workspace_telegram_members_workspace_member_unique',
  properties: ['workspaceId', 'memberId'],
})
@Unique({
  name: 'workspace_telegram_members_workspace_username_unique',
  properties: ['workspaceId', 'username'],
})
export class WorkspaceTelegramMember {
  @PrimaryKey({ type: 'uuid' })
  id: string = v7();

  @Property({ type: 'string' })
  workspaceId: string;

  @Property({ type: 'string' })
  memberId: string;

  /** Without the "@". */
  @Property({ type: 'string', length: 32 })
  username: string;

  @Property({ type: 'timestamp with time zone', onCreate: () => new Date() })
  createdAt: Date = new Date();

  constructor(partial?: Partial<WorkspaceTelegramMember>) {
    if (partial) Object.assign(this, partial);
  }
}
