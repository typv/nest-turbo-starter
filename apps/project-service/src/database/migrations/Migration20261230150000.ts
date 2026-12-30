import { Migration } from '@mikro-orm/migrations';

/** Settings of the Lark agent, per workspace. */
export class Migration20261230150000 extends Migration {
  override up(): void | Promise<void> {
    this.addSql(`
      create table "workspace_lark_agent_configs" (
        "workspace_id" varchar(255) not null,
        "config" jsonb not null,
        "updated_by" varchar(255) not null,
        "updated_at" timestamptz not null,
        primary key ("workspace_id")
      );
    `);
  }

  override down(): void | Promise<void> {
    this.addSql(`drop table if exists "workspace_lark_agent_configs";`);
  }
}
