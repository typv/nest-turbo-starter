import { Migration } from '@mikro-orm/migrations';

/** Lets a Lark group create issues: default team per workspace and executed-message receipts. */
export class Migration20261229170000 extends Migration {
  override up(): void | Promise<void> {
    this.addSql(
      `alter table "workspace_lark_integrations" add column "default_team_id" varchar(255) null;`,
    );
    this.addSql(`
      create table "lark_command_receipts" (
        "message_id" varchar(255) not null,
        "workspace_id" varchar(255) not null,
        "created_at" timestamptz not null,
        primary key ("message_id")
      );
    `);
  }

  override down(): void | Promise<void> {
    this.addSql(`drop table if exists "lark_command_receipts";`);
    this.addSql(
      `alter table "workspace_lark_integrations" drop column "default_team_id";`,
    );
  }
}
