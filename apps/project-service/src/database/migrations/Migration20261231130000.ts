import { Migration } from '@mikro-orm/migrations';

/** Adds the failed checks of monitored servers, each with its reason. */
export class Migration20261231130000 extends Migration {
  override up(): void | Promise<void> {
    this.addSql(`
      create table "project_monitor_failures" (
        "monitor_id" uuid not null,
        "checked_at" timestamptz not null,
        "error_code" varchar(40) not null,
        "duration_ms" int not null,
        "detail" text null,
        primary key ("monitor_id", "checked_at")
      );
    `);
  }

  override down(): void | Promise<void> {
    this.addSql(`drop table if exists "project_monitor_failures";`);
  }
}
