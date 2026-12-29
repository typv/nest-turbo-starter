import { Migration } from '@mikro-orm/migrations';

/** Per-workspace switch for the AI agent in the Lark group; off until an admin turns it on. */
export class Migration20261229180000 extends Migration {
  override up(): void | Promise<void> {
    this.addSql(
      `alter table "workspace_lark_integrations" add column "agent_enabled" boolean not null default false;`,
    );
  }

  override down(): void | Promise<void> {
    this.addSql(`alter table "workspace_lark_integrations" drop column "agent_enabled";`);
  }
}
