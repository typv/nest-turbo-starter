import { Migration } from '@mikro-orm/migrations';

/** Adds workspace targets, their entries and the reminder schedule. */
export class Migration20261229150000 extends Migration {
  override up(): void | Promise<void> {
    this.addSql(`
      create table "targets" (
        "id" varchar(255) not null,
        "workspace_id" varchar(255) not null,
        "label" varchar(80) not null,
        "unit" varchar(24) not null,
        "target_value" numeric(18,0) not null,
        "due_date" varchar(10) null,
        "archived_at" timestamptz null,
        "creator_id" varchar(255) not null,
        "created_at" timestamptz not null,
        "updated_at" timestamptz not null,
        primary key ("id")
      );
    `);
    this.addSql(
      `create index "targets_workspace_id_index" on "targets" ("workspace_id");`,
    );
    this.addSql(`
      create table "target_entries" (
        "id" varchar(255) not null,
        "target_id" varchar(255) not null,
        "amount" numeric(18,0) not null,
        "reason" varchar(280) not null,
        "occurred_at" timestamptz not null,
        "actor_id" varchar(255) not null,
        "created_at" timestamptz not null,
        primary key ("id")
      );
    `);
    this.addSql(
      `create index "target_entries_target_id_occurred_at_index" on "target_entries" ("target_id", "occurred_at");`,
    );
    this.addSql(`
      create table "target_reminder_settings" (
        "workspace_id" varchar(255) not null,
        "enabled" boolean not null,
        "timezone" varchar(64) not null,
        "times" jsonb not null,
        "last_slot" varchar(16) not null,
        "updated_by" varchar(255) not null,
        "updated_at" timestamptz not null,
        primary key ("workspace_id")
      );
    `);
  }

  override down(): void | Promise<void> {
    this.addSql(`drop table if exists "target_reminder_settings";`);
    this.addSql(`drop table if exists "target_entries";`);
    this.addSql(`drop table if exists "targets";`);
  }
}
