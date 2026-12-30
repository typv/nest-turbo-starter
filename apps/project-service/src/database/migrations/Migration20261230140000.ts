import { Migration } from '@mikro-orm/migrations';

/** Adds whom to tag when a server is down, and the Telegram accounts of members. */
export class Migration20261230140000 extends Migration {
  override up(): void | Promise<void> {
    this.addSql(`
      create table "project_monitor_alerts" (
        "project_id" varchar(255) not null,
        "mention_member_ids" jsonb not null,
        "mention_all" boolean not null,
        "updated_by" varchar(255) not null,
        "updated_at" timestamptz not null,
        primary key ("project_id")
      );
    `);
    this.addSql(`alter table "project_monitors" add column "alerts" jsonb null;`);
    this.addSql(`
      create table "workspace_telegram_members" (
        "id" uuid not null,
        "workspace_id" varchar(255) not null,
        "member_id" varchar(255) not null,
        "username" varchar(32) not null,
        "created_at" timestamptz not null,
        primary key ("id"),
        constraint "workspace_telegram_members_workspace_member_unique" unique ("workspace_id", "member_id"),
        constraint "workspace_telegram_members_workspace_username_unique" unique ("workspace_id", "username")
      );
    `);
  }

  override down(): void | Promise<void> {
    this.addSql(`drop table if exists "workspace_telegram_members";`);
    this.addSql(`alter table "project_monitors" drop column if exists "alerts";`);
    this.addSql(`drop table if exists "project_monitor_alerts";`);
  }
}
