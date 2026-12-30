import { Migration } from '@mikro-orm/migrations';

/** Adds the server addresses of projects, their hourly results and their outages. */
export class Migration20261230130000 extends Migration {
  override up(): void | Promise<void> {
    this.addSql(`
      create table "project_monitors" (
        "id" uuid not null,
        "project_id" varchar(255) not null,
        "name" varchar(80) not null,
        "url" text not null,
        "enabled" boolean not null default true,
        "status" varchar(16) not null default 'pending',
        "failure_streak" int not null default 0,
        "failing_since" timestamptz null,
        "last_checked_at" timestamptz null,
        "last_error_code" varchar(40) null,
        "created_by" varchar(255) not null,
        "created_at" timestamptz not null,
        "updated_at" timestamptz not null,
        primary key ("id")
      );
    `);
    this.addSql(
      `create index "project_monitors_project_id_index" on "project_monitors" ("project_id");`,
    );
    this.addSql(`
      create table "project_monitor_hours" (
        "monitor_id" uuid not null,
        "hour" timestamptz not null,
        "checks" int not null,
        "failures" int not null,
        primary key ("monitor_id", "hour")
      );
    `);
    this.addSql(`
      create table "project_monitor_incidents" (
        "id" uuid not null,
        "monitor_id" uuid not null,
        "started_at" timestamptz not null,
        "ended_at" timestamptz null,
        "error_code" varchar(40) not null,
        primary key ("id")
      );
    `);
    this.addSql(
      `create index "project_monitor_incidents_monitor_id_started_at_index" on "project_monitor_incidents" ("monitor_id", "started_at");`,
    );
  }

  override down(): void | Promise<void> {
    this.addSql(`drop table if exists "project_monitor_incidents";`);
    this.addSql(`drop table if exists "project_monitor_hours";`);
    this.addSql(`drop table if exists "project_monitors";`);
  }
}
