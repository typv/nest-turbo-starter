import type { LarkAgentConfig } from '@app/common/lark-agent/agent-config';
import { Entity, PrimaryKey, Property } from '@mikro-orm/decorators/legacy';

/** How the Lark agent of a workspace behaves; a workspace without a row uses the defaults. */
@Entity({ tableName: 'workspace_lark_agent_configs' })
export class WorkspaceLarkAgentConfig {
  @PrimaryKey({ type: 'string' })
  workspaceId: string;

  @Property({ type: 'jsonb' })
  config: LarkAgentConfig;

  @Property({ type: 'string' })
  updatedBy: string;

  @Property({ type: 'timestamp with time zone', onUpdate: () => new Date() })
  updatedAt: Date = new Date();

  constructor(partial?: Partial<WorkspaceLarkAgentConfig>) {
    if (partial) Object.assign(this, partial);
  }
}
